import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CategoryIconView } from '@/components/ui/IconSymbol';
import { CATEGORIES } from '@/constants/categories';
import type { TripItem } from '@/lib/queries/trips';
import { readStay, type DayStays } from '@/lib/reservations';
import { usePreferences } from '@/context/PreferencesContext';
import { useTranslation } from '@/localization';

/** The stay brown, lightened to stay readable as text on dark (#129). */
const DARK_STAY = '#D2A679';

/**
 * Stays on a day (#76): "Check-in: X · 15:00", "Tonight: X" and
 * "Check-out: X · 11:00". Stays aren't plans in the day's flow, so this is
 * where a day shows them. `compact` (day cards) shows only tonight's stay.
 */
export function StayLines({
  stays,
  compact = false,
  onPress,
}: {
  stays: DayStays | undefined;
  compact?: boolean;
  onPress?: (item: TripItem) => void;
}) {
  const { t } = useTranslation();
  const { activeTheme } = usePreferences();
  if (!stays) return null;
  const { icon } = CATEGORIES.stay;
  const color = activeTheme === 'dark' ? DARK_STAY : CATEGORIES.stay.color;

  const lines: { key: string; item: TripItem; text: string; time: string | null; kind: 'in' | 'night' | 'out' }[] = [];
  if (!compact) {
    for (const item of stays.checkOuts) {
      lines.push({
        key: `out-${item.id}`,
        item,
        kind: 'out',
        text: t('reservations.checkOut').replace('{name}', item.title),
        time: readStay(item.details).checkOutTime,
      });
    }
    for (const item of stays.checkIns) {
      lines.push({
        key: `in-${item.id}`,
        item,
        kind: 'in',
        text: t('reservations.checkIn').replace('{name}', item.title),
        time: readStay(item.details).checkInTime,
      });
    }
  }
  // On the check-in day the check-in line already names tonight's stay.
  if (stays.tonight && (compact || !stays.checkIns.some((i) => i.id === stays.tonight!.id))) {
    lines.push({
      key: `night-${stays.tonight.id}`,
      item: stays.tonight,
      kind: 'night',
      text: t('reservations.tonight').replace('{name}', stays.tonight.title),
      time: null,
    });
  }
  if (lines.length === 0) return null;

  return (
    <View style={styles.container}>
      {lines.map((line) => (
        <Pressable
          key={line.key}
          onPress={onPress ? () => onPress(line.item) : undefined}
          disabled={!onPress}
          accessibilityRole={onPress ? 'button' : undefined}
          style={({ pressed }) => [styles.line, { backgroundColor: color + '1A' }, pressed && styles.pressed]}
        >
          {line.kind === 'night' ? (
            <CategoryIconView icon={icon} size={14} color={color} filled />
          ) : (
            <Ionicons name={line.kind === 'in' ? 'log-in-outline' : 'log-out-outline'} size={16} color={color} />
          )}
          <ThemedText type="smallBold" style={[styles.text, { color }]} numberOfLines={1}>
            {line.text}
          </ThemedText>
          {line.time ? <ThemedText style={[styles.time, { color }]}>{line.time}</ThemedText> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
    marginBottom: 8,
    alignItems: 'flex-start',
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  text: {
    flexShrink: 1,
    fontSize: 13,
  },
  time: {
    fontSize: 13,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.6,
  },
});
