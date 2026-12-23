/**
 * The route through a day's located plans (#72). The day screen (travel
 * times) and the day map (route line) use the same query keys, so one
 * Directions request per segment serves both and is cached until the stops
 * change. A day is split into segments at transport legs (#104, dayRoute.ts).
 */
import { queryOptions, useQueries } from '@tanstack/react-query';
import type { DayRoutePlan } from '@/lib/dayRoute';
import {
  fetchDirections,
  type DirectionProfile,
  type RoadProfile,
  type RouteResponse,
} from '@/lib/mapboxDirections';
import { roadProfileFor } from '@/lib/transportRoute';

/** Mapbox Directions accepts up to 25 coordinates. */
export const MAX_ROUTE_POINTS = 25;

export function directionsQuery(profile: RoadProfile, coordinates: [number, number][]) {
  return queryOptions({
    queryKey: ['directions', profile, coordinates],
    queryFn: () => fetchDirections(profile, coordinates),
    staleTime: Infinity,
  });
}

/**
 * The roads of the day's own trips (#118): a car, taxi, walking or bicycle
 * plan is drawn along its road. Null for trips the map can't route (a flight)
 * and until a road is known; those are drawn as a straight dashed line.
 */
export function useTripLegRoutes(plan: DayRoutePlan, items: { type: string }[]): (RouteResponse | null)[] {
  const results = useQueries({
    queries: plan.tripLegs.map((leg) => {
      const profile = roadProfileFor(items[leg.itemIndex].type);
      return { ...directionsQuery(profile ?? 'driving', [leg.from, leg.to]), enabled: profile !== null };
    }),
  });
  return results.map((r, i) => (roadProfileFor(items[plan.tripLegs[i].itemIndex].type) ? (r.data ?? null) : null));
}

export function useDayRoute(profile: DirectionProfile, plan: DayRoutePlan, enabled = true) {
  const coordinates = plan.segments.map((segment) => segment.map((p) => p.coordinate));
  const tooMany = coordinates.some((c) => c.length > MAX_ROUTE_POINTS);
  const routable = coordinates.map((c) => enabled && !tooMany && c.length >= 2);

  const results = useQueries({
    queries: coordinates.map((c, i) => ({
      ...directionsQuery(profile, c),
      enabled: routable[i],
    })),
  });

  const canRoute = routable.some(Boolean);
  const active = results.filter((_, i) => routable[i]);
  const routes: (RouteResponse | null)[] = results.map((r, i) => (routable[i] ? (r.data ?? null) : null));
  const done = routes.filter((r): r is RouteResponse => r !== null);
  return {
    canRoute,
    tooMany,
    routes,
    isError: active.some((r) => r.isError),
    isLoading: active.some((r) => r.isFetching && !r.data),
    /** Walking/driving totals over the routed segments. */
    distance: done.reduce((sum, r) => sum + r.distance, 0),
    duration: done.reduce((sum, r) => sum + r.duration, 0),
    hasRoute: done.length > 0,
  };
}
