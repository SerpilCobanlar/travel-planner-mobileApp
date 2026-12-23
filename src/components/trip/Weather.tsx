import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { WEATHER_COLORS, WEATHER_ICONS, weatherKind, weatherTip, type DayWeather } from '@/lib/weather';
import { useTranslation } from '@/localization';

/** Rain chance is worth showing from this much on. */
const RAIN_SHOWN_FROM = 20;

/**
 * The weather icon, gently moving: the sun turns, rain and snow bob, clouds
 * (with or without a sun behind them) drift. Still when the phone asks for reduced motion.
 */
export function WeatherIcon({
  weather,
  size,
  animated = false,
}: {
  weather: DayWeather;
  size: number;
  animated?: boolean;
}) {
  const kind = weatherKind(weather.code);
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const moving = animated && !reduceMotion;

  useEffect(() => {
    if (!moving) return;
    progress.set(
      kind === 'clear'
        ? withRepeat(withTiming(1, { duration: 12000, easing: Easing.linear }), -1)
        : withRepeat(
            withSequence(
              withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
              withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.quad) })
            ),
            -1
          )
    );
    return () => cancelAnimation(progress);
  }, [moving, kind, progress]);

  const style = useAnimatedStyle(() => {
    const p = progress.get();
    if (kind === 'clear') return { transform: [{ rotate: `${p * 360}deg` }] };
    if (kind === 'partly' || kind === 'cloudy' || kind === 'fog') return { transform: [{ translateX: (p - 0.5) * 4 }] };
    return { transform: [{ translateY: (p - 0.5) * 4 }] };
  });

  return (
    <Animated.View style={moving ? style : undefined}>
      <IconSymbol name={WEATHER_ICONS[kind]} size={size} color={WEATHER_COLORS[kind]} filled />
    </Animated.View>
  );
}

/** "☀ 24° / 16°  💧 40%" for day cards. */
export function WeatherBadge({ weather, style }: { weather: DayWeather; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const showRain = (weather.rainChance ?? 0) >= RAIN_SHOWN_FROM;
  return (
    <View style={[styles.badge, { backgroundColor: theme.backgroundElement }, style]}>
      <WeatherIcon weather={weather} size={16} />
      <ThemedText style={styles.badgeText}>
        {weather.max}°{' '}
        <ThemedText style={[styles.badgeText, { color: theme.textSecondary }]}>/ {weather.min}°</ThemedText>
      </ThemedText>
      {showRain ? (
        <>
          <IconSymbol name="weather.drop" size={12} color={WEATHER_COLORS.rain} />
          <ThemedText style={[styles.badgeText, { color: WEATHER_COLORS.rain }]}>%{weather.rainChance}</ThemedText>
        </>
      ) : null}
    </View>
  );
}

/** The day's weather with a friendly tip, for the day and Today screens. */
export function WeatherCard({
  weather,
  date,
  style,
}: {
  weather: DayWeather;
  date: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation();
  const kind = weatherKind(weather.code);
  const showRain = (weather.rainChance ?? 0) >= RAIN_SHOWN_FROM;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: WEATHER_COLORS[kind] + '1A', borderColor: WEATHER_COLORS[kind] + '40' },
        style,
      ]}
    >
      <WeatherIcon weather={weather} size={34} animated />
      <View style={styles.cardText}>
        <ThemedText type="smallBold">{t(weatherTip(weather, date))}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {[
            t(`weather.kinds.${kind}`),
            `${weather.max}° / ${weather.min}°`,
            showRain ? t('weather.rainChance').replace('{n}', String(weather.rainChance)) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radii.card,
    borderWidth: 1,
  },
  cardText: {
    flex: 1,
    gap: 2,
  },
});
