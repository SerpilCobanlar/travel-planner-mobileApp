/**
 * Shared date/time helpers (#35).
 *
 * Conventions used across the app:
 * - Trip and day dates are stored as `YYYY-MM-DD` strings (Postgres `date`).
 * - Item times are stored as ISO timestamps (`timestamptz`) and shown as `HH:mm`.
 * - Times are interpreted in the device's local timezone. Destination-specific
 *   timezones are deferred (see docs/architecture.md).
 */
// Import from subpaths: Metro does not tree-shake, so `from 'date-fns'` would
// bundle the whole library (~300 modules).
import { addDays } from 'date-fns/addDays';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import { format } from 'date-fns/format';
import { getDaysInMonth } from 'date-fns/getDaysInMonth';
import { enUS } from 'date-fns/locale/en-US';
import { tr } from 'date-fns/locale/tr';
import { isValid } from 'date-fns/isValid';
import { parse } from 'date-fns/parse';
import { parseISO } from 'date-fns/parseISO';

const DAY_FORMAT = 'yyyy-MM-dd';
const DISPLAY_DAY_FORMAT = 'dd.MM.yyyy';
const TIME_FORMAT = 'HH:mm';

/** `YYYY-MM-DD` → Date at local midnight. */
export function parseDayDate(day: string): Date {
  return parse(day, DAY_FORMAT, new Date());
}

/** Date → `YYYY-MM-DD` (local date). */
export function toDayString(date: Date): string {
  return format(date, DAY_FORMAT);
}

/** `YYYY-MM-DD` → `DD.MM.YYYY`. Returns the input unchanged if it can't be parsed. */
export function formatDayDate(day: string | null | undefined): string {
  if (!day) return '';
  const date = parseDayDate(day);
  return isValid(date) ? format(date, DISPLAY_DAY_FORMAT) : day;
}

export type DateLanguage = 'tr' | 'en';

const LABEL_FORMATS = {
  tr: { short: 'd MMM EEE', shortYear: 'd MMM yyyy EEE', long: 'd MMMM EEEE', longYear: 'd MMMM yyyy EEEE' },
  en: { short: 'EEE, d MMM', shortYear: 'EEE, d MMM yyyy', long: 'EEEE, d MMMM', longYear: 'EEEE, d MMMM yyyy' },
} as const;

/**
 * A day with its weekday (#115): "20 Ara Cmt" / "Sat, 20 Dec", or with `long`
 * "20 Aralık Cumartesi". The year is added only when it isn't this year.
 */
export function formatDayLabel(
  day: string | null | undefined,
  language: DateLanguage,
  { long = false, hideYear = false }: { long?: boolean; hideYear?: boolean } = {}
): string {
  if (!day) return '';
  const date = parseDayDate(day);
  if (!isValid(date)) return day;
  const formats = LABEL_FORMATS[language];
  const otherYear = !hideYear && date.getFullYear() !== new Date().getFullYear();
  const pattern = long ? (otherYear ? formats.longYear : formats.long) : otherYear ? formats.shortYear : formats.short;
  return format(date, pattern, { locale: language === 'tr' ? tr : enUS });
}

/**
 * "20 Ara Cmt → 22 Ara Pzt"; one day reads as that day alone. When both days
 * are in the same other year, only the end says it: "8 Oca Cum → 10 Oca 2027 Paz".
 */
export function formatDayRangeLabel(
  start: string | null | undefined,
  end: string | null | undefined,
  language: DateLanguage
): string {
  if (!start) return '';
  if (!end || end === start) return formatDayLabel(start, language);
  const hideYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatDayLabel(start, language, { hideYear })} → ${formatDayLabel(end, language)}`;
}

/**
 * The calendar of a month as weeks of seven days, Monday first (#115).
 * Days outside the month are null. Rows are built here, not by wrapping
 * percentage-wide cells, which could push Sunday onto the next line.
 */
export function monthWeeks(month: Date): (string | null)[][] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7; // getDay() is 0 for Sunday
  const cells: (string | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: getDaysInMonth(first) }, (_, i) =>
      toDayString(new Date(first.getFullYear(), first.getMonth(), i + 1))
    ),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** `DD.MM.YYYY - DD.MM.YYYY` for a trip's date range. */
export function formatDayRange(start: string | null | undefined, end: string | null | undefined): string {
  return `${formatDayDate(start)} - ${formatDayDate(end)}`;
}

/** Date → `HH:mm` (local time). */
export function toTimeString(date: Date): string {
  return format(date, TIME_FORMAT);
}

/** ISO timestamp → `HH:mm` (local time). Empty string for null/invalid input. */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = parseISO(iso);
  return isValid(date) ? toTimeString(date) : '';
}

/** `HH:mm - HH:mm`, or just `HH:mm` without an end time. Empty if there is no start. */
export function formatTimeRange(startIso: string | null | undefined, endIso: string | null | undefined): string {
  const start = formatTime(startIso);
  if (!start) return '';
  const end = formatTime(endIso);
  return end ? `${start} - ${end}` : start;
}

/** `HH:mm` → Date on `baseDate`'s day (defaults to today). */
export function parseTime(time: string, baseDate: Date = new Date()): Date {
  return parse(time, TIME_FORMAT, baseDate);
}

/** Day (`YYYY-MM-DD`) + time (`HH:mm`) in local time → ISO timestamp for the database. */
export function combineDayAndTime(day: string, time: string): string {
  return parseTime(time, parseDayDate(day)).toISOString();
}

/**
 * Move a plan's timestamp from one day to another, keeping the time of day
 * (and an end time that runs past midnight stays on the following day).
 */
export function shiftToDay(iso: string | null, fromDay: string, toDay: string): string | null {
  if (!iso) return null;
  const date = parseISO(iso);
  if (!isValid(date)) return iso;
  return addDays(date, differenceInCalendarDays(parseDayDate(toDay), parseDayDate(fromDay))).toISOString();
}

export type TripTiming =
  { kind: 'upcoming'; daysLeft: number } | { kind: 'ongoing'; dayNumber: number; totalDays: number } | { kind: 'past' };

/**
 * Where today falls relative to a trip (#70): days left before it starts,
 * which day of the trip it is, or over. Uses calendar days in local time.
 */
export function tripTiming(start: string, end: string, today: Date = new Date()): TripTiming {
  const startDate = parseDayDate(start);
  const endDate = parseDayDate(end);
  const untilStart = differenceInCalendarDays(startDate, today);
  if (untilStart > 0) return { kind: 'upcoming', daysLeft: untilStart };
  if (differenceInCalendarDays(endDate, today) >= 0) {
    return {
      kind: 'ongoing',
      dayNumber: -untilStart + 1,
      totalDays: differenceInCalendarDays(endDate, startDate) + 1,
    };
  }
  return { kind: 'past' };
}
