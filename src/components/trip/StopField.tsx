import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Stop } from '@/lib/transportRoute';
import { useTranslation } from '@/localization';

/** One end of a transport plan (#104); shared by the plan and reservation forms (#118). */
export function StopField({
  field,
  stop,
  color,
  onPress,
  onClear,
}: {
  field: 'from' | 'to';
  stop: Stop | null;
  color: string;
  onPress: () => void;
  onClear: () => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const label = t(field === 'from' ? 'stops.from' : 'stops.to');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}
    >
      <IconSymbol name={field === 'from' ? 'stop.from' : 'stop.to'} size={20} color={color} />
      <View style={styles.text}>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
        {stop ? (
          <ThemedText type="smallBold" numberOfLines={1}>
            {stop.code ? `${stop.code} · ${stop.name}` : stop.name}
          </ThemedText>
        ) : (
          <ThemedText themeColor="textSecondary">{t('stops.choose')}</ThemedText>
        )}
      </View>
      {stop ? (
        <Pressable
          onPress={onClear}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`${t('common.clear')}: ${label}`}
        >
          <IconSymbol name="xmark" size={16} color={theme.textSecondary} />
        </Pressable>
      ) : (
        <IconSymbol name="chevron.right" size={18} color={theme.textSecondary} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.control,
    borderWidth: 1,
  },
  text: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
