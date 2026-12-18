import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, FlatList, Pressable } from 'react-native';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { showDialog } from '@/components/ui/Dialog';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import ReorderableList, { ReorderableListReorderEvent, reorderItems } from 'react-native-reorderable-list';
import { Toast, useToast } from '@/components/ui/Toast';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { formatDayDate } from '@/lib/date';
import { useAuth } from '@/context/AuthContext';
import { ReorderablePlanItem } from '@/components/ReorderablePlanItem';
import { AttachmentList } from '@/components/trip/AttachmentList';
import { StayLines } from '@/components/trip/StayLines';
import { isReservation, isStay, staysByDay } from '@/lib/reservations';
import { useTripAttachments } from '@/lib/queries/attachments';
import { DayPickerModal } from '@/components/DayPickerModal';
import {
  NoRowsAffectedError,
  TripDay,
  TripItem,
  useDeleteTripItem,
  useMyTripRole,
  useTrip,
  useTripDays,
  useTripItems,
  useUpdateTripDay,
  type TripDaySettings,
} from '@/lib/queries/trips';
import { useMoveTripItem, useReorderDayItems } from '@/lib/queries/planOrder';
import { useMovePlanToIdeas } from '@/lib/queries/ideas';
import { pauseTripRealtime } from '@/lib/queries/tripRealtime';
import { useDaySchedule } from '@/lib/queries/daySchedule';
import { useTripWeather } from '@/lib/queries/weather';
import { ShareSheet } from '@/components/trip/ShareSheet';
import { shareOutline } from '@/lib/tripShare';
import { WeatherCard } from '@/components/trip/Weather';
import { isValidDayOrder, renumberDayItems } from '@/lib/planOrder';
import { orderByDistance } from '@/lib/schedule';
import { DayModeControls } from '@/components/trip/DayModeControls';
import { useIsOnline } from '@/lib/network';

export default function DayDetailScreen() {
  const { id, dayId } = useLocalSearchParams<{ id: string; dayId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useTheme();
  const { user } = useAuth();

  // Same cache as the trip screen: opening a day is instant.
  const tripQuery = useTrip(id);
  const daysQuery = useTripDays(id);
  const attachmentsQuery = useTripAttachments(id);
  const itemsQuery = useTripItems(id);
  const roleQuery = useMyTripRole(id, user?.id);
  const deleteItem = useDeleteTripItem(id);
  const reorder = useReorderDayItems(id);
  const moveItem = useMoveTripItem(id);
  const [movingItem, setMovingItem] = useState<TripItem | null>(null);
  const { toast, show: showToast } = useToast();

  // A rejected drop can't be undone inside the list library, so the list is
  // remounted (new key) to snap back, then scrolled to where the user was.
  const [listKey, setListKey] = useState(0);
  // Share this day as text or PDF (#81).
  const [shareOpen, setShareOpen] = useState(false);
  const listRef = useRef<FlatList<TripItem>>(null);
  const scrollY = useSharedValue(0);
  const restoreOffset = useRef(0);
  const onListScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.set(event.contentOffset.y);
    },
  });

  // Another member's change must not refetch the list under a dragged plan (#69).
  const releaseRealtime = useRef<(() => void) | null>(null);
  const startDragPause = () => {
    releaseRealtime.current?.();
    releaseRealtime.current = pauseTripRealtime();
  };
  const endDragPause = () => {
    releaseRealtime.current?.();
    releaseRealtime.current = null;
  };
  const onDragStart = () => {
    'worklet';
    scheduleOnRN(startDragPause);
  };
  const onDragEnd = () => {
    'worklet';
    scheduleOnRN(endDragPause);
  };
  useEffect(() => () => releaseRealtime.current?.(), []);

  useEffect(() => {
    if (listKey === 0) return;
    const frame = requestAnimationFrame(() =>
      listRef.current?.scrollToOffset({ offset: restoreOffset.current, animated: false })
    );
    return () => cancelAnimationFrame(frame);
  }, [listKey]);

  const trip = tripQuery.data ?? null;
  const days = daysQuery.data ?? [];
  // Only a day that belongs to this trip (cross-trip safety)
  const day = days.find((d) => d.id === dayId) ?? null;
  // Already in plan order (timed by time, untimed after their anchor; see planOrder.ts)
  // Stays aren't in the day's flow; they show as check-in / tonight / check-out lines (#76).
  const items = (itemsQuery.data ?? []).filter((i) => i.trip_day_id === dayId && !isStay(i));
  const dayStays = staysByDay(itemsQuery.data ?? [], days).get(dayId);
  // Offline (#83) the screens show the copy on the phone and can't change anything.
  const online = useIsOnline();
  const canEdit = online && (roleQuery.data === 'owner' || roleQuery.data === 'editor');
  const loading = tripQuery.isPending || daysQuery.isPending || itemsQuery.isPending;
  // Data on screen (e.g. the copy kept offline, #83) wins over a failed refresh.
  const error =
    (tripQuery.error && !tripQuery.data) || (daysQuery.error && !daysQuery.data) || (itemsQuery.error && !itemsQuery.data)
      ? t('item.fetchError')
      : null;

  useRefreshOnFocus(() => Promise.all([daysQuery.refetch(), itemsQuery.refetch()]));

  // Day type and time flow (#72)
  const updateDay = useUpdateTripDay(id);
  // Transport plans with a route split the day at their trip leg (#104).
  const { mode, travelMode, routePlan, dayRoute, schedule } = useDaySchedule(day, items);
  const dayWeather = useTripWeather(trip, days, itemsQuery.data ?? []).get(dayId);
  let routeNote: string | null = null;
  if (dayRoute.tooMany) routeNote = t('day.routeTooManyStops');
  else if (dayRoute.canRoute && dayRoute.isError) routeNote = t('day.routeError');
  else if (dayRoute.canRoute && dayRoute.isLoading) routeNote = t('day.routeLoading');

  const changeDay = (values: TripDaySettings) => {
    if (!day) return;
    updateDay.mutate(
      { dayId: day.id, values },
      {
        onError: (err) =>
          err instanceof NoRowsAffectedError
            ? showDialog(t('auth.error'), t('common.noPermission'))
            : showDialog(t('auth.error'), t('day.updateError')),
      }
    );
  };

  // "Turn into planned": order the places by distance, then switch the type.
  const convertToPlanned = () => {
    const updates = renumberDayItems(orderByDistance(items));
    if (updates.length > 0) {
      reorder.mutate(updates, {
        onError: (err) => showWriteError(err, 'item.reorderError', 'REORDER_TRIP_ITEMS_ERROR'),
      });
    }
    changeDay({ mode: 'planned' });
  };

  const handleDeleteItem = (item: TripItem) => {
    // Optimistic: the plan disappears right away and comes back if the delete fails.
    deleteItem.mutate(item.id, {
      onError: (err) => {
        if (err instanceof NoRowsAffectedError) {
          showDialog(t('auth.error'), t('common.noPermission'));
        } else {
          console.error('DELETE_TRIP_ITEM_ERROR', err);
          showDialog(t('auth.error'), t('item.deleteError'));
        }
      },
    });
  };

  const showWriteError = (err: Error, fallbackKey: 'item.reorderError' | 'item.moveError', logTag: string) => {
    if (err instanceof NoRowsAffectedError) {
      showDialog(t('auth.error'), t('common.noPermission'));
    } else {
      console.error(logTag, err);
      showDialog(t('auth.error'), t(fallbackKey));
    }
  };

  const handleReorder = ({ from, to }: ReorderableListReorderEvent) => {
    if (from === to) return;
    const next = reorderItems(items, from, to);
    // Timed plans can't pass each other: snap the list back and explain briefly.
    if (!isValidDayOrder(next)) {
      restoreOffset.current = scrollY.get();
      setListKey((key) => key + 1);
      showToast({ title: t('item.reorderTimedTitle'), description: t('item.reorderTimedBlocked'), icon: 'clock' });
      return;
    }
    const updates = renumberDayItems(next);
    if (updates.length === 0) return;
    reorder.mutate(updates, {
      onError: (err) => showWriteError(err, 'item.reorderError', 'REORDER_TRIP_ITEMS_ERROR'),
    });
  };

  const handleMoveToDay = (toDay: TripDay) => {
    const item = movingItem;
    setMovingItem(null);
    if (!item || !day || toDay.id === day.id) return;
    moveItem.move(
      { item, fromDay: day, toDay },
      { onError: (err) => showWriteError(err, 'item.moveError', 'MOVE_TRIP_ITEM_ERROR') }
    );
  };

  // Back to the idea pool (#73): the plan keeps everything but its fixed time.
  const moveToIdeas = useMovePlanToIdeas(id);
  const handleMoveToIdeas = () => {
    const item = movingItem;
    setMovingItem(null);
    if (!item) return;
    moveToIdeas.move(item, {
      onError: (err) => showWriteError(err, 'item.moveError', 'MOVE_PLAN_TO_IDEAS_ERROR'),
    });
    showToast({ title: t('ideas.movedTitle'), description: t('ideas.movedText'), icon: 'lightbulb' });
  };

  const renderHeader = () => {
    if (!trip || !day) return null;

    const hasLocations = items.some((i) => i.latitude !== null && i.longitude !== null);

    return (
      <View style={styles.headerContainer}>
        <ThemedText style={styles.tripTitle} type="default" themeColor="textSecondary">
          {trip.title}
        </ThemedText>
        
        <View style={styles.dayTitleRow}>
          <ThemedText style={styles.dayNumber} type="title">
            {t('trip.day')} {day.day_number}
          </ThemedText>
          <ThemedText style={styles.dayDate} type="subtitle" themeColor="textSecondary">
            {formatDayDate(day.day_date)}
          </ThemedText>
        </View>

        {dayWeather ? <WeatherCard weather={dayWeather} date={day.day_date} style={styles.weather} /> : null}

        <StayLines
          stays={dayStays}
          onPress={canEdit ? (stay) => router.push(`/trips/${id}/reservations/${stay.id}`) : undefined}
        />

        {day.title && (
          <ThemedText style={styles.dayTitle} type="subtitle">
            {day.title}
          </ThemedText>
        )}

        {day.notes && (
          <ThemedText style={styles.notes} type="default" themeColor="textSecondary">
            {day.notes}
          </ThemedText>
        )}

        <DayModeControls
          day={day}
          canEdit={canEdit}
          locatedCount={routePlan.points.length}
          routeNote={routeNote}
          onChange={changeDay}
          onConvertToPlanned={convertToPlanned}
        />

        {hasLocations && (
          <Button
            title={t('trip.viewOnMap')}
            onPress={() => router.push(`/trips/${id}/days/${dayId}/map`)}
            style={styles.mapButton}
            variant="outline"
          />
        )}

        <View style={[styles.plansHeader, { borderBottomColor: theme.border }]}>
          <ThemedText type="subtitle">{mode === 'free' ? t('day.savedPlans') : t('item.plans')}</ThemedText>
          {canEdit && mode === 'planned' && items.length > 1 && (
            <ThemedText style={styles.reorderHint} type="small" themeColor="textSecondary">
              {t('item.reorderHint')}
            </ThemedText>
          )}
        </View>
      </View>
    );
  };

  const renderEmptyComponent = () => {
    if (loading) return null;
    return (
      <View style={styles.emptyContainer}>
        <ThemedText style={styles.emptyText} themeColor="textSecondary">
          {t('item.emptyDay')}
        </ThemedText>
        {canEdit && (
          <Button
            title={t('item.addPlan')}
            onPress={() => router.push(`/trips/${id}/days/${dayId}/new-item`)}
            style={styles.emptyAddButton}
          />
        )}
      </View>
    );
  };

  if (loading && !day) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('item.dayDetail') }} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </Screen>
    );
  }

  if (error || !day) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('item.dayDetail') }} />
        <View style={styles.center}>
          <ThemedText style={styles.errorText} themeColor="error">
            {error || t('trip.notFound')}
          </ThemedText>
        </View>
      </Screen>
    );
  }

  return (
    <Screen safeArea="bottom" padded={false}>
      <Stack.Screen
        options={{
          title: `${t('trip.day')} ${day.day_number}`,
          headerRight: () => (
            <Pressable
              onPress={() => setShareOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t('share.title')}
              hitSlop={8}
              style={({ pressed }) => pressed && { opacity: 0.6 }}
            >
              <IconSymbol name="share" size={22} color={theme.primary} />
            </Pressable>
          ),
        }}
      />
      <ShareSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        outline={
          shareOpen && trip
            ? shareOutline(trip, days, itemsQuery.data ?? [], t, { dayId: day.id, schedule })
            : null
        }
        hint={t('share.dayHint')}
      />
      <View style={styles.container}>
        <ReorderableList
          key={listKey}
          ref={listRef}
          onScroll={onListScroll}
          data={items}
          keyExtractor={(item) => item.id}
          onReorder={handleReorder}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          dragEnabled={canEdit && mode === 'planned'}
          renderItem={({ item }) => (
            <ReorderablePlanItem
              item={item}
              canEdit={canEdit}
              draggable={mode === 'planned'}
              scheduled={schedule.get(item.id)}
              travelMode={travelMode}
              hideDuration={mode !== 'planned'}
              onEdit={(i) =>
                router.push(
                  isReservation(i)
                    ? `/trips/${id}/reservations/${i.id}`
                    : `/trips/${id}/days/${dayId}/items/${i.id}/edit`
                )
              }
              onDelete={handleDeleteItem}
              // Always offered: besides other days, a plan can go back to the ideas (#73).
              onMove={setMovingItem}
              onShowMap={(i) => router.push(`/trips/${id}/days/${dayId}/map?focusItemId=${i.id}`)}
              attachments={
                <AttachmentList
                  tripId={id}
                  itemId={item.id}
                  attachments={(attachmentsQuery.data ?? []).filter((a) => a.item_id === item.id)}
                  compact
                />
              }
            />
          )}
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={renderEmptyComponent}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />

        {/* Sits above the bottom "Add plan" bar */}
        <Toast toast={toast} bottom={canEdit && items.length > 0 ? 96 : 24} />

        <DayPickerModal
          visible={movingItem !== null}
          title={t('item.moveTitle')}
          days={days}
          disabledDayId={dayId}
          onSelect={handleMoveToDay}
          onClose={() => setMovingItem(null)}
          extraOption={{
            label: t('ideas.moveToIdeas'),
            hint: movingItem?.start_at ? t('ideas.moveToIdeasFixedHint') : undefined,
            onPress: handleMoveToIdeas,
          }}
        />
        
        {canEdit && items.length > 0 && (
          <View style={[styles.fabContainer, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
            <Button
              title={t('item.addPlan')}
              onPress={() => router.push(`/trips/${id}/days/${dayId}/new-item`)}
            />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  weather: {
    marginBottom: 12,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 100, // space for FAB
  },
  headerContainer: {
    marginBottom: 20,
  },
  mapButton: {
    marginBottom: 16,
  },
  tripTitle: {
    fontSize: 14,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dayTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 12,
  },
  dayNumber: {
    fontSize: 28,
    marginRight: 12,
  },
  dayDate: {
    fontSize: 18,
  },
  dayTitle: {
    fontSize: 20,
    marginBottom: 8,
  },
  notes: {
    marginBottom: 16,
    fontStyle: 'italic',
  },
  plansHeader: {
    marginTop: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    marginBottom: 16,
  },
  reorderHint: {
    marginTop: 2,
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 16,
  },
  emptyAddButton: {
    minWidth: 150,
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
  },
  fabContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    borderTopWidth: 1,
  }
});
