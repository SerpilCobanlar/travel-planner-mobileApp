/**
 * Live updates for an open trip (#69).
 *
 * While a trip is open, listens to Supabase Realtime changes on its rows and
 * refetches the trip's cached queries, so a plan another member adds, edits,
 * deletes or reorders shows up without pulling to refresh.
 *
 * The events are only a signal: we never write their payload into the cache,
 * we refetch through the normal queries (same RLS, same ordering).
 *
 * - INSERT/UPDATE are filtered to this trip and arrive only for rows the user
 *   can read (RLS).
 * - DELETE can't be filtered and isn't checked by RLS; its `old` holds only the
 *   row id. We react only to ids we have in this trip's cache.
 * - Bursts (a reorder updates several rows) are merged into one refetch, and
 *   refetches wait while a write is in flight or a plan is being dragged, so
 *   they don't fight with optimistic updates.
 *
 * To follow a new table (ideas, reservations, list), add it to the
 * supabase_realtime publication in a migration and add it to TABLES.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import { tripKeys, type TripDay, type TripItem } from '@/lib/queries/trips';

/** Wait this long after the last event before refetching. */
const DEBOUNCE_MS = 300;
/** While writes or drags are in progress, check again after this long. */
const BUSY_RETRY_MS = 500;

type Row = { id?: string };

/** Tables with a trip_id column, and how to find a deleted row's id in the cache. */
const TABLES: { table: string; cachedIds: (client: QueryClient, tripId: string) => string[] }[] = [
  {
    table: 'trip_items',
    cachedIds: (client, tripId) =>
      (client.getQueryData<TripItem[]>(tripKeys.items(tripId)) ?? []).map((i) => i.id),
  },
  {
    table: 'trip_days',
    cachedIds: (client, tripId) =>
      (client.getQueryData<TripDay[]>(tripKeys.days(tripId)) ?? []).map((d) => d.id),
  },
  {
    // #75: files attached to plans.
    table: 'trip_attachments',
    cachedIds: (client, tripId) =>
      (client.getQueryData<{ id: string }[]>(['trip', tripId, 'attachments']) ?? []).map((a) => a.id),
  },
  {
    // #76: members-only plan fields. Their key is item_id, so a DELETE (old.id
    // is missing) never matches; deleting the plan itself is what refetches.
    table: 'trip_item_secrets',
    cachedIds: () => [],
  },
  {
    // #79: the shared list.
    table: 'trip_checklist_items',
    cachedIds: (client, tripId) =>
      (client.getQueryData<{ id: string }[]>(['trip', tripId, 'checklist']) ?? []).map((i) => i.id),
  },
];

let pauseCount = 0;

/**
 * Hold back realtime refetches, e.g. while a plan is being dragged.
 * Returns the function that releases the hold (safe to call more than once).
 */
export function pauseTripRealtime(): () => void {
  pauseCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    pauseCount -= 1;
  };
}

export function useTripRealtime(tripId: string | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!tripId) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let hasSubscribed = false;

    const refetch = () => {
      timer = undefined;
      if (pauseCount > 0 || queryClient.isMutating() > 0) {
        // The write's own onSettled refetches too; this catches the rest.
        timer = setTimeout(refetch, BUSY_RETRY_MS);
        return;
      }
      queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) });
      // Trip cards show dates and titles.
      queryClient.invalidateQueries({ queryKey: tripKeys.lists() });
    };

    const scheduleRefetch = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(refetch, DEBOUNCE_MS);
    };

    // A unique topic, so two screens of the same trip never share (and close) one channel.
    const channel = supabase.channel(`trip:${tripId}:${Math.random().toString(36).slice(2)}`);

    channel.on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` },
      scheduleRefetch
    );
    channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'trips' }, (payload) => {
      if ((payload.old as Row).id === tripId) scheduleRefetch();
    });

    for (const { table, cachedIds } of TABLES) {
      // One '*' listener: separate INSERT and UPDATE listeners with the same
      // filter on one channel received nothing (tested on local Supabase).
      // DELETE never matches this filter (replica identity is the default).
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `trip_id=eq.${tripId}` },
        scheduleRefetch
      );
      channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, (payload) => {
        const id = (payload.old as Row).id;
        if (id && cachedIds(queryClient, tripId).includes(id)) scheduleRefetch();
      });
    }

    channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') {
        // After a reconnect, changes made while we were offline were missed.
        if (hasSubscribed) scheduleRefetch();
        hasSubscribed = true;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        // realtime-js keeps retrying on its own; the next SUBSCRIBED refetches.
        console.warn('TRIP_REALTIME', status, error?.message);
      }
    });

    // The socket may drop while the app is in the background.
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') scheduleRefetch();
    });

    return () => {
      if (timer) clearTimeout(timer);
      appState.remove();
      supabase.removeChannel(channel);
    };
  }, [tripId, queryClient]);
}
