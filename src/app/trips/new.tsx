import React, { useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { TripForm } from '@/components/TripForm';
import { useTranslation } from '@/localization';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/context/AuthContext';
import { emptyTripForm, newTripId, toTripColumns, TripFormOutput } from '@/lib/validation/trip';
import { reportCoverUsed } from '@/lib/tripCover';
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

    // Days are created by the tr_trips_auto_days trigger.
    const { error } = await supabase
      .from('trips')
      .insert({ ...toTripColumns(values), id: tripId, owner_id: user.id });

    if (error) {
      console.error('CREATE_TRIP_ERROR', error);
      throw new Error(t('trip.createError'));
    }

    // Using an Unsplash photo counts as a "download" (their rules).
    reportCoverUsed(values.cover);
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
