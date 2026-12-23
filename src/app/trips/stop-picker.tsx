/**
 * Search screen for a transport stop or an airline (#104).
 *
 * - Airports and airlines come from our own lists (search as you type, by
 *   code, city or name).
 * - Stations, bus terminals and ferry ports come from Mapbox, filtered by
 *   category; other transport searches any place.
 *
 * The choice goes back to the plan or reservation form through stopStore.
 * Any stop but an airport can also be picked on the map (#118); that screen
 * replaces this one and answers through locationStore.
 */
import { RelativePathString, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { SearchField } from '@/components/ui/SearchField';
import { CATEGORIES, iconForType, type ItemType } from '@/constants/categories';
import { useTheme } from '@/hooks/use-theme';
import { createSearchSessionToken, retrievePlace, suggestPlaces } from '@/lib/mapboxSearch';
import { searchAirlines, searchAirports } from '@/lib/referenceData';
import { setPickedStop } from '@/lib/stopStore';
import type { StopKind } from '@/lib/transportRoute';
import { useTranslation, type TranslationKey } from '@/localization';

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Mapbox categories per stop kind. Bus terminals in Turkey are often tagged
 * only as a bus stop or "transportation" ("Dudullu Otogar"), so buses search
 * all three.
 */
const POI_CATEGORIES: Record<Exclude<StopKind, 'airport' | 'any'>, string[]> = {
  railway_station: ['railway_station'],
  bus_station: ['bus_station', 'bus_stop', 'transportation'],
  boat_or_ferry: ['boat_or_ferry'],
};

type Row = {
  id: string;
  /** Code badge (IST, PC) for our own lists. */
  code: string | null;
  title: string;
  subtitle: string | null;
  pick: () => Promise<void>;
};

const PLACEHOLDERS: Record<StopKind | 'airline', TranslationKey> = {
  airport: 'stops.searchAirport',
  railway_station: 'stops.searchStation',
  bus_station: 'stops.searchBusStation',
  boat_or_ferry: 'stops.searchPort',
  any: 'item.searchPlace',
  airline: 'stops.searchAirline',
};

export default function StopPickerScreen() {
  const params = useLocalSearchParams<{
    kind: StopKind | 'airline';
    field: 'from' | 'to' | 'airline';
    type?: string;
    /** "lng,lat" to favor nearby Mapbox results, e.g. the other end of the route. */
    near?: string;
    /** Trip and day, for where the map opens (#116). */
    tripId?: string;
    dayId?: string;
  }>();
  const router = useRouter();
  const { t, language } = useTranslation();
  const theme = useTheme();
  const kind = params.kind ?? 'any';
  const field = params.field ?? 'from';

  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [searching, setSearching] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState(false);
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const sessionToken = useRef(createSearchSessionToken());

  const near = params.near?.split(',').map(Number);
  const proximityKey = near && near.length === 2 && near.every(Number.isFinite) ? params.near : undefined;

  const done = (value: Parameters<typeof setPickedStop>[0]) => {
    setPickedStop(value);
    router.back();
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError(false);
      try {
        let next: Row[];
        if (kind === 'airport') {
          next = (await searchAirports(trimmed)).map((a) => ({
            id: a.iata,
            code: a.iata,
            title: a.name,
            subtitle: [a.city, a.country_code].filter(Boolean).join(', ') || null,
            pick: async () =>
              done({
                field: field as 'from' | 'to',
                stop: {
                  name: a.name,
                  code: a.iata,
                  address: [a.city, a.country_code].filter(Boolean).join(', ') || null,
                  latitude: a.latitude,
                  longitude: a.longitude,
                },
              }),
          }));
        } else if (kind === 'airline') {
          next = (await searchAirlines(trimmed)).map((a) => {
            const name = (language === 'tr' && a.name_tr) || a.name;
            return {
              id: a.id,
              code: a.iata,
              title: name,
              subtitle: [a.icao, a.country_code].filter(Boolean).join(' · ') || null,
              pick: async () => done({ field: 'airline', airline: { name, iata: a.iata } }),
            };
          });
        } else {
          const suggestions = await suggestPlaces(trimmed, {
            sessionToken: sessionToken.current,
            language,
            proximity: proximityKey ? (proximityKey.split(',').map(Number) as [number, number]) : undefined,
            ...(kind !== 'any' ? { types: ['poi'], poiCategories: POI_CATEGORIES[kind] } : {}),
            signal: controller.signal,
          });
          next = suggestions.map((s) => ({
            id: s.id,
            code: null,
            title: s.name,
            subtitle: s.address,
            pick: async () => {
              const place = await retrievePlace(s.id, { sessionToken: sessionToken.current, language });
              // A retrieve ends the billing session; the next search starts a new one.
              sessionToken.current = createSearchSessionToken();
              if (!place) throw new Error('PlaceNotFound');
              done({
                field: field as 'from' | 'to',
                stop: {
                  name: place.name,
                  code: null,
                  address: place.address,
                  latitude: place.latitude,
                  longitude: place.longitude,
                },
              });
            },
          }));
        }
        if (cancelled) return;
        setRows(next);
        setResultsFor(trimmed);
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        console.warn('STOP_SEARCH_ERROR', err);
        setError(true);
        setRows([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
    // `done` and `field` only change with the route params.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, kind, language, proximityKey]);

  const handleQueryChange = (text: string) => {
    setQuery(text);
    if (text.trim().length < 2) {
      setRows([]);
      setError(false);
      setResultsFor(null);
    }
  };

  const handlePick = async (row: Row) => {
    if (picking) return;
    Keyboard.dismiss();
    setPicking(true);
    try {
      await row.pick();
    } catch (err) {
      console.warn('STOP_PICK_ERROR', err);
      setError(true);
      setPicking(false);
    }
  };

  // Free text is a fallback when a place isn't found: a stop with a name only.
  const typedName = query.trim();
  const canUseTyped = kind !== 'airline' && typedName.length >= 2 && !searching;

  const canUseMap = kind !== 'airline' && kind !== 'airport';
  const openMap = () =>
    router.replace({
      pathname: '/trips/location-picker' as RelativePathString,
      params: {
        field,
        ...(params.near ? { near: params.near } : {}),
        ...(params.tripId ? { tripId: params.tripId } : {}),
        ...(params.dayId ? { dayId: params.dayId } : {}),
      },
    });

  const type = (params.type ?? null) as ItemType | null;
  const icon = type ? iconForType(type) : CATEGORIES.transport.icon;
  const title = field === 'airline' ? t('stops.airline') : field === 'from' ? t('stops.from') : t('stops.to');

  return (
    <Screen safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title }} />
      <View style={styles.search}>
        <SearchField
          value={query}
          onChangeText={handleQueryChange}
          placeholder={t(PLACEHOLDERS[kind])}
          clearLabel={t('common.clear')}
          autoFocus
        />
      </View>
      {canUseMap ? (
        <Pressable
          onPress={openMap}
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, { borderBottomColor: theme.border }, pressed && styles.pressed]}
        >
          <View style={styles.icon}>
            <IconSymbol name="map" size={20} color={theme.primary} />
          </View>
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            {t('item.chooseOnMap')}
          </ThemedText>
        </Pressable>
      ) : null}

      {searching || picking ? (
        <ActivityIndicator style={styles.message} color={theme.primary} />
      ) : error ? (
        <ThemedText type="small" themeColor="error" style={styles.message}>
          {t('item.searchError')}
        </ThemedText>
      ) : null}

      <FlatList
        data={searching || picking ? [] : rows}
        keyExtractor={(row) => row.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          resultsFor && !searching && !picking && !error ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
              {t('item.noResults')}
            </ThemedText>
          ) : null
        }
        ListFooterComponent={
          canUseTyped && !picking ? (
            <Pressable
              onPress={() =>
                done({
                  field: field as 'from' | 'to',
                  stop: { name: typedName, code: null, address: null, latitude: null, longitude: null },
                })
              }
              style={({ pressed }) => [styles.row, { borderBottomColor: theme.border }, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {t('stops.useTyped').replace('{name}', typedName)}
              </ThemedText>
            </Pressable>
          ) : null
        }
        renderItem={({ item: row }) => (
          <Pressable
            onPress={() => handlePick(row)}
            style={({ pressed }) => [styles.row, { borderBottomColor: theme.border }, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            {row.code ? (
              <View style={[styles.code, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                <ThemedText type="smallBold">{row.code}</ThemedText>
              </View>
            ) : (
              <View style={styles.icon}>
                <CategoryIconView icon={icon} size={20} color={CATEGORIES.transport.color} />
              </View>
            )}
            <View style={styles.rowText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {row.title}
              </ThemedText>
              {row.subtitle ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {row.subtitle}
                </ThemedText>
              ) : null}
            </View>
          </Pressable>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: {
    padding: 16,
    paddingBottom: 8,
  },
  list: {
    paddingBottom: 24,
  },
  message: {
    padding: 16,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.6,
  },
  code: {
    minWidth: 48,
    height: 32,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 48,
    alignItems: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
