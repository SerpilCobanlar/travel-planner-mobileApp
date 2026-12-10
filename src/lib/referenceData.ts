/**
 * Airport and airline search (#104). The lists live in the `airports` and
 * `airlines` tables, refreshed monthly by the `reference-sync` Edge Function.
 */
import { supabase } from '@/lib/supabaseClient';
import type { Database } from '@/types/database.types';

export type Airport = Database['public']['Tables']['airports']['Row'];
export type Airline = Database['public']['Tables']['airlines']['Row'];

/**
 * Lower case without accents; the same as the function's `search` column, so
 * "İstanbul", "istanbul" and "Istanbul" match alike.
 */
export function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Turkish names of cities the airport list only has in English. Used when the
 * whole query is one of them ("roma" → "rome"); prefixes like "rom" already match.
 */
const CITY_ALIASES: Record<string, string> = {
  atina: 'athens',
  barselona: 'barcelona',
  belgrad: 'belgrade',
  bruksel: 'brussels',
  budapeste: 'budapest',
  bukres: 'bucharest',
  cenevre: 'geneva',
  floransa: 'florence',
  halep: 'aleppo',
  kahire: 'cairo',
  kopenhag: 'copenhagen',
  kudus: 'jerusalem',
  lizbon: 'lisbon',
  londra: 'london',
  milano: 'milan',
  moskova: 'moscow',
  munih: 'munich',
  napoli: 'naples',
  pekin: 'beijing',
  prag: 'prague',
  roma: 'rome',
  selanik: 'thessaloniki',
  sanghay: 'shanghai',
  sofya: 'sofia',
  tahran: 'tehran',
  tiflis: 'tbilisi',
  uskup: 'skopje',
  varsova: 'warsaw',
  venedik: 'venice',
  viyana: 'vienna',
};

function toQuery(text: string): string | null {
  const q = normalizeSearch(text);
  if (q.length < 2) return null;
  // LIKE wildcards are matched literally.
  return (CITY_ALIASES[q] ?? q).replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function searchAirports(text: string): Promise<Airport[]> {
  const q = toQuery(text);
  if (!q) return [];
  const { data, error } = await supabase.rpc('search_airports', { q, max_results: 20 });
  if (error) throw error;
  // The server ranks by code, then name prefix. Put airports of a city with
  // exactly that name first, so "rome" lists FCO and CIA before "Romero".
  const city = q.replace(/\\(.)/g, '$1');
  const rank = (a: Airport) => (a.iata.toLowerCase() === city ? 0 : a.city && normalizeSearch(a.city) === city ? 1 : 2);
  return (data ?? [])
    .map((a, i) => ({ a, i }))
    .sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i)
    .map(({ a }) => a);
}

export async function searchAirlines(text: string): Promise<Airline[]> {
  const q = toQuery(text);
  if (!q) return [];
  const { data, error } = await supabase.rpc('search_airlines', { q, max_results: 20 });
  if (error) throw error;
  return data ?? [];
}
