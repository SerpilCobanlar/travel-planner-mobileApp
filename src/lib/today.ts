/**
 * The Today view during a trip (#77): which day it is, what's on now and
 * what's next, and where to go.
 */
import { categoryForType } from '@/constants/categories';
import { toDayString } from '@/lib/date';
import type { MapPlace } from '@/lib/googleMaps';
import type { TripDay, TripItem } from '@/lib/queries/trips';
import type { ScheduledTime } from '@/lib/schedule';
import { hasStopLocation, readRoute } from '@/lib/transportRoute';
import { readPlace } from '@/lib/validation/tripItem';

export function findToday(days: TripDay[], now: Date = new Date()): TripDay | null {
  const today = toDayString(now);
  return days.find((d) => d.day_date === today) ?? null;
}

/**
 * On a planned day: the plan going on now and the next one to start, from
 * the day's time flow. A plan without an end counts as going on until the
 * next one starts.
 */
export function nowAndNext(
  items: TripItem[],
  schedule: Map<string, ScheduledTime>,
  now: Date = new Date()
): { current: TripItem | null; next: TripItem | null } {
  const timed = items
    .map((item) => ({ item, time: schedule.get(item.id) }))
    .filter((e): e is { item: TripItem; time: ScheduledTime & { start: Date } } => !!e.time?.start);
  const t = now.getTime();
  let current: TripItem | null = null;
  let next: TripItem | null = null;
  for (let i = 0; i < timed.length; i++) {
    const start = timed[i].time.start.getTime();
    const end = timed[i].time.end?.getTime() ?? timed[i + 1]?.time.start.getTime() ?? start;
    if (start <= t && t < end) current = timed[i].item;
    if (!next && start > t) next = timed[i].item;
  }
  return { current, next };
}

/** Where to go for a plan: a transport's departure, otherwise its place. */
export function planDestination(item: TripItem): MapPlace | null {
  if (categoryForType(item.type).key === 'transport') {
    const { from } = readRoute(item.details);
    if (hasStopLocation(from)) {
      return { latitude: from.latitude, longitude: from.longitude, name: from.name, address: from.address };
    }
  }
  if (item.latitude === null || item.longitude === null) return null;
  const place = readPlace(item.details);
  return { latitude: item.latitude, longitude: item.longitude, name: place?.name, address: place?.address };
}

/** Straight-line distance in meters. */
export function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(h));
}

/** "350 m", "1.2 km", "14 km" (decimal comma in Turkish). */
export function formatDistance(meters: number, language: string): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  const text = km < 10 ? km.toFixed(1) : String(Math.round(km));
  return `${language === 'tr' ? text.replace('.', ',') : text} km`;
}
