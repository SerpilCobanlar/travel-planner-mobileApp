import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { StayLines } from '@/components/trip/StayLines';
import { TodayPlanCard } from '@/components/trip/TodayPlanCard';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { elevation, Radii } from '@/constants/theme';
import { usePreferences } from '@/context/PreferencesContext';
import { useMyLocation } from '@/hooks/use-my-location';
import { useTheme } from '@/hooks/use-theme';
import { useDaySchedule } from '@/lib/queries/daySchedule';
import { useTrip, useTripDays, useTripItems } from '@/lib/queries/trips';
import { useTripWeather } from '@/lib/queries/weather';
import { WeatherBadge } from '@/components/trip/Weather';
import { isStay, staysByDay } from '@/lib/reservations';
import { findToday, nowAndNext } from '@/lib/today';
import { useTranslation } from '@/localization';

/**
 * On the home screen during a trip (#77): what's on now or next, with
 * directions, and tonight's stay. Tapping it opens the Today screen.
 */
export function HomeTodayCard({ tripId, title, caption }: { tripId: string; title: string; caption: string }) {
  const theme = useTheme();
  const { activeTheme } = usePreferences();
  const { t } = useTranslation();
  const router = useRouter();
  const { location } = useMyLocation();
  const tripQuery = useTrip(tripId);
  const daysQuery = useTripDays(tripId);
  const itemsQuery = useTripItems(tripId);

  const days = daysQuery.data ?? [];
  const allItems = itemsQuery.data ?? [];
  const day = findToday(days);
  const items = day ? allItems.filter((i) => i.trip_day_id === day.id && !isStay(i)) : [];
  const { mode, travelMode, schedule } = useDaySchedule(day, items);
  const stays = day ? staysByDay(allItems, days).get(day.id) : undefined;
  const { current, next } = mode === 'planned' ? nowAndNext(items, schedule) : { current: null, next: null };
  const focus = current ?? next;
  const weather = useTripWeather(tripQuery.data, days, allItems).get(day?.id ?? '');

  const openToday = () => router.push(`/trips/${tripId}/today`);

  return (
    <Pressable
      // See Card: square shadows after a theme change (#128).
      key={activeTheme}
      onPress={openToday}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.accent },
        elevation(activeTheme),
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.header}>
        <IconSymbol name="calendar.today" size={20} color={theme.accent} filled />
        <View style={styles.headerText}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {t('today.title')} · {title}
          </ThemedText>
          <View style={styles.captionRow}>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.shrink}>
              {caption}
            </ThemedText>
            {weather ? <WeatherBadge weather={weather} /> : null}
          </View>
        </View>
        <ThemedText type="smallBold" style={{ color: theme.primary }}>
          {t('today.open')}
        </ThemedText>
        <IconSymbol name="chevron.right" size={16} color={theme.primary} />
      </View>

      {focus ? (
        <TodayPlanCard
          item={focus}
          time={schedule.get(focus.id)}
          label={focus === current ? t('today.now') : t('today.next')}
          location={location}
          travelMode={travelMode}
          onPress={openToday}
        />
      ) : day && mode === 'planned' && items.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('today.dayDone')}
        </ThemedText>
      ) : null}

      {stays ? <StayLines stays={stays} compact /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    // Same gap above and below as the greeting panel keeps to the trip list.
    marginBottom: 20,
    padding: 14,
    borderRadius: Radii.card,
    borderWidth: 1.5,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerText: {
    flex: 1,
  },
  captionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  shrink: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.8,
  },
});
