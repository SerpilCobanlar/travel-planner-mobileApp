import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { showDialog } from '@/components/ui/Dialog';
import { Stack } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/localization';
import { supabase } from '@/lib/supabaseClient';
import { removeAvatar } from '@/lib/profile';
import { AccountSection } from '@/components/profile/AccountSection';
import { useTheme } from '@/hooks/use-theme';

export default function ProfileScreen() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const colors = useTheme();

  const [isDeleting, setIsDeleting] = useState(false);

  // #21: Google Play requires in-app account deletion (see delete_my_account()).
  const deleteAccount = async () => {
    setIsDeleting(true);
    // The photo isn't a trip file, so it goes first, while the user still exists (#86).
    if (user) await removeAvatar(user.id).catch(() => undefined);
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

  return (
    <Screen scrollable safeArea="bottom">
      {/* Opened from the side menu (#120), so it has a back button. */}
      <Stack.Screen options={{ title: t('profile.title') }} />

      <AccountSection />

      <Button
        title={t('profile.deleteAccount')}
        onPress={handleDeleteAccount}
        style={styles.deleteButton}
        loading={isDeleting}
        variant="ghost"
        textStyle={{ color: colors.error }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  deleteButton: {
    marginTop: 8,
  },
});
