import React, { useState } from 'react';
import { Stack, useRouter, useLocalSearchParams, RelativePathString } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { TripItemForm } from '@/components/TripItemForm';
import { useTranslation } from '@/localization';
import { supabase } from '@/lib/supabaseClient';
import {
  emptyTripItemForm,
  toItemSecretFields,
  toTripItemColumns,
  TripItemFormOutput,
} from '@/lib/validation/tripItem';
import { saveItemSecrets } from '@/lib/queries/itemSecrets';
import { useInvalidateTrip } from '@/lib/queries/trips';
import { AttachmentSection, attachmentErrorKey, PendingAttachmentList } from '@/components/trip/AttachmentList';
import { showDialog } from '@/components/ui/Dialog';
import { uploadAttachment, type LocalFile } from '@/lib/attachments';

export default function AddTripItemScreen() {
  const { id, dayId } = useLocalSearchParams<{ id: string; dayId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const invalidateTrip = useInvalidateTrip();
  // Files picked before the plan exists; uploaded right after it is created (#75).
  const [files, setFiles] = useState<LocalFile[]>([]);

  const handleCreate = async (values: TripItemFormOutput) => {
    // Make sure the day belongs to this trip (RLS also enforces membership).
    const { data: day, error: dayError } = await supabase
      .from('trip_days')
      .select('id, day_date')
      .eq('id', dayId)
      .eq('trip_id', id)
      .single();

    if (dayError || !day) {
      throw new Error(t('common.invalidTripDay'));
    }


    // New plans go to the end of the day
    const { data: last, error: lastError } = await supabase
      .from('trip_items')
      .select('sort_order')
      .eq('trip_day_id', dayId)
      .order('sort_order', { ascending: false })
      .limit(1);

    if (lastError) {
      console.error('CREATE_TRIP_ITEM_ERROR', lastError);
      throw new Error(t('item.createError'));
    }

    const { data: created, error: insertError } = await supabase
      .from('trip_items')
      .insert({
        ...toTripItemColumns(values, day.day_date),
        trip_id: id,
        trip_day_id: dayId,
        sort_order: last.length > 0 ? last[0].sort_order + 1 : 0,
      })
      .select('id')
      .single();

    if (insertError || !created) {
      console.error('CREATE_TRIP_ITEM_ERROR', insertError);
      throw new Error(t('item.createError'));
    }

    // Booking codes and the like go to the members-only table (#76).
    const secrets = toItemSecretFields(values);
    if (Object.keys(secrets).length > 0) {
      try {
        await saveItemSecrets(id, created.id, secrets);
      } catch (err) {
        // The plan is saved; the details can be added again from edit.
        console.error('SAVE_ITEM_SECRETS_ERROR', err);
        showDialog(t('auth.error'), t('item.secretsSaveError'));
      }
    }

    // The plan is saved; a file that fails is reported but doesn't undo it.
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

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/trips/${id}/days/${dayId}` as RelativePathString);
    }
  };

  return (
    <Screen scrollable safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('item.createPlan') }} />
      <TripItemForm
        defaultValues={emptyTripItemForm}
        submitLabel={t('item.createPlan')}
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
