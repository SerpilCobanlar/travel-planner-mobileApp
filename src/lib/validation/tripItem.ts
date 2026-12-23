/**
 * Trip item (plan) form schema (#34, #71). Shared by the add and edit screens.
 * Error messages are translation keys; the form translates them with t().
 *
 * A plan either has a fixed time (start, optional end) or a duration. The
 * subtype's category decides which extra fields it has (details.fields).
 */
import { z } from 'zod';
import { combineDayAndTime, formatTime } from '@/lib/date';
import {
  CATEGORIES,
  categoryForType,
  CUSTOM_TYPE_MAX_LENGTH,
  ITEM_TYPES,
  isItemType,
  isOtherSubtype,
  readCustomType,
  RESERVATION_CATEGORIES,
  SECRET_FIELDS,
  type FieldKey,
  type ItemType,
} from '@/constants/categories';
import { readRoute, readTravel, roadProfileFor, hasStopLocation, type RouteTravel, type Stop } from '@/lib/transportRoute';
import type { Json } from '@/types/database.types';

export { ITEM_TYPES, type ItemType };

export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const FIELD_MAX_LENGTH = 80;

export const MAX_DURATION_MINUTES = 1440;

/** '' → null; accepts "12,50" or "12.50". NaN for anything else. */
export function parseCost(cost: string): number | null {
  const trimmed = cost.trim();
  if (!trimmed) return null;
  return /^\d+([.,]\d{1,2})?$/.test(trimmed) ? Number(trimmed.replace(',', '.')) : NaN;
}

/** Breaks added in one tap (#118). */
export const BREAK_STEPS = [15, 30, 60] as const;

const stopSchema: z.ZodType<Stop, Stop> = z.object({
  name: z.string(),
  code: z.string().nullable(),
  address: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
});

const travelSchema: z.ZodType<RouteTravel, RouteTravel> = z.object({
  profile: z.enum(['walking', 'driving', 'cycling']),
  minutes: z.number(),
  meters: z.number(),
  breakMinutes: z.number(),
});

export type ItemFieldValues = Partial<Record<FieldKey, string | boolean>>;

export const tripItemFormSchema = z
  .object({
    type: z.enum(ITEM_TYPES),
    // #117: the name typed for an "other" subtype; kept only for those.
    customType: z.string().trim().max(CUSTOM_TYPE_MAX_LENGTH, 'item.fieldTooLong'),
    title: z.string().trim().min(2, 'item.titleTooShort').max(120, 'item.titleTooShort'),
    notes: z.string().trim(),
    cost: z.string().refine((v) => !Number.isNaN(parseCost(v)), 'item.negativeCost'),
    currency: z.string().nullable(),
    fixedTime: z.boolean(),
    startTime: z.string().regex(TIME_REGEX, 'item.invalidTime').nullable(),
    endTime: z.string().regex(TIME_REGEX, 'item.invalidTime').nullable(),
    durationMinutes: z
      .number()
      .int('item.invalidDuration')
      .min(1, 'item.invalidDuration')
      .max(MAX_DURATION_MINUTES, 'item.invalidDuration')
      .nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    // Set when the location came from a place search (#14); stored in details.place
    placeName: z.string().nullable(),
    placeAddress: z.string().nullable(),
    // Transport: where it leaves from and arrives at (#104, #118).
    from: stopSchema.nullable(),
    to: stopSchema.nullable(),
    // A road trip's time from the map (#118); its duration then isn't typed.
    travel: travelSchema.nullable(),
    // Fields the user never touched are undefined.
    fields: z.record(z.string(), z.union([z.string(), z.boolean()]).optional()),
    // #76: also listed in the Reservations tab; only for transport, stay and event.
    reservation: z.boolean(),
    // Only for ideas (#73): only the author can see the idea.
    isPrivate: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const cost = parseCost(v.cost);
    if (cost !== null && cost > 0 && !v.currency) {
      ctx.addIssue({ code: 'custom', path: ['currency'], message: 'item.currencyRequired' });
    }
    if (v.fixedTime) {
      if (!v.startTime) {
        ctx.addIssue({ code: 'custom', path: ['startTime'], message: 'item.startTimeRequired' });
      }
      // `HH:mm` strings compare correctly as text. With a time from the map
      // the end is computed, so an old one doesn't matter.
      if (!v.travel && v.startTime && v.endTime && v.endTime < v.startTime) {
        ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'item.endTimeBeforeStart' });
      }
    }
    for (const field of categoryForType(v.type).fields) {
      const value = v.fields[field.key];
      if (typeof value !== 'string' || !value.trim()) continue;
      if (field.kind === 'time' && !TIME_REGEX.test(value)) {
        ctx.addIssue({ code: 'custom', path: ['fields', field.key], message: 'item.invalidTime' });
      }
      if (field.kind === 'text' && value.trim().length > FIELD_MAX_LENGTH) {
        ctx.addIssue({ code: 'custom', path: ['fields', field.key], message: 'item.fieldTooLong' });
      }
    }
  });

export type TripItemFormValues = z.input<typeof tripItemFormSchema>;
export type TripItemFormOutput = z.output<typeof tripItemFormSchema>;

export const emptyTripItemForm: TripItemFormValues = {
  type: 'place',
  customType: '',
  title: '',
  notes: '',
  cost: '',
  currency: null,
  fixedTime: false,
  startTime: null,
  endTime: null,
  durationMinutes: null,
  latitude: null,
  longitude: null,
  placeName: null,
  placeAddress: null,
  from: null,
  to: null,
  travel: null,
  fields: {},
  reservation: false,
  isPrivate: false,
};

interface TripItemRowLike {
  type: string;
  title: string;
  notes: string | null;
  cost: number | null;
  currency: string | null;
  start_at: string | null;
  end_at: string | null;
  duration_minutes: number | null;
  latitude: number | null;
  longitude: number | null;
  details: unknown;
  is_private: boolean;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** `trip_items.details.place` written by the place search. */
export function readPlace(details: unknown): { name: string; address: string | null } | null {
  const place = asObject(asObject(details).place);
  if (typeof place.name !== 'string') return null;
  return { name: place.name, address: typeof place.address === 'string' ? place.address : null };
}

/** `trip_items.details.fields`: the subtype specific fields. */
export function readFields(details: unknown): ItemFieldValues {
  const fields = asObject(asObject(details).fields);
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => typeof value === 'string' || typeof value === 'boolean')
  ) as ItemFieldValues;
}

/**
 * A transport plan's stops for the form. Plans from before #118 have one
 * location, their departure: it becomes the "from" stop, so nothing is lost.
 */
function formStops(row: TripItemRowLike): { from: Stop | null; to: Stop | null } {
  if (categoryForType(row.type).key !== 'transport') return { from: null, to: null };
  const { from, to } = readRoute(row.details);
  if (hasStopLocation(from) || row.latitude === null || row.longitude === null) return { from, to };
  const place = readPlace(row.details);
  return {
    from: {
      name: from?.name ?? place?.name ?? `${row.latitude.toFixed(4)}, ${row.longitude.toFixed(4)}`,
      code: from?.code ?? null,
      address: from?.address ?? place?.address ?? null,
      latitude: row.latitude,
      longitude: row.longitude,
    },
    to,
  };
}

/**
 * Database row → form values (for the edit screen). `secretFields` are the
 * plan's fields from trip_item_secrets (#76).
 */
export function tripItemRowToForm(row: TripItemRowLike, secretFields: ItemFieldValues = {}): TripItemFormValues {
  return {
    type: isItemType(row.type) ? row.type : 'place',
    customType: readCustomType(row.type, row.details) ?? '',
    title: row.title,
    notes: row.notes ?? '',
    cost: row.cost !== null ? String(row.cost) : '',
    currency: row.currency,
    // Plans saved before #71 with a time keep it as a fixed time.
    fixedTime: row.start_at !== null,
    startTime: formatTime(row.start_at) || null,
    endTime: formatTime(row.end_at) || null,
    durationMinutes: row.duration_minutes,
    latitude: row.latitude,
    longitude: row.longitude,
    placeName: readPlace(row.details)?.name ?? null,
    placeAddress: readPlace(row.details)?.address ?? null,
    ...formStops(row),
    travel: readTravel(row),
    fields: { ...readFields(row.details), ...secretFields },
    reservation: asObject(row.details).reservation === true,
    isPrivate: row.is_private,
  };
}

/** Only the current category's fields, without empty ones. */
export function cleanFields(type: ItemType, fields: Record<string, string | boolean | undefined>): ItemFieldValues {
  const result: ItemFieldValues = {};
  for (const { key, kind } of CATEGORIES[categoryForType(type).key].fields) {
    const value = fields[key];
    if (kind === 'boolean' ? value === true : typeof value === 'string' && value.trim()) {
      result[key] = typeof value === 'string' ? value.trim() : value;
    }
  }
  return result;
}

/**
 * Validated form values + the day's date → `trip_items` columns.
 * `previousDetails` (on edit) keeps details keys this form doesn't manage.
 */
export function toTripItemColumns(values: TripItemFormOutput, dayDate: string | null, previousDetails: unknown = {}) {
  // An idea (#73) has no day, so no fixed time; only ideas can be private.
  const isIdea = dayDate === null;
  const cost = parseCost(values.cost);
  const fixed = !isIdea && values.fixedTime && values.startTime !== null;
  const isTransport = categoryForType(values.type).key === 'transport';
  const { from, to } = values;
  // A road trip takes what the map says plus its breaks (#118).
  const travel =
    isTransport && roadProfileFor(values.type) && hasStopLocation(from) && hasStopLocation(to) ? values.travel : null;
  const travelMinutes = travel ? travelTotal(travel) : null;
  // Secret fields are saved separately (toItemSecretFields).
  const fields = Object.fromEntries(
    Object.entries(
      cleanFields(values.type, {
        ...values.fields,
        // The stop names also stay as plain text, for older app versions.
        ...(isTransport ? { from: from?.name ?? '', to: to?.name ?? '' } : {}),
      })
    ).filter(([key]) => !SECRET_FIELDS.has(key as FieldKey))
  );

  const {
    place: _place,
    route: _route,
    fields: _fields,
    reservation: _reservation,
    customType: _customType,
    ...otherDetails
  } = asObject(previousDetails);
  const details: Record<string, unknown> = { ...otherDetails };
  if (isOtherSubtype(values.type) && values.customType) details.customType = values.customType;
  if (isTransport && (from || to)) details.route = { from, to, ...(travel ? { travel } : {}) };
  if (!isTransport && values.placeName) details.place = { name: values.placeName, address: values.placeAddress };
  if (Object.keys(fields).length > 0) details.fields = fields;
  // Ideas aren't in the Reservations tab; one becomes a reservation once it's in a day.
  if (!isIdea && values.reservation && RESERVATION_CATEGORIES.has(categoryForType(values.type).key)) details.reservation = true;

  const startAt = fixed ? combineDayAndTime(dayDate!, values.startTime!) : null;
  let endAt = fixed && values.endTime ? combineDayAndTime(dayDate!, values.endTime) : null;
  // A fixed departure plus the map's time is the arrival, also past midnight.
  if (startAt && travelMinutes !== null) endAt = new Date(Date.parse(startAt) + travelMinutes * 60_000).toISOString();

  return {
    type: values.type,
    title: values.title,
    notes: values.notes || null,
    cost,
    // A currency only makes sense with a positive amount
    currency: cost !== null && cost > 0 ? values.currency : null,
    start_at: startAt,
    end_at: endAt,
    duration_minutes: fixed ? null : (travelMinutes ?? values.durationMinutes),
    // A transport plan sits at its departure on the map.
    latitude: isTransport ? (from?.latitude ?? null) : values.latitude,
    longitude: isTransport ? (from?.longitude ?? null) : values.longitude,
    details: details as Json,
    is_private: isIdea && values.isPrivate,
  };
}

/** Map time plus breaks, at least a minute (the duration can't be 0). */
export function travelTotal(travel: RouteTravel): number {
  return Math.min(MAX_DURATION_MINUTES, Math.max(1, travel.minutes + travel.breakMinutes));
}

/** "950 m", "112 km" or "3.4 km" (with the language's decimal mark). */
export function formatDistance(meters: number, language: string): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  if (km >= 100) return `${Math.round(km)} km`;
  const text = km.toFixed(1).replace(/\.0$/, '');
  return `${language === 'tr' ? text.replace('.', ',') : text} km`;
}

/** "45 dk", "1 sa", "1 sa 30 dk" (translation keys item.durationM/H/HM with {h} and {m}). */
export function formatDuration(
  minutes: number,
  t: (key: 'item.durationM' | 'item.durationH' | 'item.durationHM') => string
): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const key = h === 0 ? 'item.durationM' : m === 0 ? 'item.durationH' : 'item.durationHM';
  return t(key).replace('{h}', String(h)).replace('{m}', String(m));
}

/** The fields that go to trip_item_secrets (#76), without empty ones. */
export function toItemSecretFields(values: TripItemFormOutput): ItemFieldValues {
  return Object.fromEntries(
    Object.entries(cleanFields(values.type, values.fields)).filter(([key]) => SECRET_FIELDS.has(key as FieldKey))
  ) as ItemFieldValues;
}
