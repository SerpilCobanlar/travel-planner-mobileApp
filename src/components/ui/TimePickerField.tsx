import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Platform, Pressable } from 'react-native';
import DateTimePicker, { DateTimePickerChangeEvent } from '@react-native-community/datetimepicker';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';
import { usePreferences } from '@/context/PreferencesContext';
import { BorderRadius } from '@/constants/theme';
import { parseTime, toTimeString } from '@/lib/date';
import { IconSymbol } from './IconSymbol';

interface TimePickerFieldProps {
  label: string;
  value: string | null; // HH:mm
  onChange: (timeStr: string | null) => void;
  allowClear?: boolean;
}

export function TimePickerField({ label, value, onChange, allowClear = true }: TimePickerFieldProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { activeTheme } = usePreferences();
  const [show, setShow] = useState(false);

  const parsedTime = parseTime(value ?? '12:00');

  // onValueChange fires only for a confirmed selection; cancelling calls onDismiss.
  const handleValueChange = (_event: DateTimePickerChangeEvent, selectedDate: Date) => {
    if (Platform.OS === 'android') {
      setShow(false);
    }
    onChange(toTimeString(selectedDate));
  };

  const handleDismiss = () => setShow(false);

  // iOS renders an inline picker that already shows a time, so an empty value
  // would look selected without being set. Show a placeholder until the user taps it.
  const handlePlaceholderPress = () => {
    if (Platform.OS === 'ios') {
      onChange('12:00');
    } else {
      setShow(true);
    }
  };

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

      {Platform.OS === 'ios' && value ? (
        <View style={styles.iosRow}>
          <View style={[styles.iosContainer, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
            <DateTimePicker
              value={parsedTime}
              mode="time"
              display="default"
              onValueChange={handleValueChange}
              themeVariant={activeTheme}
              style={styles.iosPicker}
            />
          </View>
          {clearButton}
        </View>
      ) : (
        <>
          <TouchableOpacity
            style={[styles.input, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
            onPress={handlePlaceholderPress}
            activeOpacity={0.7}
          >
            <ThemedText style={{ color: value ? theme.text : theme.textSecondary }}>
              {value || t('item.timePlaceholder')}
            </ThemedText>
            {clearButton ?? <IconSymbol name="clock" size={20} color={theme.textSecondary} />}
          </TouchableOpacity>

          {show && (
            <DateTimePicker
              value={parsedTime}
              mode="time"
              display="default"
              onValueChange={handleValueChange}
              onDismiss={handleDismiss}
            />
          )}
        </>
      )}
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
  iosRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iosContainer: {
    height: 48,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingLeft: 8,
  },
  iosPicker: {
    height: 48,
    width: 90,
  },
});
