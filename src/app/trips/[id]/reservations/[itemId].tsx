import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { CalendarExportSheet } from '@/components/trip/CalendarExportSheet';
import { reservationEvents } from '@/lib/calendarExport';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { AttachmentList, AttachmentSection } from '@/components/trip/AttachmentList';
import { ReservationForm } from '@/components/trip/ReservationForm';
import { Button } from '@/components/ui/Button';
import { showDialog } from '@/components/ui/Dialog';
import { Screen } from '@/components/ui/Screen';
import { useTheme } from '@/hooks/use-theme';
import { useTripAttachments } from '@/lib/queries/attachments';
import { useTripItemSecrets } from '@/lib/queries/itemSecrets';
import { ReservationSaveError, saveReservation } from '@/lib/queries/reservations';
import { overlappingStays } from '@/lib/reservations';
import { useDeleteTripItem, useInvalidateTrip, useTrip, useTripDays, useTripItems } from '@/lib/queries/trips';
import { rowToReservationForm, type ReservationFormValues } from '@/lib/validation/reservation';
import { useTranslation } from '@/localization';

/** Edit or delete a reservation (#76). Files are saved right away (#75). */
export default function EditReservationScreen() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useTheme();
  const invalidateTrip = useInvalidateTrip();
  const deleteItem = useDeleteTripItem(id);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const tripQuery = useTrip(id);
  const daysQuery = useTripDays(id);
  const itemsQuery = useTripItems(id);
  const secretsQuery = useTripItemSecrets(id);
  const attachmentsQuery = useTripAttachments(id);

  const trip = tripQuery.data;
  const days = daysQuery.data ?? [];
  const item = itemsQuery.data?.find((i) => i.id === itemId);
  const day = days.find((d) => d.id === item?.trip_day_id);
  const ready = !!trip && !!item && !!day && !secretsQuery.isPending;
  const loading = tripQuery.isPending || daysQuery.isPending || itemsQuery.isPending || secretsQuery.isPending;

  // Defaults are taken once; later refreshes don't reset what the user typed.
  const initialValues = useMemo(
    () => (ready ? rowToReservationForm(item!, day!, secretsQuery.data?.get(item!.id)) : null),
    [ready, item?.id] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleUpdate = async (values: ReservationFormValues) => {
    if (!item) return;
    try {
      await saveReservation({ tripId: id, days, values, existing: item });
    } catch (err) {
      const reason = err instanceof ReservationSaveError ? err.reason : 'save';
      throw new Error(
        reason === 'permission'
          ? t('common.noPermission')
          : reason === 'secrets'
            ? t('item.secretsSaveError')
            : t('item.updateError')
      );
    }
    await invalidateTrip(id);
    router.back();
  };

  const handleDelete = () =>
    showDialog(t('reservations.delete'), t('reservations.deleteConfirm'), [
      { text: t('trip.cancel'), style: 'cancel' },
      {
        text: t('trip.delete'),
        style: 'destructive',
        // The list drops it right away (optimistic), so leave before this
        // screen sees it gone; a failure puts it back and says so.
        onPress: () => {
          router.back();
          deleteItem.mutateAsync(itemId).catch(() => showDialog(t('auth.error'), t('item.deleteError')));
        },
      },
    ]);

  return (
    <Screen scrollable safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('reservations.editTitle') }} />
      {initialValues && trip ? (
        <ReservationForm
          defaultValues={initialValues}
          tripStart={trip.start_date}
          tripEnd={trip.end_date}
          submitLabel={t('item.saveChanges')}
          onSubmit={handleUpdate}
          findStayOverlaps={(checkIn, checkOut) =>
            overlappingStays(itemsQuery.data ?? [], days, checkIn, checkOut, itemId).map((s) => s.title)
          }
          extra={
            <AttachmentSection>
              <AttachmentList
                tripId={id}
                itemId={itemId}
                attachments={(attachmentsQuery.data ?? []).filter((a) => a.item_id === itemId)}
                canEdit
              />
            </AttachmentSection>
          }
          footer={
            <>
              <Button
                title={t('calendar.add')}
                icon="calendar"
                variant="outline"
                onPress={() => setCalendarOpen(true)}
                style={styles.delete}
              />
              <CalendarExportSheet
                visible={calendarOpen}
                onClose={() => setCalendarOpen(false)}
                events={item && day ? reservationEvents(item, day, t) : []}
                summary={t('calendar.summaryOne')}
              />
              <Button
                title={t('reservations.delete')}
                onPress={handleDelete}
                disabled={deleteItem.isPending}
                variant="ghost"
                icon="trash"
                style={styles.delete}
                textStyle={{ color: theme.error }}
              />
            </>
          }
        />
      ) : (
        <View style={styles.center}>
          {loading ? (
            <ActivityIndicator size="large" color={theme.primary} />
          ) : (
            <ThemedText themeColor="error">{t('item.fetchError')}</ThemedText>
          )}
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
  delete: {
    marginTop: 8,
  },
});
