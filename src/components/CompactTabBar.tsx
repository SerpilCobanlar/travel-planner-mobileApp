/**
 * The app's own bottom bar (#120): thinner than Android's native bar
 * (about 56 dp instead of 80), icon and short name side by side, with an
 * orange capsule behind the selected tab.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { NunitoFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const COMPACT_TAB_BAR_HEIGHT = 56;

export type TabIconName = 'home' | 'compass' | 'newspaper';

export function CompactTabBar({
  state,
  descriptors,
  navigation,
  insets,
  icons,
}: BottomTabBarProps & { icons: Record<string, TabIconName> }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom },
      ]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const label = typeof options.title === 'string' ? options.title : route.name;
        const color = focused ? theme.primary : theme.textSecondary;
        const icon = icons[route.name] ?? 'home';

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            style={styles.item}
          >
            {/* Background and border are always set, only their colours change:
                otherwise Android drew the selected capsule with square corners,
                as in the calendar (#115). */}
            <View
              style={[
                styles.capsule,
                {
                  backgroundColor: focused ? theme.primarySoft : theme.surface,
                  borderColor: focused ? theme.primarySoft : theme.surface,
                },
              ]}
            >
              <Ionicons name={focused ? icon : `${icon}-outline`} size={20} color={color} />
              <ThemedText
                numberOfLines={1}
                style={[styles.label, { color, fontFamily: focused ? NunitoFamily.bold : NunitoFamily.semiBold }]}
              >
                {label}
              </ThemedText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  item: {
    flex: 1,
    height: COMPACT_TAB_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
  },
});
