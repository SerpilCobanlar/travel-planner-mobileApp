import React, { useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { showDialog } from '@/components/ui/Dialog';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { TripForm } from '@/components/TripForm';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { NoRowsAffectedError, useDeleteTrip, useInvalidateTrip, useMyTripRole, useTrip } from '@/lib/queries/trips';
import { toTripColumns, tripToFormValues, TripFormOutput, TripFormValues } from '@/lib/validation/trip';
import { reportCoverUsed } from '@/lib/tripCover';
import { removeUnusedCovers, resolveCover } from '@/lib/attachments';
import { attachmentErrorKey } from '@/components/trip/AttachmentList';

export default function EditTripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useTheme();
  const invalidateTrip = useInvalidateTrip();
  const { user } = useAuth();
  const roleQuery = useMyTripRole(id, user?.id);
  const deleteTrip = useDeleteTrip();

  // Usually already cached by the trip screen.
  const tripQuery = useTrip(id);
  const trip = tripQuery.data;

  // Form defaults are taken once; later cache refreshes don't reset what the user typed.
  const initialValues = useMemo<TripFormValues | null>(
    () => (trip ? tripToFormValues(trip) : null),
    [trip?.id] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const loadError = tripQuery.isError ? t('trip.fetchError') : null;

  const handleUpdate = async (values: TripFormOutput) => {
    // A photo picked on the device is uploaded first (#75).
    let cover;
    try {
      cover = await resolveCover(id, values.cover);
    } catch (err) {
      throw new Error(t(attachmentErrorKey(err)));
    }

    const { data: updatedRows, error } = await supabase
      .from('trips')
      .update(toTripColumns(values, cover))
      .eq('id', id)
      .select('id');

    // The new photo isn't used if the trip couldn't be saved.
    if ((error || !updatedRows?.length) && values.cover?.source === 'local') {
      await removeUnusedCovers(id, initialValues?.cover?.source === 'upload' ? initialValues.cover : null);
    }

    if (error) {
      // Expected business rule from sync_trip_days_on_update: not a crash, no console error.
      if (error.message.includes('DATE_RANGE_REJECTED_HAS_ITEMS')) {
        throw new Error(t('trip.dateRangeRejectedItems'));
      }
      console.error('UPDATE_TRIP_ERROR', error);
      throw new Error(t('trip.updateError'));
    }
    // RLS-blocked updates don't error; they just affect 0 rows.
    if (!updatedRows || updatedRows.length === 0) {
      throw new Error(t('common.noPermission'));
    }

    // A newly chosen Unsplash photo counts as a "download" (their rules).
    const before = initialValues?.cover;
    if (cover?.source === 'unsplash' && (before?.source !== 'unsplash' || before.id !== cover.id)) {
      reportCoverUsed(cover);
    }
    // A replaced uploaded photo is deleted.
    if (before?.source === 'upload' && (cover?.source !== 'upload' || cover.attachmentId !== before.attachmentId)) {
      await removeUnusedCovers(id, cover);
    }

    // Days may have been added/removed by the date-range trigger.
    await invalidateTrip(id);

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/trips/${id}`);
    }
  };

  // Moved here from the trip screen when it got tabs (#68). Owner only.
  const handleDelete = () => {
    showDialog(t('trip.deleteConfirmTitle'), t('trip.deleteConfirmMessage'), [
      { text: t('trip.cancel'), style: 'cancel' },
      {
        text: t('trip.delete'),
        style: 'destructive',
        onPress: () => {
          if (deleteTrip.isPending || !id) return;
          deleteTrip.mutate(id, {
            onSuccess: () => {
              router.dismissAll();
              router.replace('/(tabs)');
            },
            onError: (err) => {
              if (err instanceof NoRowsAffectedError) {
                showDialog(t('auth.error'), t('common.noPermission'));
              } else {
                console.error('DELETE_TRIP_ERROR', err);
                showDialog(t('auth.error'), t('trip.deleteError'));
              }
            },
          });
        },
      },
    ]);
  };

  return (
    <Screen scrollable safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('trip.editTrip') }} />
      {initialValues ? (
        <>
          <TripForm
            defaultValues={initialValues}
            submitLabel={t('trip.saveChanges')}
            onSubmit={handleUpdate}
            coverSeed={id}
          />
          {roleQuery.data === 'owner' && (
            <Button
              title={deleteTrip.isPending ? t('common.loading') : t('trip.deleteTrip')}
              onPress={handleDelete}
              disabled={deleteTrip.isPending}
              variant="ghost"
              icon="trash"
              style={styles.deleteButton}
              textStyle={{ color: theme.error }}
            />
          )}
        </>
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
  deleteButton: {
    marginHorizontal: 16,
    marginBottom: 24,
  },
});
