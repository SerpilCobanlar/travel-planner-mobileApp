/**
 * The side menu (#120): opened from the avatar at the top right of the main
 * tabs, it slides in from the right over a dimmed backdrop. Tapping outside,
 * swiping it to the right or the back button closes it.
 *
 * Holds what isn't a tab: the profile, waiting invitations, settings, help,
 * the privacy policy, the app version and signing out.
 * Like the dialogs, it is one host near the root, opened with openSideMenu().
 */
import { Image } from 'expo-image';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/Avatar';
import { showDialog } from '@/components/ui/Dialog';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/use-theme';
import { useReceivedInvitations } from '@/lib/queries/members';
import { useMyProfile } from '@/lib/queries/profile';
import { supabase } from '@/lib/supabaseClient';
import { useTranslation } from '@/localization';

const SITE_URL = 'https://serpilcobanlar.github.io/travel-planner-mobileApp/';
const SUPPORT_EMAIL = 'hellotripath@gmail.com';
const DURATION = 220;

let opener: (() => void) | null = null;

export function openSideMenu() {
  opener?.();
}

/** Mount once near the root, inside the providers, for signed-in users. */
export function SideMenuHost() {
  const theme = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { user } = useAuth();
  const { data: profile } = useMyProfile(user?.id);
  const { data: invitations } = useReceivedInvitations(!!user);
  const invitationCount = invitations?.length ?? 0;

  const width = Math.min(340, Math.round(screenWidth * 0.84));
  const [visible, setVisible] = useState(false);
  // 0 = open, `width` = off screen to the right.
  const offset = useSharedValue(width);

  useEffect(() => {
    opener = () => {
      offset.set(width);
      setVisible(true);
      offset.set(withTiming(0, { duration: DURATION }));
    };
    return () => {
      opener = null;
    };
  }, [offset, width]);

  const close = (then?: () => void) => {
    offset.set(
      withTiming(width, { duration: DURATION }, (finished) => {
        if (finished) runOnJS(setVisible)(false);
      })
    );
    // Navigate right away; the menu slides out over the new screen.
    then?.();
  };

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
    // close only reads stable values
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pan = Gesture.Pan()
    .activeOffsetX(12)
    .failOffsetY([-16, 16])
    .onUpdate((e) => {
      offset.set(Math.max(0, e.translationX));
    })
    .onEnd((e) => {
      if (e.translationX > width / 3 || e.velocityX > 600) {
        offset.set(
          withTiming(width, { duration: DURATION }, (finished) => {
            if (finished) runOnJS(setVisible)(false);
          })
        );
      } else {
        offset.set(withTiming(0, { duration: DURATION }));
      }
    });

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: 1 - offset.get() / width }));

  const go = (href: Href) => close(() => router.push(href));

  const signOut = () =>
    close(() =>
      showDialog(t('menu.signOutTitle'), undefined, [
        { text: t('trip.cancel'), style: 'cancel' },
        { text: t('profile.logout'), style: 'destructive', onPress: () => void supabase.auth.signOut() },
      ])
    );

  const item = (
    icon: IconSymbolName,
    label: string,
    onPress: () => void,
    extra?: { badge?: number; caption?: string }
  ) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={extra?.badge ? `${label}, ${extra.badge}` : label}
      style={({ pressed }) => [styles.item, pressed && { backgroundColor: theme.backgroundSelected }]}
    >
      <IconSymbol name={icon} size={22} color={theme.textSecondary} />
      <View style={styles.itemText}>
        <ThemedText style={styles.itemLabel}>{label}</ThemedText>
        {extra?.caption ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {extra.caption}
          </ThemedText>
        ) : null}
      </View>
      {extra?.badge ? (
        <View style={[styles.badge, { backgroundColor: theme.primary }]}>
          <ThemedText style={[styles.badgeText, { color: theme.onPrimary }]}>{extra.badge}</ThemedText>
        </View>
      ) : null}
    </Pressable>
  );

  if (!visible || !user) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={() => close()}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={styles.fill} onPress={() => close()} accessibilityLabel={t('common.close')} />
        </Animated.View>

        <GestureDetector gesture={pan}>
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.panel,
              {
                width,
                backgroundColor: theme.background,
                paddingTop: insets.top + 12,
                paddingBottom: insets.bottom + 12,
              },
              panelStyle,
            ]}
          >
            <View style={styles.brand}>
              <Image source={require('@/assets/images/icon.png')} style={styles.logo} />
              <ThemedText type="subtitle" style={styles.brandText}>
                Tripath
              </ThemedText>
            </View>

            <Pressable
              onPress={() => go('/profile')}
              accessibilityRole="button"
              accessibilityHint={t('menu.openProfile')}
              style={({ pressed }) => [
                styles.userCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && styles.pressed,
              ]}
            >
              <Avatar url={profile?.avatarUrl} name={profile?.username || user.email} size={48} />
              <View style={styles.userText}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  @{profile?.username ?? ''}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {user.email}
                </ThemedText>
              </View>
              <IconSymbol name="chevron.right" size={18} color={theme.textSecondary} />
            </Pressable>

            <View style={styles.items}>
              {invitationCount > 0 &&
                item('mail.open', t('menu.invitations'), () => close(() => router.navigate('/')), {
                  badge: invitationCount,
                })}
              {item('gearshape', t('menu.settings'), () => go('/settings'), { caption: t('menu.settingsCaption') })}
              {item('questionmark.circle', t('menu.help'), () =>
                close(() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Tripath')}`))
              )}
              {item('shield', t('menu.privacy'), () => close(() => void Linking.openURL(`${SITE_URL}privacy.html`)))}
            </View>

            <View style={styles.footer}>
              <View style={[styles.separator, { backgroundColor: theme.border }]} />
              {item('rectangle.portrait.and.arrow.right', t('profile.logout'), signOut)}
              <ThemedText type="small" themeColor="textSecondary" style={styles.version}>
                {t('menu.version').replace('{version}', Constants.expoConfig?.version ?? '')}
              </ThemedText>
            </View>
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  panel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  brandText: {
    fontSize: 22,
    lineHeight: 28,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  userText: {
    flex: 1,
    gap: 2,
  },
  items: {
    gap: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  itemText: {
    flex: 1,
    gap: 1,
  },
  itemLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
  },
  footer: {
    marginTop: 'auto',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  version: {
    paddingHorizontal: 8,
    marginTop: 6,
  },
  pressed: {
    opacity: 0.7,
  },
});
