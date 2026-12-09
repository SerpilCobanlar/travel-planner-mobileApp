/**
 * Moving between the idea pool and the days (#73).
 *
 * An idea is a trip item without a day. Both moves update the shared items
 * cache right away and roll back if the write fails.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import { orderDayItems, orderTripItems } from '@/lib/planOrder';
import { NoRowsAffectedError, tripKeys, type TripItem } from '@/lib/queries/trips';

const MINUTE = 60_000;

type SortOrderUpdate = { id: string; sort_order: number };

async function updateItem(tripId: string, itemId: string, values: Partial<TripItem>) {
  const { data, error } = await supabase
    .from('trip_items')
    .update(values)
    .eq('id', itemId)
    .eq('trip_id', tripId)
    .select('id');
  if (error) throw error;
  // RLS-blocked updates don't error; they just affect 0 rows.
  if (!data || data.length === 0) throw new NoRowsAffectedError();
}

function useItemMove(tripId: string) {
  const queryClient = useQueryClient();
  const key = tripKeys.items(tripId);

  return useMutation({
    mutationFn: ({ itemId, values }: { itemId: string; values: Partial<TripItem> }) =>
      updateItem(tripId, itemId, values),
    onMutate: async ({ itemId, values }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TripItem[]>(key);
      queryClient.setQueryData<TripItem[]>(key, (items) =>
        items ? orderTripItems(items.map((i) => (i.id === itemId ? { ...i, ...values } : i))) : items
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) }),
        queryClient.invalidateQueries({ queryKey: tripKeys.lists() }),
      ]),
  });
}

/**
 * Idea → a day, just before the day's first fixed-time plan (or at the end if
 * there is none), so an idea doesn't land after an evening concert. The day's
 * plans are renumbered to keep that place. A day's plans are always shared,
 * so the idea stops being private.
 */
export function useAddIdeaToDay(tripId: string) {
  const queryClient = useQueryClient();
  const key = tripKeys.items(tripId);

  const mutation = useMutation({
    mutationFn: async ({ ideaId, dayId, order }: { ideaId: string; dayId: string; order: SortOrderUpdate[] }) => {
      const own = order.find((u) => u.id === ideaId)!;
      // The idea first: until it's on the day, the others' numbers don't matter.
      await updateItem(tripId, ideaId, { trip_day_id: dayId, sort_order: own.sort_order, is_private: false });
      await Promise.all(
        order.filter((u) => u.id !== ideaId).map((u) => updateItem(tripId, u.id, { sort_order: u.sort_order }))
      );
    },
    onMutate: async ({ ideaId, dayId, order }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TripItem[]>(key);
      const sortOrders = new Map(order.map((u) => [u.id, u.sort_order]));
      queryClient.setQueryData<TripItem[]>(key, (items) =>
        items
          ? orderTripItems(
              items.map((i) => {
                const base = i.id === ideaId ? { ...i, trip_day_id: dayId, is_private: false } : i;
                return sortOrders.has(i.id) ? { ...base, sort_order: sortOrders.get(i.id)! } : base;
              })
            )
          : items
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) }),
        queryClient.invalidateQueries({ queryKey: tripKeys.lists() }),
      ]),
  });

  return {
    isPending: mutation.isPending,
    add: (idea: TripItem, dayId: string, options?: { onError?: (error: Error) => void }) => {
      const dayItems = orderDayItems(
        (queryClient.getQueryData<TripItem[]>(key) ?? []).filter((i) => i.trip_day_id === dayId)
      );
      const firstFixed = dayItems.findIndex((i) => i.start_at !== null);
      const at = firstFixed === -1 ? dayItems.length : firstFixed;
      const next = [...dayItems.slice(0, at), idea, ...dayItems.slice(at)];
      // The idea always gets its number; the others only when theirs changes.
      const order = next
        .map((item, index) => ({ id: item.id, sort_order: index }))
        .filter((u, index) => u.id === idea.id || next[index].sort_order !== index);
      mutation.mutate({ ideaId: idea.id, dayId, order }, options);
    },
  };
}

/**
 * A day's plan → the idea pool. An idea has no date, so a fixed time is
 * dropped; its length is kept as the duration.
 */
export function useMovePlanToIdeas(tripId: string) {
  const mutation = useItemMove(tripId);

  return {
    isPending: mutation.isPending,
    move: (plan: TripItem, options?: { onError?: (error: Error) => void }) => {
      const length =
        plan.start_at && plan.end_at
          ? Math.round((Date.parse(plan.end_at) - Date.parse(plan.start_at)) / MINUTE)
          : null;
      const duration = plan.duration_minutes ?? (length !== null && length >= 1 && length <= 1440 ? length : null);
      mutation.mutate(
        {
          itemId: plan.id,
          values: { trip_day_id: null, start_at: null, end_at: null, duration_minutes: duration, sort_order: 0 },
        },
        options
      );
    },
  };
}
