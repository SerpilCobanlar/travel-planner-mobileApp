/**
 * Refreshes the airports and airlines lists (#104).
 *
 * - Airports: OurAirports (public domain, updated daily). Only airports with
 *   an IATA code that have scheduled flights (or are large airports).
 * - Airlines: Wikidata (CC0). Airlines with an IATA code that aren't dissolved.
 *
 * Rows are upserted, then rows the source no longer has are removed. If a
 * source looks broken (too few rows), that list is left as it is.
 *
 * Callers: pg_cron monthly, and by hand for the first fill, both with the
 * `x-sync-secret` header. JWT verification is off at the gateway
 * (supabase/config.toml); this code checks the secret itself.
 *
 * Secret: REFERENCE_SYNC_SECRET (the same value is in Vault for pg_cron).
 */

const AIRPORTS_CSV = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'TripathReferenceSync/1.0';

const MIN_AIRPORTS = 1500;
const MIN_AIRLINES = 300;
const BATCH = 1000;

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Constant-time string comparison for the secret. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Same normalization as the app's search (src/lib/referenceData.ts). */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Minimal RFC 4180 parser: quoted fields, doubled quotes, newlines in quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const SIZES: Record<string, number> = { large_airport: 1, medium_airport: 2, small_airport: 3 };

async function loadAirports(syncedAt: string) {
  const res = await fetch(AIRPORTS_CSV, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`airports csv ${res.status}`);
  const [header, ...rows] = parseCsv(await res.text());
  const col = (name: string) => header.indexOf(name);
  const c = {
    type: col('type'),
    name: col('name'),
    lat: col('latitude_deg'),
    lng: col('longitude_deg'),
    country: col('iso_country'),
    city: col('municipality'),
    scheduled: col('scheduled_service'),
    icao: col('icao_code'),
    iata: col('iata_code'),
    keywords: col('keywords'),
  };
  if (Object.values(c).some((i) => i < 0)) throw new Error('airports csv columns changed');

  const byIata = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const size = SIZES[r[c.type]];
    const iata = r[c.iata]?.trim().toUpperCase();
    if (!size || !iata || !/^[A-Z]{3}$/.test(iata)) continue;
    if (r[c.scheduled] !== 'yes' && size !== 1) continue;
    const latitude = Number(r[c.lat]);
    const longitude = Number(r[c.lng]);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;

    const existing = byIata.get(iata);
    if (existing && (existing.size as number) <= size) continue;
    const name = r[c.name].trim();
    const city = r[c.city].trim() || null;
    byIata.set(iata, {
      iata,
      icao: r[c.icao].trim() || null,
      name,
      city,
      country_code: r[c.country].trim() || null,
      latitude,
      longitude,
      size,
      search: normalize([iata, city, name, r[c.keywords]].filter(Boolean).join(' ')),
      synced_at: syncedAt,
    });
  }
  return [...byIata.values()];
}

async function loadAirlines(syncedAt: string) {
  const query = `
    SELECT ?item ?iata ?icao ?label ?labelTr ?country WHERE {
      ?item wdt:P31/wdt:P279* wd:Q46970; wdt:P229 ?iata.
      OPTIONAL { ?item wdt:P230 ?icao }
      OPTIONAL { ?item wdt:P17 ?c. ?c wdt:P297 ?country }
      FILTER NOT EXISTS { ?item wdt:P576 [] }
      ?item rdfs:label ?label FILTER(LANG(?label) = "en")
      OPTIONAL { ?item rdfs:label ?labelTr FILTER(LANG(?labelTr) = "tr") }
    }`;
  const res = await fetch(`${WIKIDATA_SPARQL}?query=${encodeURIComponent(query)}`, {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': USER_AGENT },
  });
  if (!res.ok) throw new Error(`wikidata ${res.status}`);
  type Binding = Record<string, { value: string } | undefined>;
  const data = (await res.json()) as { results: { bindings: Binding[] } };

  // One row per Wikidata item; an item can list several codes.
  const byId = new Map<string, Record<string, unknown>>();
  for (const b of data.results.bindings) {
    const id = b.item?.value.split('/').pop();
    const iata = b.iata?.value.trim().toUpperCase();
    const name = b.label?.value.trim();
    if (!id || !name || !iata || !/^[A-Z0-9]{2}$/.test(iata) || byId.has(id)) continue;
    const icao = b.icao?.value.trim().toUpperCase() || null;
    const nameTr = b.labelTr?.value.trim() || null;
    byId.set(id, {
      id,
      iata,
      icao: icao && /^[A-Z]{3}$/.test(icao) ? icao : null,
      name,
      name_tr: nameTr && nameTr !== name ? nameTr : null,
      country_code: b.country?.value || null,
      search: normalize([iata, icao, name, nameTr].filter(Boolean).join(' ')),
      synced_at: syncedAt,
    });
  }
  return [...byId.values()];
}

async function rest(path: string, init: RequestInit) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`${init.method} ${path.split('?')[0]} ${res.status}: ${await res.text()}`);
}

async function replaceTable(table: string, rows: Record<string, unknown>[], syncedAt: string) {
  for (let i = 0; i < rows.length; i += BATCH) {
    await rest(table, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows.slice(i, i + BATCH)),
    });
  }
  // Rows not in this run are gone from the source.
  await rest(`${table}?synced_at=lt.${encodeURIComponent(syncedAt)}`, { method: 'DELETE' });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const secret = Deno.env.get('REFERENCE_SYNC_SECRET');
  const given = req.headers.get('x-sync-secret');
  if (!secret || !given || !safeEqual(given, secret)) return json({ error: 'unauthorized' }, 401);

  const syncedAt = new Date().toISOString();
  const result: Record<string, unknown> = {};

  try {
    const airports = await loadAirports(syncedAt);
    if (airports.length < MIN_AIRPORTS) throw new Error(`only ${airports.length} airports`);
    await replaceTable('airports', airports, syncedAt);
    result.airports = airports.length;
  } catch (err) {
    result.airportsError = String(err);
  }

  try {
    const airlines = await loadAirlines(syncedAt);
    if (airlines.length < MIN_AIRLINES) throw new Error(`only ${airlines.length} airlines`);
    await replaceTable('airlines', airlines, syncedAt);
    result.airlines = airlines.length;
  } catch (err) {
    result.airlinesError = String(err);
  }

  const failed = 'airportsError' in result || 'airlinesError' in result;
  if (failed) console.error('reference-sync', result);
  return json(result, failed ? 500 : 200);
});
