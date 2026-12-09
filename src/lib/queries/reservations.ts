/**
 * Saving reservations (#76). A reservation is a trip_items row (plus its
 * members-only fields in trip_item_secrets), so the day screens, the map and
 * realtime pick it up like any plan.
 */
import { saveItemSecrets } from '@/lib/queries/itemSecrets';
import type { TripDay, TripItem } from '@/lib/queries/trips';
import { supabase } from '@/lib/supabaseClient';
import { toReservationRow, type ReservationFormValues } from '@/lib/validation/reservation';

export class ReservationSaveError extends Error {
  constructor(public readonly reason: 'save' | 'secrets' | 'permission') {
    super(`ReservationSaveError ${reason}`);
  }
}

/** sort_order that puts a plan at the end of the day. */
async function nextSortOrder(dayId: string): Promise<number> {
  const { data, error } = await supabase
    .from('trip_items')
    .select('sort_order')
    .eq('trip_day_id', dayId)
    .order('sort_order', { ascending: false })
    .limit(1);
  if (error) throw error;
  return data.length > 0 ? data[0].sort_order + 1 : 0;
}

/**
 * Creates the reservation, or updates `existing`. Moving it to another date
 * puts it at the end of that day. If only the members-only fields fail on a
 * new reservation, the plan is kept and `secretsSaved` is false (throwing
 * would make a retry create it twice).
 */
export async function saveReservation(params: {
  tripId: string;
  days: TripDay[];
  values: ReservationFormValues;
  existing?: TripItem;
}): Promise<{ itemId: string; secretsSaved: boolean }> {
  const { tripId, days, values, existing } = params;
  const { dayId, columns, secretFields } = toReservationRow(values, days, existing?.details);
  let itemId: string;

  try {
    if (existing) {
      const moved = existing.trip_day_id !== dayId;
      const { data, error } = await supabase
        .from('trip_items')
        .update({ ...columns, trip_day_id: dayId, ...(moved ? { sort_order: await nextSortOrder(dayId) } : {}) })
        .eq('id', existing.id)
        .eq('trip_id', tripId)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new ReservationSaveError('permission');
      itemId = existing.id;
    } else {
      const { data, error } = await supabase
        .from('trip_items')
        .insert({ ...columns, trip_id: tripId, trip_day_id: dayId, sort_order: await nextSortOrder(dayId) })
        .select('id')
        .single();
      if (error || !data) throw error ?? new Error('NoRow');
      itemId = data.id;
    }
  } catch (err) {
    if (err instanceof ReservationSaveError) throw err;
    console.error('SAVE_RESERVATION_ERROR', err);
    throw new ReservationSaveError('save');
  }

  try {
    await saveItemSecrets(tripId, itemId, secretFields);
  } catch (err) {
    console.error('SAVE_ITEM_SECRETS_ERROR', err);
    if (existing) throw new ReservationSaveError('secrets');
    return { itemId, secretsSaved: false };
  }
  return { itemId, secretsSaved: true };
}
