/**
 * Daily weather forecast for trip days (#78), from Open-Meteo
 * (https://open-meteo.com, no key). The forecast reaches about 16 days
 * ahead; days further away simply have none.
 *
 * Only a coordinate is sent, rounded to 0.1° (about 10 km): enough for a
 * city's weather, and nearby plans share one request.
 */
import type { IconSymbolName } from '@/components/ui/IconSymbol';
import type { TranslationKey } from '@/localization';

const BASE_URL = 'https://api.open-meteo.com/v1/forecast';
export const FORECAST_DAYS = 16;

export type DayWeather = {
  code: number;
  max: number;
  min: number;
  /** Highest chance of rain that day, 0-100. */
  rainChance: number | null;
  uv: number | null;
};

export type Coordinate = { latitude: number; longitude: number };

/** Rounded so plans in the same city share a request. */
export function weatherPoint(c: Coordinate): Coordinate {
  return { latitude: Math.round(c.latitude * 10) / 10, longitude: Math.round(c.longitude * 10) / 10 };
}

interface ForecastResponse {
  daily?: {
    time: string[];
    weather_code: (number | null)[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    precipitation_probability_max: (number | null)[];
    uv_index_max: (number | null)[];
  };
}

/** Forecast by local date (YYYY-MM-DD) at the place. */
export async function fetchForecast(point: Coordinate): Promise<Record<string, DayWeather>> {
  const params = new URLSearchParams({
    latitude: String(point.latitude),
    longitude: String(point.longitude),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max',
    timezone: 'auto',
    forecast_days: String(FORECAST_DAYS),
  });
  const response = await fetch(`${BASE_URL}?${params}`);
  if (!response.ok) throw new Error(`OpenMeteoError ${response.status}`);
  const { daily } = (await response.json()) as ForecastResponse;
  const result: Record<string, DayWeather> = {};
  daily?.time.forEach((date, i) => {
    const code = daily.weather_code[i];
    const max = daily.temperature_2m_max[i];
    const min = daily.temperature_2m_min[i];
    if (code === null || max === null || min === null) return;
    result[date] = {
      code,
      max: Math.round(max),
      min: Math.round(min),
      rainChance: daily.precipitation_probability_max[i],
      uv: daily.uv_index_max[i],
    };
  });
  return result;
}

/** WMO weather codes grouped into what we show. */
export type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

export function weatherKind(code: number): WeatherKind {
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

export const WEATHER_ICONS: Record<WeatherKind, IconSymbolName> = {
  clear: 'weather.clear',
  partly: 'weather.partly',
  cloudy: 'weather.cloudy',
  fog: 'weather.cloudy',
  drizzle: 'weather.rain',
  rain: 'weather.rain',
  snow: 'weather.snow',
  storm: 'weather.storm',
};

export const WEATHER_COLORS: Record<WeatherKind, string> = {
  clear: '#F2A93B',
  partly: '#F2A93B',
  cloudy: '#8A94A6',
  fog: '#8A94A6',
  drizzle: '#3B82C4',
  rain: '#3B82C4',
  snow: '#6CB4E4',
  storm: '#6B5CA5',
};

type Tip = 'storm' | 'snow' | 'rain' | 'heat' | 'sun' | 'cold' | 'fog' | 'cloudy' | 'nice';

/** The most useful thing to say about the day, most important first. */
function tipFor(w: DayWeather): Tip {
  const kind = weatherKind(w.code);
  if (kind === 'storm') return 'storm';
  if (kind === 'snow') return 'snow';
  if (kind === 'rain' || kind === 'drizzle' || (w.rainChance ?? 0) >= 50) return 'rain';
  if (w.max >= 30) return 'heat';
  if ((w.uv ?? 0) >= 6) return 'sun';
  if (w.max <= 5) return 'cold';
  if (kind === 'fog') return 'fog';
  if (kind === 'cloudy') return 'cloudy';
  return 'nice';
}

const TIP_COUNT = 3;

/**
 * A friendly line for the day ("Şemsiyeni unutma!"). Each kind has a few
 * versions; the date picks one so a trip doesn't repeat the same line.
 */
export function weatherTip(w: DayWeather, date: string): TranslationKey {
  const variant = (Number(date.slice(8, 10)) % TIP_COUNT) + 1;
  return `weather.tips.${tipFor(w)}${variant}` as TranslationKey;
}
