import React, { useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { TripForm } from '@/components/TripForm';
import { useTranslation } from '@/localization';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/context/AuthContext';
import { emptyTripForm, newTripId, toTripColumns, TripFormOutput } from '@/lib/validation/trip';
import { coverToJson, reportCoverUsed, type TripCover } from '@/lib/tripCover';
import { removeUnusedCovers, resolveCover } from '@/lib/attachments';
import { attachmentErrorKey } from '@/components/trip/AttachmentList';
import { showDialog } from '@/components/ui/Dialog';
import { useQueryClient } from '@tanstack/react-query';
import { tripKeys } from '@/lib/queries/trips';

export default function CreateTripScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tripId] = useState(newTripId);

  const handleCreate = async (values: TripFormOutput) => {
    if (!user) throw new Error(t('auth.error'));

    // A photo picked on the device can only be uploaded once the trip exists,
    // so the trip starts without a cover and gets it right after (#75).
    const local = values.cover?.source === 'local';

    // Days are created by the tr_trips_auto_days trigger.
    const { error } = await supabase.from('trips').insert({
      ...toTripColumns(values, local ? null : (values.cover as TripCover | null)),
      id: tripId,
      owner_id: user.id,
    });

    if (error) {
      console.error('CREATE_TRIP_ERROR', error);
      throw new Error(t('trip.createError'));
    }

    if (local) {
      try {
        const cover = await resolveCover(tripId, values.cover);
        const { error: coverError } = await supabase
          .from('trips')
          .update({ cover: coverToJson(cover) })
          .eq('id', tripId);
        if (coverError) {
          console.error('SET_UPLOADED_COVER_ERROR', coverError);
          await removeUnusedCovers(tripId, null);
          throw new Error('SetCoverFailed');
        }
      } catch (err) {
        // The trip is saved; only the photo is missing and can be added in edit.
        showDialog(t('auth.error'), t(attachmentErrorKey(err)));
      }
    } else {
      // Using an Unsplash photo counts as a "download" (their rules).
      reportCoverUsed(values.cover as TripCover | null);
    }
    await queryClient.invalidateQueries({ queryKey: tripKeys.lists() });

    // Straight into the new trip to start planning.
    router.replace(`/trips/${tripId}`);
  };

  return (
    <Screen scrollable safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('trip.createTrip') }} />
      <TripForm
        defaultValues={emptyTripForm}
        submitLabel={t('trip.createTrip')}
        onSubmit={handleCreate}
        coverSeed={tripId}
      />
    </Screen>
  );
}
