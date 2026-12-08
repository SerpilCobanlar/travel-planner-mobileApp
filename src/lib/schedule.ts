/**
 * The time flow of a planned day (#72).
 *
 * Times are computed, not stored: the day starts at its start time, and each
 * plan begins when the previous one ends plus the travel time between them.
 * - Plans with a fixed time (start_at) stay at that time. If the plans before
 *   them can't make it, they are marked as a conflict.
 * - Plans without a duration count as DEFAULT_DURATION_MINUTES and are marked
 *   as estimated.
 * - Travel time comes from the route legs between consecutive plans that have
 *   a location; plans without a location add only their duration.
 * - Notes have no time.
 *
 * Plans must already be in plan order (orderDayItems).
 */
import { categoryForType } from '@/constants/categories';
import { combineDayAndTime } from '@/lib/date';
import type { RouteLeg } from '@/lib/mapboxDirections';

export const DEFAULT_DAY_START = '09:00';
export const DEFAULT_DURATION_MINUTES = 60;

const MINUTE = 60_000;

export interface SchedulablePlan {
  type: string;
  start_at: string | null;
  end_at: string | null;
  duration_minutes: number | null;
  latitude: number | null;
  longitude: number | null;
}

export interface ScheduledTime {
  /** Start of the plan; null for notes. */
  start: Date | null;
  /** End of the plan; null for notes and for fixed plans without an end. */
  end: Date | null;
  /** The plan has a fixed time (start_at). */
  fixed: boolean;
  /** The duration is the default, not one the user set. */
  estimated: boolean;
  /** A fixed plan the plans before it can't reach in time. */
  conflict: boolean;
  /** Travel time in minutes from the previous plan with a location, if known. */
  travelMinutes: number | null;
}

/** `HH:mm` or Postgres `time` (`HH:mm:ss`) → `HH:mm`. */
export function toDayStartTime(time: string | null | undefined): string {
  return time ? time.slice(0, 5) : DEFAULT_DAY_START;
}

export function hasLocation(plan: Pick<SchedulablePlan, 'latitude' | 'longitude'>): boolean {
  return plan.latitude !== null && plan.longitude !== null;
}

export function computeSchedule(
  plans: SchedulablePlan[],
  options: { dayDate: string; startTime: string | null; legs?: RouteLeg[] | null }
): ScheduledTime[] {
  let cursor = Date.parse(combineDayAndTime(options.dayDate, toDayStartTime(options.startTime)));
  let locatedCount = 0;
  let hasPrevious = false;

  return plans.map((plan) => {
    let travelMinutes: number | null = null;
    if (hasLocation(plan)) {
      const leg = locatedCount > 0 ? options.legs?.[locatedCount - 1] : undefined;
      if (leg) travelMinutes = Math.round(leg.duration / 60);
      locatedCount += 1;
    }

    if (categoryForType(plan.type).key === 'note') {
      return { start: null, end: null, fixed: false, estimated: false, conflict: false, travelMinutes: null };
    }

    const travel = (travelMinutes ?? 0) * MINUTE;

    if (plan.start_at) {
      const start = Date.parse(plan.start_at);
      // A minute of slack so rounding doesn't flag plans that just fit.
      const conflict = hasPrevious && cursor + travel > start + MINUTE;
      const end = plan.end_at
        ? Date.parse(plan.end_at)
        : plan.duration_minutes
          ? start + plan.duration_minutes * MINUTE
          : null;
      // Continue after whichever is later: this plan, or the plans that ran over
      // it (conflict). A fixed plan before the day's start doesn't pull the day earlier.
      cursor = Math.max(cursor + travel, end ?? start);
      hasPrevious = true;
      return {
        start: new Date(start),
        end: end !== null ? new Date(end) : null,
        fixed: true,
        estimated: false,
        conflict,
        travelMinutes,
      };
    }

    const estimated = plan.duration_minutes === null;
    const start = cursor + travel;
    const end = start + (plan.duration_minutes ?? DEFAULT_DURATION_MINUTES) * MINUTE;
    cursor = end;
    hasPrevious = true;
    return { start: new Date(start), end: new Date(end), fixed: false, estimated, conflict: false, travelMinutes };
  });
}

/** Squared straight-line distance; enough to compare which place is nearer. */
function distance2(a: SchedulablePlan, b: SchedulablePlan): number {
  const dLat = a.latitude! - b.latitude!;
  const dLng = (a.longitude! - b.longitude!) * Math.cos(((a.latitude! + b.latitude!) / 2) * (Math.PI / 180));
  return dLat * dLat + dLng * dLng;
}

/**
 * "Turn into a planned day" (#72): a suggested order for a list day. Starting
 * from the first place, always go to the nearest one not visited yet. Plans
 * without a location come after the places, in their current order.
 * Fixed-time plans are placed by time afterwards anyway (orderDayItems).
 */
export function orderByDistance<T extends SchedulablePlan>(plans: T[]): T[] {
  const located = plans.filter(hasLocation);
  const others = plans.filter((p) => !hasLocation(p));
  // With two places or fewer there's nothing to optimise.
  if (located.length < 3) return plans;

  const ordered: T[] = [located[0]];
  const remaining = located.slice(1);
  while (remaining.length > 0) {
    const last = ordered[ordered.length - 1];
    let nearest = 0;
    for (let i = 1; i < remaining.length; i++) {
      if (distance2(last, remaining[i]) < distance2(last, remaining[nearest])) nearest = i;
    }
    ordered.push(remaining.splice(nearest, 1)[0]);
  }
  return [...ordered, ...others];
}
