/**
 * Members-only plan fields (#76): booking codes, room, contact, seat.
 * See the 20261209163500_trip_item_secrets migration for why they live
 * outside trip_items. The key sits under tripKeys.detail(tripId), so
 * invalidating the trip (and realtime) refreshes them too.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import type { ItemFieldValues } from '@/lib/validation/tripItem';
import type { Json } from '@/types/database.types';

export const itemSecretKeys = {
  trip: (tripId: string) => ['trip', tripId, 'itemSecrets'] as const,
};

function toFields(value: Json): ItemFieldValues {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => typeof v === 'string' || typeof v === 'boolean')
  ) as ItemFieldValues;
}

/** Item id → its secret fields. Only for members; visitors get nothing (RLS). */
export function useTripItemSecrets(tripId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: itemSecretKeys.trip(tripId ?? ''),
    enabled: !!tripId && enabled,
    queryFn: async (): Promise<Map<string, ItemFieldValues>> => {
      const { data, error } = await supabase.from('trip_item_secrets').select('item_id, fields').eq('trip_id', tripId!);
      if (error) throw error;
      return new Map((data ?? []).map((row) => [row.item_id, toFields(row.fields)]));
    },
  });
}

/** Saves a plan's secret fields; removes the row when there are none. */
export async function saveItemSecrets(tripId: string, itemId: string, fields: ItemFieldValues): Promise<void> {
  if (Object.keys(fields).length === 0) {
    const { error } = await supabase.from('trip_item_secrets').delete().eq('item_id', itemId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('trip_item_secrets')
    .upsert({ item_id: itemId, trip_id: tripId, fields: fields as Json }, { onConflict: 'item_id' });
  if (error) throw error;
}
