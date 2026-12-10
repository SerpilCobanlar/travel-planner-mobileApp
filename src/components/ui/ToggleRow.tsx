import React from 'react';
import { View, StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { BorderRadius } from '@/constants/theme';

interface ToggleRowProps {
  labelFalse: string;
  labelTrue: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** E.g. no vertical margin when it sits next to another field. */
  style?: StyleProp<ViewStyle>;
}

export function ToggleRow({ labelFalse, labelTrue, value, onValueChange, style }: ToggleRowProps) {
  const theme = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundElement }, style]}>
      <TouchableOpacity 
        style={[styles.option, !value && [styles.selected, { backgroundColor: theme.primary }]]} 
        onPress={() => onValueChange(false)}
        activeOpacity={0.8}
      >
        <ThemedText style={[styles.text, !value && { color: theme.onPrimary }]}>{labelFalse}</ThemedText>
      </TouchableOpacity>
      <TouchableOpacity 
        style={[styles.option, value && [styles.selected, { backgroundColor: theme.primary }]]} 
        onPress={() => onValueChange(true)}
        activeOpacity={0.8}
      >
        <ThemedText style={[styles.text, value && { color: theme.onPrimary }]}>{labelTrue}</ThemedText>
      </TouchableOpacity>
    </View>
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
  }
});
