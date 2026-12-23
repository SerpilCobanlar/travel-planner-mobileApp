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
 *
 * Trips by road (car, taxi, walk, bicycle) also keep what the map said when
 * the stops were picked, in `details.route.travel` (#118): the day then shows
 * the same times every time, also offline. The plan's duration is that time
 * plus the breaks.
 */
import { categoryForType, type ItemType } from '@/constants/categories';
import type { RoadProfile } from '@/lib/mapboxDirections';

export type Stop = {
  name: string;
  /** IATA code for an airport. */
  code: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type TransportRoute = { from: Stop | null; to: Stop | null };

/** Travel time and distance from the map, and the breaks added to it (#118). */
export type RouteTravel = {
  /** How it was routed; a time by car doesn't hold once the plan is a walk. */
  profile: RoadProfile;
  minutes: number;
  meters: number;
  breakMinutes: number;
};

const ROAD_PROFILES: Partial<Record<ItemType, RoadProfile>> = {
  car: 'driving',
  taxi: 'driving',
  walk: 'walking',
  bicycle: 'cycling',
};

/**
 * How the map routes this kind of trip, or null when it can't: Mapbox has no
 * timetables, so flights, trains, buses, ferries and metros keep typed times.
 */
export function roadProfileFor(type: string): RoadProfile | null {
  return ROAD_PROFILES[type as ItemType] ?? null;
}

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

/** The stored map time of a road trip (#118), or null when it has none. */
export function readTravel(item: { type: string; details: unknown }): RouteTravel | null {
  const profile = roadProfileFor(item.type);
  if (!profile || !routeEnds(item)) return null;
  const travel = asObject(asObject(asObject(item.details).route).travel);
  const { minutes, meters, breakMinutes } = travel;
  if (travel.profile !== profile) return null;
  if (typeof minutes !== 'number' || typeof meters !== 'number' || !(minutes >= 0) || !(meters >= 0)) return null;
  return { profile, minutes, meters, breakMinutes: typeof breakMinutes === 'number' && breakMinutes > 0 ? breakMinutes : 0 };
}

/** Where a plan leaves you, as a stop: a trip's arrival, else its own place (#118). */
export function endStop(item: {
  type: string;
  title: string;
  details: unknown;
  latitude: number | null;
  longitude: number | null;
}): Stop | null {
  const ends = routeEnds(item);
  if (ends) return ends[1];
  if (item.latitude === null || item.longitude === null) return null;
  const place = asObject(asObject(item.details).place);
  return {
    name: typeof place.name === 'string' && place.name ? place.name : item.title,
    code: null,
    address: typeof place.address === 'string' ? place.address : null,
    latitude: item.latitude,
    longitude: item.longitude,
  };
}

/** Whether two routes have the same ends, so a stored map time still holds. */
export function sameEnds(a: TransportRoute, b: TransportRoute): boolean {
  const samePoint = (p: Stop | null, q: Stop | null) =>
    hasStopLocation(p) && hasStopLocation(q) && p.latitude === q.latitude && p.longitude === q.longitude;
  return samePoint(a.from, b.from) && samePoint(a.to, b.to);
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
