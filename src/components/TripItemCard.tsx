import React from 'react';
import { StyleSheet, View, TouchableOpacity } from 'react-native';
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
}

export default function TripItemCard({
  item,
  canEdit,
  onEdit,
  onDelete,
  onShowMap,
  onMove,
  dragHandle,
}: TripItemCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  // Try to translate type, fallback to raw string
  const typeTranslationKey = `item.types.${item.type}` as TranslationKey;
  const translatedType = t(typeTranslationKey);

  const category = categoryForType(item.type);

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

      {/* Footer for Metadata and Actions */}
      {((item.latitude !== null && item.longitude !== null) || canEdit) && (
        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          <View style={styles.footerLeft}>
            {item.latitude !== null && item.longitude !== null && (
              <View style={[styles.badge, { backgroundColor: theme.primarySoft }]}>
                <IconSymbol name="mappin" size={14} color={theme.primary} />
                <ThemedText style={[styles.badgeText, styles.badgeTextShrink, { color: theme.primary }]} numberOfLines={1}>
                  {readPlace(item.details)?.name ?? t('item.locationAdded')}
                </ThemedText>
              </View>
            )}
          </View>

          <View style={styles.actions}>
            {item.latitude !== null && item.longitude !== null && onShowMap && (
              <TouchableOpacity onPress={() => onShowMap(item)} style={styles.actionButton}>
                <ThemedText style={[styles.actionText, { color: theme.primary }]}>{t('trip.showOnMap')}</ThemedText>
              </TouchableOpacity>
            )}

            {canEdit && (
              <>
                {onMove && (
                  <TouchableOpacity onPress={() => onMove(item)} style={styles.actionButton}>
                    <ThemedText style={styles.actionText}>{t('item.move')}</ThemedText>
                  </TouchableOpacity>
                )}

                <TouchableOpacity onPress={() => onEdit && onEdit(item)} style={styles.actionButton}>
                  <ThemedText style={styles.actionText}>{t('item.edit')}</ThemedText>
                </TouchableOpacity>

                <TouchableOpacity onPress={handleDelete} style={styles.actionButton}>
                  <ThemedText style={[styles.actionText, { color: theme.error }]}>{t('item.delete')}</ThemedText>
                </TouchableOpacity>
              </>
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
    gap: 12,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    flex: 1,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerLeft: {
    marginRight: 8,
    flexShrink: 1,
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
  }
});
