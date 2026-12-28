/**
 * Sharing a trip or a day (#81): a text summary for WhatsApp and the like,
 * and a PDF. Both come from the same outline, so they say the same thing.
 *
 * - Only what every member may see: private plans and members-only fields
 *   (PNR, booking numbers) are left out, since a summary leaves the app.
 * - Times: a day shared from the day screen uses its time flow (#72) with
 *   travel times, as the day screen shows them. The whole trip shows only the
 *   times that were set, since travel times are only known per day.
 * - Every summary ends with a line about Tripath and its page.
 */
import { categoryForType, type CategoryKey } from '@/constants/categories';
import { SITE_URL } from '@/constants/site';
import { formatDayLabel, formatDayRangeLabel, formatTime, formatTimeRange, toTimeString, type DateLanguage } from '@/lib/date';
import { placeUrl } from '@/lib/googleMaps';
import type { Trip, TripDay, TripItem } from '@/lib/queries/trips';
import {
  checkOutDate,
  groupReservations,
  isStay,
  nightCount,
  readStay,
  RESERVATION_ORDER,
  staysByDay,
} from '@/lib/reservations';
import type { ScheduledTime } from '@/lib/schedule';
import { orderDayItems } from '@/lib/planOrder';
import { routeLabel } from '@/lib/transportRoute';
import { readFields, readPlace } from '@/lib/validation/tripItem';
import type { TranslationKey } from '@/localization';

type Translate = (key: TranslationKey) => string;

const CATEGORY_EMOJI: Record<CategoryKey, string> = {
  transport: '🚌',
  food: '🍽️',
  sight: '🏛️',
  event: '🎟️',
  stay: '🏨',
  note: '📝',
};
const TYPE_EMOJI: Record<string, string> = {
  flight: '✈️',
  train: '🚆',
  metro: '🚇',
  taxi: '🚕',
  bicycle: '🚲',
  ferry: '⛴️',
  car: '🚗',
  walk: '🚶',
  cafe: '☕',
  bar: '🍸',
  museum: '🖼️',
  nature: '🌳',
  shopping: '🛍️',
  viewpoint: '🌄',
  concert: '🎵',
  theater: '🎭',
};

function emojiFor(type: string): string {
  return TYPE_EMOJI[type] ?? CATEGORY_EMOJI[categoryForType(type).key];
}

/** Detail fields shown in the PDF's reservation list (all public). */
const RESERVATION_FIELDS = ['company', 'number', 'seat', 'gate', 'passengers', 'venue', 'room', 'cuisine', 'partySize'];

type SharePlan = {
  time: string | null;
  emoji: string;
  title: string;
  place: string | null;
  mapUrl: string | null;
};

type ShareDay = {
  title: string;
  note: string | null;
  tonight: string | null;
  plans: SharePlan[];
};

type ShareReservation = { emoji: string; title: string; when: string; details: string[] };

export type ShareOutline = {
  title: string;
  dates: string;
  destination: string | null;
  days: ShareDay[];
  reservations: { title: string; items: ShareReservation[] }[];
};

type ShareTrip = Pick<Trip, 'title' | 'start_date' | 'end_date' | 'destination_name'>;

/** "Bus to Rome (Esenler → Rome)"; a plan already named after its route isn't told twice (#128). */
function titleText(item: TripItem): string {
  const route = routeLabel(item);
  return route && route !== item.title ? `${item.title} (${route})` : item.title;
}

function placeText(item: TripItem): string | null {
  const place = readPlace(item.details);
  if (!place) return null;
  if (!place.address) return place.name === item.title ? null : place.name;
  return place.name === item.title || place.address.startsWith(place.name)
    ? place.address
    : `${place.name}, ${place.address}`;
}

function timeText(item: TripItem, scheduled: ScheduledTime | undefined): string | null {
  if (scheduled?.start) return toTimeString(scheduled.start);
  return formatTime(item.start_at) || null;
}

function dayOutline(
  day: TripDay,
  items: TripItem[],
  tonight: TripItem | null,
  t: Translate,
  language: DateLanguage,
  schedule?: Map<string, ScheduledTime>
): ShareDay {
  const plans = orderDayItems(items.filter((i) => i.trip_day_id === day.id && !i.is_private && !isStay(i)))
    .map((item) => {
      return {
        time: timeText(item, schedule?.get(item.id)),
        emoji: emojiFor(item.type),
        title: titleText(item),
        place: placeText(item),
        mapUrl:
          item.latitude !== null && item.longitude !== null
            ? placeUrl({ latitude: item.latitude, longitude: item.longitude, ...readPlace(item.details) })
            : null,
      };
    });
  const note =
    day.mode === 'free'
      ? t('day.freeTitle')
      : day.mode === 'list'
        ? t('day.modes.list')
        : plans.length
          ? null
          : t('share.noPlans');
  return {
    title: [`${t('trip.day')} ${day.day_number}`, formatDayLabel(day.day_date, language), day.title].filter(Boolean).join(' · '),
    note,
    tonight: tonight && !tonight.is_private ? tonight.title : null,
    plans,
  };
}

function reservationOutline(
  trip: ShareTrip,
  days: TripDay[],
  items: TripItem[],
  t: Translate,
  language: DateLanguage,
  dayId?: string
) {
  const groups = groupReservations(
    items.filter((i) => !i.is_private),
    days
  );
  return RESERVATION_ORDER.flatMap((key) => {
    const entries = groups[key].filter((e) => !dayId || e.day.id === dayId);
    if (!entries.length) return [];
    return [
      {
        title: t(`reservations.${key}` as TranslationKey),
        items: entries.map(({ item, day }) => {
          let when: string;
          if (isStay(item)) {
            const stay = readStay(item.details);
            const nights = nightCount(item, day.day_date);
            const at = (date: string, time: string | null) =>
              time ? `${formatDayLabel(date, language)} ${time}` : formatDayLabel(date, language);
            when = `${at(day.day_date, stay.checkInTime)} → ${at(checkOutDate(item, day.day_date), stay.checkOutTime)} · ${
              nights === 1 ? t('reservations.oneNight') : t('reservations.nights').replace('{n}', String(nights))
            }`;
          } else {
            const time = formatTimeRange(item.start_at, item.end_at);
            when = time
              ? `${formatDayLabel(day.day_date, language)} · ${time}`
              : formatDayLabel(day.day_date, language);
          }
          const fields = readFields(item.details);
          const details = RESERVATION_FIELDS.flatMap((field) => {
            const value = fields[field as keyof typeof fields];
            return typeof value === 'string' && value.trim()
              ? [`${t(`item.fields.${field}` as TranslationKey)}: ${value.trim()}`]
              : [];
          });
          const place = placeText(item);
          if (place) details.push(place);
          return {
            emoji: emojiFor(item.type),
            title: titleText(item),
            when,
            details,
          };
        }),
      },
    ];
  });
}

/** The whole trip, or one day when `dayId` is given. */
export function shareOutline(
  trip: ShareTrip,
  days: TripDay[],
  items: TripItem[],
  t: Translate,
  language: DateLanguage,
  options: { dayId?: string; schedule?: Map<string, ScheduledTime> } = {}
): ShareOutline {
  const stays = staysByDay(
    items.filter((i) => !i.is_private),
    days
  );
  const shownDays = [...days]
    .sort((a, b) => a.day_date.localeCompare(b.day_date))
    .filter((d) => !options.dayId || d.id === options.dayId);
  const dayCount = days.length;
  return {
    title: trip.title,
    dates: options.dayId
      ? formatDayLabel(shownDays[0]?.day_date, language)
      : `${formatDayRangeLabel(trip.start_date, trip.end_date, language)} · ${t('trip.dayCount').replace('{n}', String(dayCount))}`,
    destination: trip.destination_name,
    days: shownDays.map((day) =>
      dayOutline(day, items, stays.get(day.id)?.tonight ?? null, t, language, options.dayId ? options.schedule : undefined)
    ),
    reservations: reservationOutline(trip, days, items, t, language, options.dayId),
  };
}

/** WhatsApp-friendly text: *bold* headings, emojis, links on their own lines. */
export function shareText(outline: ShareOutline, t: Translate): string {
  const lines: string[] = [`🧳 *${outline.title}*`, `📅 ${outline.dates}`];
  if (outline.destination) lines.push(`📍 ${outline.destination}`);

  for (const day of outline.days) {
    lines.push('', `*${day.title}*`);
    if (day.note) lines.push(`_${day.note}_`);
    for (const plan of day.plans) {
      lines.push(`${plan.time ? `${plan.time} ` : '• '}${plan.emoji} ${plan.title}`);
      if (plan.place) lines.push(`    📍 ${plan.place}`);
      if (plan.mapUrl) lines.push(`    ${plan.mapUrl}`);
    }
    if (day.tonight) lines.push(`🏨 ${t('share.tonight')}: ${day.tonight}`);
  }

  lines.push('', '—', `${t('share.footer')} ${SITE_URL}`);
  return lines.join('\n');
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The PDF page: brand header, day by day plans, then the reservations. */
export function shareHtml(outline: ShareOutline, t: Translate): string {
  const e = escapeHtml;
  const days = outline.days
    .map(
      (day) => `
      <section class="day">
        <h2>${e(day.title)}</h2>
        ${day.note ? `<p class="note">${e(day.note)}</p>` : ''}
        ${
          day.plans.length
            ? `<table>${day.plans
                .map(
                  (plan) => `
          <tr>
            <td class="time">${plan.time ? e(plan.time) : ''}</td>
            <td class="emoji">${plan.emoji}</td>
            <td>
              <div class="plan">${e(plan.title)}</div>
              ${plan.place ? `<div class="sub">${e(plan.place)}</div>` : ''}
              ${plan.mapUrl ? `<a class="sub" href="${e(plan.mapUrl)}">${e(t('share.openMap'))}</a>` : ''}
            </td>
          </tr>`
                )
                .join('')}</table>`
            : ''
        }
        ${day.tonight ? `<p class="stay">🏨 ${e(t('share.tonight'))}: ${e(day.tonight)}</p>` : ''}
      </section>`
    )
    .join('');

  const reservations = outline.reservations.length
    ? `<h1 class="section">${e(t('share.reservations'))}</h1>${outline.reservations
        .map(
          (group) => `
      <section class="day">
        <h2>${e(group.title)}</h2>
        ${group.items
          .map(
            (r) => `
          <div class="reservation">
            <div class="plan">${r.emoji} ${e(r.title)}</div>
            <div class="sub">${e(r.when)}</div>
            ${r.details.map((d) => `<div class="sub">${e(d)}</div>`).join('')}
          </div>`
          )
          .join('')}
      </section>`
        )
        .join('')}`
    : '';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', sans-serif; color: #1F2430; margin: 0; padding: 32px; font-size: 13px; }
  header { border-bottom: 3px solid #EE6A2C; padding-bottom: 14px; margin-bottom: 20px; }
  .brand { color: #EE6A2C; font-weight: 800; letter-spacing: 0.5px; font-size: 13px; }
  h1 { font-size: 24px; margin: 6px 0 4px; }
  h1.section { font-size: 18px; margin: 28px 0 12px; border-bottom: 1px solid #E4E2DD; padding-bottom: 6px; }
  .meta { color: #6B7280; }
  .day { break-inside: avoid; margin-bottom: 18px; }
  h2 { font-size: 15px; margin: 0 0 8px; color: #EE6A2C; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 5px 0; border-bottom: 1px solid #F0EEEA; }
  td.time { width: 54px; font-weight: 700; color: #3B6E8F; }
  td.emoji { width: 26px; }
  .plan { font-weight: 600; }
  .sub { color: #6B7280; font-size: 12px; display: block; }
  a.sub { color: #3B6E8F; text-decoration: none; }
  .note, .stay { color: #6B7280; margin: 6px 0 0; }
  .reservation { padding: 6px 0; border-bottom: 1px solid #F0EEEA; break-inside: avoid; }
  footer { margin-top: 28px; color: #9CA3AF; font-size: 11px; text-align: center; }
  footer a { color: #EE6A2C; text-decoration: none; }
</style></head>
<body>
  <header>
    <div class="brand">TRIPATH</div>
    <h1>${e(outline.title)}</h1>
    <div class="meta">${e(outline.dates)}${outline.destination ? ` · ${e(outline.destination)}` : ''}</div>
  </header>
  ${days}
  ${reservations}
  <footer>${e(t('share.footer'))} <a href="${SITE_URL}">${SITE_URL}</a></footer>
</body></html>`;
}

/** A file name from the title: "Roma Gezisi" → "Roma-Gezisi". */
export function fileNameFor(title: string): string {
  const name = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return name || 'Tripath';
}
