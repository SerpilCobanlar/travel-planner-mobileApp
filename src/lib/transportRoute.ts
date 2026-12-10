/**
 * Where a transport plan leaves from and arrives at (#104).
 *
 * Stored in `details.route` as `{ from, to }`, each a stop with a name, an
 * optional code (IATA for airports) and coordinates. The plan's own
 * latitude/longitude is the departure, so pins and the map keep working.
 *
 * Older plans only have the plain `from`/`to` text fields; they are read as
 * stops without coordinates. New saves also write those text fields, so the
 * plan form still shows them.
 */
import { categoryForType, type ItemType } from '@/constants/categories';

export type Stop = {
  name: string;
  /** IATA code for an airport. */
  code: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type TransportRoute = { from: Stop | null; to: Stop | null };

/** What the stop search looks for: airports from our list, or a Mapbox category. */
export type StopKind = 'airport' | 'railway_station' | 'bus_station' | 'boat_or_ferry' | 'any';

export function stopKindFor(type: ItemType | string | null): StopKind {
  switch (type) {
    case 'flight':
      return 'airport';
    case 'train':
      return 'railway_station';
    case 'bus':
      return 'bus_station';
    case 'ferry':
      return 'boat_or_ferry';
    default:
      return 'any';
  }
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readStop(value: unknown): Stop | null {
  const o = asObject(value);
  if (typeof o.name !== 'string' || !o.name.trim()) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const latitude = num(o.latitude);
  const longitude = num(o.longitude);
  return {
    name: o.name.trim(),
    code: typeof o.code === 'string' && o.code ? o.code : null,
    address: typeof o.address === 'string' && o.address ? o.address : null,
    latitude: latitude !== null && longitude !== null ? latitude : null,
    longitude: latitude !== null && longitude !== null ? longitude : null,
  };
}

function textStop(value: unknown): Stop | null {
  return typeof value === 'string' && value.trim()
    ? { name: value.trim(), code: null, address: null, latitude: null, longitude: null }
    : null;
}

export function readRoute(details: unknown): TransportRoute {
  const d = asObject(details);
  const route = asObject(d.route);
  const fields = asObject(d.fields);
  return {
    from: readStop(route.from) ?? textStop(fields.from),
    to: readStop(route.to) ?? textStop(fields.to),
  };
}

export function hasStopLocation(stop: Stop | null): stop is Stop & { latitude: number; longitude: number } {
  return !!stop && stop.latitude !== null && stop.longitude !== null;
}

/** Short name for cards: the airport code, or the name. */
export function stopLabel(stop: Stop): string {
  return stop.code ?? stop.name;
}

/** "IST → FCO", or null when the plan has neither end. */
export function routeLabel(item: { type: string; details: unknown }): string | null {
  if (categoryForType(item.type).key !== 'transport') return null;
  const { from, to } = readRoute(item.details);
  if (!from && !to) return null;
  return `${from ? stopLabel(from) : '…'} → ${to ? stopLabel(to) : '…'}`;
}

/**
 * Both ends with coordinates, for the day's route: travel goes to the
 * departure, and the next plan continues from the arrival.
 */
export function routeEnds(item: { type: string; details: unknown }): [Stop, Stop] | null {
  if (categoryForType(item.type).key !== 'transport') return null;
  const { from, to } = readRoute(item.details);
  return hasStopLocation(from) && hasStopLocation(to) ? [from, to] : null;
}
