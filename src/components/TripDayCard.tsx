import React, { useState } from 'react';
import { LayoutAnimation, Pressable, StyleSheet, View, TouchableOpacity } from 'react-native';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { categoryForType, iconForType } from '@/constants/categories';
import { Card } from '@/components/ui/Card';
import { ThemedText } from '@/components/themed-text';
import type { Database } from '@/types/database.types';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, formatTime } from '@/lib/date';
import { StayLines } from '@/components/trip/StayLines';
import type { DayStays } from '@/lib/reservations';
import { WeatherBadge } from '@/components/trip/Weather';
import type { DayWeather } from '@/lib/weather';

type TripDay = Database['public']['Tables']['trip_days']['Row'];
type TripItem = Database['public']['Tables']['trip_items']['Row'];

interface TripDayCardProps {
  day: TripDay;
  items?: TripItem[];
  onPress?: () => void;
  /** Stays on this day; the card shows "Tonight: X" (#76). */
  stays?: DayStays;
  /** Forecast when the day is within ~16 days (#78); nothing otherwise. */
  weather?: DayWeather;
}

export default function TripDayCard({ day, items = [], onPress, stays, weather }: TripDayCardProps) {
  const { t, language } = useTranslation();
  const theme = useTheme();
  // "+6 more" opens the card to show every plan of the day (#119).
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, 3);
  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((v) => !v);
  };

  const CardContent = (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText style={styles.title} type="subtitle">
          {t('trip.day')} {day.day_number}
        </ThemedText>
        <View style={styles.headerRight}>
          {weather ? <WeatherBadge weather={weather} /> : null}
          <ThemedText style={styles.date} type="default" themeColor="textSecondary">
            {formatDayLabel(day.day_date, language)}
          </ThemedText>
        </View>
      </View>

      {/* List and free days say so (#72); planned is the usual kind, so it shows nothing. */}
      {day.mode === 'free' || day.mode === 'list' ? (
        <View style={[styles.modeBadge, { backgroundColor: theme.primarySoft }]}>
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            {day.mode === 'free' ? t('day.freeTitle') : t('day.modes.list')}
          </ThemedText>
        </View>
      ) : null}

      <StayLines stays={stays} compact />

      {day.title && (
        <ThemedText style={styles.dayTitle} type="default">
          {day.title}
        </ThemedText>
      )}

      {day.notes && (
        <ThemedText style={styles.notes} type="default" themeColor="textSecondary">
          {day.notes}
        </ThemedText>
      )}

      {items.length === 0 && day.mode === 'free' ? null : items.length === 0 ? (
        <View style={[styles.placeholder, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <ThemedText type="default" themeColor="textSecondary" style={styles.placeholderText}>
            {t('trip.noPlansYet')}
          </ThemedText>
        </View>
      ) : (
        <View style={[styles.previewContainer, { borderColor: theme.border }]}>
          {shown.map((item) => {
            const timeStr = formatTime(item.start_at);
            const category = categoryForType(item.type);
            // The category icon, not a bullet; a fixed time follows it (#119).
            return (
              <View key={item.id} style={styles.previewItem}>
                <View style={[styles.previewIcon, { backgroundColor: category.color + '1F' }]}>
                  <CategoryIconView icon={iconForType(item.type)} size={12} color={category.color} filled />
                </View>
                {timeStr ? (
                  <ThemedText style={[styles.previewTime, { color: theme.primary }]} type="smallBold">
                    {timeStr}
                  </ThemedText>
                ) : null}
                <ThemedText style={styles.previewTitle} type="small" numberOfLines={1}>
                  {item.title}
                </ThemedText>
              </View>
            );
          })}
          <View style={styles.previewFooter}>
            <ThemedText style={styles.previewCount} type="smallBold" themeColor="textSecondary">
              {items.length === 1
                ? t('item.planCount1')
                : t('item.planCountPlural').replace('{count}', items.length.toString())}
            </ThemedText>

            {items.length > 3 && (
              <Pressable
                onPress={toggle}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
              >
                <ThemedText style={[styles.previewMore, { color: theme.primary }]} type="smallBold">
                  {expanded
                    ? t('planDetail.showLess')
                    : t('item.planCountMore').replace('{count}', (items.length - 3).toString())}
                </ThemedText>
                <IconSymbol name={expanded ? 'chevron.up' : 'chevron.down'} size={14} color={theme.primary} />
              </Pressable>
            )}
          </View>
        </View>
      )}
    </Card>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.8} onPress={onPress}>
        {CardContent}
      </TouchableOpacity>
    );
  }

  return CardContent;
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
    padding: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 18,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 8,
  },
  date: {
    fontSize: 14,
  },
  dayTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  notes: {
    marginBottom: 8,
    fontStyle: 'italic',
  },
  placeholder: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  placeholderText: {
    fontSize: 14,
  },
  previewContainer: {
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 6,
  },
  previewItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTime: {
    fontSize: 12,
  },
  previewTitle: {
    flex: 1,
    fontSize: 13,
  },
  previewFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 6,
  },
  previewCount: {
    fontSize: 12,
  },
  previewMore: {
    fontSize: 12,
  },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pressed: {
    opacity: 0.6,
  },
});
