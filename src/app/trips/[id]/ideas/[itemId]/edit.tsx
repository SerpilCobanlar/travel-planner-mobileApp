/** Edit an idea (#73). Same form as adding one, with the idea's files. */
import React, { useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Stack, useRouter, useLocalSearchParams, RelativePathString } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { TripItemForm } from '@/components/TripItemForm';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabaseClient';
import { useInvalidateTrip, useTripItems } from '@/lib/queries/trips';
import { AttachmentList, AttachmentSection } from '@/components/trip/AttachmentList';
import { useTripAttachments } from '@/lib/queries/attachments';
import { toItemSecretFields, toTripItemColumns, tripItemRowToForm, TripItemFormOutput } from '@/lib/validation/tripItem';
import { saveItemSecrets, useTripItemSecrets } from '@/lib/queries/itemSecrets';

export default function EditIdeaScreen() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useTheme();
  const invalidateTrip = useInvalidateTrip();

  const itemsQuery = useTripItems(id);
  // Only an idea of this trip (no day).
  const item = itemsQuery.data?.find((i) => i.id === itemId && i.trip_day_id === null);
  const attachmentsQuery = useTripAttachments(id);
  const attachments = (attachmentsQuery.data ?? []).filter((a) => a.item_id === itemId);

  // Members-only fields (#76), merged into the form.
  const secretsQuery = useTripItemSecrets(id);
  const secretsReady = !secretsQuery.isPending;

  // Form defaults are taken once; later cache refreshes don't reset what the user typed.
  const initialValues = useMemo(
    () => (item && secretsReady ? tripItemRowToForm(item, secretsQuery.data?.get(item.id)) : null),
    [item?.id, secretsReady] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const loadError = !itemsQuery.isPending && !item ? t('item.fetchError') : null;

  const handleUpdate = async (values: TripItemFormOutput) => {
    if (!item) return;

    const { data: updatedRows, error } = await supabase
      .from('trip_items')
      // Passing the stored details keeps keys this form doesn't manage.
      .update(toTripItemColumns(values, null, item.details))
      .eq('id', itemId)
      .eq('trip_id', id)
      .is('trip_day_id', null)
      .select('id');

    if (error) {
      console.error('UPDATE_IDEA_ERROR', error);
      throw new Error(t('item.updateError'));
    }
    // RLS-blocked updates don't error; they just affect 0 rows.
    if (!updatedRows || updatedRows.length === 0) {
      throw new Error(t('common.noPermission'));
    }

    try {
      await saveItemSecrets(id, itemId, toItemSecretFields(values));
    } catch (err) {
      console.error('SAVE_ITEM_SECRETS_ERROR', err);
      throw new Error(t('item.secretsSaveError'));
    }

    await invalidateTrip(id);

    if (router.canGoBack()) router.back();
    else router.replace(`/trips/${id}?tab=ideas` as RelativePathString);
  };

  return (
    <Screen scrollable safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('ideas.edit') }} />
      {initialValues ? (
        <TripItemForm
          variant="idea"
          defaultValues={initialValues}
          submitLabel={t('item.saveChanges')}
          onSubmit={handleUpdate}
          extra={
            // Files are saved right away, separately from the form (#75).
            <AttachmentSection>
              <AttachmentList tripId={id} itemId={itemId} attachments={attachments} canEdit />
            </AttachmentSection>
          }
        />
      ) : (
        <View style={styles.center}>
          {loadError ? (
            <ThemedText themeColor="error" style={styles.errorText}>
              {loadError}
            </ThemedText>
          ) : (
            <ActivityIndicator size="large" color={theme.primary} />
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    textAlign: 'center',
  },
});
