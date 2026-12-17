/**
 * Loads upcoming and ongoing trips ahead of time for offline reading (#83).
 *
 * When the app is online (at start and when it comes to the foreground, at
 * most every 10 minutes), every trip of the user that is ongoing or starts
 * within OFFLINE_WINDOW_DAYS gets its data fetched into the query cache (which
 * is kept on the device) and its attachments downloaded, even if the trip was
 * never opened. Local files of other trips are removed.
 */
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { addDays } from 'date-fns/addDays';
import { onlineManager } from '@tanstack/react-query';
import { queryClient } from '@/lib/queries/client';
import { fetchTrip, fetchTripDays, fetchTripItems, fetchTrips, tripKeys } from '@/lib/queries/trips';
import { attachmentKeys, fetchTripAttachments } from '@/lib/queries/attachments';
import { fetchTripItemSecrets, itemSecretKeys } from '@/lib/queries/itemSecrets';
import { checklistKey, fetchChecklist } from '@/lib/queries/checklist';
import { memberKeys } from '@/lib/queries/members';
import { getMyTripRole, listTripMembers } from '@/lib/tripMembers';
import { downloadTripAttachments, pruneOfflineAttachments } from '@/lib/offlineFiles';
import { toDayString } from '@/lib/date';

export const OFFLINE_WINDOW_DAYS = 14;
const MIN_INTERVAL_MS = 10 * 60 * 1000;

let running = false;
let lastRun = 0;

export async function prefetchForOffline(userId: string): Promise<void> {
  if (running || !onlineManager.isOnline() || Date.now() - lastRun < MIN_INTERVAL_MS) return;
  running = true;
  try {
    const trips = await queryClient.fetchQuery({
      queryKey: tripKeys.list('mine', userId),
      queryFn: () => fetchTrips('mine', userId),
    });
    const today = toDayString(new Date());
    const until = toDayString(addDays(new Date(), OFFLINE_WINDOW_DAYS));
    const upcoming = trips.filter((trip) => trip.end_date >= today && trip.start_date <= until);

    const keep = new Set<string>();
    for (const trip of upcoming) {
      const id = trip.id;
      // Same keys and fetchers as the screens, so they find the data ready.
      await Promise.all([
        queryClient.prefetchQuery({ queryKey: tripKeys.trip(id), queryFn: () => fetchTrip(id) }),
        queryClient.prefetchQuery({ queryKey: tripKeys.days(id), queryFn: () => fetchTripDays(id) }),
        queryClient.prefetchQuery({ queryKey: tripKeys.items(id), queryFn: () => fetchTripItems(id) }),
        queryClient.prefetchQuery({ queryKey: tripKeys.role(id, userId), queryFn: () => getMyTripRole(id) }),
        queryClient.prefetchQuery({ queryKey: memberKeys.list(id), queryFn: () => listTripMembers(id) }),
        queryClient.prefetchQuery({ queryKey: itemSecretKeys.trip(id), queryFn: () => fetchTripItemSecrets(id) }),
        queryClient.prefetchQuery({ queryKey: checklistKey(id), queryFn: () => fetchChecklist(id) }),
      ]);
      const attachments = await queryClient.fetchQuery({
        queryKey: attachmentKeys.trip(id),
        queryFn: () => fetchTripAttachments(id),
      });
      for (const attachment of attachments) keep.add(attachment.id);
      await downloadTripAttachments(attachments);
    }
    pruneOfflineAttachments(keep);
    lastRun = Date.now();
  } catch (error) {
    // Offline or a server hiccup: try again next time.
    const e = error as { code?: string; message?: string };
    console.warn('OFFLINE_PREFETCH_ERROR', e?.code, e?.message ?? String(error));
  } finally {
    running = false;
  }
}

/** Lets the next prefetch run right away (after sign-out). */
export function resetOfflinePrefetch() {
  lastRun = 0;
}

/** Runs the prefetch for the signed-in user at start, on foreground and when back online. */
export function useOfflinePrefetch(userId: string | undefined) {
  const userRef = useRef(userId);
  useEffect(() => {
    userRef.current = userId;
    if (!userId) return;
    const run = () => {
      if (userRef.current) void prefetchForOffline(userRef.current);
    };
    run();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    const online = onlineManager.subscribe((isOnline) => {
      if (isOnline) run();
    });
    return () => {
      appState.remove();
      online();
    };
  }, [userId]);
}
