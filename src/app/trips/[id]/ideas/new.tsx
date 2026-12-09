/**
 * Add an idea (#73): a plan without a day, in the trip's idea pool.
 * Same form as a plan, without a fixed time and with "only me".
 */
import React, { useState } from 'react';
import { Stack, useRouter, useLocalSearchParams, RelativePathString } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { TripItemForm } from '@/components/TripItemForm';
import { useTranslation } from '@/localization';
import { supabase } from '@/lib/supabaseClient';
import { emptyTripItemForm, toItemSecretFields, toTripItemColumns, TripItemFormOutput } from '@/lib/validation/tripItem';
import { saveItemSecrets } from '@/lib/queries/itemSecrets';
import { useInvalidateTrip } from '@/lib/queries/trips';
import { AttachmentSection, attachmentErrorKey, PendingAttachmentList } from '@/components/trip/AttachmentList';
import { showDialog } from '@/components/ui/Dialog';
import { uploadAttachment, type LocalFile } from '@/lib/attachments';

export default function AddIdeaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const invalidateTrip = useInvalidateTrip();
  // Files picked before the idea exists; uploaded right after it is created (#75).
  const [files, setFiles] = useState<LocalFile[]>([]);

  const handleCreate = async (values: TripItemFormOutput) => {
    // created_by is set by the database to the signed-in user.
    const { data: created, error } = await supabase
      .from('trip_items')
      .insert({ ...toTripItemColumns(values, null), trip_id: id, trip_day_id: null })
      .select('id')
      .single();

    if (error || !created) {
      console.error('CREATE_IDEA_ERROR', error);
      throw new Error(t('ideas.createError'));
    }

    // Booking codes, seats and contacts go to the members-only table (#76).
    const secrets = toItemSecretFields(values);
    if (Object.keys(secrets).length > 0) {
      try {
        await saveItemSecrets(id, created.id, secrets);
      } catch (err) {
        console.error('SAVE_ITEM_SECRETS_ERROR', err);
        showDialog(t('auth.error'), t('item.secretsSaveError'));
      }
    }

    // The idea is saved; a file that fails is reported but doesn't undo it.
    let uploadError: unknown = null;
    for (const file of files) {
      try {
        await uploadAttachment({ tripId: id, kind: 'item', itemId: created.id, file });
      } catch (err) {
        uploadError = err;
      }
    }
    if (uploadError) showDialog(t('auth.error'), t(attachmentErrorKey(uploadError)));

    await invalidateTrip(id);

    if (router.canGoBack()) router.back();
    else router.replace(`/trips/${id}?tab=ideas` as RelativePathString);
  };

  return (
    <Screen scrollable safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('ideas.add') }} />
      <TripItemForm
        variant="idea"
        defaultValues={emptyTripItemForm}
        submitLabel={t('ideas.add')}
        onSubmit={handleCreate}
        extra={
          <AttachmentSection>
            <PendingAttachmentList files={files} onChange={setFiles} />
          </AttachmentSection>
        }
      />
    </Screen>
  );
}
