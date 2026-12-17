/**
 * The trip's shared list (#79): packing and to-dos.
 *
 * Lives under the trip's query key, so live updates (#69) and trip refreshes
 * refetch it too. Ticking and claiming update the cache right away (they are
 * the quick actions) and roll back on failure. Who may do what is enforced in
 * the database (20261217120000_trip_checklist.sql).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import { NoRowsAffectedError } from '@/lib/queries/trips';
import type { Database } from '@/types/database.types';
import type { ChecklistKind } from '@/constants/checklistTemplates';

export type ChecklistItem = Database['public']['Tables']['trip_checklist_items']['Row'];

export const checklistKey = (tripId: string) => ['trip', tripId, 'checklist'] as const;

export const CHECKLIST_TEXT_MAX = 200;

/** Not done first, then in the order they were added. */
export function sortChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return [...items].sort(
    (a, b) =>
      Number(a.is_done) - Number(b.is_done) ||
      a.sort_order - b.sort_order ||
      a.created_at.localeCompare(b.created_at)
  );
}

export async function fetchChecklist(tripId: string): Promise<ChecklistItem[]> {
  const { data, error } = await supabase
    .from('trip_checklist_items')
    .select('*')
    .eq('trip_id', tripId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

export function useChecklist(tripId: string | undefined) {
  return useQuery({
    queryKey: checklistKey(tripId ?? ''),
    queryFn: () => fetchChecklist(tripId!),
    enabled: !!tripId,
  });
}

async function updateItem(tripId: string, id: string, values: Partial<ChecklistItem>) {
  const { data, error } = await supabase
    .from('trip_checklist_items')
    .update(values)
    .eq('id', id)
    .eq('trip_id', tripId)
    .select('id');
  if (error) throw error;
  // RLS-blocked updates don't error; they just affect 0 rows.
  if (!data || data.length === 0) throw new NoRowsAffectedError();
}

function nextSortOrder(items: ChecklistItem[] | undefined) {
  return (items ?? []).reduce((max, i) => Math.max(max, i.sort_order), -1) + 1;
}

/** Change an item (tick, claim, text, personal); the cache changes first. */
export function useUpdateChecklistItem(tripId: string) {
  const queryClient = useQueryClient();
  const key = checklistKey(tripId);
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: Partial<ChecklistItem> }) => updateItem(tripId, id, values),
    onMutate: async ({ id, values }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ChecklistItem[]>(key);
      queryClient.setQueryData<ChecklistItem[]>(key, (items) =>
        items?.map((i) => (i.id === id ? { ...i, ...values } : i))
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    // The database sets done_by and updated_at; read them back.
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useAddChecklistItems(tripId: string) {
  const queryClient = useQueryClient();
  const key = checklistKey(tripId);
  return useMutation({
    mutationFn: async (rows: { kind: ChecklistKind; text: string; isPrivate: boolean }[]) => {
      if (rows.length === 0) return;
      const start = nextSortOrder(queryClient.getQueryData<ChecklistItem[]>(key));
      // created_by is set by the database to the signed-in user.
      const { error } = await supabase.from('trip_checklist_items').insert(
        rows.map((row, index) => ({
          trip_id: tripId,
          kind: row.kind,
          text: row.text.trim().slice(0, CHECKLIST_TEXT_MAX),
          is_private: row.isPrivate,
          sort_order: start + index,
        }))
      );
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useDeleteChecklistItem(tripId: string) {
  const queryClient = useQueryClient();
  const key = checklistKey(tripId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('trip_checklist_items')
        .delete()
        .eq('id', id)
        .eq('trip_id', tripId)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) throw new NoRowsAffectedError();
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ChecklistItem[]>(key);
      queryClient.setQueryData<ChecklistItem[]>(key, (items) => items?.filter((i) => i.id !== id));
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
