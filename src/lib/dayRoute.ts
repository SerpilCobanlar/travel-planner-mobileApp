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
