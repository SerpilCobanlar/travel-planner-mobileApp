import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '@/lib/supabaseClient';
import { useRecoveryStatus } from '@/lib/recoveryLink';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { TextInput } from '@/components/ui/TextInput';
import { Button } from '@/components/ui/Button';
import { FieldError } from '@/components/ui/FieldError';
import { ThemedText } from '@/components/themed-text';
import { PasswordRequirements } from '@/components/ui/PasswordRequirements';
import { isWeakPasswordError, newPasswordSchema } from '@/lib/validation/password';

const schema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'auth.passwordMatch',
  });

type Values = z.input<typeof schema>;
type Output = z.output<typeof schema>;
type LinkState = 'checking' | 'ready' | 'invalid' | 'done';

/**
 * Step 2 of the reset flow (#52): opened from the email link; outside the auth guards.
 * The link itself is handled by `recoveryLink.ts` (it arrives before this screen mounts).
 */
export default function ResetPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useTheme();
  const recovery = useRecoveryStatus();
  const [timedOut, setTimedOut] = useState(false);
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Opened without a reset link (e.g. back navigation): give up after a few seconds.
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  const linkState: LinkState = done
    ? 'done'
    : recovery === 'ready' || recovery === 'invalid'
      ? recovery
      : recovery === 'idle' && timedOut
        ? 'invalid'
        : 'checking';

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const password = useWatch({ control, name: 'password' });

  const submit = handleSubmit(async ({ password }) => {
    setServerError(null);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      console.error('RESET_PASSWORD_UPDATE_ERROR', error);
      setServerError(
        isWeakPasswordError(error)
          ? t('auth.passwordRules')
          : error.message.toLowerCase().includes('different')
            ? t('auth.passwordSameAsOld')
            : t('auth.error')
      );
      return;
    }
    setDone(true);
  });

  return (
    <Screen scrollable safeArea="bottom">
      <Stack.Screen options={{ title: t('auth.resetTitle') }} />

      <Card style={styles.card}>
        {linkState === 'checking' && <ActivityIndicator size="large" color={theme.primary} />}

        {linkState === 'invalid' && (
          <>
            <ThemedText themeColor="error" type="smallBold" style={styles.centerText}>
              {t('auth.resetLinkInvalid')}
            </ThemedText>
            <Button title={t('auth.backToLogin')} onPress={() => router.replace('/(auth)/login')} />
          </>
        )}

        {linkState === 'done' && (
          <>
            <ThemedText themeColor="success" type="smallBold" style={styles.centerText}>
              {t('auth.passwordUpdated')}
            </ThemedText>
            {/* The recovery link signed the user in, so continue into the app. */}
            <Button title={t('common.continue')} onPress={() => router.replace('/(tabs)')} />
          </>
        )}

        {linkState === 'ready' && (
          <>
            <ThemedText themeColor="textSecondary" style={styles.hint}>
              {t('auth.resetHint')}
            </ThemedText>

            <Controller
              control={control}
              name="password"
              render={({ field }) => (
                <TextInput
                  label={t('auth.newPassword')}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  secureTextEntry
                  placeholder="********"
                />
              )}
            />
            <PasswordRequirements password={password} showErrors={!!errors.password} />
            <FieldError message={errors.password?.message} />

            <Controller
              control={control}
              name="confirmPassword"
              render={({ field }) => (
                <TextInput
                  label={t('auth.confirmPassword')}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  secureTextEntry
                  placeholder="********"
                />
              )}
            />
            <FieldError message={errors.confirmPassword?.message} />

            {serverError && (
              <ThemedText themeColor="error" type="smallBold" style={styles.centerText}>
                {serverError}
              </ThemedText>
            )}

            <Button title={t('auth.saveNewPassword')} onPress={submit} loading={isSubmitting} />
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 24,
  },
  hint: {
    marginBottom: 16,
    lineHeight: 22,
  },
  centerText: {
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 22,
  },
});
