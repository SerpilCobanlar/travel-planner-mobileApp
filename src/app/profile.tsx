import React, { useState } from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { showDialog } from '@/components/ui/Dialog';
import { Stack } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { usePreferences, LanguagePreference } from '@/context/PreferencesContext';
import { useTranslation } from '@/localization';
import { supabase } from '@/lib/supabaseClient';
import { useProfileUsername } from '@/lib/queries/trips';
import { useTheme } from '@/hooks/use-theme';
import { IconSymbol } from '@/components/ui/IconSymbol';

export default function ProfileScreen() {
  const { user } = useAuth();
  const { theme, setTheme, language, setLanguage } = usePreferences();
  const { t } = useTranslation();
  const colors = useTheme();
  const systemTheme = useColorScheme() || 'light';
  
  const { data: username } = useProfileUsername(user?.id);

  const [isDeleting, setIsDeleting] = useState(false);

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  // #21: Google Play requires in-app account deletion (see delete_my_account()).
  const deleteAccount = async () => {
    setIsDeleting(true);
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      console.error('DELETE_ACCOUNT_ERROR', error);
      setIsDeleting(false);
      showDialog(t('auth.error'), t('profile.deleteAccountError'));
      return;
    }
    // Files of the deleted trips are removed by the hourly storage-cleanup run (#75).
    // The user no longer exists on the server; just clear the local session.
    await supabase.auth.signOut({ scope: 'local' });
  };

  const handleDeleteAccount = () => {
    showDialog(t('profile.deleteAccountTitle'), t('profile.deleteAccountMessage'), [
      { text: t('trip.cancel'), style: 'cancel' },
      { text: t('profile.deleteAccountConfirm'), style: 'destructive', onPress: deleteAccount },
    ]);
  };

  const getSystemThemeText = () => {
    const mode = systemTheme === 'dark' ? t('profile.themeDark') : t('profile.themeLight');
    return t('profile.themeSystemCurrent').replace('{mode}', mode);
  };

  return (
    <Screen scrollable safeArea="bottom">
      {/* Opened from the avatar on the main tabs (#68), so it has a back button. */}
      <Stack.Screen options={{ title: t('profile.title') }} />

      <Card style={styles.infoCard}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          {t('auth.email')}
        </ThemedText>
        <ThemedText type="default" style={styles.infoText}>
          {user?.email || '-'}
        </ThemedText>

        <View style={styles.spacer} />

        <ThemedText type="smallBold" themeColor="textSecondary">
          {t('auth.username')}
        </ThemedText>
        <ThemedText type="default" style={styles.infoText}>
          {username || '-'}
        </ThemedText>
      </Card>

      <ThemedText type="subtitle" style={styles.sectionTitle}>
        {t('profile.settings')}
      </ThemedText>
      
      <Card>
        <View style={styles.settingRow}>
          <View style={styles.rowHeader}>
            <IconSymbol name="gearshape.fill" size={20} color={colors.textSecondary} />
            <ThemedText style={styles.rowTitle}>{t('profile.theme')}</ThemedText>
          </View>
          <View style={styles.buttonGroupVertical}>
            <Button
              title={getSystemThemeText()}
              variant={theme === 'system' ? 'primary' : 'outline'}
              onPress={() => setTheme('system')}
              style={[styles.themeBtn, theme !== 'system' && { borderColor: colors.border }] as any}
            />
            <View style={styles.buttonGroup}>
              <Button
                title={t('profile.themeLight')}
                variant={theme === 'light' ? 'primary' : 'outline'}
                onPress={() => setTheme('light')}
                style={[styles.smallButton, theme !== 'light' && { borderColor: colors.border }] as any}
                textStyle={styles.smallButtonText}
              />
              <Button
                title={t('profile.themeDark')}
                variant={theme === 'dark' ? 'primary' : 'outline'}
                onPress={() => setTheme('dark')}
                style={[styles.smallButton, theme !== 'dark' && { borderColor: colors.border }] as any}
                textStyle={styles.smallButtonText}
              />
            </View>
          </View>
        </View>

        <View style={[styles.separator, { backgroundColor: colors.border }]} />

        <View style={styles.settingRow}>
          <View style={styles.rowHeader}>
            <IconSymbol name="globe" size={20} color={colors.textSecondary} />
            <ThemedText style={styles.rowTitle}>{t('profile.language')}</ThemedText>
          </View>
          <View style={styles.buttonGroup}>
            {(['tr', 'en'] as LanguagePreference[]).map((lOpt) => (
              <Button
                key={lOpt}
                title={lOpt === 'tr' ? 'Türkçe' : 'English'}
                variant={language === lOpt ? 'primary' : 'outline'}
                onPress={() => setLanguage(lOpt)}
                style={[styles.smallButton, language !== lOpt && { borderColor: colors.border }] as any}
                textStyle={styles.smallButtonText}
              />
            ))}
          </View>
        </View>
      </Card>

      <Button 
        title={t('profile.logout')}
        onPress={handleLogout}
        style={styles.logoutButton}
        variant="ghost"
      />

      <Button
        title={t('profile.deleteAccount')}
        onPress={handleDeleteAccount}
        loading={isDeleting}
        variant="ghost"
        textStyle={{ color: colors.error }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  infoCard: {
    marginTop: 8,
    marginBottom: 24,
  },
  infoText: {
    marginTop: 4,
    fontSize: 18,
  },
  spacer: {
    height: 16,
  },
  sectionTitle: {
    marginBottom: 12,
    fontSize: 20,
  },
  settingRow: {
    paddingVertical: 8,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  rowTitle: {
    marginLeft: 8,
  },
  buttonGroupVertical: {
    gap: 8,
  },
  buttonGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  themeBtn: {
    height: 40,
    paddingHorizontal: 12,
  },
  smallButton: {
    height: 40,
    paddingHorizontal: 12,
    flex: 1,
  },
  smallButtonText: {
    fontSize: 14,
  },
  separator: {
    height: 1,
    marginVertical: 12,
  },
  logoutButton: {
    marginTop: 20,
  }
});
