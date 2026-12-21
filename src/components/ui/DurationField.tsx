/**
 * How long a plan takes (#117): one field that reads "1 sa 30 dk". Tapping it
 * opens a sheet with quick picks on top and hour and minute wheels below
 * (the same wheels as the time picker).
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Wheel, wheelStyles } from '@/components/ui/TimeSheet';
import { BorderRadius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';
import { formatDuration } from '@/lib/validation/tripItem';

/** Quick picks in minutes; 240 reads "half day" and 480 "full day". */
const QUICK_PICKS = [30, 60, 120, 240, 480] as const;
const HOURS = Array.from({ length: 13 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
/** Opened empty, the wheels start at one hour. */
const FALLBACK_MINUTES = 60;

type Translate = ReturnType<typeof useTranslation>['t'];

export function durationLabel(minutes: number, t: Translate): string {
  if (minutes === 240) return t('item.halfDay');
  if (minutes === 480) return t('item.fullDay');
  return formatDuration(minutes, t);
}

/** Minutes → [hours, minutes] on the wheels (5 minute steps, up to 12 h 55). */
function toWheels(minutes: number): [number, number] {
  const rounded = Math.min(12 * 60 + 55, Math.max(0, Math.round(minutes / 5) * 5));
  return [Math.floor(rounded / 60), rounded % 60];
}

function DurationSheet({
  visible,
  title,
  value,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: number | null;
  onConfirm: (minutes: number) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [draft, setDraft] = useState(() => toWheels(value ?? FALLBACK_MINUTES));

  // Start from the given value each time the sheet opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(toWheels(value ?? FALLBACK_MINUTES));
  }

  const total = draft[0] * 60 + draft[1];

  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      <View style={styles.quickRow}>
        {QUICK_PICKS.map((minutes) => {
          const selected = value === minutes;
          return (
            <TouchableOpacity
              key={minutes}
              onPress={() => onConfirm(minutes)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.quick,
                {
                  backgroundColor: selected ? theme.primary : theme.backgroundElement,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}
            >
              <ThemedText style={[styles.quickText, { color: selected ? theme.onPrimary : theme.text }]}>
                {durationLabel(minutes, t)}
              </ThemedText>
            </TouchableOpacity>
          );
        })}
      </View>

      <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
        {t('item.durationSheetHint')}
      </ThemedText>

      <View style={wheelStyles.wheels}>
        <View pointerEvents="none" style={[wheelStyles.band, { backgroundColor: theme.primarySoft }]} />
        <Wheel
          values={HOURS}
          value={draft[0]}
          onChange={(h) => setDraft(([, m]) => [h, m])}
          label={t('common.hour')}
          format={(h) => t('item.durationH').replace('{h}', String(h))}
        />
        <Wheel
          values={MINUTES}
          value={draft[1]}
          onChange={(m) => setDraft(([h]) => [h, m])}
          label={t('common.minute')}
          format={(m) => t('item.durationM').replace('{m}', String(m))}
        />
      </View>

      <Button title={t('common.done')} onPress={() => onConfirm(total)} disabled={total === 0} />
    </BottomSheet>
  );
}

interface DurationFieldProps {
  value: number | null;
  onChange: (minutes: number | null) => void;
}

export function DurationField({ value, onChange }: DurationFieldProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <TouchableOpacity
        style={[styles.input, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
        onPress={() => setOpen(true)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={t('item.duration')}
        accessibilityValue={{ text: value ? durationLabel(value, t) : '' }}
      >
        <ThemedText style={{ color: value ? theme.text : theme.textSecondary }}>
          {value ? durationLabel(value, t) : t('item.durationPlaceholder')}
        </ThemedText>
        {value ? (
          <Pressable
            onPress={() => onChange(null)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`${t('common.clear')}: ${t('item.duration')}`}
            style={[styles.clear, { backgroundColor: theme.border }]}
          >
            <IconSymbol name="xmark" size={12} color={theme.textSecondary} />
          </Pressable>
        ) : (
          <IconSymbol name="clock" size={20} color={theme.textSecondary} />
        )}
      </TouchableOpacity>

      <DurationSheet
        visible={open}
        title={t('item.duration')}
        value={value}
        onConfirm={(minutes) => {
          setOpen(false);
          onChange(minutes);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clear: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quick: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickText: {
    fontSize: 14,
    fontWeight: '600',
  },
  hint: {
    marginTop: 16,
    textAlign: 'center',
  },
});
