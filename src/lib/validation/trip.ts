/**
 * Trip form schema (#34). Shared by the create and edit screens.
 * Error messages are translation keys; the form translates them with t().
 */
import { z } from 'zod';
import { coverToJson, parseCover, type CoverValue, type TripCover } from '@/lib/tripCover';
import { createSearchSessionToken } from '@/lib/mapboxSearch';
import type { Database } from '@/types/database.types';

/** Where the trip goes, picked from Mapbox search (#70). */
export type Destination = {
  name: string;
  countryCode: string | null;
  latitude: number;
  longitude: number;
};

export const tripFormSchema = z
  .object({
    title: z.string().trim().min(2, 'trip.titleTooShort').max(100, 'trip.titleTooShort'),
    description: z.string().trim(),
    // `YYYY-MM-DD` from DatePickerField, '' when not picked yet
    startDate: z.string().min(1, 'trip.invalidDate'),
    endDate: z.string().min(1, 'trip.invalidDate'),
    isPublic: z.boolean(),
    // Picked from search results, so they are already valid (#70).
    destination: z.custom<Destination | null>(),
    cover: z.custom<CoverValue | null>(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'trip.endDateBeforeStart',
  });

/** Raw form state (what the inputs hold). */
export type TripFormValues = z.input<typeof tripFormSchema>;
/** Validated, trimmed values. */
export type TripFormOutput = z.output<typeof tripFormSchema>;

export const emptyTripForm: TripFormValues = {
  title: '',
  description: '',
  startDate: '',
  endDate: '',
  isPublic: false,
  destination: null,
  cover: null,
};

/** Validated form values → `trips` columns. `cover` is the form's cover once uploaded (resolveCover). */
export function toTripColumns(values: TripFormOutput, cover: TripCover | null) {
  return {
    title: values.title,
    description: values.description || null,
    start_date: values.startDate,
    end_date: values.endDate,
    is_public: values.isPublic,
    destination_name: values.destination?.name ?? null,
    destination_country: values.destination?.countryCode ?? null,
    destination_lat: values.destination?.latitude ?? null,
    destination_lng: values.destination?.longitude ?? null,
    cover: coverToJson(cover),
  };
}

type TripRow = Database['public']['Tables']['trips']['Row'];

/** A saved trip → form values for the edit screen. */
export function tripToFormValues(trip: TripRow): TripFormValues {
  return {
    title: trip.title,
    description: trip.description ?? '',
    startDate: trip.start_date,
    endDate: trip.end_date,
    isPublic: trip.is_public ?? false,
    destination:
      trip.destination_name && trip.destination_lat != null && trip.destination_lng != null
        ? {
            name: trip.destination_name,
            countryCode: trip.destination_country,
            latitude: trip.destination_lat,
            longitude: trip.destination_lng,
          }
        : null,
    cover: parseCover(trip.cover),
  };
}

/**
 * Id for a trip that is about to be created. Chosen in the app so the
 * pattern cover shown in the form is the one the saved trip gets.
 */
export function newTripId(): string {
  const c = globalThis.crypto as { randomUUID?: () => string } | undefined;
  return c?.randomUUID ? c.randomUUID() : createSearchSessionToken();
}
