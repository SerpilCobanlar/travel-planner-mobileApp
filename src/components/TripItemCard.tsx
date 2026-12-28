import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { showDialog } from '@/components/ui/Dialog';
import { Card } from '@/components/ui/Card';
import { ThemedText } from '@/components/themed-text';
import { CategoryIconView, IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { categoryForType, iconForType, readCustomType } from '@/constants/categories';
import type { Database } from '@/types/database.types';
import { useTranslation, TranslationKey } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { formatTimeRange, toTimeString } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import type { ScheduledTime } from '@/lib/schedule';
import type { DayTravelMode } from '@/lib/queries/trips';
import { readRoute, readTravel, routeLabel, stopLabel } from '@/lib/transportRoute';
import { travelLabel } from '@/lib/travelLabel';
import { formatDuration, readPlace } from '@/lib/validation/tripItem';

type TripItem = Database['public']['Tables']['trip_items']['Row'];

interface TripItemCardProps {
  item: TripItem;
  canEdit?: boolean;
  onEdit?: (item: TripItem) => void;
  onDelete?: (item: TripItem) => void;
  onShowMap?: (item: TripItem) => void;
  /**
   * Tapping the card opens the plan's detail screen (#119). With it the card
   * drops its edit and delete buttons (they live on that screen) and the
   * place chip opens the place itself; a move action (e.g. "Add to day" for
   * an idea) stays.
   */
  onPress?: (item: TripItem) => void;
  /** "Move" action (to another day); shown to editors only. */
  onMove?: (item: TripItem) => void;
  /** Rendered at the top right, e.g. a drag handle for reordering. */
  dragHandle?: React.ReactNode;
  /**
   * Times computed for a planned day (#72). Without it the card shows the
   * plan's own fixed time or duration.
   */
  scheduled?: ScheduledTime | null;
  /** Travel mode of the day, for the travel time line above the card. */
  travelMode?: DayTravelMode;
  /** List days (#72) show no durations; a fixed time still shows. */
  hideDuration?: boolean;
  /** Rendered under the notes, e.g. the plan's file chips (#75). */
  attachments?: React.ReactNode;
  /**
   * Who added it (#73), shown in the idea pool: a username, null for someone
   * who left the trip. Omit to show nothing.
   */
  author?: string | null;
  /** Label and icon of the move action; defaults to "Move" with a calendar. */
  moveLabel?: string;
  moveIcon?: IconSymbolName;
}

function timeLabel(item: TripItem, scheduled: ScheduledTime | null | undefined, hideDuration: boolean, t: (k: 'item.durationM' | 'item.durationH' | 'item.durationHM') => string) {
  if (scheduled?.start) {
    const range = scheduled.end
      ? `${toTimeString(scheduled.start)} - ${toTimeString(scheduled.end)}`
      : toTimeString(scheduled.start);
    return scheduled.estimated ? `~${range}` : range;
  }
  const fixed = formatTimeRange(item.start_at, item.end_at);
  if (fixed) return fixed;
  if (!hideDuration && item.duration_minutes) return formatDuration(item.duration_minutes, t);
  return '';
}

export default function TripItemCard({
  item,
  canEdit,
  onEdit,
  onDelete,
  onShowMap,
  onPress,
  onMove,
  dragHandle,
  scheduled,
  travelMode = 'walking',
  hideDuration = false,
  attachments,
  author,
  moveLabel,
  moveIcon = 'calendar',
}: TripItemCardProps) {
  const { t, language } = useTranslation();
  const theme = useTheme();

  // The name typed for an "other" subtype (#117), else the subtype's name.
  const translatedType = readCustomType(item.type, item.details) ?? t(`item.types.${item.type}` as TranslationKey);

  const category = categoryForType(item.type);
  const hasLocation = item.latitude !== null && item.longitude !== null;

  // Computed time on a planned day (#72), else a fixed time or the duration (#71).
  const timeString = timeLabel(item, scheduled, hideDuration, t);
  const showClock = !item.start_at && !scheduled?.start;

  // A trip's time from the map, and when it arrives where (#118). A guessed
  // duration gives no arrival time.
  const travel = readTravel(item);
  const arrivesAt = category.key === 'transport' ? readRoute(item.details).to : null;
  // A plan named after its route doesn't repeat it on the place chip (#129).
  const route = routeLabel(item);
  const routeText = route === item.title ? t('planDetail.showPlace') : route;
  const endsAt = scheduled?.estimated ? null : (scheduled?.end ?? (item.end_at ? new Date(item.end_at) : null));

  const handleDelete = () => {
    showDialog(
      t('item.deletePlan'),
      t('item.deleteConfirm'),
      [
        { text: t('item.cancel'), style: 'cancel' },
        {
          text: t('item.delete'),
          style: 'destructive',
          onPress: () => {
            if (onDelete) onDelete(item);
          }
        },
      ]
    );
  };

  return (
    <>
    {scheduled?.travelMinutes ? (
      <View style={styles.travelRow}>
        <View style={[styles.travelLine, { backgroundColor: theme.border }]} />
        <CategoryIconView
          icon={iconForType(travelMode === 'driving' ? 'car' : 'walk')}
          size={14}
          color={theme.textSecondary}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {formatDuration(scheduled.travelMinutes, t)}
        </ThemedText>
      </View>
    ) : null}
    <Pressable
      onPress={onPress ? () => onPress(item) : undefined}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => pressed && styles.cardPressed}
    >
    <Card style={styles.card}>
      {scheduled?.conflict ? (
        <View style={[styles.conflict, { backgroundColor: theme.error + '1A' }]}>
          <IconSymbol name="clock" size={14} color={theme.error} />
          <ThemedText type="small" style={[styles.conflictText, { color: theme.error }]}>
            {t('item.scheduleConflict')}
          </ThemedText>
        </View>
      ) : null}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {timeString ? (
            <View style={[styles.timeBadge, { backgroundColor: theme.text + '10' }]}>
              {showClock && <IconSymbol name="clock" size={12} color={theme.text} />}
              <ThemedText style={[styles.timeText, { color: theme.text }]}>
                {timeString}
              </ThemedText>
            </View>
          ) : null}
          <View style={[styles.badge, { backgroundColor: category.color + '1F' }]}>
            <CategoryIconView icon={iconForType(item.type)} size={14} color={category.color} filled />
            <ThemedText style={[styles.badgeText, { color: category.color }]}>
              {translatedType}
            </ThemedText>
          </View>
        </View>
        {dragHandle}
      </View>

      <View style={styles.titleRow}>
        <ThemedText style={styles.title} type="default">
          {item.title}
        </ThemedText>

        {item.cost !== null && item.currency !== null && (
          <ThemedText style={styles.cost} type="default">
            {formatMoney(item.cost, item.currency, language)}
          </ThemedText>
        )}
      </View>

      {travel ? (
        <ThemedText type="small" themeColor="textSecondary">
          {travelLabel(travel, t, language)}
        </ThemedText>
      ) : null}
      {arrivesAt && endsAt ? (
        <View style={styles.arrival}>
          <IconSymbol name="stop.to" size={14} color={category.color} />
          <ThemedText type="small" style={[styles.arrivalText, { color: category.color }]} numberOfLines={1}>
            {t('travel.arrival').replace('{time}', toTimeString(endsAt)).replace('{name}', stopLabel(arrivesAt))}
          </ThemedText>
        </View>
      ) : null}

      {item.notes ? (
        <ThemedText style={styles.notes} type="default" themeColor="textSecondary">
          {item.notes}
        </ThemedText>
      ) : null}

      {author !== undefined || item.is_private ? (
        <View style={styles.metaRow}>
          {author !== undefined ? (
            <ThemedText type="small" themeColor="textSecondary">
              {author ? t('ideas.addedBy').replace('{username}', author) : t('ideas.formerMember')}
            </ThemedText>
          ) : null}
          {item.is_private ? (
            <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
              <IconSymbol name="lock" size={12} color={theme.text} />
              <ThemedText style={[styles.badgeText, { color: theme.text }]}>{t('ideas.onlyMe')}</ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}

      {attachments ? <View style={styles.attachments}>{attachments}</View> : null}

      {/* Footer: the place, then the actions as pill buttons */}
      {(hasLocation || (onPress ? canEdit && onMove : canEdit)) && (
        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          {hasLocation && (
            <Pressable
              onPress={onPress && onShowMap ? () => onShowMap(item) : undefined}
              disabled={!(onPress && onShowMap)}
              accessibilityRole={onPress && onShowMap ? 'button' : undefined}
              accessibilityLabel={onPress && onShowMap ? t('planDetail.showPlace') : undefined}
              hitSlop={6}
              style={({ pressed }) => [
                styles.badge,
                styles.placeBadge,
                { backgroundColor: theme.primarySoft },
                pressed && styles.pressed,
              ]}
            >
              <IconSymbol name="mappin" size={14} color={theme.primary} />
              <ThemedText style={[styles.badgeText, styles.badgeTextShrink, { color: theme.primary }]} numberOfLines={1}>
                {routeText ?? readPlace(item.details)?.name ?? t('item.locationAdded')}
              </ThemedText>
            </Pressable>
          )}

          <View style={styles.actions}>
            {hasLocation && onShowMap && !onPress && (
              <Pressable
                onPress={() => onShowMap(item)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.pill, { backgroundColor: theme.primarySoft }, pressed && styles.pressed]}
              >
                <IconSymbol name="map" size={15} color={theme.primary} />
                <ThemedText style={[styles.pillText, { color: theme.primary }]}>{t('trip.showOnMap')}</ThemedText>
              </Pressable>
            )}

            {canEdit && (
              <View style={styles.editActions}>
                {onMove && (
                  <Pressable
                    onPress={() => onMove(item)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.pill,
                      { backgroundColor: theme.backgroundElement },
                      pressed && styles.pressed,
                    ]}
                  >
                    <IconSymbol name={moveIcon} size={15} color={theme.text} />
                    <ThemedText style={styles.pillText}>{moveLabel ?? t('item.move')}</ThemedText>
                  </Pressable>
                )}

                {!onPress && (
                <>
                <Pressable
                  onPress={() => onEdit && onEdit(item)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.pill,
                    { backgroundColor: theme.backgroundElement },
                    pressed && styles.pressed,
                  ]}
                >
                  <IconSymbol name="pencil" size={15} color={theme.text} />
                  <ThemedText style={styles.pillText}>{t('item.edit')}</ThemedText>
                </Pressable>

                <Pressable
                  onPress={handleDelete}
                  accessibilityRole="button"
                  accessibilityLabel={t('item.delete')}
                  hitSlop={4}
                  style={({ pressed }) => [
                    styles.iconPill,
                    { backgroundColor: theme.error + '18' },
                    pressed && styles.pressed,
                  ]}
                >
                  <IconSymbol name="trash" size={16} color={theme.error} />
                </Pressable>
                </>
                )}
              </View>
            )}
          </View>
        </View>
      )}
    </Card>
    </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 8,
    padding: 12,
  },
  cardPressed: {
    opacity: 0.85,
  },
  travelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -2,
    marginBottom: 6,
    paddingLeft: 16,
  },
  travelLine: {
    width: 2,
    height: 16,
    borderRadius: 1,
    marginRight: 4,
  },
  conflict: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 8,
  },
  conflictText: {
    flexShrink: 1,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  timeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  badgeTextShrink: {
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  editActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 'auto',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  iconPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  footer: {
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  placeBadge: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    marginRight: 8,
  },
  cost: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  arrival: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  arrivalText: {
    flexShrink: 1,
    fontWeight: '700',
  },
  notes: {
    fontSize: 14,
    fontStyle: 'italic',
  },
  attachments: {
    marginTop: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
});
