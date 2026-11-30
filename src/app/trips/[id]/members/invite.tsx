import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { ThemedText } from '@/components/themed-text';
import { TextInput } from '@/components/ui/TextInput';
import { Button } from '@/components/ui/Button';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { FieldError } from '@/components/ui/FieldError';
import { useTranslation } from '@/localization';
import { memberErrorKey, useFindInvitee, useSendInvitation } from '@/lib/queries/members';
import type { ProfileSummary } from '@/lib/tripMembers';

// Same rule as registration (register.tsx / handle_new_user): lowercase, 3-24 chars.
const inviteSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,24}$/, 'auth.usernameInvalid'),
  canEdit: z.boolean(),
});

type InviteValues = z.input<typeof inviteSchema>;
type InviteOutput = z.output<typeof inviteSchema>;

/**
 * Owner only (RLS): invite a friend by exact username (#16, #58).
 * Step 1 finds the user and shows who it is; step 2 sends the invitation.
 * The friend joins once they accept.
 */
export default function InviteMemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const findInvitee = useFindInvitee(id);
  const sendInvitation = useSendInvitation(id);
  const [found, setFound] = useState<ProfileSummary | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setError,
    resetField,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<InviteValues, unknown, InviteOutput>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { username: '', canEdit: true },
  });

  const find = handleSubmit(async ({ username }) => {
    setSuccessMessage(null);
    try {
      setFound(await findInvitee.mutateAsync(username));
    } catch (err) {
      setError('username', { message: memberErrorKey(err) });
    }
  });

  const send = async () => {
    if (!found) return;
    try {
      await sendInvitation.mutateAsync({ inviteeId: found.id, role: getValues('canEdit') ? 'editor' : 'viewer' });
      setSuccessMessage(t('members.invited').replace('{username}', found.username));
      setFound(null);
      // Keep the role choice; clear the name so the next friend can be invited.
      resetField('username');
    } catch (err) {
      setFound(null);
      setError('username', { message: memberErrorKey(err) });
    }
  };

  return (
    <Screen scrollable safeArea="bottom">
      <Stack.Screen options={{ title: t('members.inviteTitle') }} />

      <ThemedText themeColor="textSecondary" style={styles.hint}>
        {t('members.inviteHint')}
      </ThemedText>

      <Controller
        control={control}
        name="username"
        render={({ field }) => (
          <TextInput
            label={t('members.usernameLabel')}
            value={field.value}
            onChangeText={(text) => {
              setSuccessMessage(null);
              setFound(null);
              field.onChange(text);
            }}
            onBlur={field.onBlur}
            placeholder={t('members.usernamePlaceholder')}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={24}
          />
        )}
      />
      <FieldError message={errors.username?.message} />

      <ThemedText style={styles.label}>{t('members.roleLabel')}</ThemedText>
      <Controller
        control={control}
        name="canEdit"
        render={({ field }) => (
          <ToggleRow
            labelFalse={t('members.roleViewer')}
            labelTrue={t('members.roleEditor')}
            value={field.value}
            onValueChange={field.onChange}
          />
        )}
      />

      {found && (
        <Card style={styles.foundCard}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('members.foundUser')}
          </ThemedText>
          <ThemedText type="subtitle" style={styles.foundName}>
            @{found.username}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('members.foundUserHint')}
          </ThemedText>
        </Card>
      )}

      {successMessage && (
        <ThemedText themeColor="success" type="smallBold" style={styles.success}>
          {successMessage}
        </ThemedText>
      )}

      <View style={styles.footer}>
        {found ? (
          <Button title={t('members.sendInvite')} onPress={send} loading={sendInvitation.isPending} />
        ) : (
          <Button title={t('members.findUser')} onPress={find} loading={isSubmitting} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: {
    marginBottom: 16,
    lineHeight: 22,
  },
  label: {
    marginBottom: 0,
    fontWeight: '600',
  },
  success: {
    textAlign: 'center',
    marginTop: 8,
  },
  footer: {
    marginTop: 16,
  },
  foundCard: {
    marginTop: 16,
    gap: 4,
  },
  foundName: {
    fontSize: 20,
  },
});
