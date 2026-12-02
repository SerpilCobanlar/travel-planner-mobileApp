import { useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';

export type TripTabItem<K extends string> = {
  key: K;
  label: string;
  icon: IconSymbolName;
};

type Layout = { x: number; width: number };

/**
 * Scrollable tab bar at the top of the trip screen (#68). The underline slides
 * to the selected tab, and the bar scrolls so the selected tab stays visible.
 */
export function TripTabBar<K extends string>({
  tabs,
  selected,
  onSelect,
}: {
  tabs: TripTabItem<K>[];
  selected: K;
  onSelect: (key: K) => void;
}) {
  const theme = useTheme();
  const scrollRef = useRef<ScrollView>(null);
  const [layouts, setLayouts] = useState<Partial<Record<K, Layout>>>({});
  const [barWidth, setBarWidth] = useState(0);

  const active = layouts[selected];

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: active ? 1 : 0,
    transform: [{ translateX: withTiming(active?.x ?? 0, { duration: 220 }) }],
    width: withTiming(active?.width ?? 0, { duration: 220 }),
  }));

  const onTabLayout = (key: K) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setLayouts((prev) => (prev[key]?.x === x && prev[key]?.width === width ? prev : { ...prev, [key]: { x, width } }));
  };

  const select = (key: K) => {
    onSelect(key);
    const layout = layouts[key];
    if (layout && barWidth > 0) {
      // Center the tab when the bar is wider than the screen.
      scrollRef.current?.scrollTo({ x: Math.max(0, layout.x - (barWidth - layout.width) / 2), animated: true });
    }
  };

  return (
    <View
      style={[styles.container, { borderBottomColor: theme.border }]}
      onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
        accessibilityRole="tablist"
      >
        {tabs.map((tab) => {
          const isSelected = tab.key === selected;
          const color = isSelected ? theme.primary : theme.textSecondary;
          return (
            <Pressable
              key={tab.key}
              onLayout={onTabLayout(tab.key)}
              onPress={() => select(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
            >
              <IconSymbol name={tab.icon} size={18} color={color} filled={isSelected} />
              <ThemedText type="smallBold" style={{ color }}>
                {tab.label}
              </ThemedText>
            </Pressable>
          );
        })}
        <Animated.View style={[styles.indicator, { backgroundColor: theme.primary }, indicatorStyle]} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  content: {
    paddingHorizontal: 8,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  pressed: {
    opacity: 0.6,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
});
