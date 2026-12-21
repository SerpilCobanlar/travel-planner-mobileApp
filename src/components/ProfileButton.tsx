import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/use-theme';
import { useMyProfile } from '@/lib/queries/profile';
import { useTranslation } from '@/localization';

// Same height as the compact buttons next to it (e.g. New Trip).
export const PROFILE_BUTTON_SIZE = 40;
const SIZE = PROFILE_BUTTON_SIZE;

/**
 * Round avatar in the top right of the main tabs that opens the profile (#68).
 * Shows the profile photo (#86), else the first letter of the username.
 */
export function ProfileButton({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: profile } = useMyProfile(user?.id);

  return (
    <Pressable
      onPress={() => router.push('/profile')}
      accessibilityRole="button"
      accessibilityLabel={t('tabs.profile')}
      hitSlop={6}
      style={({ pressed }) => [
        styles.avatar,
        { borderColor: theme.background },
        pressed && styles.pressed,
        style,
      ]}
    >
      <Avatar url={profile?.avatarUrl} name={profile?.username || user?.email} size={SIZE - 4} />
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
