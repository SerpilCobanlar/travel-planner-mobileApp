import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { NunitoFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';

// Profile is not a tab; it opens from the avatar at the top right (#68).
// Icons are Ionicons in the "karma" style (#67): filled when selected,
// outline otherwise, on both iOS and Android.
// Called as a function, not used as <TabIcon />: NativeTabs only recognises
// a direct NativeTabs.Trigger.Icon child, not a component that wraps it.
function tabIcon(name: 'home' | 'compass' | 'newspaper') {
  return (
    <NativeTabs.Trigger.Icon
      src={{
        default: <NativeTabs.Trigger.VectorIcon family={Ionicons} name={`${name}-outline`} />,
        selected: <NativeTabs.Trigger.VectorIcon family={Ionicons} name={name} />,
      }}
    />
  );
}

export default function AppTabs() {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <NativeTabs
      backgroundColor={theme.surface}
      indicatorColor={theme.primarySoft}
      // Android otherwise takes the ripple and tint from the phone's wallpaper
      // colours (Material You), which showed up blue when switching tabs.
      rippleColor={theme.primarySoft}
      tintColor={theme.primary}
      iconColor={{ default: theme.textSecondary, selected: theme.primary }}
      labelStyle={{
        default: { color: theme.textSecondary, fontFamily: NunitoFamily.semiBold },
        selected: { color: theme.primary, fontFamily: NunitoFamily.bold },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('tabs.trips')}</NativeTabs.Trigger.Label>
        {tabIcon('home')}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="discover">
        <NativeTabs.Trigger.Label>{t('tabs.discover')}</NativeTabs.Trigger.Label>
        {tabIcon('compass')}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="blog">
        <NativeTabs.Trigger.Label>{t('tabs.blog')}</NativeTabs.Trigger.Label>
        {tabIcon('newspaper')}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
