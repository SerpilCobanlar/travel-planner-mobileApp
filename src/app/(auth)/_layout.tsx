import { Stack } from 'expo-router';
import { Onboarding } from '@/components/Onboarding';
import { usePreferences } from '@/context/PreferencesContext';
import { useTheme } from '@/hooks/use-theme';

export default function AuthLayout() {
  const theme = useTheme();
  const { onboardingSeen, finishOnboarding } = usePreferences();

  // Once per phone (#89). Reset and invite links have their own screens outside
  // this group, so they aren't held up by it.
  if (!onboardingSeen) return <Onboarding onDone={finishOnboarding} />;

  return (
    <Stack screenOptions={{ 
      headerShown: false,
      contentStyle: { backgroundColor: theme.background }
    }} />
  );
}
