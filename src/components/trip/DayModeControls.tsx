/**
 * Day type controls on the day screen (#72): Planned / List / Free, and for a
 * planned day its start time and travel mode. Editors can change them;
 * viewers see the current type only.
 */
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { TimePickerField } from '@/components/ui/TimePickerField';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';
import { BorderRadius } from '@/constants/theme';
import { toDayStartTime } from '@/lib/schedule';
import type { DayMode, DayTravelMode, TripDay, TripDaySettings } from '@/lib/queries/trips';

const MODES: DayMode[] = ['planned', 'list', 'free'];

interface DayModeControlsProps {
  day: TripDay;
  canEdit: boolean;
  /** Plans with a location on this day; "Turn into planned" needs a few. */
  /** The day has plans, which a free day keeps below. */
  hasPlans: boolean;
  locatedCount: number;
  /** Shown under the planned day settings (route loading, too many stops...). */
  routeNote: string | null;
  onChange: (values: TripDaySettings) => void;
  onConvertToPlanned: () => void;
}

export function DayModeControls({
  day,
  canEdit,
  hasPlans,
  locatedCount,
  routeNote,
  onChange,
  onConvertToPlanned,
}: DayModeControlsProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const mode = day.mode as DayMode;

  return (
    <View style={styles.container}>
      {canEdit ? (
        <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
          {MODES.map((key) => {
            const selected = key === mode;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.segmentButton, selected && { backgroundColor: theme.primary }]}
                onPress={() => !selected && onChange({ mode: key })}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                activeOpacity={0.8}
              >
                <ThemedText style={[styles.segmentText, { color: selected ? theme.onPrimary : theme.text }]}>
                  {t(`day.modes.${key}`)}
                </ThemedText>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t(`day.modes.${mode}`)}
        </ThemedText>
      )}

      <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
        {t(`day.modeHints.${mode}`)}
      </ThemedText>

      {mode === 'planned' && canEdit && (
        <View style={styles.row}>
          <View style={styles.startTime}>
            <TimePickerField
              label={t('day.startTime')}
              value={toDayStartTime(day.start_time)}
              onChange={(value) => value && onChange({ start_time: value })}
              allowClear={false}
            />
          </View>
          <View style={styles.travel}>
            <ThemedText style={styles.label}>{t('day.travelMode')}</ThemedText>
            <ToggleRow
              labelFalse={t('trip.walking')}
              labelTrue={t('trip.driving')}
              value={(day.travel_mode as DayTravelMode) === 'driving'}
              onValueChange={(driving) => onChange({ travel_mode: driving ? 'driving' : 'walking' })}
              style={styles.toggle}
            />
          </View>
        </View>
      )}

      {mode === 'planned' && routeNote ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.routeNote}>
          {routeNote}
        </ThemedText>
      ) : null}

      {mode === 'list' && canEdit && locatedCount >= 2 && (
        <Button title={t('day.convertToPlanned')} variant="outline" onPress={onConvertToPlanned} style={styles.convert} />
      )}

      {mode === 'free' && (
        <View style={[styles.freeCard, { backgroundColor: theme.primarySoft }]}>
          <ThemedText type="subtitle" style={{ color: theme.primary }}>
            {t('day.freeTitle')}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {hasPlans ? `${t('day.freeText')} ${t('day.freeSaved')}` : t('day.freeText')}
          </ThemedText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  segment: {
    flexDirection: 'row',
    height: 40,
    borderRadius: BorderRadius.md,
    padding: 4,
  },
  segmentButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: BorderRadius.sm,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
  },
  hint: {
    marginTop: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  startTime: {
    flex: 1,
  },
  travel: {
    flex: 1.2,
  },
  label: {
    marginBottom: 8,
    fontWeight: '600',
  },
  // Lines up with the start time box next to it.
  toggle: {
    marginVertical: 0,
  },
  routeNote: {
    marginTop: -8,
  },
  convert: {
    marginTop: 12,
  },
  freeCard: {
    marginTop: 12,
    padding: 16,
    borderRadius: BorderRadius.md,
    gap: 4,
  },
});
