/**
 * The route through a day's located plans (#72). The day screen (travel
 * times) and the day map (route line) use the same query key, so one
 * Directions request serves both and is cached until the stops change.
 */
import { useQuery } from '@tanstack/react-query';
import { fetchDirections, type DirectionProfile } from '@/lib/mapboxDirections';

/** Mapbox Directions accepts up to 25 coordinates. */
export const MAX_ROUTE_POINTS = 25;

export function useDayRoute(profile: DirectionProfile, coordinates: [number, number][], enabled = true) {
  const canRoute = enabled && coordinates.length >= 2 && coordinates.length <= MAX_ROUTE_POINTS;
  const query = useQuery({
    queryKey: ['directions', profile, coordinates],
    queryFn: () => fetchDirections(profile, coordinates),
    enabled: canRoute,
    staleTime: Infinity,
  });
  return { ...query, canRoute, route: canRoute ? (query.data ?? null) : null };
}
