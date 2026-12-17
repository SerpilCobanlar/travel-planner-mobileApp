/**
 * Shown at the bottom of every screen while the app is offline (#83): the
 * screens show the copy kept on the phone, and nothing can be changed.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';
import { useIsOnline } from '@/lib/network';

export function OfflineBanner() {
  const online = useIsOnline();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { t } = useTranslation();
  if (online) return null;

  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: insets.bottom + 72 }]}>
      <View style={[styles.banner, { backgroundColor: theme.text }]} accessibilityRole="alert">
        <IconSymbol name="cloud.offline" size={16} color={theme.background} />
        <ThemedText type="small" style={[styles.text, { color: theme.background }]}>
          {t('offline.banner')}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    opacity: 0.92,
  },
  text: {
    fontWeight: '700',
    flexShrink: 1,
  },
});
