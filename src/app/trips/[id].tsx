import React from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator, Pressable } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { useAuth } from '@/context/AuthContext';
import { formatDayRangeLabel } from '@/lib/date';
import { useMyTripRole, useTrip, useTripDays, useTripItems } from '@/lib/queries/trips';
import { useTripWeather } from '@/lib/queries/weather';
import { ShareSheet } from '@/components/trip/ShareSheet';
import { shareOutline } from '@/lib/tripShare';
import { useTripRealtime } from '@/lib/queries/tripRealtime';
import TripDayCard from '@/components/TripDayCard';
import { TripTabBar, type TripTabItem } from '@/components/trip/TripTabBar';
import { IdeasPanel } from '@/components/trip/IdeasPanel';
import { ChecklistPanel } from '@/components/trip/ChecklistPanel';
import { ReservationsPanel } from '@/components/trip/ReservationsPanel';
import { TripMapPanel } from '@/components/trip/TripMapPanel';
import { isStay, staysByDay } from '@/lib/reservations';
import { TripCoverImage } from '@/components/trip/TripCoverImage';
import { TripTimingBadge } from '@/components/trip/TripTimingBadge';
import { parseCover } from '@/lib/tripCover';
import { useIsOnline } from '@/lib/network';

// Members open from the header instead of a tab: they're needed less often.
type TripTab = 'plan' | 'map' | 'ideas' | 'reservations' | 'list';
// Visitors of a public trip only see its plan and map; the rest is for members.
const PUBLIC_TABS: readonly TripTab[] = ['plan', 'map'];

/**
 * Trip screen (#68): a short summary on top and tabs for the trip's parts.
 * Members and editing are icons in the header.
 * The selected tab is kept in the `tab` URL param so links can open a tab.
 */
export default function TripDetailScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const router = useRouter();
  const { t, language } = useTranslation();
  const theme = useTheme();
  const { user } = useAuth();

  const tripQuery = useTrip(id);
  const daysQuery = useTripDays(id);
  const itemsQuery = useTripItems(id);
  const roleQuery = useMyTripRole(id, user?.id);

  const trip = tripQuery.data ?? null;
  const days = daysQuery.data ?? [];
  const allItems = itemsQuery.data ?? [];
  const role = roleQuery.data ?? null;
  // Share the trip as text or PDF (#81).
  const [shareOpen, setShareOpen] = React.useState(false);
  const weather = useTripWeather(trip, days, allItems);
  // Offline (#83) the screens show the copy on the phone and can't change anything.
  const online = useIsOnline();
  const canEdit = online && (role === 'owner' || role === 'editor');
  const loading = tripQuery.isPending || daysQuery.isPending;
  // Data on screen (e.g. the copy kept offline, #83) wins over a failed refresh.
  const error =
    (tripQuery.error && !tripQuery.data) ||
    (daysQuery.error && !daysQuery.data) ||
    (itemsQuery.error && !itemsQuery.data)
      ? t('trip.fetchError')
      : null;

  useRefreshOnFocus(() => Promise.all([tripQuery.refetch(), daysQuery.refetch(), itemsQuery.refetch()]));
  // Other members' changes show up live (#69). This screen stays mounted under
  // the day, map and edit screens, so they get the updates too.
  useTripRealtime(id);

  const tabs: TripTabItem<TripTab>[] = (
    [
      { key: 'plan', label: t('tripTabs.plan'), icon: 'calendar.day.timeline.left' },
      { key: 'map', label: t('tripTabs.map'), icon: 'map' },
      { key: 'ideas', label: t('tripTabs.ideas'), icon: 'lightbulb' },
      { key: 'reservations', label: t('tripTabs.reservations'), icon: 'ticket' },
      { key: 'list', label: t('tripTabs.list'), icon: 'checklist' },
    ] satisfies TripTabItem<TripTab>[]
  ).filter((item) => role !== null || PUBLIC_TABS.includes(item.key));

  const selected: TripTab = tabs.some((item) => item.key === tab) ? (tab as TripTab) : 'plan';
  const selectTab = (key: TripTab) => router.setParams({ tab: key });

  // Any member can see who's on the trip; inviting/managing happens there (owner).
  const headerRight =
    role !== null
      ? () => (
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setShareOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t('share.title')}
              hitSlop={8}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <IconSymbol name="share" size={22} color={theme.primary} />
            </Pressable>
            <Pressable
              onPress={() => router.push(`/trips/${id}/members`)}
              accessibilityRole="button"
              accessibilityLabel={t('tripTabs.members')}
              hitSlop={8}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <IconSymbol name="person.2.fill" size={24} color={theme.primary} />
            </Pressable>
            {canEdit && (
              <Pressable
                onPress={() => router.push(`/trips/${id}/edit`)}
                accessibilityRole="button"
                accessibilityLabel={t('tripTabs.edit')}
                hitSlop={8}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <IconSymbol name="pencil" size={22} color={theme.primary} />
              </Pressable>
            )}
          </View>
        )
      : undefined;

  if (loading && !trip) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('trip.details') }} />
        <View style={styles.center}>
          {online ? (
            <ActivityIndicator size="large" color={theme.primary} />
          ) : (
            // Not kept on the phone (#83): it would wait for the network forever.
            <EmptyState icon="cloud.offline" title={t('states.offlineTitle')} text={t('offline.tripNotSaved')} />
          )}
        </View>
      </Screen>
    );
  }

  if (error || !trip) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('trip.details') }} />
        <View style={styles.center}>
          {error ? (
            <ErrorState
              title={error}
              onRetry={() => Promise.all([tripQuery.refetch(), daysQuery.refetch(), itemsQuery.refetch()])}
            />
          ) : (
            <EmptyState icon="map" title={t('trip.notFound')} />
          )}
        </View>
      </Screen>
    );
  }

  // "Tonight: X" on each day card; stays aren't counted as plans (#76).
  const stays = staysByDay(allItems, days);

  const renderPlan = () => (
    <FlatList
      data={days}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <TripDayCard
          day={item}
          items={allItems.filter((i) => i.trip_day_id === item.id && !isStay(i))}
          stays={stays.get(item.id)}
          weather={weather.get(item.id)}
          onPress={() => router.push(`/trips/${id}/days/${item.id}`)}
        />
      )}
      ListHeaderComponent={
        trip.description ? (
          <ThemedText style={styles.description} themeColor="textSecondary">
            {trip.description}
          </ThemedText>
        ) : null
      }
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
    />
  );

  const renderTab = () => {
    switch (selected) {
      case 'plan':
        return renderPlan();
      case 'map':
        return <TripMapPanel tripId={id} items={allItems} days={days} canEdit={canEdit} />;
      case 'ideas':
        return (
          <IdeasPanel
            tripId={id}
            ideas={allItems.filter((i) => i.trip_day_id === null)}
            days={days}
            canEdit={canEdit}
            userId={user?.id}
          />
        );
      case 'reservations':
        return <ReservationsPanel tripId={id} days={days} items={allItems} canEdit={canEdit} />;
      case 'list':
        // Members only (the tab is hidden from visitors of a public trip).
        return <ChecklistPanel tripId={id} canEdit={canEdit} userId={user?.id} />;
    }
  };

  return (
    <Screen safeArea="bottom" padded={false}>
      {/* The name sits on the cover (#119): in the header a long name hid behind the icons. */}
      <Stack.Screen options={{ title: '', headerRight }} />
      <ShareSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        outline={shareOpen ? shareOutline(trip, days, allItems, t, language) : null}
        hint={t('share.tripHint')}
      />

      {/* Cover header (#70): destination, dates, countdown and visibility. */}
      <TripCoverImage cover={parseCover(trip.cover)} seed={trip.id} credit style={styles.cover}>
        <View style={styles.coverContent}>
          <View style={styles.coverBadges}>
            <TripTimingBadge start={trip.start_date} end={trip.end_date} onImage />
            <View style={styles.visibility}>
              <ThemedText style={styles.visibilityText}>
                {trip.is_public ? t('trip.isPublic') : t('trip.isPrivate')}
              </ThemedText>
            </View>
          </View>
          <ThemedText style={styles.coverTitle} numberOfLines={2}>
            {trip.title}
          </ThemedText>
          {trip.destination_name ? (
            <View style={styles.coverRow}>
              <IconSymbol name="mappin" size={14} color="#FFFFFF" filled />
              <ThemedText style={styles.coverDestination} numberOfLines={1}>
                {trip.destination_name}
              </ThemedText>
            </View>
          ) : null}
          <ThemedText style={styles.coverDates}>
            {formatDayRangeLabel(trip.start_date, trip.end_date, language)}
          </ThemedText>
        </View>
      </TripCoverImage>

      <TripTabBar tabs={tabs} selected={selected} onSelect={selectTab} />

      <View style={styles.body}>{renderTab()}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  cover: {
    minHeight: 180,
  },
  coverContent: {
    padding: 16,
    gap: 4,
  },
  coverBadges: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  visibility: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  visibilityText: {
    color: '#FFFFFF',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  coverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  coverTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '900',
  },
  coverDestination: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    flexShrink: 1,
  },
  coverDates: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  body: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 40,
  },
  description: {
    marginBottom: 16,
    lineHeight: 22,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  pressed: {
    opacity: 0.6,
  },
});
