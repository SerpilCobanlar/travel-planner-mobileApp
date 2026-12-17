/**
 * Attachment queries (#75). Keys sit under tripKeys.detail(tripId), so
 * invalidating a trip (and realtime updates) refresh its attachments too.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import { deleteAttachment, signedUrl, uploadAttachment, type Attachment, type LocalFile } from '@/lib/attachments';

export const attachmentKeys = {
  trip: (tripId: string) => ['trip', tripId, 'attachments'] as const,
  signedUrl: (path: string) => ['signedUrl', path] as const,
};

/** Files attached to the trip's plans (not the cover), oldest first. */
export async function fetchTripAttachments(tripId: string): Promise<Attachment[]> {
  const { data, error } = await supabase
    .from('trip_attachments')
    .select('*')
    .eq('trip_id', tripId)
    .eq('kind', 'item')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export function useTripAttachments(tripId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: attachmentKeys.trip(tripId ?? ''),
    enabled: !!tripId && enabled,
    queryFn: () => fetchTripAttachments(tripId!),
  });
}

export function useUploadItemAttachment(tripId: string, itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: LocalFile) => uploadAttachment({ tripId, kind: 'item', itemId, file }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: attachmentKeys.trip(tripId) }),
  });
}

export function useDeleteAttachment(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAttachment(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: attachmentKeys.trip(tripId) }),
  });
}

/** A signed URL for a stored file, refreshed before it expires (1 hour). */
export function useSignedUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: attachmentKeys.signedUrl(path ?? ''),
    enabled: !!path,
    queryFn: () => signedUrl(path!),
    staleTime: 45 * 60 * 1000,
    gcTime: 50 * 60 * 1000,
  });
}
