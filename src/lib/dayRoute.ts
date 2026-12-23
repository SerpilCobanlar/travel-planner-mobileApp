/**
 * The stops of a day's route (#72, #104).
 *
 * Each located plan is one stop. A transport plan with both ends located is
 * two: travel goes to its departure, and the next plan continues from its
 * arrival. The leg between them is the trip itself (a flight, a ferry), not
 * something to walk or drive, so the route is split there into segments that
 * are routed separately; the map draws the trip leg as a dashed line.
 *
 * Plans must already be in plan order (orderDayItems).
 */
import type { RouteResponse } from '@/lib/mapboxDirections';
import { hasLocation, type SchedulablePlan } from '@/lib/schedule';
import { routeEnds } from '@/lib/transportRoute';

export type RoutePoint = {
  itemIndex: number;
  coordinate: [number, number];
  /** Where the plan is reached; false for a transport's arrival. */
  entry: boolean;
};

export type TripLeg = { itemIndex: number; from: [number, number]; to: [number, number] };

export type DayRoutePlan = {
  /** Groups of stops routed on their own, split at each trip leg. */
  segments: RoutePoint[][];
  tripLegs: TripLeg[];
  /** Every stop, in order. */
  points: RoutePoint[];
};

type RoutablePlan = SchedulablePlan & { details: unknown };

/** Where a plan leaves you: a trip's arrival, else the plan's own place (#118). */
export function endCoordinate(plan: RoutablePlan): [number, number] | null {
  const ends = routeEnds(plan);
  if (ends) return [ends[1].longitude!, ends[1].latitude!];
  return hasLocation(plan) ? [plan.longitude!, plan.latitude!] : null;
}

function metersBetween([lng1, lat1]: [number, number], [lng2, lat2]: [number, number]): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * The line of each leg of a route (#118). Mapbox returns one line for the
 * whole route, so it is cut where the legs' distances add up. The line's own
 * length is scaled to theirs, since simplified lines come out a bit shorter.
 */
export function splitRouteLine(route: RouteResponse): [number, number][][] {
  const line = route.geometry.coordinates;
  const legs = route.legs;
  if (legs.length <= 1 || line.length < 2) return [line];

  const lineLength = line.slice(1).reduce((sum, p, i) => sum + metersBetween(line[i], p), 0);
  const legsLength = legs.reduce((sum, leg) => sum + leg.distance, 0);
  if (lineLength === 0 || legsLength === 0) return legs.map(() => [line[0], line[line.length - 1]]);
  const scale = lineLength / legsLength;

  const parts: [number, number][][] = [];
  let part: [number, number][] = [line[0]];
  let walked = 0;
  let target = legs[0].distance * scale;
  for (let i = 1; i < line.length; i++) {
    const start = line[i - 1];
    const step = metersBetween(start, line[i]);
    while (parts.length < legs.length - 1 && walked + step >= target) {
      const f = step === 0 ? 0 : (target - walked) / step;
      const cut: [number, number] = [start[0] + (line[i][0] - start[0]) * f, start[1] + (line[i][1] - start[1]) * f];
      part.push(cut);
      parts.push(part);
      part = [cut];
      target += legs[parts.length].distance * scale;
    }
    part.push(line[i]);
    walked += step;
  }
  parts.push(part);
  // Rounding can leave the last cut just past the end of the line.
  while (parts.length < legs.length) parts.push([line[line.length - 1], line[line.length - 1]]);
  return parts;
}

export function planDayRoute(plans: RoutablePlan[]): DayRoutePlan {
  const segments: RoutePoint[][] = [[]];
  const tripLegs: TripLeg[] = [];
  plans.forEach((plan, itemIndex) => {
    const ends = routeEnds(plan);
    if (ends) {
      const from: [number, number] = [ends[0].longitude!, ends[0].latitude!];
      const to: [number, number] = [ends[1].longitude!, ends[1].latitude!];
      segments[segments.length - 1].push({ itemIndex, coordinate: from, entry: true });
      tripLegs.push({ itemIndex, from, to });
      segments.push([{ itemIndex, coordinate: to, entry: false }]);
    } else if (hasLocation(plan)) {
      segments[segments.length - 1].push({ itemIndex, coordinate: [plan.longitude!, plan.latitude!], entry: true });
    }
  });
  const nonEmpty = segments.filter((s) => s.length > 0);
  return { segments: nonEmpty, tripLegs, points: nonEmpty.flat() };
}

/** Colours of the legs, in turn (#118); none is close to the map's orange roads. */
export const LEG_COLORS = ['#0E8F96', '#7B4FC9', '#D0477E', '#2F6FDE', '#2E8B57', '#8A5A2B'] as const;

export type MapLeg = {
  key: string;
  /** Between two plans, or a transport plan's own trip. */
  kind: 'travel' | 'trip';
  fromItem: number;
  /** The plan it leads to; for a trip, the plan itself. */
  toItem: number;
  line: [number, number][];
  dashed: boolean;
  color: string;
  minutes: number | null;
  meters: number | null;
};

/** Every line of the day map, in travel order (#118). */
export function buildMapLegs(
  plan: DayRoutePlan,
  routes: (RouteResponse | null | undefined)[],
  tripRoutes: (RouteResponse | null | undefined)[]
): MapLeg[] {
  const legs: MapLeg[] = [];
  // Colours go by position, also for a leg still without a route, so they
  // don't jump while routes load.
  let slot = 0;
  const nextColor = () => LEG_COLORS[slot++ % LEG_COLORS.length];
  const addTrip = (index: number) => {
    const trip = plan.tripLegs[index];
    const road = tripRoutes[index];
    legs.push({
      key: `trip-${trip.itemIndex}`,
      kind: 'trip',
      fromItem: trip.itemIndex,
      toItem: trip.itemIndex,
      line: road ? road.geometry.coordinates : [trip.from, trip.to],
      dashed: !road,
      minutes: road ? Math.round(road.duration / 60) : null,
      meters: road ? road.distance : null,
      color: nextColor(),
    });
  };

  plan.segments.forEach((segment, s) => {
    // A segment that starts at an arrival comes after that trip.
    const tripBefore = plan.tripLegs.findIndex((trip) => !segment[0].entry && trip.itemIndex === segment[0].itemIndex);
    if (tripBefore >= 0) addTrip(tripBefore);

    const route = routes[s];
    const colors = segment.slice(1).map(nextColor);
    if (!route || route.legs.length !== segment.length - 1) return;
    const lines = splitRouteLine(route);
    route.legs.forEach((leg, k) => {
      // The same place twice in a row has nothing to draw.
      if (leg.distance < 1) return;
      legs.push({
        key: `travel-${segment[k].itemIndex}-${segment[k + 1].itemIndex}`,
        kind: 'travel',
        fromItem: segment[k].itemIndex,
        toItem: segment[k + 1].itemIndex,
        line: lines[k],
        dashed: false,
        minutes: Math.max(1, Math.round(leg.duration / 60)),
        meters: leg.distance,
        color: colors[k],
      });
    });
  });
  return legs;
}

/** Each numbered marker takes the colour of the leg that leads to it; the first, of the one leaving it. */
export function markerColors(legs: MapLeg[], count: number): (string | null)[] {
  return Array.from({ length: count }, (_, i) => {
    const arriving = legs.find((leg) => leg.kind === 'travel' && leg.toItem === i);
    return (arriving ?? legs.find((leg) => leg.fromItem === i))?.color ?? null;
  });
}

/** Travel minutes into each plan from the stop before it, where a route is known. */
export function travelByPlan(
  plan: DayRoutePlan,
  routes: (RouteResponse | null | undefined)[],
  planCount: number
): (number | null)[] {
  const travel: (number | null)[] = Array(planCount).fill(null);
  plan.segments.forEach((segment, s) => {
    const legs = routes[s]?.legs;
    segment.forEach((point, k) => {
      const leg = k > 0 ? legs?.[k - 1] : undefined;
      if (point.entry && leg) travel[point.itemIndex] = Math.round(leg.duration / 60);
    });
  });
  return travel;
}
