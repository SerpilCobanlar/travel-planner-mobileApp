import { Tabs } from 'expo-router/js-tabs';
import { CompactTabBar, type TabIconName } from '@/components/CompactTabBar';
import { useTranslation } from '@/localization';

// Profile is not a tab; it opens from the side menu behind the avatar at the
// top right (#68, #120). The bar is the app's own compact one (#120) instead
// of Android's native bar (about 80 dp): icons are Ionicons in the "karma"
// style (#67), filled when selected, outline otherwise.
const TAB_ICONS: Record<string, TabIconName> = { index: 'home', discover: 'compass', blog: 'newspaper' };

export default function AppTabs() {
  const { t } = useTranslation();
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <CompactTabBar {...props} icons={TAB_ICONS} />}>
      <Tabs.Screen name="index" options={{ title: t('tabs.trips') }} />
      <Tabs.Screen name="discover" options={{ title: t('tabs.discover') }} />
      <Tabs.Screen name="blog" options={{ title: t('tabs.blog') }} />
    </Tabs>
  );
}
