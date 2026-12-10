import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ProfileButton } from '@/components/ProfileButton';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

export const TAB_HEADER_HEIGHT = 56;

/**
 * Top bar of the main tabs: the title on the left and the profile button on
 * the right, at the same size and place on every tab. `overlay` floats it
 * over a full-screen map without a background or title.
 */
export function TabHeader({
  title,
  overlay = false,
  style,
}: {
  title?: string;
  overlay?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="box-none"
      style={[styles.bar, overlay ? styles.overlay : { backgroundColor: theme.background }, style]}
    >
      {title ? (
        <ThemedText type="subtitle" style={styles.title} numberOfLines={1}>
          {title}
        </ThemedText>
      ) : (
        <View />
      )}
      <ProfileButton />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: TAB_HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  title: {
    flexShrink: 1,
    fontSize: 24,
    lineHeight: 32,
  },
});
