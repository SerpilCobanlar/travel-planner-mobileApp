/**
 * Weather for any place (#120): the weather screen opened from the home
 * screen's quick actions. Uses the same free Open-Meteo service as the trip
 * days (#78), plus its geocoding for searching a city (no key needed).
 *
 * Coordinates are rounded to 0.1° (about 10 km) before they are sent.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { weatherPoint, type Coordinate } from '@/lib/weather';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const RECENT_KEY = 'weather_recent_places';
const RECENT_MAX = 5;

export type WeatherPlace = Coordinate & {
  name: string;
  /** Region and country, e.g. "İzmir, Türkiye". */
  detail?: string;
};

export type PlaceForecast = {
  now: { temperature: number; feelsLike: number; code: number; wind: number; isDay: boolean };
  /** The next 24 hours, from the current hour. */
  hours: { time: string; temperature: number; code: number; rainChance: number | null }[];
  /** Today and the next 6 days. */
  days: { date: string; max: number; min: number; code: number; rainChance: number | null; uv: number | null }[];
};

interface ForecastResponse {
  current?: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    weather_code: number;
    wind_speed_10m: number;
    is_day: number;
  };
  hourly?: {
    time: string[];
    temperature_2m: (number | null)[];
    weather_code: (number | null)[];
    precipitation_probability: (number | null)[];
  };
  daily?: {
    time: string[];
    weather_code: (number | null)[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    precipitation_probability_max: (number | null)[];
    uv_index_max: (number | null)[];
  };
}

export async function fetchPlaceForecast(place: Coordinate): Promise<PlaceForecast> {
  const point = weatherPoint(place);
  const params = new URLSearchParams({
    latitude: String(point.latitude),
    longitude: String(point.longitude),
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max',
    timezone: 'auto',
    forecast_days: '7',
  });
  const response = await fetch(`${FORECAST_URL}?${params}`);
  if (!response.ok) throw new Error(`OpenMeteoError ${response.status}`);
  const data = (await response.json()) as ForecastResponse;
  if (!data.current) throw new Error('OpenMeteoError no current');

  const c = data.current;
  // Times are local to the place ("2026-12-23T22:00"); start from the current hour.
  const currentHour = c.time.slice(0, 13);
  const hours: PlaceForecast['hours'] = [];
  const h = data.hourly;
  if (h) {
    const start = Math.max(
      0,
      h.time.findIndex((time) => time.slice(0, 13) === currentHour)
    );
    for (let i = start; i < h.time.length && hours.length < 24; i++) {
      const temperature = h.temperature_2m[i];
      const code = h.weather_code[i];
      if (temperature === null || code === null) continue;
      hours.push({
        time: h.time[i],
        temperature: Math.round(temperature),
        code,
        rainChance: h.precipitation_probability[i],
      });
    }
  }

  const days: PlaceForecast['days'] = [];
  const d = data.daily;
  d?.time.forEach((date, i) => {
    const code = d.weather_code[i];
    const max = d.temperature_2m_max[i];
    const min = d.temperature_2m_min[i];
    if (code === null || max === null || min === null) return;
    days.push({
      date,
      code,
      max: Math.round(max),
      min: Math.round(min),
      rainChance: d.precipitation_probability_max[i],
      uv: d.uv_index_max[i],
    });
  });

  return {
    now: {
      temperature: Math.round(c.temperature_2m),
      feelsLike: Math.round(c.apparent_temperature),
      code: c.weather_code,
      wind: Math.round(c.wind_speed_10m),
      isDay: c.is_day === 1,
    },
    hours,
    days,
  };
}

interface GeocodingResponse {
  results?: {
    name: string;
    latitude: number;
    longitude: number;
    admin1?: string;
    country?: string;
  }[];
}

/** Cities matching what the user typed, in their language. */
export async function searchPlaces(query: string, language: string): Promise<WeatherPlace[]> {
  const name = query.trim();
  if (name.length < 2) return [];
  const params = new URLSearchParams({ name, count: '8', language, format: 'json' });
  const response = await fetch(`${GEOCODING_URL}?${params}`);
  if (!response.ok) throw new Error(`OpenMeteoGeocodingError ${response.status}`);
  const { results } = (await response.json()) as GeocodingResponse;
  const places = (results ?? []).map((r) => ({
    name: r.name,
    detail: [r.admin1, r.country].filter(Boolean).join(', ') || undefined,
    latitude: r.latitude,
    longitude: r.longitude,
  }));
  // Villages with the same name in the same region look alike; keep the first.
  const seen = new Set<string>();
  return places.filter((p) => {
    const key = `${p.name}|${p.detail ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const samePlace = (a: Coordinate, b: Coordinate) =>
  Math.abs(a.latitude - b.latitude) < 0.05 && Math.abs(a.longitude - b.longitude) < 0.05;

export async function loadRecentPlaces(): Promise<WeatherPlace[]> {
  try {
    const stored = await AsyncStorage.getItem(RECENT_KEY);
    const parsed = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed.filter((p) => typeof p?.name === 'string').slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

/** Puts a looked-up place first in the recent list and returns the new list. */
export async function rememberPlace(place: WeatherPlace): Promise<WeatherPlace[]> {
  const recent = (await loadRecentPlaces()).filter((p) => !samePlace(p, place));
  const next = [place, ...recent].slice(0, RECENT_MAX);
  await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next));
  return next;
}
