import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { showDialog } from '@/components/ui/Dialog';
import { Card } from '@/components/ui/Card';
import { ThemedText } from '@/components/themed-text';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { categoryForType, iconForType } from '@/constants/categories';
import type { Database } from '@/types/database.types';
import { useTranslation, TranslationKey } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { formatTimeRange } from '@/lib/date';
import { formatDuration, readPlace } from '@/lib/validation/tripItem';

type TripItem = Database['public']['Tables']['trip_items']['Row'];

interface TripItemCardProps {
  item: TripItem;
  canEdit?: boolean;
  onEdit?: (item: TripItem) => void;
  onDelete?: (item: TripItem) => void;
  onShowMap?: (item: TripItem) => void;
  /** "Move" action (to another day); shown to editors only. */
  onMove?: (item: TripItem) => void;
  /** Rendered at the top right, e.g. a drag handle for reordering. */
  dragHandle?: React.ReactNode;
  /** Rendered under the notes, e.g. the plan's file chips (#75). */
  attachments?: React.ReactNode;
}

export default function TripItemCard({
  item,
  canEdit,
  onEdit,
  onDelete,
  onShowMap,
  onMove,
  dragHandle,
  attachments,
}: TripItemCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  // Try to translate type, fallback to raw string
  const typeTranslationKey = `item.types.${item.type}` as TranslationKey;
  const translatedType = t(typeTranslationKey);

  const category = categoryForType(item.type);
  const hasLocation = item.latitude !== null && item.longitude !== null;

  // A fixed time, else the planned duration (#71).
  const timeString =
    formatTimeRange(item.start_at, item.end_at) ||
    (item.duration_minutes ? formatDuration(item.duration_minutes, t) : '');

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
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {timeString ? (
            <View style={[styles.timeBadge, { backgroundColor: theme.text + '10' }]}>
              {!item.start_at && <IconSymbol name="clock" size={12} color={theme.text} />}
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
            {item.cost} {item.currency}
          </ThemedText>
        )}
      </View>

      {item.notes ? (
        <ThemedText style={styles.notes} type="default" themeColor="textSecondary">
          {item.notes}
        </ThemedText>
      ) : null}

      {attachments ? <View style={styles.attachments}>{attachments}</View> : null}

      {/* Footer: the place, then the actions as pill buttons */}
      {(hasLocation || canEdit) && (
        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          {hasLocation && (
            <View style={[styles.badge, styles.placeBadge, { backgroundColor: theme.primarySoft }]}>
              <IconSymbol name="mappin" size={14} color={theme.primary} />
              <ThemedText style={[styles.badgeText, styles.badgeTextShrink, { color: theme.primary }]} numberOfLines={1}>
                {readPlace(item.details)?.name ?? t('item.locationAdded')}
              </ThemedText>
            </View>
          )}

          <View style={styles.actions}>
            {hasLocation && onShowMap && (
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
                    <IconSymbol name="calendar" size={15} color={theme.text} />
                    <ThemedText style={styles.pillText}>{t('item.move')}</ThemedText>
                  </Pressable>
                )}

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
              </View>
            )}
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 8,
    padding: 12,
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
  notes: {
    fontSize: 14,
    fontStyle: 'italic',
  },
  attachments: {
    marginTop: 8,
  },
});
