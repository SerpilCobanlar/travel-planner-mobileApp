/**
 * Trip cover images (#70).
 *
 * The cover is stored in `trips.cover` (jsonb). NULL means the app draws a
 * pattern cover. Unsplash photos are found through the `unsplash-cover` Edge
 * Function, which keeps the Access Key on the server. Their rules: hotlink the
 * returned URLs, credit the photographer and Unsplash with links, and report a
 * "download" when a photo is set as a cover.
 */
import type { LocalFile } from '@/lib/attachments';
import type { Json } from '@/types/database.types';
import { supabase } from '@/lib/supabaseClient';

export type UnsplashCover = {
  source: 'unsplash';
  id: string;
  /** ~1080px wide, for the trip header. */
  url: string;
  /** ~400px wide, for cards and the picker. */
  thumb: string;
  /** Average colour, shown while the photo loads. */
  color: string | null;
  photographer: string;
  photographerUrl: string;
  photoUrl: string;
};

/** A pattern cover in a colour the user picked. */
export type ColorCover = { source: 'pattern'; color: string };

/** A photo the user uploaded (#75), kept in the private `trip-files` bucket. */
export type UploadCover = { source: 'upload'; path: string; attachmentId: string };

/** NULL in the database means a pattern cover in the trip's automatic colour. */
export type TripCover = UnsplashCover | ColorCover | UploadCover;

/** A photo picked in the trip form but not uploaded yet; never saved as is. */
export type LocalCover = { source: 'local'; file: LocalFile };

/** What the trip form holds: a saved kind of cover, or a photo still to upload. */
export type CoverValue = TripCover | LocalCover;

const isString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Reads `trips.cover`; anything unexpected counts as "no cover". */
export function parseCover(value: Json | null | undefined): TripCover | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (
    v.source === 'pattern' &&
    typeof v.color === 'string' &&
    (PATTERN_COLORS as readonly string[]).includes(v.color)
  ) {
    return { source: 'pattern', color: v.color };
  }
  if (v.source === 'upload' && isString(v.path) && isString(v.attachmentId)) {
    return { source: 'upload', path: v.path, attachmentId: v.attachmentId };
  }
  if (
    v.source === 'unsplash' &&
    isString(v.id) &&
    isString(v.url) &&
    isString(v.thumb) &&
    isString(v.photographer) &&
    isString(v.photographerUrl) &&
    isString(v.photoUrl)
  ) {
    return {
      source: 'unsplash',
      id: v.id,
      url: v.url,
      thumb: v.thumb,
      color: isString(v.color) ? v.color : null,
      photographer: v.photographer,
      photographerUrl: v.photographerUrl,
      photoUrl: v.photoUrl,
    };
  }
  return null;
}

/** `TripCover` → the jsonb value saved in `trips.cover`. */
export function coverToJson(cover: TripCover | null): Json | null {
  return cover ? { ...cover } : null;
}

export const UNSPLASH_URL = 'https://unsplash.com/?utm_source=tripath&utm_medium=referral';

export class CoverSearchError extends Error {
  constructor(public readonly reason: 'rate_limited' | 'failed') {
    super(`CoverSearchError ${reason}`);
  }
}

/** Landscape photos for a destination, best match first. */
export async function searchCoverPhotos(query: string, page = 1): Promise<UnsplashCover[]> {
  const { data, error } = await supabase.functions.invoke<{ photos?: unknown[] }>('unsplash-cover', {
    body: { action: 'search', query, page },
  });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    throw new CoverSearchError(status === 429 ? 'rate_limited' : 'failed');
  }
  return (data?.photos ?? []).map((p) => parseCover(p as Json)).filter((p): p is UnsplashCover => p !== null);
}

/**
 * Unsplash asks for this whenever a photo is used, i.e. set as a cover.
 * Fire and forget: a failed report must not block saving the trip.
 */
export function reportCoverUsed(cover: TripCover | null) {
  if (cover?.source !== 'unsplash') return;
  supabase.functions
    .invoke('unsplash-cover', { body: { action: 'download', photoId: cover.id } })
    .catch(() => undefined);
}

/** Colours for pattern covers; without a choice a trip always gets the same one. */
export const PATTERN_COLORS = ['#EE6A2C', '#0E9AA0', '#2E9E5B', '#D0477E', '#8A6440', '#E0A21B'] as const;
const PATTERN_ICONS = ['airplane', 'earth', 'compass', 'map', 'boat', 'camera'] as const;

export type PatternCover = { color: string; icon: (typeof PATTERN_ICONS)[number] };

/** The pattern for a trip: its icon comes from the seed, its colour from the cover or the seed. */
export function patternCover(seed: string, cover?: CoverValue | null): PatternCover {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  const n = Math.abs(hash);
  const color = cover?.source === 'pattern' ? cover.color : PATTERN_COLORS[n % PATTERN_COLORS.length];
  return { color, icon: PATTERN_ICONS[n % PATTERN_ICONS.length] };
}
