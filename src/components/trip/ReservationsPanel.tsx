import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { copyText, systemShowsCopy } from '@/lib/clipboard';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Toast, useToast } from '@/components/ui/Toast';
import { ThemedText } from '@/components/themed-text';
import { AttachmentList } from '@/components/trip/AttachmentList';
import { showDialog } from '@/components/ui/Dialog';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { categoryForType, COPYABLE_FIELDS, iconForType } from '@/constants/categories';
import { elevation, Radii } from '@/constants/theme';
import { usePreferences } from '@/context/PreferencesContext';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, formatTimeRange } from '@/lib/date';
import { useTripAttachments } from '@/lib/queries/attachments';
import { useTripItemSecrets } from '@/lib/queries/itemSecrets';
import { useDeleteTripItem, useTrip, type TripDay, type TripItem } from '@/lib/queries/trips';
import { CalendarExportSheet } from '@/components/trip/CalendarExportSheet';
import { Button } from '@/components/ui/Button';
import { tripCalendarEvents } from '@/lib/calendarExport';
import {
  checkOutDate,
  groupReservations,
  nightCount,
  readStay,
  RESERVATION_ORDER,
  type ReservationEntry,
} from '@/lib/reservations';
import { readRoute, stopLabel, type Stop } from '@/lib/transportRoute';
import { readFields, readPlace, type ItemFieldValues } from '@/lib/validation/tripItem';
import { useTranslation, type TranslationKey } from '@/localization';

function ReservationCard({
  entry,
  tripId,
  attachments,
  secrets,
  onPress,
  onLongPress,
  onCopy,
  selecting,
  selected,
}: {
  entry: ReservationEntry;
  tripId: string;
  attachments: ReturnType<typeof useTripAttachments>['data'];
  /** Members-only fields from trip_item_secrets. */
  secrets: ItemFieldValues | undefined;
  onPress: () => void;
  /** Tap a detail (PNR, seat…) to copy it. */
  onCopy: (value: string) => void;
  /** Starts selecting for bulk delete; only for editors. */
  onLongPress?: () => void;
  /** In selection mode a tap selects, so details aren't copied. */
  selecting: boolean;
  selected: boolean;
}) {
  const theme = useTheme();
  const { activeTheme } = usePreferences();
  const { t, language } = useTranslation();
  const { item, day } = entry;
  const category = categoryForType(item.type);
  const fields = { ...readFields(item.details), ...secrets };
  const place = readPlace(item.details);
  const route = category.key === 'transport' ? readRoute(item.details) : null;

  // "12.06.2026 · 10:30 - 13:15", or for a stay "12.06 15:00 → 15.06 11:00 · 3 gece".
  const subtitle = (() => {
    if (category.key === 'stay') {
      const stay = readStay(item.details);
      const nights = nightCount(item, day.day_date);
      const nightsText =
        nights === 1 ? t('reservations.oneNight') : t('reservations.nights').replace('{n}', String(nights));
      const out = checkOutDate(item, day.day_date);
      const at = (label: string, time: string | null) => (time ? `${label} ${time}` : label);
      // The year once, at the end, like formatDayRangeLabel.
      const hideYear = out.slice(0, 4) === day.day_date.slice(0, 4);
      const from = at(formatDayLabel(day.day_date, language, { hideYear }), stay.checkInTime);
      return `${from} → ${at(formatDayLabel(out, language), stay.checkOutTime)} · ${nightsText}`;
    }
    const time = formatTimeRange(item.start_at, item.end_at);
    return time ? `${formatDayLabel(day.day_date, language)} · ${time}` : formatDayLabel(day.day_date, language);
  })();

  // The route row shows where it leaves from and arrives at (#104).
  const rows = category.fields.filter(
    (field) =>
      field.kind === 'text' &&
      typeof fields[field.key] === 'string' &&
      !(route && (field.key === 'from' || field.key === 'to'))
  );

  const routeEnd = (stop: Stop | null, align: 'left' | 'right') => (
    <View style={[styles.routeEnd, align === 'right' && styles.routeEndRight]}>
      <ThemedText type="subtitle" numberOfLines={1} style={styles.routeCode}>
        {stop ? stopLabel(stop) : '…'}
      </ThemedText>
      {stop?.code ? (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={align === 'right' && styles.right}>
          {stop.address ?? stop.name}
        </ThemedText>
      ) : null}
    </View>
  );

  return (
    <Pressable
      // See Card: square shadows after a theme change (#128).
      key={activeTheme}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole={selecting ? 'checkbox' : 'button'}
      accessibilityState={selecting ? { checked: selected } : undefined}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, borderLeftColor: category.color },
        selected && { backgroundColor: theme.primarySoft, borderColor: theme.primary, borderWidth: 2 },
        elevation(activeTheme),
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={[styles.iconCircle, { backgroundColor: category.color + '1F' }]}>
          <CategoryIconView icon={iconForType(item.type)} size={20} color={category.color} filled />
        </View>
        <View style={styles.headerText}>
          <ThemedText type="smallBold" style={styles.title} numberOfLines={2}>
            {item.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        </View>
        {selecting ? (
          <View
            style={[
              styles.check,
              { borderColor: selected ? theme.primary : theme.border },
              selected && { backgroundColor: theme.primary },
            ]}
          >
            {selected ? <IconSymbol name="checkmark" size={14} color={theme.onPrimary} /> : null}
          </View>
        ) : (
          <IconSymbol name="chevron.right" size={18} color={theme.textSecondary} />
        )}
      </View>

      {route && (route.from || route.to) ? (
        <View style={styles.routeRow}>
          {routeEnd(route.from, 'left')}
          <View style={styles.routeMiddle}>
            <View style={[styles.routeLine, { backgroundColor: category.color + '55' }]} />
            <CategoryIconView icon={iconForType(item.type)} size={16} color={category.color} />
            <View style={[styles.routeLine, { backgroundColor: category.color + '55' }]} />
          </View>
          {routeEnd(route.to, 'right')}
        </View>
      ) : null}

      {place ? (
        <View style={styles.placeRow}>
          <IconSymbol name="mappin" size={14} color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.shrink}>
            {/* The address often starts with the name already ("Ilıca, Ilıca, Çeşme"). */}
            {place.address && !place.address.startsWith(place.name) ? `${place.name}, ${place.address}` : (place.address ?? place.name)}
          </ThemedText>
        </View>
      ) : null}

      {rows.length > 0 && (
        <View style={[styles.grid, { borderTopColor: theme.border }]}>
          {rows.map((field) => {
            const value = fields[field.key] as string;
            return (
              <View key={field.key} style={styles.cell}>
                <ThemedText style={styles.cellLabel} themeColor="textSecondary" numberOfLines={1}>
                  {t(`item.fields.${field.key}` as TranslationKey)}
                </ThemedText>
                {COPYABLE_FIELDS.has(field.key) ? (
                  <Pressable
                    onPress={selecting ? onPress : () => onCopy(value)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityHint={t('reservations.shareCopy')}
                    style={({ pressed }) => [
                      styles.copyable,
                      { backgroundColor: theme.backgroundElement },
                      pressed && styles.pressed,
                    ]}
                  >
                    <ThemedText type="smallBold" style={styles.shrink}>
                      {value}
                    </ThemedText>
                    <IconSymbol name="doc.on.doc" size={13} color={theme.textSecondary} />
                  </Pressable>
                ) : (
                  <ThemedText type="smallBold">{value}</ThemedText>
                )}
              </View>
            );
          })}
        </View>
      )}

      {attachments && attachments.length > 0 ? (
        <View style={styles.attachments}>
          <AttachmentList tripId={tripId} itemId={item.id} attachments={attachments} compact />
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Reservations tab (#76): the trip's tickets and bookings by category, in date
 * order, with the details people look up during a trip (PNR, seat, address)
 * and their files. Each is also a plan in its day; tapping opens it.
 */
export function ReservationsPanel({
  tripId,
  days,
  items,
  canEdit,
}: {
  tripId: string;
  days: TripDay[];
  items: TripItem[];
  canEdit: boolean;
}) {
  const theme = useTheme();
  const { t, language } = useTranslation();
  const router = useRouter();
  const attachmentsQuery = useTripAttachments(tripId);
  const secretsQuery = useTripItemSecrets(tripId);
  const { toast, show: showToast } = useToast();
  const copy = (value: string) =>
    copyText(value)
      .then(() => {
        if (!systemShowsCopy) showToast({ title: t('reservations.copied'), description: value, icon: 'checkmark' });
      })
      .catch(() => showDialog(t('auth.error'), t('reservations.copyError')));
  const trip = useTrip(tripId).data;
  // Add to calendar (#80): all with the trip, or just the selected ones.
  const [calendarIds, setCalendarIds] = useState<string[] | 'all' | null>(null);

  const deleteItem = useDeleteTripItem(tripId);
  // Long press a card to select reservations and delete them together.
  const [picked, setPicked] = useState<Set<string>>(() => new Set());

  const groups = groupReservations(items, days);
  const isEmpty = RESERVATION_ORDER.every((key) => groups[key].length === 0);
  // Ignore ids that are gone (deleted here or by someone else).
  const shownIds = new Set(RESERVATION_ORDER.flatMap((key) => groups[key].map((e) => e.item.id)));
  const selected = [...picked].filter((id) => shownIds.has(id));
  const selecting = selected.length > 0;

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const clearSelection = () => setPicked(new Set());

  // The back button leaves selection mode first.
  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicked(new Set());
      return true;
    });
    return () => sub.remove();
  }, [selecting]);

  const deleteSelected = () => {
    const ids = selected;
    showDialog(
      t('reservations.deleteManyTitle').replace('{n}', String(ids.length)),
      t('reservations.deleteManyConfirm'),
      [
        { text: t('trip.cancel'), style: 'cancel' },
        {
          text: t('trip.delete'),
          style: 'destructive',
          onPress: async () => {
            clearSelection();
            const results = await Promise.allSettled(ids.map((id) => deleteItem.mutateAsync(id)));
            if (results.some((r) => r.status === 'rejected')) {
              showDialog(t('auth.error'), t('reservations.deleteManyError'));
            }
          },
        },
      ]
    );
  };

  const calendarEvents =
    trip && calendarIds
      ? tripCalendarEvents(trip, days, items, t, {
          includeTrip: calendarIds === 'all',
          itemIds: calendarIds === 'all' ? undefined : calendarIds,
        })
      : [];
  const reservationCount = calendarIds === 'all' ? shownIds.size : (calendarIds?.length ?? 0);
  const calendarSummary =
    calendarIds === 'all'
      ? t('calendar.summaryTrip').replace('{n}', String(reservationCount))
      : t('calendar.summarySelected').replace('{n}', String(reservationCount));

  const open = ({ item, day }: ReservationEntry) =>
    router.push(canEdit ? `/trips/${tripId}/reservations/${item.id}` : `/trips/${tripId}/days/${day.id}`);

  const addButton = canEdit ? (
    <Pressable
      onPress={() => router.push(`/trips/${tripId}/reservations/new`)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.addButton, { backgroundColor: theme.primary }, pressed && styles.pressed]}
    >
      <IconSymbol name="plus" size={18} color={theme.onPrimary} />
      <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
        {t('reservations.add')}
      </ThemedText>
    </Pressable>
  ) : null;

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isEmpty ? (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.primarySoft }]}>
              <IconSymbol name="ticket" size={36} color={theme.primary} filled />
            </View>
            <ThemedText themeColor="textSecondary" style={styles.emptyText}>
              {t('reservations.empty')}
            </ThemedText>
            {addButton}
          </View>
        ) : (
          <>
            {selecting ? (
              <View style={[styles.topRow, styles.selectionBar, { backgroundColor: theme.primarySoft }]}>
                <Pressable
                  onPress={clearSelection}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('trip.cancel')}
                >
                  <IconSymbol name="xmark" size={20} color={theme.text} />
                </Pressable>
                <ThemedText type="smallBold" style={styles.shrink}>
                  {t('reservations.selectedCount').replace('{n}', String(selected.length))}
                </ThemedText>
                <Pressable
                  onPress={() => {
                    setCalendarIds(selected);
                    clearSelection();
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={t('calendar.add')}
                  style={({ pressed }) => [
                    styles.iconButton,
                    { backgroundColor: theme.background },
                    pressed && styles.pressed,
                  ]}
                >
                  <IconSymbol name="calendar" size={18} color={theme.primary} />
                </Pressable>
                <Pressable
                  onPress={deleteSelected}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.addButton,
                    { backgroundColor: theme.error },
                    pressed && styles.pressed,
                  ]}
                >
                  <IconSymbol name="trash" size={16} color="#FFFFFF" />
                  <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
                    {t('trip.delete')}
                  </ThemedText>
                </Pressable>
              </View>
            ) : (
              <View style={styles.intro}>
                {addButton}
                <ThemedText type="small" themeColor="textSecondary">
                  {canEdit ? t('reservations.copyAndSelectHint') : t('reservations.copyHint')}
                </ThemedText>
              </View>
            )}

            {RESERVATION_ORDER.filter((key) => groups[key].length > 0).map((key) => (
              <View key={key} style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
                  {t(`reservations.${key}` as TranslationKey).toLocaleUpperCase(language)} ({groups[key].length})
                </ThemedText>
                {groups[key].map((entry) => (
                  <ReservationCard
                    key={entry.item.id}
                    entry={entry}
                    tripId={tripId}
                    attachments={attachmentsQuery.data?.filter((a) => a.item_id === entry.item.id)}
                    secrets={secretsQuery.data?.get(entry.item.id)}
                    onPress={() => (selecting ? toggle(entry.item.id) : open(entry))}
                    onLongPress={canEdit ? () => toggle(entry.item.id) : undefined}
                    onCopy={copy}
                    selecting={selecting}
                    selected={selecting && picked.has(entry.item.id)}
                  />
                ))}
              </View>
            ))}

            <Button
              title={t('calendar.addAll')}
              icon="calendar"
              variant="outline"
              onPress={() => setCalendarIds('all')}
              disabled={!trip}
              style={styles.calendarButton}
            />
          </>
        )}

        <CalendarExportSheet
          visible={calendarIds !== null}
          onClose={() => setCalendarIds(null)}
          events={calendarEvents}
          summary={calendarSummary}
        />
      </ScrollView>
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  selectionBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  routeEnd: {
    flex: 1,
    minWidth: 0,
  },
  routeEndRight: {
    alignItems: 'flex-end',
  },
  routeCode: {
    fontSize: 20,
    lineHeight: 26,
  },
  right: {
    textAlign: 'right',
  },
  routeMiddle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 72,
  },
  routeLine: {
    flex: 1,
    height: 2,
    borderRadius: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  intro: {
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 16,
  },
  shrink: {
    flexShrink: 1,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  card: {
    borderRadius: Radii.card,
    borderLeftWidth: 4,
    padding: 14,
    marginBottom: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cell: {
    width: '50%',
    paddingRight: 8,
    gap: 2,
  },
  cellLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  copyable: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  attachments: {
    marginTop: 12,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  pressed: {
    opacity: 0.7,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarButton: {
    marginTop: 8,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 16,
    gap: 16,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    textAlign: 'center',
    lineHeight: 22,
  },
});
