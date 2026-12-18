/**
 * Adding the trip and its reservations to the phone's calendar (#80).
 *
 * - The trip is an all-day event over its dates. Transport, food and event
 *   reservations are timed events (all-day when they have no time). A stay is
 *   two events: check-in and check-out.
 * - Times are the device's local time, the same as everywhere in the app
 *   (see lib/date.ts), so the calendar shows the hours the app shows.
 * - Which calendar event belongs to which plan is kept on this phone. Adding
 *   again updates those events instead of making copies.
 * - Members-only fields (PNR, booking numbers) never go to the calendar.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parse } from 'date-fns/parse';
import * as Calendar from 'expo-calendar';
import { categoryForType } from '@/constants/categories';
import type { Trip, TripDay, TripItem } from '@/lib/queries/trips';
import { addDays, checkOutDate, isReservation, isStay, readStay } from '@/lib/reservations';
import { readRoute, routeLabel } from '@/lib/transportRoute';
import { readFields, readPlace } from '@/lib/validation/tripItem';
import type { TranslationKey } from '@/localization';

type Translate = (key: TranslationKey) => string;

export type CalendarEventSpec = {
  /** Stable id of what the event stands for, e.g. `item:<id>` or `stay-in:<id>`. */
  key: string;
  title: string;
  /** ISO time; for all-day events UTC midnight, as Android expects. */
  startDate: string;
  endDate: string;
  allDay: boolean;
  location: string | null;
  notes: string;
  /** Reminder this many minutes before; none for all-day events. */
  alarmMinutes: number | null;
};

const HOUR = 60 * 60_000;
/** Detail fields worth having in the calendar note (all public). */
const NOTE_FIELDS = ['company', 'number', 'seat', 'gate', 'passengers', 'venue', 'room', 'cuisine', 'partySize'];

/** All-day event over `start`..`end` (inclusive `YYYY-MM-DD` dates). */
function allDayRange(start: string, end: string) {
  return { startDate: `${start}T00:00:00.000Z`, endDate: `${addDays(end, 1)}T00:00:00.000Z`, allDay: true };
}

function timedRange(start: Date, end: Date) {
  return { startDate: start.toISOString(), endDate: end.toISOString(), allDay: false };
}

function localTime(date: string, time: string): Date {
  return parse(`${date} ${time}`, 'yyyy-MM-dd HH:mm', new Date());
}

function noteFor(item: TripItem, t: Translate): string {
  const fields = readFields(item.details);
  const lines = NOTE_FIELDS.flatMap((key) => {
    const value = fields[key as keyof typeof fields];
    return typeof value === 'string' && value.trim()
      ? [`${t(`item.fields.${key}` as TranslationKey)}: ${value.trim()}`]
      : [];
  });
  if (item.notes?.trim()) lines.push(item.notes.trim());
  lines.push(t('calendar.addedBy'));
  return lines.join('\n');
}

function locationFor(item: TripItem): string | null {
  if (categoryForType(item.type).key === 'transport') {
    const from = readRoute(item.details).from;
    if (from) return from.address ? `${from.name}, ${from.address}` : from.name;
  }
  const place = readPlace(item.details);
  if (!place) return null;
  return place.address ? `${place.name}, ${place.address}` : place.name;
}

/** The trip itself, all day over its dates. */
export function tripEvent(
  trip: Pick<Trip, 'id' | 'title' | 'start_date' | 'end_date' | 'destination_name'>,
  t: Translate
) {
  return {
    key: `trip:${trip.id}`,
    title: trip.title,
    ...allDayRange(trip.start_date, trip.end_date),
    location: trip.destination_name,
    notes: t('calendar.addedBy'),
    alarmMinutes: null,
  } satisfies CalendarEventSpec;
}

/** One reservation's events: one, or two for a stay. */
export function reservationEvents(item: TripItem, day: TripDay, t: Translate): CalendarEventSpec[] {
  const location = locationFor(item);
  const notes = noteFor(item, t);

  if (isStay(item)) {
    const stay = readStay(item.details);
    const out = checkOutDate(item, day.day_date);
    const at = (date: string, time: string | null) =>
      time
        ? timedRange(localTime(date, time), new Date(localTime(date, time).getTime() + HOUR))
        : allDayRange(date, date);
    return [
      {
        key: `stay-in:${item.id}`,
        title: `${t('calendar.checkIn')}: ${item.title}`,
        ...at(day.day_date, stay.checkInTime),
        location,
        notes,
        alarmMinutes: stay.checkInTime ? 60 : null,
      },
      {
        key: `stay-out:${item.id}`,
        title: `${t('calendar.checkOut')}: ${item.title}`,
        ...at(out, stay.checkOutTime),
        location,
        notes,
        alarmMinutes: stay.checkOutTime ? 60 : null,
      },
    ];
  }

  const route = routeLabel(item);
  const title = route ? `${item.title} (${route})` : item.title;
  const transport = categoryForType(item.type).key === 'transport';
  if (!item.start_at) {
    return [
      {
        key: `item:${item.id}`,
        title,
        ...allDayRange(day.day_date, day.day_date),
        location,
        notes,
        alarmMinutes: null,
      },
    ];
  }
  const start = new Date(item.start_at);
  const end =
    item.end_at && new Date(item.end_at) > start
      ? new Date(item.end_at)
      : new Date(start.getTime() + (item.duration_minutes ? item.duration_minutes * 60_000 : HOUR));
  return [
    {
      key: `item:${item.id}`,
      title,
      ...timedRange(start, end),
      location,
      notes,
      // Time to get to the airport or station.
      alarmMinutes: transport ? 180 : 60,
    },
  ];
}

/** Every reservation of the trip (in date order), optionally with the trip itself. */
export function tripCalendarEvents(
  trip: Pick<Trip, 'id' | 'title' | 'start_date' | 'end_date' | 'destination_name'>,
  days: TripDay[],
  items: TripItem[],
  t: Translate,
  options: { includeTrip: boolean; itemIds?: string[] }
): CalendarEventSpec[] {
  const dayById = new Map(days.map((d) => [d.id, d]));
  const wanted = options.itemIds ? new Set(options.itemIds) : null;
  const events = items.flatMap((item) => {
    const day = item.trip_day_id ? dayById.get(item.trip_day_id) : undefined;
    if (!day || !isReservation(item) || (wanted && !wanted.has(item.id))) return [];
    return reservationEvents(item, day, t);
  });
  events.sort((a, b) => a.startDate.localeCompare(b.startDate));
  return options.includeTrip ? [tripEvent(trip, t), ...events] : events;
}

// ---------------------------------------------------------------------------
// The phone's calendars

export type WritableCalendar = {
  id: string;
  title: string;
  account: string | null;
  color: string | null;
  /** Kept only on this phone (e.g. Samsung's "My calendar"); not synced to an account. */
  local: boolean;
};

export type CalendarAccess = 'granted' | 'ask' | 'blocked';

function accessOf(response: Calendar.PermissionResponse): CalendarAccess {
  if (response.granted) return 'granted';
  return response.canAskAgain ? 'ask' : 'blocked';
}

export async function getCalendarAccess(): Promise<CalendarAccess> {
  return accessOf(await Calendar.getCalendarPermissions());
}

export async function requestCalendarAccess(): Promise<CalendarAccess> {
  return accessOf(await Calendar.requestCalendarPermissions());
}

/** Calendars we can add to: synced primary ones first, phone-only ones last. */
export async function writableCalendars(): Promise<WritableCalendar[]> {
  const calendars = await Calendar.getCalendars();
  return calendars
    .filter((c) => c.allowsModifications && c.isVisible !== false)
    .map((c) => ({
      id: c.id,
      title: c.title,
      account: c.ownerAccount ?? c.source?.name ?? null,
      color: c.color ?? null,
      local: !!c.source?.isLocalAccount || String(c.source?.type ?? '').toUpperCase() === 'LOCAL',
      primary: !!c.isPrimary,
    }))
    .sort(
      (a, b) =>
        Number(a.local) - Number(b.local) || Number(b.primary) - Number(a.primary) || a.title.localeCompare(b.title)
    )
    .map(({ primary: _primary, ...c }) => c);
}

const CALENDAR_KEY = 'calendar_export_calendar';
const EVENTS_KEY = 'calendar_export_events';

type EventLinks = Record<string, { eventId: string; calendarId: string }>;

export async function getSavedCalendarId(): Promise<string | null> {
  return AsyncStorage.getItem(CALENDAR_KEY);
}

async function readLinks(): Promise<EventLinks> {
  try {
    const raw = await AsyncStorage.getItem(EVENTS_KEY);
    return raw ? (JSON.parse(raw) as EventLinks) : {};
  } catch {
    return {};
  }
}

/** The device's time zone, for timed events (Android needs one on every event). */
function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

function detailsOf(spec: CalendarEventSpec) {
  return {
    title: spec.title,
    startDate: spec.startDate,
    endDate: spec.endDate,
    allDay: spec.allDay,
    timeZone: spec.allDay ? 'UTC' : deviceTimeZone(),
    location: spec.location,
    notes: spec.notes,
    alarms: spec.alarmMinutes === null ? [] : [{ relativeOffset: -spec.alarmMinutes }],
  };
}

export type ExportResult = { added: number; updated: number; failed: number };

/**
 * Adds the events to the calendar. Ones added before from this phone are
 * updated in place (or moved if another calendar is picked now).
 */
export async function addToCalendar(specs: CalendarEventSpec[], calendarId: string): Promise<ExportResult> {
  await AsyncStorage.setItem(CALENDAR_KEY, calendarId);
  const links = await readLinks();
  const calendar = await Calendar.ExpoCalendar.get(calendarId);
  const result: ExportResult = { added: 0, updated: 0, failed: 0 };

  for (const spec of specs) {
    const details = detailsOf(spec);
    const link = links[spec.key];
    if (link) {
      try {
        const existing = await Calendar.ExpoCalendarEvent.get(link.eventId);
        if (link.calendarId === calendarId) {
          await existing.update(details);
          result.updated += 1;
          continue;
        }
        await existing.delete();
      } catch {
        // Deleted in the calendar app; add it again below.
      }
    }
    try {
      const event = await calendar.createEvent(details);
      links[spec.key] = { eventId: event.id, calendarId };
      result.added += 1;
    } catch (err) {
      console.error('CALENDAR_ADD_ERROR', err);
      result.failed += 1;
    }
  }

  await AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(links));
  return result;
}
