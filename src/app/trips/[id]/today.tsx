/**
 * Today during a trip (#77): what's on now and next with directions, the
 * rest of today's plans, tonight's stay, and on a free day ideas from the pool.
 *
 * Distances are straight-line from where the user is; the location is only
 * read when permission was already given, otherwise the user can ask for it.
 */
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { StayLines } from '@/components/trip/StayLines';
import { DirectionsButton, scheduleText, TodayPlanCard, useDistanceText } from '@/components/trip/TodayPlanCard';
import { tripTimingLabel } from '@/components/trip/TripTimingBadge';
import { Button } from '@/components/ui/Button';
import { showDialog } from '@/components/ui/Dialog';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { categoryForType, iconForType } from '@/constants/categories';
import { Radii } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useMyLocation, type MyLocation } from '@/hooks/use-my-location';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, tripTiming } from '@/lib/date';
import type { GoogleTravelMode } from '@/lib/googleMaps';
import { useDaySchedule } from '@/lib/queries/daySchedule';
import { useTripWeather } from '@/lib/queries/weather';
import { WeatherCard } from '@/components/trip/Weather';
import { useAddIdeaToDay } from '@/lib/queries/ideas';
import { useMyTripRole, useTrip, useTripDays, useTripItems, type TripItem } from '@/lib/queries/trips';
import { isStay, staysByDay } from '@/lib/reservations';
import type { ScheduledTime } from '@/lib/schedule';
import { distanceMeters, findToday, nowAndNext, planDestination } from '@/lib/today';
import { useTranslation } from '@/localization';
import { useIsOnline } from '@/lib/network';

const MINUTE = 60_000;

/** Nearest first when we know where the user is; others keep their order. */
function byDistance(items: TripItem[], location: MyLocation): TripItem[] {
  if (location.status !== 'granted') return items;
  const d = (item: TripItem) => {
    const place = planDestination(item);
    return place ? distanceMeters(location.coordinate, place) : Infinity;
  };
  return [...items].sort((a, b) => d(a) - d(b));
}

function PlanRow({
  item,
  time,
  past,
  location,
  travelMode,
  action,
}: {
  item: TripItem;
  time?: ScheduledTime;
  past?: boolean;
  location: MyLocation;
  travelMode: GoogleTravelMode;
  action?: React.ReactNode;
}) {
  const theme = useTheme();
  const category = categoryForType(item.type);
  const distance = useDistanceText(item, location);
  const when = scheduleText(time);
  return (
    <View style={[styles.row, { borderBottomColor: theme.border }, past && styles.past]}>
      <CategoryIconView icon={iconForType(item.type)} size={18} color={category.color} />
      <View style={styles.rowText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {item.title}
        </ThemedText>
        {when || distance ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {[when, distance].filter(Boolean).join(' · ')}
          </ThemedText>
        ) : null}
      </View>
      {action}
      {!past && <DirectionsButton item={item} travelMode={travelMode} compact />}
    </View>
  );
}

export default function TodayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, language } = useTranslation();
  const theme = useTheme();
  const { user } = useAuth();

  const tripQuery = useTrip(id);
  const daysQuery = useTripDays(id);
  const itemsQuery = useTripItems(id);
  const roleQuery = useMyTripRole(id, user?.id);
  const addIdea = useAddIdeaToDay(id);
  const { location, request } = useMyLocation();
  useRefreshOnFocus(() => Promise.all([daysQuery.refetch(), itemsQuery.refetch()]));

  // Now moves on while the screen is open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE);
    return () => clearInterval(timer);
  }, []);

  const trip = tripQuery.data;
  const days = daysQuery.data ?? [];
  const allItems = itemsQuery.data ?? [];
  const day = findToday(days, now);
  const items = day ? allItems.filter((i) => i.trip_day_id === day.id && !isStay(i)) : [];
  const ideas = allItems.filter((i) => i.trip_day_id === null);
  const { mode, travelMode, schedule } = useDaySchedule(day, items);
  const todayWeather = useTripWeather(trip, days, allItems).get(day?.id ?? '');
  const stays = day ? staysByDay(allItems, days).get(day.id) : undefined;
  // Offline (#83) the screens show the copy on the phone and can't change anything.
  const online = useIsOnline();
  const canEdit = online && (roleQuery.data === 'owner' || roleQuery.data === 'editor');
  const loading = tripQuery.isPending || daysQuery.isPending || itemsQuery.isPending;

  if (loading || !trip) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('today.title') }} />
        <View style={styles.center}>
          {loading ? (
            <LoadingState />
          ) : (
            <ErrorState
              title={t('trip.fetchError')}
              onRetry={() => Promise.all([tripQuery.refetch(), daysQuery.refetch(), itemsQuery.refetch()])}
            />
          )}
        </View>
      </Screen>
    );
  }

  const timing = tripTiming(trip.start_date, trip.end_date, now);
  const { current, next } = nowAndNext(items, schedule, now);
  const timedPast = (item: TripItem) => {
    const time = schedule.get(item.id);
    const end = time?.end ?? time?.start;
    return !!end && end.getTime() <= now.getTime() && item.id !== current?.id;
  };

  const addToToday = (idea: TripItem) =>
    addIdea.add(idea, day!.id, { onError: () => showDialog(t('auth.error'), t('today.addError')) });

  const locationNote = (() => {
    switch (location.status) {
      case 'unknown':
        return (
          <Pressable
            onPress={request}
            accessibilityRole="button"
            style={({ pressed }) => [styles.locationButton, { borderColor: theme.border }, pressed && styles.pressed]}
          >
            <IconSymbol name="location.fill" size={16} color={theme.primary} />
            <ThemedText type="smallBold" style={{ color: theme.primary }}>
              {t('today.showDistances')}
            </ThemedText>
          </Pressable>
        );
      case 'loading':
        return <ActivityIndicator color={theme.primary} style={styles.locationButton} />;
      case 'denied':
        return (
          <ThemedText type="small" themeColor="textSecondary">
            {t('today.locationDenied')}
          </ThemedText>
        );
      case 'services-off':
        return (
          <ThemedText type="small" themeColor="textSecondary">
            {t('today.locationOff')}
          </ThemedText>
        );
      default:
        return null;
    }
  })();

  const openDay = () => day && router.push(`/trips/${id}/days/${day.id}`);

  return (
    <Screen scrollable safeArea="bottom">
      <Stack.Screen options={{ title: t('today.title') }} />

      <View style={styles.header}>
        <ThemedText type="subtitle" numberOfLines={2}>
          {trip.title}
        </ThemedText>
        <ThemedText themeColor="textSecondary">
          {[day ? formatDayLabel(day.day_date, language, { long: true }) : null, tripTimingLabel(timing, t)]
            .filter(Boolean)
            .join(' · ')}
        </ThemedText>
      </View>

      {!day ? (
        <ThemedText themeColor="textSecondary">{t('today.notTripDay')}</ThemedText>
      ) : (
        <>
          {todayWeather ? <WeatherCard weather={todayWeather} date={day.day_date} style={styles.section} /> : null}

          {stays ? (
            <View style={styles.section}>
              <StayLines stays={stays} />
            </View>
          ) : null}

          {locationNote ? <View style={styles.section}>{locationNote}</View> : null}

          {mode === 'planned' && (
            <View style={[styles.section, styles.cards]}>
              {current && (
                <TodayPlanCard
                  item={current}
                  time={schedule.get(current.id)}
                  label={t('today.now')}
                  location={location}
                  travelMode={travelMode}
                  onPress={openDay}
                />
              )}
              {next && (
                <TodayPlanCard
                  item={next}
                  time={schedule.get(next.id)}
                  label={t('today.next')}
                  location={location}
                  travelMode={travelMode}
                  onPress={openDay}
                />
              )}
              {!current && !next && items.length > 0 && (
                <ThemedText themeColor="textSecondary">{t('today.dayDone')}</ThemedText>
              )}
            </View>
          )}

          {mode === 'list' && (
            <ThemedText themeColor="textSecondary" style={styles.section}>
              {location.status === 'granted' ? t('today.listDayNearest') : t('today.listDay')}
            </ThemedText>
          )}
          {mode === 'free' && (
            <ThemedText themeColor="textSecondary" style={styles.section}>
              {t('today.freeDay')}
            </ThemedText>
          )}

          <View style={styles.section}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
              {t('today.todaysPlan').toLocaleUpperCase(language)}
            </ThemedText>
            {items.length === 0 ? (
              <EmptyState
                compact
                icon="calendar"
                title={t('today.emptyTitle')}
                text={t('today.emptyText')}
                action={
                  canEdit
                    ? { title: t('item.addPlan'), onPress: () => router.push(`/trips/${id}/days/${day.id}/new-item`) }
                    : undefined
                }
              />
            ) : (
              (mode === 'list' ? byDistance(items, location) : items).map((item) => (
                <PlanRow
                  key={item.id}
                  item={item}
                  time={schedule.get(item.id)}
                  past={mode === 'planned' && timedPast(item)}
                  location={location}
                  travelMode={travelMode}
                />
              ))
            )}
          </View>

          {mode === 'free' && ideas.length > 0 && (
            <View style={styles.section}>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
                {t('today.suggestions').toLocaleUpperCase(language)}
              </ThemedText>
              {byDistance(ideas, location).map((idea) => (
                <PlanRow
                  key={idea.id}
                  item={idea}
                  location={location}
                  travelMode={travelMode}
                  action={
                    canEdit ? (
                      <Pressable
                        onPress={() => addToToday(idea)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('today.addToday')}: ${idea.title}`}
                        style={({ pressed }) => [
                          styles.addButton,
                          { borderColor: theme.primary },
                          pressed && styles.pressed,
                        ]}
                      >
                        <IconSymbol name="plus" size={14} color={theme.primary} />
                        <ThemedText type="smallBold" style={{ color: theme.primary }}>
                          {t('today.addToday')}
                        </ThemedText>
                      </Pressable>
                    ) : null
                  }
                />
              ))}
            </View>
          )}

          <Button title={t('today.openDay')} onPress={openDay} variant="outline" style={styles.section} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingTop: 80,
    alignItems: 'center',
  },
  header: {
    gap: 2,
  },
  section: {
    marginTop: 16,
  },
  sectionTitle: {
    marginBottom: 6,
  },
  cards: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  past: {
    opacity: 0.45,
  },
  locationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: Radii.control,
    borderWidth: 1,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
