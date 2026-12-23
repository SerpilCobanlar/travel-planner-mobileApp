/**
 * Reservation form (#76): values, checks and the trip_items row it saves.
 *
 * A reservation is saved as a plan of the day it happens on (a stay: its
 * check-in day) with `details.reservation = true`. Transport, food and
 * events get a fixed time; a stay keeps its dates and times in
 * `details.stay` and stays out of the day's time flow.
 */
import {
  categoryForType,
  CUSTOM_TYPE_MAX_LENGTH,
  isItemType,
  isOtherSubtype,
  readCustomType,
  SECRET_FIELDS,
  type CategoryKey,
  type FieldKey,
  type ItemType,
} from '@/constants/categories';
import { combineDayAndTime, formatTime } from '@/lib/date';
import type { TripDay, TripItem } from '@/lib/queries/trips';
import { addDays, readStay } from '@/lib/reservations';
import { readRoute, readTravel, sameEnds, type Stop } from '@/lib/transportRoute';
import {
  cleanFields,
  parseCost,
  readFields,
  readPlace,
  TIME_REGEX,
  travelTotal,
  type ItemFieldValues,
} from '@/lib/validation/tripItem';
import type { TranslationKey } from '@/localization';
import type { Json } from '@/types/database.types';

export type ReservationFormValues = {
  type: ItemType | null;
  /** #117: the name typed for an "other" subtype; kept only for those. */
  customType: string;
  title: string;
  /** The day it happens; a stay's check-in date. */
  date: string | null;
  /** A stay's check-out date. */
  endDate: string | null;
  /** Departure, start, or a stay's check-in time. */
  startTime: string | null;
  /** Arrival, end, or a stay's check-out time. */
  endTime: string | null;
  latitude: number | null;
  longitude: number | null;
  placeName: string | null;
  placeAddress: string | null;
  /** Transport: where it leaves from and arrives at (#104). */
  from: Stop | null;
  to: Stop | null;
  fields: ItemFieldValues;
  cost: string;
  currency: string | null;
  notes: string;
};

export type ReservationErrors = Partial<Record<'type' | 'title' | 'date' | 'startTime' | 'cost', TranslationKey>>;

export const emptyReservationForm: ReservationFormValues = {
  type: null,
  customType: '',
  title: '',
  date: null,
  endDate: null,
  startTime: null,
  endTime: null,
  latitude: null,
  longitude: null,
  placeName: null,
  placeAddress: null,
  from: null,
  to: null,
  fields: {},
  cost: '',
  currency: null,
  notes: '',
};

export function reservationCategory(values: Pick<ReservationFormValues, 'type'>): CategoryKey | null {
  return values.type ? categoryForType(values.type).key : null;
}

export function validateReservation(values: ReservationFormValues): ReservationErrors {
  const errors: ReservationErrors = {};
  const category = reservationCategory(values);
  if (!category) errors.type = 'reservations.typeRequired';
  if (values.title.trim().length < 2) errors.title = 'item.titleTooShort';
  if (category === 'stay') {
    if (!values.date || !values.endDate || values.endDate <= values.date)
      errors.date = 'reservations.stayDatesRequired';
  } else {
    if (!values.date) errors.date = 'reservations.dateRequired';
    if (!values.startTime || !TIME_REGEX.test(values.startTime)) errors.startTime = 'reservations.timeRequired';
  }
  const cost = parseCost(values.cost);
  if (Number.isNaN(cost)) errors.cost = 'item.negativeCost';
  else if (cost !== null && cost > 0 && !values.currency) errors.cost = 'item.currencyRequired';
  return errors;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** A saved reservation → form values. */
export function rowToReservationForm(
  item: TripItem,
  day: TripDay,
  secrets: ItemFieldValues = {}
): ReservationFormValues {
  const place = readPlace(item.details);
  const stay = readStay(item.details);
  const isStay = categoryForType(item.type).key === 'stay';
  const isTransport = categoryForType(item.type).key === 'transport';
  const route = isTransport ? readRoute(item.details) : { from: null, to: null };
  return {
    type: isItemType(item.type) ? item.type : null,
    customType: readCustomType(item.type, item.details) ?? '',
    title: item.title,
    date: day.day_date,
    endDate: isStay ? stay.checkOutDate : null,
    startTime: isStay ? stay.checkInTime : formatTime(item.start_at) || null,
    endTime: isStay ? stay.checkOutTime : formatTime(item.end_at) || null,
    latitude: item.latitude,
    longitude: item.longitude,
    placeName: place?.name ?? null,
    placeAddress: place?.address ?? null,
    from: route.from,
    to: route.to,
    fields: { ...readFields(item.details), ...secrets },
    cost: item.cost !== null ? String(item.cost) : '',
    currency: item.currency,
    notes: item.notes ?? '',
  };
}

/**
 * Valid form values → the plan's columns and the members-only fields.
 * `previousDetails` (on edit) keeps details keys this form doesn't manage.
 */
export function toReservationRow(values: ReservationFormValues, days: TripDay[], previousDetails: unknown = {}) {
  const type = values.type!;
  const date = values.date!;
  const day = days.find((d) => d.day_date === date);
  if (!day) throw new Error('ReservationDayNotFound');

  const isStay = categoryForType(type).key === 'stay';
  const isTransport = categoryForType(type).key === 'transport';
  // The stop names also go into the plain text fields the plan form shows.
  const all = cleanFields(type, {
    ...values.fields,
    ...(isTransport ? { from: values.from?.name ?? '', to: values.to?.name ?? '' } : {}),
  });
  const publicFields = Object.fromEntries(Object.entries(all).filter(([key]) => !SECRET_FIELDS.has(key as FieldKey)));
  const secretFields = Object.fromEntries(
    Object.entries(all).filter(([key]) => SECRET_FIELDS.has(key as FieldKey))
  ) as ItemFieldValues;

  const {
    place: _p,
    fields: _f,
    reservation: _r,
    stay: _s,
    route: _rt,
    customType: _ct,
    ...other
  } = asObject(previousDetails);
  const details: Record<string, unknown> = { ...other, reservation: true };
  const customType = values.customType.trim().slice(0, CUSTOM_TYPE_MAX_LENGTH);
  if (isOtherSubtype(type) && customType) details.customType = customType;
  if (values.placeName) details.place = { name: values.placeName, address: values.placeAddress };
  if (Object.keys(publicFields).length > 0) details.fields = publicFields;
  // The time the map gave in the plan form (#118) holds while the ends are the same.
  const travel = isTransport && sameEnds(readRoute(previousDetails), values) ? readTravel({ type, details: previousDetails }) : null;
  if (isTransport && (values.from || values.to)) {
    details.route = { from: values.from, to: values.to, ...(travel ? { travel } : {}) };
  }
  if (isStay) {
    details.stay = { checkOutDate: values.endDate, checkInTime: values.startTime, checkOutTime: values.endTime };
  }

  // An arrival before the departure time is the next day (overnight flight).
  let endAt: string | null = null;
  if (!isStay && values.endTime) {
    const endDay = values.startTime && values.endTime < values.startTime ? addDays(date, 1) : date;
    endAt = combineDayAndTime(endDay, values.endTime);
  }
  const startAt = isStay || !values.startTime ? null : combineDayAndTime(date, values.startTime);
  if (travel && startAt && !endAt) endAt = new Date(Date.parse(startAt) + travelTotal(travel) * 60_000).toISOString();

  const cost = parseCost(values.cost);
  return {
    dayId: day.id,
    columns: {
      type,
      title: values.title.trim(),
      notes: values.notes.trim() || null,
      cost,
      currency: cost !== null && cost > 0 ? values.currency : null,
      start_at: startAt,
      end_at: endAt,
      duration_minutes: travel && !startAt ? travelTotal(travel) : null,
      // A transport plan sits at its departure on the map.
      latitude: isTransport ? (values.from?.latitude ?? null) : values.latitude,
      longitude: isTransport ? (values.from?.longitude ?? null) : values.longitude,
      details: details as Json,
    },
    secretFields,
  };
}
