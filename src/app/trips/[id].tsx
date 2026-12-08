import React from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator, Pressable } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { useAuth } from '@/context/AuthContext';
import { formatDayRange } from '@/lib/date';
import { useMyTripRole, useTrip, useTripDays, useTripItems } from '@/lib/queries/trips';
import { useTripRealtime } from '@/lib/queries/tripRealtime';
import TripDayCard from '@/components/TripDayCard';
import { TripTabBar, type TripTabItem } from '@/components/trip/TripTabBar';
import { ComingSoonPanel } from '@/components/trip/ComingSoonPanel';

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
  const { t } = useTranslation();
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
  const canEdit = role === 'owner' || role === 'editor';
  const loading = tripQuery.isPending || daysQuery.isPending;
  const error = tripQuery.error || daysQuery.error || itemsQuery.error ? t('trip.fetchError') : null;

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
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </Screen>
    );
  }

  if (error || !trip) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('trip.details') }} />
        <View style={styles.center}>
          <ThemedText style={styles.errorText} themeColor="error">
            {error || t('trip.notFound')}
          </ThemedText>
        </View>
      </Screen>
    );
  }

  const badgeColor = trip.is_public ? theme.primary : theme.textSecondary;

  const renderPlan = () => (
    <FlatList
      data={days}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <TripDayCard
          day={item}
          items={allItems.filter((i) => i.trip_day_id === item.id)}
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
        return <ComingSoonPanel icon="map" title={t('tripTabs.mapTitle')} text={t('tripTabs.mapText')} />;
      case 'ideas':
        return <ComingSoonPanel icon="lightbulb" title={t('tripTabs.ideasTitle')} text={t('tripTabs.ideasText')} />;
      case 'reservations':
        return (
          <ComingSoonPanel
            icon="ticket"
            title={t('tripTabs.reservationsTitle')}
            text={t('tripTabs.reservationsText')}
          />
        );
      case 'list':
        return <ComingSoonPanel icon="checklist" title={t('tripTabs.listTitle')} text={t('tripTabs.listText')} />;
    }
  };

  return (
    <Screen safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: trip.title || t('trip.details'), headerRight }} />

      <View style={styles.summary}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          {formatDayRange(trip.start_date, trip.end_date)}
        </ThemedText>
        <View style={[styles.badge, { borderColor: badgeColor }]}>
          <ThemedText style={[styles.badgeText, { color: badgeColor }]}>
            {trip.is_public ? t('trip.isPublic') : t('trip.isPrivate')}
          </ThemedText>
        </View>
      </View>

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
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 4,
  },
  badge: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: 'bold',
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
  errorText: {
    fontSize: 16,
    textAlign: 'center',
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
