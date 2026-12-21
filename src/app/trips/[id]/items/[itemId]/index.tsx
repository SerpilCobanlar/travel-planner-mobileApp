import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { DayPickerModal } from '@/components/DayPickerModal';
import { ThemedText } from '@/components/themed-text';
import { AttachmentList, AttachmentSection } from '@/components/trip/AttachmentList';
import { DirectionsButton } from '@/components/trip/TodayPlanCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { showDialog } from '@/components/ui/Dialog';
import { CategoryIconView, IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { Toast, useToast } from '@/components/ui/Toast';
import { categoryForType, iconForType } from '@/constants/categories';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, formatTimeRange, toTimeString } from '@/lib/date';
import Mapbox, { initializeMapbox } from '@/lib/mapbox';
import { useIsOnline } from '@/lib/network';
import { useTripAttachments } from '@/lib/queries/attachments';
import { useDaySchedule } from '@/lib/queries/daySchedule';
import { useAddIdeaToDay, useMovePlanToIdeas } from '@/lib/queries/ideas';
import { useTripItemSecrets } from '@/lib/queries/itemSecrets';
import { useMoveTripItem } from '@/lib/queries/planOrder';
import {
  NoRowsAffectedError,
  useDeleteTripItem,
  useMyTripRole,
  useTripDays,
  useTripItems,
  type TripDay,
} from '@/lib/queries/trips';
import { isReservation, isStay } from '@/lib/reservations';
import { readRoute, stopLabel } from '@/lib/transportRoute';
import { formatDuration, readFields, readPlace } from '@/lib/validation/tripItem';
import { useTranslation, type TranslationKey } from '@/localization';

initializeMapbox();

/** A name the user typed for an "other" subtype (#117), shown instead of "Other". */
function customTypeOf(details: unknown): string | null {
  const value = details && typeof details === 'object' ? (details as Record<string, unknown>).customType : null;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Everything about one plan or idea on one screen (#119). Opened by tapping
 * its card; editors edit, delete and move it from here. Reservations keep
 * their own screen (#76).
 */
export default function PlanDetailScreen() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const router = useRouter();
  const { t, language } = useTranslation();
  const theme = useTheme();
  const { user } = useAuth();
  const online = useIsOnline();
  const { toast, show: showToast } = useToast();
  const [moving, setMoving] = useState(false);

  const daysQuery = useTripDays(id);
  const itemsQuery = useTripItems(id);
  const roleQuery = useMyTripRole(id, user?.id);
  const secretsQuery = useTripItemSecrets(id);
  const attachmentsQuery = useTripAttachments(id);
  const deleteItem = useDeleteTripItem(id);
  const moveItem = useMoveTripItem(id);
  const moveToIdeas = useMovePlanToIdeas(id);
  const addToDay = useAddIdeaToDay(id);

  const days = useMemo(() => daysQuery.data ?? [], [daysQuery.data]);
  const item = itemsQuery.data?.find((i) => i.id === itemId);
  const day = days.find((d) => d.id === item?.trip_day_id) ?? null;
  const isIdea = !!item && !item.trip_day_id;
  const dayItems = useMemo(
    () => (itemsQuery.data ?? []).filter((i) => day && i.trip_day_id === day.id && !isStay(i)),
    [itemsQuery.data, day]
  );
  // The same time flow as the day screen (#72), so the times match.
  const { schedule, travelMode } = useDaySchedule(day, dayItems);
  const canEdit = online && (roleQuery.data === 'owner' || roleQuery.data === 'editor');

  const showError = (err: Error, key: 'item.deleteError' | 'item.moveError' | 'ideas.moveError') => {
    if (err instanceof NoRowsAffectedError) showDialog(t('auth.error'), t('common.noPermission'));
    else {
      console.error('PLAN_DETAIL_ERROR', err);
      showDialog(t('auth.error'), t(key));
    }
  };

  if (!item) {
    const loading = itemsQuery.isPending || daysQuery.isPending;
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('planDetail.title') }} />
        <View style={styles.center}>
          {loading ? (
            <ActivityIndicator size="large" color={theme.primary} />
          ) : (
            <ThemedText themeColor="textSecondary">{t('planDetail.gone')}</ThemedText>
          )}
        </View>
      </Screen>
    );
  }

  const category = categoryForType(item.type);
  const typeLabel = customTypeOf(item.details) ?? t(`item.types.${item.type}` as TranslationKey);
  const fields = { ...readFields(item.details), ...secretsQuery.data?.get(item.id) };
  const place = readPlace(item.details);
  const route = category.key === 'transport' ? readRoute(item.details) : null;
  const hasLocation = item.latitude !== null && item.longitude !== null;
  const textFields = category.fields.filter(
    (f) =>
      f.kind === 'text' && typeof fields[f.key] === 'string' && !(route?.from && (f.key === 'from' || f.key === 'to'))
  );
  const ticketRequired = category.fields.some((f) => f.kind === 'boolean' && fields[f.key] === true);
  const attachments = (attachmentsQuery.data ?? []).filter((a) => a.item_id === item.id);

  // "~10:30 - 11:30" from the day's flow, else the plan's own time, else its duration.
  const scheduled = schedule.get(item.id);
  const when = (() => {
    if (scheduled?.start) {
      const range = scheduled.end
        ? `${toTimeString(scheduled.start)} - ${toTimeString(scheduled.end)}`
        : toTimeString(scheduled.start);
      return scheduled.estimated ? `~${range}` : range;
    }
    return formatTimeRange(item.start_at, item.end_at);
  })();
  const duration = item.duration_minutes ? formatDuration(item.duration_minutes, t) : '';

  const editPath = isIdea
    ? `/trips/${id}/ideas/${item.id}/edit`
    : isReservation(item)
      ? `/trips/${id}/reservations/${item.id}`
      : `/trips/${id}/days/${item.trip_day_id}/items/${item.id}/edit`;

  const handleDelete = () =>
    showDialog(t('item.deletePlan'), t('item.deleteConfirm'), [
      { text: t('item.cancel'), style: 'cancel' },
      {
        text: t('item.delete'),
        style: 'destructive',
        // The list drops it right away (optimistic); leave before this screen sees it gone.
        onPress: () => {
          router.back();
          deleteItem.mutate(item.id, { onError: (err) => showError(err, 'item.deleteError') });
        },
      },
    ]);

  const handlePickDay = (toDay: TripDay) => {
    setMoving(false);
    if (isIdea) {
      addToDay.add(item, toDay.id, { onError: (err) => showError(err, 'ideas.moveError') });
      showToast({
        title: t('planDetail.addedToDay'),
        description: t('trip.day') + ' ' + toDay.day_number,
        icon: 'checkmark',
      });
      return;
    }
    if (!day || toDay.id === day.id) return;
    moveItem.move({ item, fromDay: day, toDay }, { onError: (err) => showError(err, 'item.moveError') });
    showToast({ title: t('planDetail.moved'), description: t('trip.day') + ' ' + toDay.day_number, icon: 'checkmark' });
  };

  const handleMoveToIdeas = () => {
    setMoving(false);
    moveToIdeas.move(item, { onError: (err) => showError(err, 'item.moveError') });
    showToast({ title: t('ideas.movedTitle'), description: t('ideas.movedText'), icon: 'lightbulb' });
  };

  // A day's plans are shared, so a private idea asks first (#73).
  const startMoving = () => {
    if (!(isIdea && item.is_private)) {
      setMoving(true);
      return;
    }
    showDialog(t('ideas.makeSharedTitle'), t('ideas.makeSharedText'), [
      { text: t('item.cancel'), style: 'cancel' },
      { text: t('ideas.continue'), onPress: () => setMoving(true) },
    ]);
  };

  const headerButton = (icon: IconSymbolName, label: string, onPress: () => void, color: string) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <IconSymbol name={icon} size={22} color={color} />
    </Pressable>
  );

  const row = (icon: IconSymbolName, label: string, value: React.ReactNode) => (
    <View style={styles.infoRow}>
      <IconSymbol name={icon} size={18} color={theme.textSecondary} />
      <View style={styles.infoText}>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
        {typeof value === 'string' ? <ThemedText type="smallBold">{value}</ThemedText> : value}
      </View>
    </View>
  );

  return (
    <Screen safeArea="bottom" padded={false}>
      <Stack.Screen
        options={{
          title: isIdea ? t('planDetail.ideaTitle') : t('planDetail.title'),
          headerRight: canEdit
            ? () => (
                <View style={styles.headerActions}>
                  {headerButton('pencil', t('item.edit'), () => router.push(editPath as never), theme.primary)}
                  {headerButton('trash', t('item.delete'), handleDelete, theme.error)}
                </View>
              )
            : undefined,
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.badge, { backgroundColor: category.color + '1F' }]}>
          <CategoryIconView icon={iconForType(item.type)} size={16} color={category.color} filled />
          <ThemedText type="smallBold" style={{ color: category.color }}>
            {typeLabel}
          </ThemedText>
        </View>
        <ThemedText type="subtitle" style={styles.title}>
          {item.title}
        </ThemedText>
        {item.is_private ? (
          <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
            <IconSymbol name="lock" size={12} color={theme.text} />
            <ThemedText type="small">{t('ideas.onlyMe')}</ThemedText>
          </View>
        ) : null}

        <Card style={styles.card}>
          {row(
            isIdea ? 'lightbulb' : 'calendar',
            isIdea ? t('planDetail.where') : t('trip.day'),
            isIdea
              ? t('planDetail.inIdeas')
              : day
                ? `${day.day_number} · ${formatDayLabel(day.day_date, language)}`
                : ''
          )}
          {when
            ? row('clock', scheduled?.estimated ? t('planDetail.whenEstimated') : t('planDetail.when'), when)
            : null}
          {duration && !(scheduled?.end || item.end_at) ? row('timer', t('item.duration'), duration) : null}
          {item.cost !== null && item.currency !== null
            ? row('creditcard', t('planDetail.cost'), `${item.cost} ${item.currency}`)
            : null}
        </Card>

        {hasLocation ? (
          <Card style={styles.card}>
            <Pressable
              onPress={() => router.push(`/trips/${id}/items/${item.id}/place`)}
              accessibilityRole="button"
              accessibilityLabel={t('planDetail.showPlace')}
              style={[styles.miniMap, { borderColor: theme.border }]}
            >
              <Mapbox.MapView
                style={StyleSheet.absoluteFill}
                scrollEnabled={false}
                zoomEnabled={false}
                rotateEnabled={false}
                pitchEnabled={false}
                scaleBarEnabled={false}
                logoEnabled={false}
                attributionPosition={{ bottom: 4, right: 4 }}
              >
                <Mapbox.Camera
                  centerCoordinate={[item.longitude!, item.latitude!]}
                  zoomLevel={14}
                  animationDuration={0}
                />
                <Mapbox.PointAnnotation id="place" coordinate={[item.longitude!, item.latitude!]}>
                  <View style={[styles.pin, { backgroundColor: category.color, borderColor: theme.background }]}>
                    <CategoryIconView icon={iconForType(item.type)} size={14} color="#FFFFFF" filled />
                  </View>
                </Mapbox.PointAnnotation>
              </Mapbox.MapView>
            </Pressable>
            {route?.from || route?.to ? (
              <ThemedText type="smallBold" style={styles.placeName}>
                {`${route.from ? stopLabel(route.from) : '…'} → ${route.to ? stopLabel(route.to) : '…'}`}
              </ThemedText>
            ) : place ? (
              <View style={styles.placeName}>
                <ThemedText type="smallBold">{place.name}</ThemedText>
                {place.address ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {place.address}
                  </ThemedText>
                ) : null}
              </View>
            ) : null}
            <View style={styles.placeActions}>
              <Button
                title={t('planDetail.showPlace')}
                icon="map"
                variant="outline"
                onPress={() => router.push(`/trips/${id}/items/${item.id}/place`)}
                style={styles.flex}
              />
              <DirectionsButton item={item} travelMode={travelMode} compact />
            </View>
          </Card>
        ) : null}

        {textFields.length > 0 || ticketRequired ? (
          <Card style={styles.card}>
            <ThemedText type="smallBold" style={styles.sectionTitle}>
              {t('planDetail.details')}
            </ThemedText>
            {textFields.map((f) => (
              <View key={f.key} style={[styles.fieldRow, { borderTopColor: theme.border }]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t(`item.fields.${f.key}` as TranslationKey)}
                </ThemedText>
                <ThemedText type="smallBold" style={styles.fieldValue}>
                  {fields[f.key] as string}
                </ThemedText>
              </View>
            ))}
            {ticketRequired ? (
              <View style={[styles.fieldRow, { borderTopColor: theme.border }]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('item.fields.ticketRequired')}
                </ThemedText>
                <IconSymbol name="checkmark" size={16} color={theme.primary} />
              </View>
            ) : null}
          </Card>
        ) : null}

        {item.notes ? (
          <Card style={styles.card}>
            <ThemedText type="smallBold" style={styles.sectionTitle}>
              {t('planDetail.notes')}
            </ThemedText>
            <ThemedText>{item.notes}</ThemedText>
          </Card>
        ) : null}

        {attachments.length > 0 || canEdit ? (
          <AttachmentSection>
            <AttachmentList tripId={id} itemId={item.id} attachments={attachments} canEdit={canEdit} />
          </AttachmentSection>
        ) : null}

        {canEdit && days.length > 0 ? (
          <Button
            title={isIdea ? t('ideas.addToDay') : t('planDetail.moveToDay')}
            icon={isIdea ? 'plus' : 'calendar'}
            variant="outline"
            onPress={startMoving}
            style={styles.moveButton}
          />
        ) : null}
      </ScrollView>

      <Toast toast={toast} />

      <DayPickerModal
        visible={moving}
        title={isIdea ? t('ideas.addToDay') : t('item.moveTitle')}
        days={days}
        disabledDayId={day?.id}
        onSelect={handlePickDay}
        onClose={() => setMoving(false)}
        extraOption={
          isIdea
            ? undefined
            : {
                label: t('ideas.moveToIdeas'),
                hint: item.start_at ? t('ideas.moveToIdeasFixedHint') : undefined,
                onPress: handleMoveToIdeas,
              }
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  pressed: {
    opacity: 0.6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  title: {
    marginTop: -2,
  },
  card: {
    padding: 14,
    gap: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoText: {
    flex: 1,
  },
  miniMap: {
    height: 150,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  pin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeName: {
    gap: 2,
  },
  placeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flex: {
    flex: 1,
  },
  sectionTitle: {
    marginBottom: -4,
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  fieldValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
  moveButton: {
    marginTop: 4,
  },
});
