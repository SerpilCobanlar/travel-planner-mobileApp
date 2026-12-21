import React from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';
import { formatDayLabel } from '@/lib/date';
import type { TripDay } from '@/lib/queries/trips';

interface DayPickerModalProps {
  visible: boolean;
  title: string;
  days: TripDay[];
  /** Shown but not selectable (e.g. the plan's current day). */
  disabledDayId?: string;
  onSelect: (day: TripDay) => void;
  onClose: () => void;
  /** An extra choice above the days, e.g. "Move to ideas" (#73). */
  extraOption?: { label: string; hint?: string; onPress: () => void };
}

/** Bottom modal listing a trip's days ("Day 2 · 12.06.2026") to pick one. */
export function DayPickerModal({
  visible,
  title,
  days,
  disabledDayId,
  onSelect,
  onClose,
  extraOption,
}: DayPickerModalProps) {
  const theme = useTheme();
  const { t, language } = useTranslation();

  return (
    <BottomSheet visible={visible} title={title} onClose={onClose} contentStyle={styles.sheetContent}>
      {extraOption && (
        <Pressable
          onPress={extraOption.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: theme.border },
            pressed && { backgroundColor: theme.backgroundElement },
          ]}
        >
          <View style={styles.extraRow}>
            <IconSymbol name="lightbulb" size={18} color={theme.primary} />
            <ThemedText type="smallBold" style={{ color: theme.primary }}>
              {extraOption.label}
            </ThemedText>
          </View>
          {extraOption.hint ? (
            <ThemedText type="small" themeColor="textSecondary">
              {extraOption.hint}
            </ThemedText>
          ) : null}
        </Pressable>
      )}
      <FlatList
        data={days}
        keyExtractor={(day) => day.id}
        renderItem={({ item: day }) => {
          const disabled = day.id === disabledDayId;
          return (
            <Pressable
              onPress={() => onSelect(day)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ disabled }}
              style={({ pressed }) => [
                styles.row,
                { borderBottomColor: theme.border },
                pressed && { backgroundColor: theme.backgroundElement },
                disabled && styles.disabledRow,
              ]}
            >
              <ThemedText type="smallBold">
                {t('trip.day')} {day.day_number}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatDayLabel(day.day_date, language)}
                {day.title ? ` · ${day.title}` : ''}
              </ThemedText>
            </Pressable>
          );
        }}
      />
      <Pressable onPress={onClose} style={styles.cancel} accessibilityRole="button">
        <ThemedText style={{ color: theme.primary }} type="smallBold">
          {t('item.cancel')}
        </ThemedText>
      </Pressable>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // Rows run edge to edge in the sheet.
  sheetContent: {
    paddingHorizontal: 0,
    marginTop: 8,
  },
  row: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  disabledRow: {
    opacity: 0.4,
  },
  extraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cancel: {
    alignItems: 'center',
    paddingTop: 16,
  },
});
