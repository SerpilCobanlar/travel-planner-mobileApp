import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, FlatList } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';
import { BorderRadius } from '@/constants/theme';
import { IconSymbol } from './IconSymbol';

interface Option {
  label: string;
  value: string;
}

interface SelectFieldProps {
  label: string;
  value: string | null;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function SelectField({ label, value, options, onChange, placeholder, disabled }: SelectFieldProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [modalVisible, setModalVisible] = useState(false);

  const selectedOption = options.find((o) => o.value === value);

  const handleSelect = (val: string) => {
    onChange(val);
    setModalVisible(false);
  };

  return (
    <View style={styles.container}>
      <ThemedText style={styles.label}>{label}</ThemedText>

      <TouchableOpacity
        style={[
          styles.input,
          { borderColor: theme.border, backgroundColor: disabled ? theme.backgroundSelected : theme.backgroundElement },
          disabled && { opacity: 0.6 },
        ]}
        onPress={() => !disabled && setModalVisible(true)}
        activeOpacity={0.7}
        disabled={disabled}
      >
        <ThemedText style={{ color: selectedOption ? theme.text : theme.textSecondary }}>
          {selectedOption ? selectedOption.label : (placeholder ?? t('common.select'))}
        </ThemedText>
        <IconSymbol name="chevron.right" size={20} color={theme.textSecondary} />
      </TouchableOpacity>

      <BottomSheet
        visible={modalVisible}
        title={label}
        onClose={() => setModalVisible(false)}
        contentStyle={styles.sheetContent}
      >
        <FlatList
          data={options}
          keyExtractor={(item) => item.value}
          renderItem={({ item }) => {
            const selected = item.value === value;
            return (
              <TouchableOpacity
                style={[styles.optionRow, { borderBottomColor: theme.border }]}
                onPress={() => handleSelect(item.value)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <ThemedText style={selected && { color: theme.primary, fontWeight: '700' }}>{item.label}</ThemedText>
                {selected ? <IconSymbol name="checkmark" size={18} color={theme.primary} /> : null}
              </TouchableOpacity>
            );
          }}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
    flex: 1,
  },
  label: {
    marginBottom: 8,
    fontWeight: '600',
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
  // Rows run edge to edge in the sheet.
  sheetContent: {
    paddingHorizontal: 0,
    marginTop: 8,
  },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
