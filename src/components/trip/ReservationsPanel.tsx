import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { AttachmentList } from '@/components/trip/AttachmentList';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { categoryForType, COPYABLE_FIELDS, iconForType } from '@/constants/categories';
import { elevation, Radii } from '@/constants/theme';
import { usePreferences } from '@/context/PreferencesContext';
import { useTheme } from '@/hooks/use-theme';
import { formatDayDate, formatTimeRange } from '@/lib/date';
import { useTripAttachments } from '@/lib/queries/attachments';
import { useTripItemSecrets } from '@/lib/queries/itemSecrets';
import type { TripDay, TripItem } from '@/lib/queries/trips';
import {
  checkOutDate,
  groupReservations,
  nightCount,
  readStay,
  RESERVATION_ORDER,
  type ReservationEntry,
} from '@/lib/reservations';
import { readFields, readPlace, type ItemFieldValues } from '@/lib/validation/tripItem';
import { useTranslation, type TranslationKey } from '@/localization';

/**
 * Copying without a native clipboard module: the share sheet has "Copy"
 * (#76; tap-to-copy comes with the next dev build).
 */
function shareValue(value: string) {
  Share.share({ message: value }).catch(() => {});
}

function ReservationCard({
  entry,
  tripId,
  attachments,
  secrets,
  onPress,
}: {
  entry: ReservationEntry;
  tripId: string;
  attachments: ReturnType<typeof useTripAttachments>['data'];
  /** Members-only fields from trip_item_secrets. */
  secrets: ItemFieldValues | undefined;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { activeTheme } = usePreferences();
  const { t } = useTranslation();
  const { item, day } = entry;
  const category = categoryForType(item.type);
  const fields = { ...readFields(item.details), ...secrets };
  const place = readPlace(item.details);

  // "12.06.2026 · 10:30 - 13:15", or for a stay "12.06 15:00 → 15.06 11:00 · 3 gece".
  const subtitle = (() => {
    if (category.key === 'stay') {
      const stay = readStay(item.details);
      const nights = nightCount(item, day.day_date);
      const nightsText =
        nights === 1 ? t('reservations.oneNight') : t('reservations.nights').replace('{n}', String(nights));
      const at = (date: string, time: string | null) => (time ? `${formatDayDate(date)} ${time}` : formatDayDate(date));
      return `${at(day.day_date, stay.checkInTime)} → ${at(checkOutDate(item, day.day_date), stay.checkOutTime)} · ${nightsText}`;
    }
    const time = formatTimeRange(item.start_at, item.end_at);
    return time ? `${formatDayDate(day.day_date)} · ${time}` : formatDayDate(day.day_date);
  })();

  const rows = category.fields.filter((field) => field.kind === 'text' && typeof fields[field.key] === 'string');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, borderLeftColor: category.color },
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
        <IconSymbol name="chevron.right" size={18} color={theme.textSecondary} />
      </View>

      {place ? (
        <View style={styles.placeRow}>
          <IconSymbol name="mappin" size={14} color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.shrink}>
            {place.address ? `${place.name}, ${place.address}` : place.name}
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
                    onPress={() => shareValue(value)}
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
                    <IconSymbol name="share" size={13} color={theme.textSecondary} />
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
  const { t } = useTranslation();
  const router = useRouter();
  const attachmentsQuery = useTripAttachments(tripId);
  const secretsQuery = useTripItemSecrets(tripId);

  const groups = groupReservations(items, days);
  const isEmpty = RESERVATION_ORDER.every((key) => groups[key].length === 0);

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
          <View style={styles.topRow}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.shrink}>
              {t('reservations.copyHint')}
            </ThemedText>
            {addButton}
          </View>

          {RESERVATION_ORDER.filter((key) => groups[key].length > 0).map((key) => (
            <View key={key} style={styles.section}>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
                {t(`reservations.${key}` as TranslationKey).toLocaleUpperCase()} ({groups[key].length})
              </ThemedText>
              {groups[key].map((entry) => (
                <ReservationCard
                  key={entry.item.id}
                  entry={entry}
                  tripId={tripId}
                  attachments={attachmentsQuery.data?.filter((a) => a.item_id === entry.item.id)}
                  secrets={secretsQuery.data?.get(entry.item.id)}
                  onPress={() => open(entry)}
                />
              ))}
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
