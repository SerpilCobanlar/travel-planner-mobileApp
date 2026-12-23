/**
 * The top of the profile screen (#86): photo, username, email and password,
 * each changed in its own bottom sheet.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/Avatar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { showDialog } from '@/components/ui/Dialog';
import { FieldError } from '@/components/ui/FieldError';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { PasswordRequirements } from '@/components/ui/PasswordRequirements';
import { TextInput } from '@/components/ui/TextInput';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabaseClient';
import { useMyProfile } from '@/lib/queries/profile';
import {
  ProfileError,
  changeEmail,
  changePassword,
  pickAvatar,
  removeAvatar,
  updateUsername,
  uploadAvatar,
} from '@/lib/profile';
import { meetsPasswordRules } from '@/lib/validation/password';
import { useTranslation, type TranslationKey } from '@/localization';

type Sheet = 'photo' | 'username' | 'email' | 'password' | null;

const AVATAR_SIZE = 96;

export function AccountSection() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: profile } = useMyProfile(user?.id);

  const [sheet, setSheetState] = useState<Sheet>(null);
  // Bumped on every open, as the forms' key, so each opens empty.
  const [openCount, setOpenCount] = useState(0);
  const setSheet = (next: Sheet) => {
    if (next) setOpenCount((n) => n + 1);
    setSheetState(next);
  };
  const [photoBusy, setPhotoBusy] = useState(false);

  const refreshProfile = () => queryClient.invalidateQueries({ queryKey: ['profile', user?.id ?? ''] });
  const errorText = (e: unknown) =>
    t(`profile.errors.${e instanceof ProfileError ? e.reason : 'failed'}` as TranslationKey);

  // The confirmation links are opened in the mail app or the browser, so the
  // app isn't told when the address changes. The saved session keeps the old
  // address until it is refreshed: refresh it whenever the profile is shown
  // and when the app comes back to the front, so the new address shows.
  const refreshUser = useCallback(() => {
    supabase.auth.refreshSession().catch(() => undefined);
  }, []);
  useFocusEffect(refreshUser);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refreshUser());
    return () => sub.remove();
  }, [refreshUser]);

  if (!user) return null;
  const pendingEmail = user.new_email || null;

  const setPhoto = async (source: 'library' | 'camera') => {
    setSheet(null);
    try {
      const uri = await pickAvatar(source);
      if (!uri) return;
      setPhotoBusy(true);
      await uploadAvatar(user.id, uri);
      await refreshProfile();
    } catch (e) {
      showDialog(t('auth.error'), errorText(e));
    } finally {
      setPhotoBusy(false);
    }
  };

  const deletePhoto = () => {
    setSheet(null);
    showDialog(t('profile.removePhotoTitle'), undefined, [
      { text: t('trip.cancel'), style: 'cancel' },
      {
        text: t('profile.removePhoto'),
        style: 'destructive',
        onPress: async () => {
          setPhotoBusy(true);
          try {
            await removeAvatar(user.id);
            await refreshProfile();
          } catch (e) {
            showDialog(t('auth.error'), errorText(e));
          } finally {
            setPhotoBusy(false);
          }
        },
      },
    ]);
  };

  const row = (icon: IconSymbolName, label: string, value: string, onPress: () => void, last = false) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={t('profile.changeHint')}
      style={({ pressed }) => [
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
        pressed && styles.pressed,
      ]}
    >
      <IconSymbol name={icon} size={20} color={theme.textSecondary} />
      <View style={styles.rowText}>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
        <ThemedText numberOfLines={1}>{value}</ThemedText>
      </View>
      <IconSymbol name="pencil" size={18} color={theme.primary} />
    </Pressable>
  );

  return (
    <>
      <View style={styles.header}>
        <Pressable
          onPress={() => setSheet('photo')}
          disabled={photoBusy}
          accessibilityRole="button"
          accessibilityLabel={t('profile.photo')}
          accessibilityHint={t('profile.changeHint')}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Avatar url={profile?.avatarUrl} name={profile?.username || user.email} size={AVATAR_SIZE} />
          {photoBusy && (
            <View style={[styles.photoBusy, { backgroundColor: theme.background + 'AA' }]}>
              <ActivityIndicator color={theme.primary} />
            </View>
          )}
          <View style={[styles.cameraBadge, { backgroundColor: theme.primary, borderColor: theme.background }]}>
            <IconSymbol name="camera" size={16} color={theme.onPrimary} filled />
          </View>
        </Pressable>
        <ThemedText type="subtitle" style={styles.headerName} numberOfLines={1}>
          @{profile?.username ?? ''}
        </ThemedText>
      </View>

      <Card style={styles.card}>
        {row('at', t('auth.username'), profile?.username ?? '-', () => setSheet('username'))}
        {row('envelope', t('auth.email'), user.email ?? '-', () => setSheet('email'))}
        {pendingEmail ? (
          <View style={[styles.pending, { backgroundColor: theme.primary + '14' }]}>
            <ThemedText type="small" style={styles.pendingText}>
              {t('profile.emailPending').replace('{email}', pendingEmail)}
            </ThemedText>
            <Pressable onPress={() => setSheet('email')} accessibilityRole="button" hitSlop={8}>
              <ThemedText type="smallBold" style={{ color: theme.primary }}>
                {t('profile.emailOther')}
              </ThemedText>
            </Pressable>
          </View>
        ) : null}
        {row('key', t('auth.password'), '••••••••', () => setSheet('password'), true)}
      </Card>

      <BottomSheet visible={sheet === 'photo'} title={t('profile.photo')} onClose={() => setSheet(null)}>
        <View style={styles.options}>
          <SheetOption icon="photo" label={t('profile.photoFromLibrary')} onPress={() => void setPhoto('library')} />
          <SheetOption icon="camera" label={t('profile.photoFromCamera')} onPress={() => void setPhoto('camera')} />
          {profile?.avatarUrl ? (
            <SheetOption icon="trash" label={t('profile.removePhoto')} onPress={deletePhoto} destructive />
          ) : null}
        </View>
      </BottomSheet>

      <UsernameSheet
        key={`username-${openCount}`}
        visible={sheet === 'username'}
        current={profile?.username ?? ''}
        onClose={() => setSheet(null)}
        onSave={async (value) => {
          await updateUsername(user.id, value);
          await refreshProfile();
          // Member lists and plan authors show the username too.
          void queryClient.invalidateQueries();
        }}
        errorText={errorText}
      />

      <EmailSheet
        key={`email-${openCount}`}
        visible={sheet === 'email'}
        current={user.email ?? ''}
        pending={pendingEmail}
        onClose={() => setSheet(null)}
        onSave={async (value) => {
          await changeEmail(user.email, value);
          await supabase.auth.refreshSession();
          showDialog(t('profile.emailSentTitle'), t('profile.emailSentText').replace('{email}', value.trim()));
        }}
        errorText={errorText}
      />

      <PasswordSheet
        key={`password-${openCount}`}
        visible={sheet === 'password'}
        onClose={() => setSheet(null)}
        onSave={async (current, next) => {
          await changePassword(user.email ?? '', current, next);
          showDialog(t('profile.passwordChangedTitle'), t('profile.passwordChangedText'));
        }}
        errorText={errorText}
      />
    </>
  );
}

function SheetOption({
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

type SaveSheetProps = {
  visible: boolean;
  onClose: () => void;
  errorText: (e: unknown) => string;
};

/** Saves, then closes; on failure shows the reason under the fields. */
function useSaving(onClose: () => void, errorText: (e: unknown) => string) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (save: () => Promise<void>) => {
    setSaving(true);
    setError(null);
    try {
      await save();
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  return { saving, error, setError, run };
}

function UsernameSheet({
  visible,
  current,
  onClose,
  onSave,
  errorText,
}: SaveSheetProps & { current: string; onSave: (value: string) => Promise<void> }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(current);
  const { saving, error, run } = useSaving(onClose, errorText);

  const unchanged = value.trim().toLowerCase() === current;

  return (
    <BottomSheet
      scrollable
      visible={visible}
      title={t('profile.usernameTitle')}
      hint={t('profile.usernameHint')}
      onClose={onClose}
    >
      <TextInput
        label={t('auth.username')}
        value={value}
        onChangeText={setValue}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={24}
      />
      <FieldError message={error ?? undefined} />
      <Button
        title={t('profile.save')}
        onPress={() => void run(() => onSave(value))}
        loading={saving}
        disabled={unchanged || !value.trim()}
      />
    </BottomSheet>
  );
}

function EmailSheet({
  visible,
  current,
  onClose,
  onSave,
  errorText,
  pending,
}: SaveSheetProps & { current: string; pending: string | null; onSave: (value: string) => Promise<void> }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const { saving, error, run } = useSaving(onClose, errorText);

  return (
    <BottomSheet
      scrollable
      visible={visible}
      title={t('profile.emailTitle')}
      hint={
        t('profile.emailHint').replace('{email}', current) +
        (pending ? ' ' + t('profile.emailReplaceHint').replace('{email}', pending) : '')
      }
      onClose={onClose}
    >
      <TextInput
        label={t('profile.newEmail')}
        value={value}
        onChangeText={setValue}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
      />
      <FieldError message={error ?? undefined} />
      <Button
        title={t('profile.emailSend')}
        onPress={() => void run(() => onSave(value))}
        loading={saving}
        disabled={!value.trim()}
      />
    </BottomSheet>
  );
}

function PasswordSheet({
  visible,
  onClose,
  onSave,
  errorText,
}: SaveSheetProps & { onSave: (current: string, next: string) => Promise<void> }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showRuleErrors, setShowRuleErrors] = useState(false);
  const { saving, error, setError, run } = useSaving(onClose, errorText);

  const submit = () => {
    if (!meetsPasswordRules(next)) {
      setShowRuleErrors(true);
      setError(t('auth.passwordRules'));
      return;
    }
    if (next !== confirm) {
      setError(t('auth.passwordMatch'));
      return;
    }
    void run(() => onSave(current, next));
  };

  return (
    <BottomSheet scrollable visible={visible} title={t('profile.passwordTitle')} onClose={onClose}>
      <TextInput
        label={t('profile.currentPassword')}
        value={current}
        onChangeText={setCurrent}
        secureTextEntry
        autoComplete="current-password"
      />
      <TextInput
        label={t('profile.newPassword')}
        value={next}
        onChangeText={setNext}
        secureTextEntry
        autoComplete="new-password"
      />
      <PasswordRequirements password={next} showErrors={showRuleErrors} />
      <TextInput
        label={t('auth.confirmPassword')}
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        autoComplete="new-password"
      />
      <FieldError message={error ?? undefined} />
      <Button
        title={t('profile.passwordSave')}
        onPress={submit}
        loading={saving}
        disabled={!current || !next || !confirm}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  headerName: {
    marginTop: 10,
    fontSize: 20,
  },
  photoBusy: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    marginBottom: 24,
    paddingVertical: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    marginBottom: 8,
  },
  pendingText: {
    flex: 1,
  },
  options: {
    gap: 10,
  },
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
