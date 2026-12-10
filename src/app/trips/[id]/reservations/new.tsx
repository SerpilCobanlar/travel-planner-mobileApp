import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AttachmentSection, attachmentErrorKey, PendingAttachmentList } from '@/components/trip/AttachmentList';
import { ReservationForm } from '@/components/trip/ReservationForm';
import { showDialog } from '@/components/ui/Dialog';
import { Screen } from '@/components/ui/Screen';
import { useTheme } from '@/hooks/use-theme';
import { uploadAttachment, type LocalFile } from '@/lib/attachments';
import { ReservationSaveError, saveReservation } from '@/lib/queries/reservations';
import { useInvalidateTrip, useTrip, useTripDays, useTripItems } from '@/lib/queries/trips';
import { overlappingStays } from '@/lib/reservations';
import { emptyReservationForm, type ReservationFormValues } from '@/lib/validation/reservation';
import { useTranslation } from '@/localization';

/** Add a reservation (#76), opened from the Reservations tab. */
export default function NewReservationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useTheme();
  const invalidateTrip = useInvalidateTrip();
  const tripQuery = useTrip(id);
  const daysQuery = useTripDays(id);
  const itemsQuery = useTripItems(id);
  const [files, setFiles] = useState<LocalFile[]>([]);

  const trip = tripQuery.data;
  const days = daysQuery.data ?? [];

  const handleCreate = async (values: ReservationFormValues) => {
    let result;
    try {
      result = await saveReservation({ tripId: id, days, values });
    } catch (err) {
      const reason = err instanceof ReservationSaveError ? err.reason : 'save';
      throw new Error(reason === 'permission' ? t('common.noPermission') : t('item.createError'));
    }
    if (!result.secretsSaved) showDialog(t('auth.error'), t('item.secretsSaveError'));

    // The reservation is saved; a file that fails is reported but doesn't undo it.
    let uploadError: unknown = null;
    for (const file of files) {
      try {
        await uploadAttachment({ tripId: id, kind: 'item', itemId: result.itemId, file });
      } catch (err) {
        uploadError = err;
      }
    }
    if (uploadError) showDialog(t('auth.error'), t(attachmentErrorKey(uploadError)));

    await invalidateTrip(id);
    router.back();
  };

  return (
    <Screen scrollable safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('reservations.newTitle') }} />
      {trip && days.length > 0 ? (
        <ReservationForm
          defaultValues={emptyReservationForm}
          tripStart={trip.start_date}
          tripEnd={trip.end_date}
          submitLabel={t('reservations.save')}
          onSubmit={handleCreate}
          findStayOverlaps={(checkIn, checkOut) =>
            overlappingStays(itemsQuery.data ?? [], days, checkIn, checkOut).map((s) => s.title)
          }
          extra={
            <AttachmentSection>
              <PendingAttachmentList files={files} onChange={setFiles} />
            </AttachmentSection>
          }
        />
      ) : (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingTop: 80,
    alignItems: 'center',
  },
});
