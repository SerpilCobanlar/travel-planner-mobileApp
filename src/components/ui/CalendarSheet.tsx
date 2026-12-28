import { addMonths } from 'date-fns/addMonths';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import { format } from 'date-fns/format';
import { enUS } from 'date-fns/locale/en-US';
import { tr } from 'date-fns/locale/tr';
import { startOfMonth } from 'date-fns/startOfMonth';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, formatDayRangeLabel, monthWeeks, parseDayDate, toDayString } from '@/lib/date';
import { useTranslation } from '@/localization';

type Range = { start: string | null; end: string | null };

/**
 * A month calendar in a bottom sheet (#76). `single` picks one day, `range`
 * picks a start and an end day (a stay's check-in and check-out, a trip's
 * dates). Only days between `minDate` and `maxDate` can be picked.
 * `allowSameDay` lets a range start and end on one day (a one-day trip):
 * tap the start day again.
 *
 * Picking a range shows its step (#115): the first tap fills the left half
 * of the day, a line under the month says what to tap next, and a finished
 * range reads "20 Ara Paz → 22 Ara Sal · 3 gün" (or nights for a stay).
 */
export function CalendarSheet({
  visible,
  title,
  hint,
  mode,
  minDate,
  maxDate,
  value,
  allowSameDay = false,
  countUnit = 'days',
  onConfirm,
  onClose,
}: {
  visible: boolean;
  title: string;
  hint?: string;
  mode: 'single' | 'range';
  minDate: string;
  maxDate: string;
  value: Range;
  allowSameDay?: boolean;
  /** What a finished range counts: days (a trip) or nights (a stay). */
  countUnit?: 'days' | 'nights';
  onConfirm: (value: Range) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { t, language } = useTranslation();
  const locale = language === 'tr' ? tr : enUS;

  // Opens at the picked day, else today when it can be picked, else the first day.
  const today = toDayString(new Date());
  const initialDay = value.start ?? (today >= minDate && today <= maxDate ? today : minDate);
  const [draft, setDraft] = useState<Range>(value);
  const [month, setMonth] = useState(() => startOfMonth(parseDayDate(initialDay)));
  // Start again from the given value each time the sheet opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDraft(value);
      setMonth(startOfMonth(parseDayDate(initialDay)));
    }
  }

  const firstMonth = startOfMonth(parseDayDate(minDate));
  const lastMonth = startOfMonth(parseDayDate(maxDate));
  const canPrev = month > firstMonth;
  const canNext = month < lastMonth;

  // Always six rows, so the arrows stay in place from month to month (#129).
  const weeks = monthWeeks(month);
  while (weeks.length < 6) weeks.push(Array<null>(7).fill(null));

  const weekdays = Array.from(
    { length: 7 },
    (_, i) => format(new Date(2024, 0, 1 + i), 'EEEEEE', { locale }) // 1 Jan 2024 was a Monday
  );

  const pick = (day: string) => {
    if (mode === 'single') {
      setDraft({ start: day, end: null });
      return;
    }
    // First tap sets check-in; the next later day sets check-out.
    if (allowSameDay && draft.start && !draft.end && day === draft.start) setDraft({ start: day, end: day });
    else if (!draft.start || draft.end || day <= draft.start) setDraft({ start: day, end: null });
    else setDraft({ start: draft.start, end: day });
  };

  const complete = mode === 'single' ? !!draft.start : !!draft.start && !!draft.end;
  // Only the start is picked: the day is half filled until the range ends.
  const halfStart = mode === 'range' && !!draft.start && !draft.end;

  const status = (() => {
    if (mode === 'single')
      return draft.start ? formatDayLabel(draft.start, language, { long: true }) : t('dates.pickDay');
    if (!draft.start) return t('dates.pickStart');
    if (!draft.end) return t('dates.pickEnd');
    const span = differenceInCalendarDays(parseDayDate(draft.end), parseDayDate(draft.start));
    const count =
      countUnit === 'nights'
        ? span === 1
          ? t('reservations.oneNight')
          : t('reservations.nights').replace('{n}', String(span))
        : span === 0
          ? t('dates.oneDay')
          : t('trip.dayCount').replace('{n}', String(span + 1));
    return `${formatDayRangeLabel(draft.start, draft.end, language)} · ${count}`;
  })();

  return (
    <BottomSheet visible={visible} title={title} hint={hint} onClose={onClose}>
      <View style={styles.monthRow}>
        <Pressable
          onPress={() => setMonth(addMonths(month, -1))}
          disabled={!canPrev}
          hitSlop={10}
          accessibilityRole="button"
          style={!canPrev && styles.hidden}
        >
          <IconSymbol name="chevron.left" size={22} color={theme.text} />
        </Pressable>
        <ThemedText type="smallBold" style={styles.monthName}>
          {format(month, 'LLLL yyyy', { locale })}
        </ThemedText>
        <Pressable
          onPress={() => setMonth(addMonths(month, 1))}
          disabled={!canNext}
          hitSlop={10}
          accessibilityRole="button"
          style={!canNext && styles.hidden}
        >
          <IconSymbol name="chevron.right" size={22} color={theme.text} />
        </Pressable>
      </View>

      <View style={styles.row}>
        {weekdays.map((w, i) => (
          <ThemedText key={i} style={styles.weekday} themeColor="textSecondary">
            {w}
          </ThemedText>
        ))}
      </View>

      <View style={styles.grid}>
        {weeks.map((week, w) => (
          <View key={w} style={styles.row}>
            {week.map((day, i) => {
              if (!day) return <View key={`e${i}`} style={styles.cell} />;
              const enabled = day >= minDate && day <= maxDate;
              const isStart = day === draft.start;
              const isEnd = day === draft.end;
              const inRange = !!draft.start && !!draft.end && day > draft.start && day < draft.end;
              const half = halfStart && isStart;
              const selected = (isStart || isEnd) && !half;
              return (
                <View key={day} style={styles.cell}>
                  {/* The band joining the start and the end. */}
                  {draft.start !== draft.end && (inRange || (isStart && draft.end) || isEnd) && (
                    <View
                      style={[
                        styles.band,
                        { backgroundColor: theme.primarySoft },
                        isStart && styles.bandStart,
                        isEnd && styles.bandEnd,
                      ]}
                    />
                  )}
                  <Pressable
                    onPress={() => pick(day)}
                    disabled={!enabled}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selected || half, disabled: !enabled }}
                    // Every day keeps the same views and border width; only colours
                    // change. Adding or clipping views on tap left Android drawing
                    // stale days (missing numbers) until the month was redrawn.
                    style={[
                      styles.day,
                      {
                        backgroundColor: selected ? theme.primary : 'transparent',
                        borderColor: selected || half ? theme.primary : 'transparent',
                      },
                    ]}
                  >
                    <View
                      pointerEvents="none"
                      style={[styles.halfFill, { backgroundColor: half ? theme.primary : 'transparent' }]}
                    />
                    <ThemedText
                      style={[
                        styles.dayText,
                        { color: selected ? theme.onPrimary : enabled ? theme.text : theme.textSecondary },
                        !enabled && styles.disabled,
                      ]}
                    >
                      {Number(day.slice(8))}
                    </ThemedText>
                    {day === today && (
                      <View
                        pointerEvents="none"
                        style={[styles.today, { backgroundColor: selected ? theme.onPrimary : theme.primary }]}
                      />
                    )}
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <ThemedText
        type="smallBold"
        style={styles.status}
        themeColor={complete ? undefined : 'textSecondary'}
        accessibilityLiveRegion="polite"
      >
        {status}
      </ThemedText>

      <Button title={t('common.done')} onPress={() => onConfirm(draft)} disabled={!complete} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 8,
  },
  monthName: {
    fontSize: 16,
    textTransform: 'capitalize',
  },
  hidden: {
    opacity: 0,
  },
  row: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
    marginBottom: 4,
  },
  grid: {
    marginBottom: 8,
  },
  cell: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 4,
    bottom: 4,
  },
  bandStart: {
    left: '50%',
  },
  bandEnd: {
    right: '50%',
  },
  day: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The left half of the start day while the end is still to pick.
  halfFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 17,
    height: 34,
    borderTopLeftRadius: 17,
    borderBottomLeftRadius: 17,
  },
  // A dot under today's number.
  today: {
    position: 'absolute',
    bottom: 3,
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  status: {
    textAlign: 'center',
    marginBottom: 12,
    minHeight: 20,
  },
  dayText: {
    fontSize: 15,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.35,
  },
});
