/**
 * Settings (#120), opened from the side menu: theme, language, notifications
 * (coming with #91) and the files kept on the phone for offline reading (#83).
 * The account itself (photo, username, email, password, deletion) is on the
 * profile screen.
 */
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { showDialog } from '@/components/ui/Dialog';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { SegmentedRow } from '@/components/ui/ToggleRow';
import { usePreferences, type LanguagePreference, type ThemePreference } from '@/context/PreferencesContext';
import { useTheme } from '@/hooks/use-theme';
import { clearOfflineAttachments, offlineAttachmentsUsage } from '@/lib/offlineFiles';
import { resetOfflinePrefetch } from '@/lib/offlinePrefetch';
import { useTranslation } from '@/localization';

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function SettingsScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { theme: themePref, setTheme, language, setLanguage } = usePreferences();
  const systemTheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  const [usage, setUsage] = useState(() => offlineAttachmentsUsage());
  useFocusEffect(useCallback(() => setUsage(offlineAttachmentsUsage()), []));

  const clearOffline = () =>
    showDialog(t('settings.offlineClearTitle'), t('settings.offlineClearText'), [
      { text: t('trip.cancel'), style: 'cancel' },
      {
        text: t('settings.offlineClear'),
        style: 'destructive',
        onPress: () => {
          clearOfflineAttachments();
          // Lets the next prefetch download the upcoming trips' files again.
          resetOfflinePrefetch();
          setUsage(offlineAttachmentsUsage());
        },
      },
    ]);

  const header = (icon: IconSymbolName, title: string) => (
    <View style={styles.cardHeader}>
      <IconSymbol name={icon} size={20} color={theme.textSecondary} />
      <ThemedText type="smallBold">{title}</ThemedText>
    </View>
  );

  return (
    <Screen scrollable safeArea="bottom">
      <Stack.Screen options={{ title: t('settings.title') }} />

      <Card style={styles.card}>
        {header('sun.max.fill', t('profile.theme'))}
        <SegmentedRow<ThemePreference>
          options={[
            { value: 'system', label: t('profile.themeSystem') },
            { value: 'light', label: t('profile.themeLight') },
            { value: 'dark', label: t('profile.themeDark') },
          ]}
          value={themePref}
          onValueChange={setTheme}
          style={styles.segmented}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {t('settings.themeSystemNow').replace(
            '{mode}',
            systemTheme === 'dark' ? t('profile.themeDark') : t('profile.themeLight')
          )}
        </ThemedText>

        <View style={[styles.separator, { backgroundColor: theme.border }]} />

        {header('globe', t('profile.language'))}
        <SegmentedRow<LanguagePreference>
          options={[
            { value: 'tr', label: 'Türkçe' },
            { value: 'en', label: 'English' },
          ]}
          value={language}
          onValueChange={setLanguage}
          style={styles.segmented}
        />
      </Card>

      <Card style={styles.card}>
        {header('bell', t('settings.notifications'))}
        <ThemedText type="small" themeColor="textSecondary">
          {t('settings.notificationsSoon')}
        </ThemedText>
      </Card>

      <Card style={styles.card}>
        {header('cloud.offline', t('settings.offline'))}
        <ThemedText type="small" themeColor="textSecondary" style={styles.offlineText}>
          {t('settings.offlineText')}
        </ThemedText>
        <ThemedText style={styles.usage}>
          {usage.count === 0
            ? t('settings.offlineEmpty')
            : t('settings.offlineUsage')
                .replace('{count}', String(usage.count))
                .replace('{size}', formatSize(usage.bytes))}
        </ThemedText>
        <Button
          title={t('settings.offlineClear')}
          variant="outline"
          onPress={clearOffline}
          disabled={usage.count === 0}
          style={styles.clearButton}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  segmented: {
    marginTop: 12,
    marginBottom: 8,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 16,
  },
  offlineText: {
    marginTop: 8,
  },
  usage: {
    marginTop: 12,
    fontWeight: '700',
  },
  clearButton: {
    marginTop: 12,
  },
});
