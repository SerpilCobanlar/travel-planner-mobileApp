/**
 * The route through a day's located plans (#72). The day screen (travel
 * times) and the day map (route line) use the same query keys, so one
 * Directions request per segment serves both and is cached until the stops
 * change. A day is split into segments at transport legs (#104, dayRoute.ts).
 */
import { useQueries } from '@tanstack/react-query';
import type { DayRoutePlan } from '@/lib/dayRoute';
import { fetchDirections, type DirectionProfile, type RouteResponse } from '@/lib/mapboxDirections';

/** Mapbox Directions accepts up to 25 coordinates. */
export const MAX_ROUTE_POINTS = 25;

export function useDayRoute(profile: DirectionProfile, plan: DayRoutePlan, enabled = true) {
  const coordinates = plan.segments.map((segment) => segment.map((p) => p.coordinate));
  const tooMany = coordinates.some((c) => c.length > MAX_ROUTE_POINTS);
  const routable = coordinates.map((c) => enabled && !tooMany && c.length >= 2);

  const results = useQueries({
    queries: coordinates.map((c, i) => ({
      queryKey: ['directions', profile, c],
      queryFn: () => fetchDirections(profile, c),
      enabled: routable[i],
      staleTime: Infinity,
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
