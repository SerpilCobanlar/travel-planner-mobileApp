import React from 'react';
import { View, StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { BorderRadius } from '@/constants/theme';

interface SegmentedRowProps<T extends string | number | boolean> {
  options: readonly { value: T; label: string }[];
  value: T;
  onValueChange: (value: T) => void;
  /** E.g. no vertical margin when it sits next to another field. */
  style?: StyleProp<ViewStyle>;
}

/** Pick one of a few options; the app's one segmented control. */
export function SegmentedRow<T extends string | number | boolean>({
  options,
  value,
  onValueChange,
  style,
}: SegmentedRowProps<T>) {
  const theme = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundElement }, style]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <TouchableOpacity
            key={String(option.value)}
            style={[styles.option, selected && [styles.selected, { backgroundColor: theme.primary }]]}
            onPress={() => onValueChange(option.value)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ selected }}
          >
            <ThemedText style={[styles.text, selected && { color: theme.onPrimary }]} numberOfLines={1}>
              {option.label}
            </ThemedText>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

interface ToggleRowProps {
  labelFalse: string;
  labelTrue: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  style?: StyleProp<ViewStyle>;
}

/** Two options for a yes/no value. */
export function ToggleRow({ labelFalse, labelTrue, value, onValueChange, style }: ToggleRowProps) {
  return (
    <SegmentedRow
      options={[
        { value: false, label: labelFalse },
        { value: true, label: labelTrue },
      ]}
      value={value}
      onValueChange={onValueChange}
      style={style}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    // Same height as text, time and select fields, so it lines up next to them.
    height: 48,
    borderRadius: BorderRadius.md,
    padding: 4,
    marginVertical: 16,
  },
  option: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 4,
  },
  selected: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  text: {
    fontWeight: '500',
  },
});
