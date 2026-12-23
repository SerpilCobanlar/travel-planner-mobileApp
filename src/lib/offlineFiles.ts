/**
 * Plan attachments kept on the phone for offline reading (#83).
 *
 * Files of upcoming and ongoing trips are downloaded into the app's document
 * folder (offline-attachments/<attachment id>.<ext>). Opening a file uses the
 * local copy when there is one, so tickets open in airplane mode. Removed on
 * sign-out and when the trip is no longer upcoming.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { supabase } from '@/lib/supabaseClient';
import type { Database } from '@/types/database.types';

// Not imported from attachments.ts: that file imports this one (opening a
// file looks for the local copy), and a cycle would load half-initialized.
type Attachment = Database['public']['Tables']['trip_attachments']['Row'];

/** At most this much per trip; older files first. */
export const MAX_OFFLINE_BYTES_PER_TRIP = 50 * 1024 * 1024;
/** Same limit as uploads (#75). */
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/webp': 'webp',
};

export const fileExtension = (mimeType: string) => EXTENSIONS[mimeType] ?? 'bin';

async function downloadUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('trip-files').createSignedUrl(path, 60 * 60);
  if (error || !data) throw error ?? new Error('NoSignedUrl');
  return data.signedUrl;
}

const folder = () => new Directory(Paths.document, 'offline-attachments');

function fileFor(attachment: Pick<Attachment, 'id' | 'mime_type'>): File {
  return new File(folder(), `${attachment.id}.${fileExtension(attachment.mime_type)}`);
}

/** The local copy's uri, or null when the file isn't on the phone. */
export function localAttachmentUri(attachment: Pick<Attachment, 'id' | 'mime_type'>): string | null {
  try {
    const file = fileFor(attachment);
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

/**
 * Downloads one trip's attachments that aren't on the phone yet, oldest first,
 * up to MAX_OFFLINE_BYTES_PER_TRIP. Failures are skipped; the next run retries.
 */
export async function downloadTripAttachments(attachments: Attachment[]): Promise<void> {
  const dir = folder();
  dir.create({ idempotent: true, intermediates: true });

  let used = 0;
  for (const attachment of [...attachments].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (attachment.size_bytes > MAX_FILE_BYTES || used + attachment.size_bytes > MAX_OFFLINE_BYTES_PER_TRIP) continue;
    used += attachment.size_bytes;
    const target = fileFor(attachment);
    if (target.exists) continue;
    try {
      const url = await downloadUrl(attachment.storage_path);
      await File.downloadFileAsync(url, target, { idempotent: true });
    } catch (error) {
      const e = error as { code?: string; message?: string };
      console.warn('OFFLINE_DOWNLOAD_ERROR', attachment.id, e?.code, e?.message ?? String(error));
    }
  }
}

/** Deletes local copies whose attachment isn't in `keepIds` (trip over, file deleted). */
export function pruneOfflineAttachments(keepIds: Set<string>): void {
  const dir = folder();
  if (!dir.exists) return;
  for (const entry of dir.list()) {
    const id = entry.name.split('.')[0];
    if (entry instanceof File && !keepIds.has(id)) entry.delete();
  }
}

/** How many local copies there are and their total size, for the settings (#120). */
export function offlineAttachmentsUsage(): { count: number; bytes: number } {
  try {
    const dir = folder();
    if (!dir.exists) return { count: 0, bytes: 0 };
    let count = 0;
    let bytes = 0;
    for (const entry of dir.list()) {
      if (entry instanceof File) {
        count += 1;
        bytes += entry.size ?? 0;
      }
    }
    return { count, bytes };
  } catch {
    return { count: 0, bytes: 0 };
  }
}

/** Removes every local copy (sign-out, account deletion). */
export function clearOfflineAttachments(): void {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch (error) {
    console.warn('OFFLINE_CLEAR_ERROR', error);
  }
}
