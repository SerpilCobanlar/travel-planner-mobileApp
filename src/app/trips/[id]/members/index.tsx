import { Stack, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { TripMembersPanel } from '@/components/trip/TripMembersPanel';
import { useTranslation } from '@/localization';

/** Trip members, opened from the people icon in the trip screen's header (#68). */
export default function TripMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();

  return (
    <Screen safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('members.title') }} />
      <TripMembersPanel tripId={id} />
    </Screen>
  );
}
