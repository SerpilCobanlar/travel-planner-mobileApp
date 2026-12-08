import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { tripTiming, type TripTiming } from '@/lib/date';
import { useTranslation, type TranslationKey } from '@/localization';

type T = (key: TranslationKey) => string;

/** "12 gün kaldı", "Yarın başlıyor", "3. gün / 7" or "Tamamlandı" (#70). */
export function tripTimingLabel(timing: TripTiming, t: T): string {
  switch (timing.kind) {
    case 'upcoming':
      return timing.daysLeft === 1 ? t('tripMeta.tomorrow') : t('tripMeta.daysLeft').replace('{n}', String(timing.daysLeft));
    case 'ongoing':
      return t('tripMeta.dayOf').replace('{n}', String(timing.dayNumber)).replace('{total}', String(timing.totalDays));
    case 'past':
      return t('tripMeta.finished');
  }
}

/**
 * Countdown pill for trip cards and the trip header. `onImage` is the
 * translucent version for use on top of a cover photo.
 */
export function TripTimingBadge({
  start,
  end,
  onImage = false,
  style,
}: {
  start: string;
  end: string;
  onImage?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const timing = tripTiming(start, end);

  const colors = onImage
    ? { bg: timing.kind === 'ongoing' ? theme.accent : 'rgba(0,0,0,0.45)', fg: timing.kind === 'ongoing' ? theme.accentInk : '#FFFFFF' }
    : timing.kind === 'ongoing'
      ? { bg: theme.accent, fg: theme.accentInk }
      : timing.kind === 'upcoming'
        ? { bg: theme.primarySoft, fg: theme.primary }
        : { bg: theme.backgroundElement, fg: theme.textSecondary };

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }, style]}>
      <ThemedText style={[styles.text, { color: colors.fg }]}>{tripTimingLabel(timing, t)}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  text: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
  },
});
