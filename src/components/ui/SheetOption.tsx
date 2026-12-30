import { Pressable, StyleSheet } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';

/**
 * A choice row inside a bottom sheet: icon and label in a bordered box.
 * The profile photo and attachment sheets use it, so they look the same (#136).
 */
export function SheetOption({
  icon,
  label,
  onPress,
  destructive = false,
}: {
  icon: IconSymbolName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  const theme = useTheme();
  const color = destructive ? theme.error : theme.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.option, { borderColor: theme.border }, pressed && styles.pressed]}
    >
      <IconSymbol name={icon} size={22} color={destructive ? theme.error : theme.primary} />
      <ThemedText type="smallBold" style={{ color }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export const sheetOptionStyles = StyleSheet.create({
  list: {
    gap: 10,
  },
});

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
