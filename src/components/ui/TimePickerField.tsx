import React, { useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { TimeSheet } from '@/components/ui/TimeSheet';
import { BorderRadius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';
import { IconSymbol } from './IconSymbol';

interface TimePickerFieldProps {
  label: string;
  value: string | null; // HH:mm
  onChange: (timeStr: string | null) => void;
  allowClear?: boolean;
  /** Where the wheels start when there is no value yet. */
  fallback?: string;
}

/** A time field that opens the app's own time sheet (no system clock dialog). */
export function TimePickerField({ label, value, onChange, allowClear = true, fallback }: TimePickerFieldProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  // A small × inside the field instead of a text link above it, so long labels
  // in half-width columns never collide with it.
  const clearButton =
    allowClear && value ? (
      <Pressable
        onPress={() => onChange(null)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`${t('common.clear')}: ${label}`}
        style={[styles.clear, { backgroundColor: theme.border }]}
      >
        <IconSymbol name="xmark" size={12} color={theme.textSecondary} />
      </Pressable>
    ) : null;

  return (
    <View style={styles.container}>
      <ThemedText style={styles.label} numberOfLines={1}>
        {label}
      </ThemedText>

      <TouchableOpacity
        style={[styles.input, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
        onPress={() => setOpen(true)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <ThemedText style={{ color: value ? theme.text : theme.textSecondary }}>
          {value || t('item.timePlaceholder')}
        </ThemedText>
        {clearButton ?? <IconSymbol name="clock" size={20} color={theme.textSecondary} />}
      </TouchableOpacity>

      <TimeSheet
        visible={open}
        title={label}
        value={value}
        fallback={fallback}
        onConfirm={(time) => {
          setOpen(false);
          onChange(time);
        }}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
    flex: 1,
  },
  label: {
    fontWeight: '600',
    marginBottom: 8,
  },
  clear: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
