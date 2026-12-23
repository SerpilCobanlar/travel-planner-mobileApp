/**
 * Weather (#120), from the home screen's quick actions: my location, a
 * searched city or a trip's destination. Shows now, the next 24 hours and
 * 7 days, with the same icons, colours and tips as the trip days (#78).
 * The last places looked at are kept on the phone.
 */
import * as Location from 'expo-location';
import { Stack } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/Card';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { SearchField } from '@/components/ui/SearchField';
import { Radii } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, toDayString, tripTiming } from '@/lib/date';
import { useTrips } from '@/lib/queries/trips';
import { getUserLocation, hasLocationPermission } from '@/lib/userLocation';
import { WEATHER_COLORS, WEATHER_ICONS, weatherKind, weatherTip } from '@/lib/weather';
import {
  fetchPlaceForecast,
  loadRecentPlaces,
  rememberPlace,
  searchPlaces,
  type WeatherPlace,
} from '@/lib/weatherPlace';
import { useTranslation, type TranslationKey } from '@/localization';

const HOUR = 60 * 60_000;

type Selected = (WeatherPlace & { mine?: boolean }) | null;

export default function WeatherScreen() {
  const theme = useTheme();
  const { t, language } = useTranslation();
  const { user } = useAuth();

  const [selected, setSelected] = useState<Selected>(null);
  const [recent, setRecent] = useState<WeatherPlace[]>([]);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Destinations of ongoing and upcoming trips, as quick picks.
  const tripsQuery = useTrips('mine', user?.id);
  const tripPlaces = useMemo(() => {
    const places: WeatherPlace[] = [];
    for (const trip of tripsQuery.data ?? []) {
      if (trip.destination_lat == null || trip.destination_lng == null || !trip.destination_name) continue;
      if (tripTiming(trip.start_date, trip.end_date).kind === 'past') continue;
      if (places.some((p) => p.name === trip.destination_name)) continue;
      places.push({ name: trip.destination_name, latitude: trip.destination_lat, longitude: trip.destination_lng });
    }
    return places;
  }, [tripsQuery.data]);

  const locateMe = async (ask: boolean) => {
    setLocationError(null);
    if (!ask && !(await hasLocationPermission())) return false;
    setLocating(true);
    try {
      const result = await getUserLocation();
      if (result.status !== 'granted') {
        setLocationError(t(result.status === 'denied' ? 'weatherScreen.locationDenied' : 'weatherScreen.locationOff'));
        return false;
      }
      const [longitude, latitude] = result.coordinate;
      let name = t('weatherScreen.myLocation');
      try {
        const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
        const city = address?.city || address?.subregion || address?.region;
        if (city) name = city;
      } catch {
        // Without a name it stays "My location".
      }
      setSelected({ name, latitude, longitude, mine: true });
      return true;
    } catch {
      setLocationError(t('weatherScreen.locationOff'));
      return false;
    } finally {
      setLocating(false);
    }
  };

  // First pick: my location if allowed, else the next trip, else the last place.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || tripsQuery.isPending) return;
    started.current = true;
    void (async () => {
      const places = await loadRecentPlaces();
      setRecent(places);
      if (await locateMe(false)) return;
      setSelected((current) => current ?? tripPlaces[0] ?? places[0] ?? null);
    })();
    // Runs once, when the trips are known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripsQuery.isPending]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const searchQuery = useQuery({
    queryKey: ['weather-search', debounced.trim().toLocaleLowerCase(), language],
    queryFn: () => searchPlaces(debounced, language),
    enabled: debounced.trim().length >= 2,
    staleTime: 24 * HOUR,
  });

  const forecastQuery = useQuery({
    queryKey: [
      'weather-place',
      selected ? Math.round(selected.latitude * 10) : 0,
      selected ? Math.round(selected.longitude * 10) : 0,
    ],
    queryFn: () => fetchPlaceForecast(selected!),
    enabled: !!selected,
    staleTime: HOUR,
  });

  const pick = (place: WeatherPlace) => {
    Keyboard.dismiss();
    setQuery('');
    setDebounced('');
    setSelected(place);
    void rememberPlace(place).then(setRecent);
  };

  const chip = (
    key: string,
    label: string,
    onPress: () => void,
    active: boolean,
    icon?: 'location.fill' | 'calendar'
  ) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? theme.primary : theme.backgroundElement,
          borderColor: active ? theme.primary : theme.border,
        },
        pressed && styles.pressed,
      ]}
    >
      {icon ? <IconSymbol name={icon} size={14} color={active ? theme.onPrimary : theme.textSecondary} /> : null}
      <ThemedText style={[styles.chipText, { color: active ? theme.onPrimary : theme.text }]} numberOfLines={1}>
        {label}
      </ThemedText>
    </Pressable>
  );

  const isSelected = (p: WeatherPlace) =>
    !!selected && !selected.mine && selected.name === p.name && Math.abs(selected.latitude - p.latitude) < 0.05;

  const forecast = forecastQuery.data;
  const today = forecast?.days[0];
  const searching = query.trim().length >= 2;

  return (
    <Screen scrollable safeArea="bottom">
      <Stack.Screen options={{ title: t('weatherScreen.title') }} />

      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('weatherScreen.searchPlaceholder')}
        clearLabel={t('common.close')}
      />

      {searching ? (
        <Card style={styles.results}>
          {searchQuery.isPending ? (
            <ActivityIndicator color={theme.primary} style={styles.resultsLoader} />
          ) : (searchQuery.data ?? []).length === 0 ? (
            <ThemedText themeColor="textSecondary" style={styles.noResults}>
              {searchQuery.isError ? t('weatherScreen.error') : t('weatherScreen.noResults')}
            </ThemedText>
          ) : (
            searchQuery.data!.map((place, i) => (
              <Pressable
                key={`${place.latitude},${place.longitude}`}
                onPress={() => pick(place)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.result,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  pressed && styles.pressed,
                ]}
              >
                <IconSymbol name="mappin" size={18} color={theme.textSecondary} />
                <View style={styles.resultText}>
                  <ThemedText type="smallBold">{place.name}</ThemedText>
                  {place.detail ? (
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                      {place.detail}
                    </ThemedText>
                  ) : null}
                </View>
              </Pressable>
            ))
          )}
        </Card>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {chip('mine', t('weatherScreen.myLocation'), () => void locateMe(true), !!selected?.mine, 'location.fill')}
            {tripPlaces.map((p) => chip(`trip-${p.name}`, p.name, () => pick(p), isSelected(p), 'calendar'))}
            {recent
              .filter((p) => !tripPlaces.some((tp) => tp.name === p.name))
              .map((p) => chip(`recent-${p.name}-${p.latitude}`, p.name, () => pick(p), isSelected(p)))}
          </ScrollView>

          {locationError ? (
            <ThemedText type="small" themeColor="error" style={styles.locationError}>
              {locationError}
            </ThemedText>
          ) : null}

          {locating || (selected && forecastQuery.isPending) ? (
            <ActivityIndicator size="large" color={theme.primary} style={styles.loader} />
          ) : !selected ? (
            <ThemedText themeColor="textSecondary" style={styles.empty}>
              {t('weatherScreen.empty')}
            </ThemedText>
          ) : forecastQuery.isError || !forecast ? (
            <ThemedText themeColor="textSecondary" style={styles.empty}>
              {t('weatherScreen.error')}
            </ThemedText>
          ) : (
            <>
              {(() => {
                const kind = weatherKind(forecast.now.code);
                const color = WEATHER_COLORS[kind];
                return (
                  <Card style={styles.nowCard}>
                    <ThemedText type="smallBold" themeColor="textSecondary" numberOfLines={1}>
                      {selected.mine ? `${t('weatherScreen.myLocation')} · ${selected.name}` : selected.name}
                    </ThemedText>
                    <View style={styles.nowRow}>
                      <View style={[styles.nowIcon, { backgroundColor: color + '22' }]}>
                        <IconSymbol name={WEATHER_ICONS[kind]} size={40} color={color} filled />
                      </View>
                      <View>
                        <ThemedText style={styles.nowTemp}>{forecast.now.temperature}°</ThemedText>
                        <ThemedText type="smallBold">{t(`weather.kinds.${kind}` as TranslationKey)}</ThemedText>
                      </View>
                    </View>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('weatherScreen.feelsLike')
                        .replace('{n}', String(forecast.now.feelsLike))
                        .replace('{wind}', String(forecast.now.wind))}
                      {today ? ` · ${today.max}° / ${today.min}°` : ''}
                    </ThemedText>
                    {today ? (
                      <ThemedText style={[styles.tip, { backgroundColor: theme.primarySoft }]}>
                        {t(weatherTip(today, today.date))}
                      </ThemedText>
                    ) : null}
                  </Card>
                );
              })()}

              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
                {t('weatherScreen.hours').toLocaleUpperCase(language)}
              </ThemedText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hours}>
                {forecast.hours.map((hour, i) => {
                  const kind = weatherKind(hour.code);
                  return (
                    <View
                      key={hour.time}
                      style={[styles.hour, { backgroundColor: theme.surface, borderColor: theme.border }]}
                    >
                      <ThemedText type="small" themeColor="textSecondary">
                        {i === 0 ? t('weatherScreen.now') : hour.time.slice(11, 16)}
                      </ThemedText>
                      <IconSymbol name={WEATHER_ICONS[kind]} size={22} color={WEATHER_COLORS[kind]} filled />
                      <ThemedText type="smallBold">{hour.temperature}°</ThemedText>
                      <ThemedText style={[styles.rain, { opacity: (hour.rainChance ?? 0) >= 20 ? 1 : 0 }]}>
                        %{hour.rainChance ?? 0}
                      </ThemedText>
                    </View>
                  );
                })}
              </ScrollView>

              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
                {t('weatherScreen.days').toLocaleUpperCase(language)}
              </ThemedText>
              <Card style={styles.daysCard}>
                {forecast.days.map((day, i) => {
                  const kind = weatherKind(day.code);
                  return (
                    <View
                      key={day.date}
                      style={[
                        styles.day,
                        i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                      ]}
                    >
                      <ThemedText style={styles.dayName} numberOfLines={1}>
                        {day.date === toDayString(new Date()) && i === 0
                          ? t('weatherScreen.today')
                          : formatDayLabel(day.date, language === 'en' ? 'en' : 'tr')}
                      </ThemedText>
                      <IconSymbol name={WEATHER_ICONS[kind]} size={22} color={WEATHER_COLORS[kind]} filled />
                      <ThemedText style={[styles.dayRain, { opacity: (day.rainChance ?? 0) >= 20 ? 1 : 0 }]}>
                        %{day.rainChance ?? 0}
                      </ThemedText>
                      <ThemedText type="smallBold" style={styles.dayTemps}>
                        {day.max}°{' '}
                        <ThemedText type="small" themeColor="textSecondary">
                          {day.min}°
                        </ThemedText>
                      </ThemedText>
                    </View>
                  );
                })}
              </Card>
              <ThemedText type="small" themeColor="textSecondary" style={styles.source}>
                {t('weatherScreen.source')}
              </ThemedText>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  results: {
    marginTop: 12,
    paddingVertical: 4,
  },
  resultsLoader: {
    marginVertical: 16,
  },
  noResults: {
    paddingVertical: 12,
    textAlign: 'center',
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  resultText: {
    flex: 1,
    gap: 1,
  },
  chips: {
    gap: 8,
    paddingVertical: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    maxWidth: 200,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  locationError: {
    marginBottom: 8,
  },
  loader: {
    marginTop: 40,
  },
  empty: {
    marginTop: 32,
    textAlign: 'center',
    lineHeight: 22,
  },
  nowCard: {
    gap: 8,
    marginBottom: 20,
  },
  nowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginVertical: 4,
  },
  nowIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowTemp: {
    fontSize: 44,
    lineHeight: 52,
    fontWeight: '800',
  },
  tip: {
    marginTop: 4,
    padding: 10,
    borderRadius: Radii.control,
    overflow: 'hidden',
    fontWeight: '600',
  },
  sectionTitle: {
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  hours: {
    gap: 8,
    paddingBottom: 20,
  },
  hour: {
    width: 60,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: Radii.control,
    borderWidth: 1,
  },
  rain: {
    fontSize: 11,
    lineHeight: 14,
    color: WEATHER_COLORS.rain,
    fontWeight: '700',
  },
  daysCard: {
    paddingVertical: 4,
  },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  dayName: {
    flex: 1,
  },
  dayRain: {
    width: 40,
    fontSize: 12,
    color: WEATHER_COLORS.rain,
    fontWeight: '700',
    textAlign: 'right',
  },
  dayTemps: {
    width: 72,
    textAlign: 'right',
  },
  source: {
    marginTop: 12,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
