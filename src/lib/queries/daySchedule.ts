/**
 * A day's time flow (#72) with travel times from its route (#104), shared by
 * the day screen and the Today screen (#77). List and free days have no flow.
 */
import { planDayRoute, travelByPlan } from '@/lib/dayRoute';
import { useDayRoute } from '@/lib/queries/directions';
import type { DayMode, DayTravelMode, TripDay, TripItem } from '@/lib/queries/trips';
import { computeSchedule, type ScheduledTime } from '@/lib/schedule';

/** `items`: the day's plans in plan order, without stays. */
export function useDaySchedule(day: TripDay | null, items: TripItem[]) {
  const mode: DayMode = (day?.mode as DayMode | undefined) ?? 'planned';
  const travelMode: DayTravelMode = (day?.travel_mode as DayTravelMode | undefined) ?? 'walking';
  const routePlan = planDayRoute(items);
  const dayRoute = useDayRoute(travelMode, routePlan, mode === 'planned');

  const schedule = new Map<string, ScheduledTime>();
  if (day && mode === 'planned') {
    const travel = travelByPlan(routePlan, dayRoute.routes, items.length);
    const times = computeSchedule(items, { dayDate: day.day_date, startTime: day.start_time, travel });
    items.forEach((item, index) => schedule.set(item.id, times[index]));
  }
  return { mode, travelMode, routePlan, dayRoute, schedule };
}
