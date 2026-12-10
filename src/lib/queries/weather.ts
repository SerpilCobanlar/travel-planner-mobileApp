/**
 * The forecast for each trip day (#78).
 *
 * Where a day's weather is taken: its first plan with a location, else
 * tonight's stay, else the trip's destination (#70). Only days within the
 * forecast range ask; one request per rounded place, refreshed hourly.
 */
import { useQueries } from '@tanstack/react-query';
import { toDayString } from '@/lib/date';
import type { Trip, TripDay, TripItem } from '@/lib/queries/trips';
import { addDays, isStay, staysByDay } from '@/lib/reservations';
import { fetchForecast, FORECAST_DAYS, weatherPoint, type Coordinate, type DayWeather } from '@/lib/weather';

const HOUR = 60 * 60_000;

const located = (i: Pick<TripItem, 'latitude' | 'longitude'>): Coordinate | null =>
  i.latitude !== null && i.longitude !== null ? { latitude: i.latitude, longitude: i.longitude } : null;

export function useTripWeather(
  trip: Pick<Trip, 'destination_lat' | 'destination_lng'> | null | undefined,
  days: TripDay[],
  items: TripItem[]
): Map<string, DayWeather> {
  const today = toDayString(new Date());
  const last = addDays(today, FORECAST_DAYS - 1);
  const destination =
    trip?.destination_lat != null && trip.destination_lng != null
      ? { latitude: trip.destination_lat, longitude: trip.destination_lng }
      : null;
  const stays = staysByDay(items, days);

  // Day → rounded place, only for days the forecast reaches.
  const pointByDay = new Map<string, Coordinate>();
  for (const day of days) {
    if (day.day_date < today || day.day_date > last) continue;
    const firstPlan = items.find((i) => i.trip_day_id === day.id && !isStay(i) && located(i));
    const tonight = stays.get(day.id)?.tonight;
    const point = (firstPlan && located(firstPlan)) ?? (tonight && located(tonight)) ?? destination;
    if (point) pointByDay.set(day.id, weatherPoint(point));
  }

  const keyOf = (p: Coordinate) => `${p.latitude},${p.longitude}`;
  const points = [...new Map([...pointByDay.values()].map((p) => [keyOf(p), p])).values()];

  const results = useQueries({
    queries: points.map((point) => ({
      queryKey: ['weather', point.latitude, point.longitude],
      queryFn: () => fetchForecast(point),
      staleTime: HOUR,
      gcTime: 6 * HOUR,
      refetchInterval: HOUR,
    })),
  });

  const forecastByPoint = new Map(points.map((p, i) => [keyOf(p), results[i]?.data]));
  const weather = new Map<string, DayWeather>();
  for (const day of days) {
    const point = pointByDay.get(day.id);
    const forecast = point ? forecastByPoint.get(keyOf(point)) : undefined;
    const dayWeather = forecast?.[day.day_date];
    if (dayWeather) weather.set(day.id, dayWeather);
  }
  return weather;
}
