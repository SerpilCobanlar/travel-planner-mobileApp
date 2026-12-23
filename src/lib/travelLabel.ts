import type { RouteTravel } from '@/lib/transportRoute';
import { formatDistance, formatDuration } from '@/lib/validation/tripItem';
import type { TranslationKey } from '@/localization';

/** "1 sa 20 dk + 30 dk mola · 112 km": a road trip's time from the map (#118). */
export function travelLabel(travel: RouteTravel, t: (key: TranslationKey) => string, language: string): string {
  const time = formatDuration(travel.minutes, t);
  const withBreak = travel.breakMinutes
    ? t('travel.withBreak').replace('{time}', time).replace('{break}', formatDuration(travel.breakMinutes, t))
    : time;
  return `${withBreak} · ${formatDistance(travel.meters, language)}`;
}
