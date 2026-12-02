import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/use-theme';
import { useProfileUsername } from '@/lib/queries/trips';
import { useTranslation } from '@/localization';

// Same height as the compact buttons next to it (e.g. New Trip).
export const PROFILE_BUTTON_SIZE = 40;
const SIZE = PROFILE_BUTTON_SIZE;

/**
 * Round avatar in the top right of the main tabs that opens the profile (#68).
 * Shows the first letter of the username until avatars exist.
 */
export function ProfileButton({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: username } = useProfileUsername(user?.id);

  const initial = (username || user?.email || '?').charAt(0).toLocaleUpperCase();

  return (
    <Pressable
      onPress={() => router.push('/profile')}
      accessibilityRole="button"
      accessibilityLabel={t('tabs.profile')}
      hitSlop={6}
      style={({ pressed }) => [
        styles.avatar,
        { backgroundColor: theme.primary, borderColor: theme.background },
        pressed && styles.pressed,
        style,
      ]}
    >
      <ThemedText style={[styles.initial, { color: theme.onPrimary }]}>{initial}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  initial: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
  },
});
