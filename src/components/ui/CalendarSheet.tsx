import { addMonths } from 'date-fns/addMonths';
import { format } from 'date-fns/format';
import { getDaysInMonth } from 'date-fns/getDaysInMonth';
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
import { parseDayDate, toDayString } from '@/lib/date';
import { useTranslation } from '@/localization';

type Range = { start: string | null; end: string | null };

/**
 * A month calendar in a bottom sheet (#76). `single` picks one day, `range`
 * picks a start and an end day (a stay's check-in and check-out, a trip's
 * dates). Only days between `minDate` and `maxDate` can be picked.
 * `allowSameDay` lets a range start and end on one day (a one-day trip):
 * tap the start day again.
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

  // Monday first; getDay() is 0 for Sunday.
  const offset = (month.getDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: getDaysInMonth(month) }, (_, i) =>
      toDayString(new Date(month.getFullYear(), month.getMonth(), i + 1))
    ),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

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
        {cells.map((day, i) => {
          if (!day) return <View key={`e${i}`} style={styles.cell} />;
          const enabled = day >= minDate && day <= maxDate;
          const isStart = day === draft.start;
          const isEnd = day === draft.end;
          const inRange = !!draft.start && !!draft.end && day > draft.start && day < draft.end;
          const selected = isStart || isEnd;
          return (
            <View key={day} style={styles.cell}>
              {/* The band joining check-in and check-out. */}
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
                accessibilityState={{ selected, disabled: !enabled }}
                style={[styles.day, selected && { backgroundColor: theme.primary }]}
              >
                <ThemedText
                  style={[
                    styles.dayText,
                    { color: selected ? theme.onPrimary : enabled ? theme.text : theme.textSecondary },
                    !enabled && styles.disabled,
                  ]}
                >
                  {Number(day.slice(8))}
                </ThemedText>
              </Pressable>
            </View>
          );
        })}
      </View>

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
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
    marginBottom: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 16,
  },
  cell: {
    width: `${100 / 7}%`,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 15,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.35,
  },
});
