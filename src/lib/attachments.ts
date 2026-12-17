/**
 * File attachments (#75): tickets, booking PDFs, screenshots and uploaded covers.
 *
 * Files go to the private Storage bucket `trip-files` (see the
 * 20261209150000_trip_attachments migration for paths and policies) and get a
 * row in `trip_attachments`. Reading always goes through short-lived signed
 * URLs. Deleting a row queues the file; `requestStorageCleanup` asks the
 * storage-cleanup Edge Function to remove it right away.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { supabase } from '@/lib/supabaseClient';
import type { CoverValue, TripCover } from '@/lib/tripCover';
import { fileExtension, localAttachmentUri } from '@/lib/offlineFiles';
import type { Database } from '@/types/database.types';

export type Attachment = Database['public']['Tables']['trip_attachments']['Row'];
export type AttachmentKind = 'item' | 'cover';

export const BUCKET = 'trip-files';
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp'] as const;
/** Photos are scaled down to this longest side before upload. */
const MAX_IMAGE_SIDE = 2000;

/** A file picked on the device, ready to upload. */
export type LocalFile = { uri: string; name: string; mimeType: string; size: number | null };

export class AttachmentError extends Error {
  constructor(public readonly reason: 'too_large' | 'unsupported' | 'permission' | 'upload_failed' | 'open_failed') {
    super(`AttachmentError ${reason}`);
  }
}

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/webp': 'webp',
};

export const isImage = (mimeType: string) => mimeType.startsWith('image/');

function newId(): string {
  const c = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Scales a photo down and saves it as JPEG, which also turns HEIC into JPEG. */
async function shrinkImage(uri: string, name: string): Promise<LocalFile> {
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: MAX_IMAGE_SIDE, height: null });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const file = new File(saved.uri);
  const base = name.replace(/\.[^.]+$/, '') || 'photo';
  return { uri: saved.uri, name: `${base}.jpg`, mimeType: 'image/jpeg', size: file.size ?? null };
}

/** PDF or image from the files app. Null when the user cancels. */
export async function pickDocument(): Promise<LocalFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const mimeType = asset.mimeType ?? (asset.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
  if (isImage(mimeType)) return shrinkImage(asset.uri, asset.name);
  return { uri: asset.uri, name: asset.name, mimeType, size: asset.size ?? null };
}

/** Photo from the gallery or the camera, already scaled down. Null when cancelled. */
export async function pickPhoto(source: 'library' | 'camera'): Promise<LocalFile | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new AttachmentError('permission');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 1 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  return shrinkImage(asset.uri, asset.fileName ?? 'photo.jpg');
}

/**
 * Uploads a picked file and records it. If the row can't be saved, the
 * uploaded file is removed again so nothing is left behind.
 */
export async function uploadAttachment(params: {
  tripId: string;
  kind: AttachmentKind;
  itemId?: string | null;
  file: LocalFile;
}): Promise<Attachment> {
  const { tripId, kind, itemId = null, file } = params;
  if (!(ALLOWED_TYPES as readonly string[]).includes(file.mimeType)) throw new AttachmentError('unsupported');

  const bytes = await new File(file.uri).arrayBuffer();
  if (bytes.byteLength === 0) throw new AttachmentError('upload_failed');
  if (bytes.byteLength > MAX_FILE_BYTES) throw new AttachmentError('too_large');

  const id = newId();
  const path = `${tripId}/${kind === 'item' ? 'items' : 'cover'}/${id}.${EXTENSIONS[file.mimeType]}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: file.mimeType, upsert: false });
  if (uploadError) {
    console.error('ATTACHMENT_UPLOAD_ERROR', uploadError);
    throw new AttachmentError('upload_failed');
  }

  const { data, error } = await supabase
    .from('trip_attachments')
    .insert({
      id,
      trip_id: tripId,
      item_id: kind === 'item' ? itemId : null,
      kind,
      storage_path: path,
      file_name: file.name.slice(0, 200) || `${id}.${EXTENSIONS[file.mimeType]}`,
      mime_type: file.mimeType,
      size_bytes: bytes.byteLength,
    })
    .select()
    .single();
  if (error || !data) {
    console.error('ATTACHMENT_INSERT_ERROR', error);
    await supabase.storage.from(BUCKET).remove([path]);
    throw new AttachmentError('upload_failed');
  }
  return data;
}

/** Asks the cleanup function to remove queued files now. Fire and forget. */
export function requestStorageCleanup() {
  supabase.functions.invoke('storage-cleanup', { body: {} }).catch(() => undefined);
}

/** Deletes the row; its file is queued by the database and cleaned up. */
export async function deleteAttachment(id: string): Promise<void> {
  const { data, error } = await supabase.from('trip_attachments').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('NoRowsAffected');
  requestStorageCleanup();
}

/**
 * Turns the trip form's cover into one that can be saved: a photo picked on
 * the device is uploaded to the trip's cover folder first. The trip must exist.
 */
export async function resolveCover(tripId: string, cover: CoverValue | null): Promise<TripCover | null> {
  if (cover?.source !== 'local') return cover;
  const attachment = await uploadAttachment({ tripId, kind: 'cover', file: cover.file });
  return { source: 'upload', path: attachment.storage_path, attachmentId: attachment.id };
}

/** Deletes uploaded cover photos the trip no longer uses. Never throws. */
export async function removeUnusedCovers(tripId: string, current: TripCover | null): Promise<void> {
  let query = supabase.from('trip_attachments').delete().eq('trip_id', tripId).eq('kind', 'cover');
  if (current?.source === 'upload') query = query.neq('id', current.attachmentId);
  const { data, error } = await query.select('id');
  if (error) console.error('REMOVE_OLD_COVERS_ERROR', error);
  else if (data.length > 0) requestStorageCleanup();
}

/** Signed URL valid for an hour. */
export async function signedUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  if (error || !data) throw error ?? new Error('NoSignedUrl');
  return data.signedUrl;
}

/**
 * Opens a PDF (or other non-image file) in another app: downloads it to the
 * cache and shows the system sheet ("Open with ..."). Images are shown in the
 * app instead (AttachmentViewer).
 */
export async function openFileExternally(attachment: Attachment): Promise<void> {
  try {
    // A copy kept for offline reading (#83) opens without internet.
    let uri = localAttachmentUri(attachment);
    if (!uri) {
      const url = await signedUrl(attachment.storage_path);
      const target = new File(Paths.cache, `${attachment.id}.${fileExtension(attachment.mime_type)}`);
      if (target.exists) target.delete();
      uri = (await File.downloadFileAsync(url, target)).uri;
    }
    if (!(await Sharing.isAvailableAsync())) throw new AttachmentError('open_failed');
    await Sharing.shareAsync(uri, { mimeType: attachment.mime_type, dialogTitle: attachment.file_name });
  } catch (err) {
    if (err instanceof AttachmentError) throw err;
    console.error('ATTACHMENT_OPEN_ERROR', err);
    throw new AttachmentError('open_failed');
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
