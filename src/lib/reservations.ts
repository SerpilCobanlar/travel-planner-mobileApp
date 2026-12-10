/**
 * Reservations (#76).
 *
 * A reservation is a transport, stay, food or event plan marked with
 * `details.reservation`, added and edited on the reservation screens.
 * - Transport, food and events stay normal plans in their day (a flight is a
 *   fixed-time plan in the day's flow) and are also listed in the Reservations tab.
 * - Stays aren't part of the day's flow. A stay belongs to its check-in day and
 *   keeps its dates and times in `details.stay`; days show "check-in",
 *   "tonight" and "check-out" lines worked out from it.
 */
import { categoryForType, RESERVATION_CATEGORIES, type CategoryKey } from '@/constants/categories';
import type { TripDay, TripItem } from '@/lib/queries/trips';

export type ReservationCategory = Extract<CategoryKey, 'transport' | 'stay' | 'food' | 'event'>;

export const RESERVATION_ORDER: ReservationCategory[] = ['transport', 'stay', 'food', 'event'];

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function isReservation(item: Pick<TripItem, 'type' | 'details'>): boolean {
  return asObject(item.details).reservation === true && RESERVATION_CATEGORIES.has(categoryForType(item.type).key);
}

export function isStay(item: Pick<TripItem, 'type'>): boolean {
  return categoryForType(item.type).key === 'stay';
}

/** `details.stay`: check-out date and the check-in/check-out times. */
export type StayInfo = { checkOutDate: string | null; checkInTime: string | null; checkOutTime: string | null };

export function readStay(details: unknown): StayInfo {
  const stay = asObject(asObject(details).stay);
  const date = (v: unknown) => (typeof v === 'string' && DATE_REGEX.test(v) ? v : null);
  const time = (v: unknown) => (typeof v === 'string' && TIME_REGEX.test(v) ? v : null);
  return {
    checkOutDate: date(stay.checkOutDate),
    checkInTime: time(stay.checkInTime),
    checkOutTime: time(stay.checkOutTime),
  };
}

/** Whole days between two `YYYY-MM-DD` dates (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** `YYYY-MM-DD` plus n days. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Check-out date of a stay; without a valid one the stay is one night. */
export function checkOutDate(item: Pick<TripItem, 'details'>, checkInDate: string): string {
  const out = readStay(item.details).checkOutDate;
  return out && out > checkInDate ? out : addDays(checkInDate, 1);
}

export function nightCount(item: Pick<TripItem, 'details'>, checkInDate: string): number {
  return daysBetween(checkInDate, checkOutDate(item, checkInDate));
}

/**
 * Other stays that share at least one night with checkIn → checkOut. Back-to-back
 * stays (one's check-out day is the other's check-in day) don't overlap.
 */
export function overlappingStays(
  items: TripItem[],
  days: TripDay[],
  checkIn: string,
  checkOut: string,
  excludeId?: string
): TripItem[] {
  const dayById = new Map(days.map((d) => [d.id, d]));
  return items.filter((item) => {
    if (item.id === excludeId || !isStay(item)) return false;
    const day = item.trip_day_id ? dayById.get(item.trip_day_id) : undefined;
    if (!day) return false;
    return day.day_date < checkOut && checkIn < checkOutDate(item, day.day_date);
  });
}

export type ReservationEntry = { item: TripItem; day: TripDay };

/** The trip's reservations by category, each in date and time order. */
export function groupReservations(items: TripItem[], days: TripDay[]) {
  const dayById = new Map(days.map((d) => [d.id, d]));
  const groups: Record<ReservationCategory, ReservationEntry[]> = { transport: [], stay: [], food: [], event: [] };

  for (const item of items) {
    const day = item.trip_day_id ? dayById.get(item.trip_day_id) : undefined;
    if (!day || !isReservation(item)) continue;
    groups[categoryForType(item.type).key as ReservationCategory].push({ item, day });
  }

  const timeOf = (e: ReservationEntry) =>
    isStay(e.item) ? (readStay(e.item.details).checkInTime ?? '') : (e.item.start_at ?? '');
  for (const key of RESERVATION_ORDER) {
    groups[key].sort(
      (a, b) =>
        a.day.day_date.localeCompare(b.day.day_date) ||
        timeOf(a).localeCompare(timeOf(b)) ||
        a.item.sort_order - b.item.sort_order
    );
  }
  return groups;
}

/** What a day shows about stays: arriving, sleeping there, leaving. */
export type DayStays = {
  checkIns: TripItem[];
  tonight: TripItem | null;
  checkOuts: TripItem[];
};

/**
 * Stays per day id. Any stay plan counts, reservation or not. When stays
 * overlap, the later check-in is where we sleep.
 */
export function staysByDay(items: TripItem[], days: TripDay[]): Map<string, DayStays> {
  const dayById = new Map(days.map((d) => [d.id, d]));
  const stays = items
    .flatMap((item) => {
      const day = item.trip_day_id ? dayById.get(item.trip_day_id) : undefined;
      return day && isStay(item) ? [{ item, checkIn: day.day_date, checkOut: checkOutDate(item, day.day_date) }] : [];
    })
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));

  const result = new Map<string, DayStays>();
  for (const day of days) {
    const entry: DayStays = { checkIns: [], tonight: null, checkOuts: [] };
    for (const { item, checkIn, checkOut } of stays) {
      if (day.day_date === checkIn) entry.checkIns.push(item);
      if (day.day_date === checkOut) entry.checkOuts.push(item);
      if (day.day_date >= checkIn && day.day_date < checkOut) entry.tonight = item;
    }
    if (entry.checkIns.length || entry.tonight || entry.checkOuts.length) result.set(day.id, entry);
  }
  return result;
}
