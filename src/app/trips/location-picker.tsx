import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ActivityIndicator, FlatList, Keyboard, TouchableOpacity } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import Mapbox, { initializeMapbox } from '@/lib/mapbox';
import { setPickedLocation } from '@/lib/locationStore';
import {
  createSearchSessionToken,
  Place,
  PlaceSuggestion,
  retrievePlace,
  reversePlace,
  suggestPlaces,
} from '@/lib/mapboxSearch';
import { useTrip, useTripItems } from '@/lib/queries/trips';
import { orderDayItems } from '@/lib/planOrder';
import { routeEnds } from '@/lib/transportRoute';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { SearchField } from '@/components/ui/SearchField';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { ThemedText } from '@/components/themed-text';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';

initializeMapbox();

// Istanbul, used when location permission is denied or unavailable.
const DEFAULT_CENTER: [number, number] = [28.9784, 41.0082];
const SEARCH_DEBOUNCE_MS = 300;
// Wait this long after the map stops before asking for the address there (#116).
const REVERSE_DEBOUNCE_MS = 500;
// How far around a tap a labelled place still counts, in screen points.
const TAP_SLOP = 12;

/** A picked point's name: a labelled place or search result, or an address (#116). */
type PickedPlace = Place & { isAddress?: boolean };

/** Letters a Turkish or English reader can read. */
const LATIN_NAME = /^[\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20CF\u2100-\u214F]+$/;

/**
 * The name of a labelled place (shop, museum, station...) drawn on the map at a
 * tap: in the app's language if the map has it, else the local name when it's
 * in Latin letters, else the English one the label shows (#128).
 */
function placeNameFrom(features: GeoJSON.Feature[] | undefined, language: string): string | null {
  for (const feature of features ?? []) {
    const p = feature.properties ?? {};
    // Places carry a "maki" icon; street and city labels don't.
    if (feature.geometry?.type === 'Point' && typeof p.name === 'string' && p.name && typeof p.maki === 'string') {
      const inLanguage = p[`name_${language}`];
      if (typeof inLanguage === 'string' && inLanguage) return inLanguage;
      if (LATIN_NAME.test(p.name)) return p.name;
      return typeof p.name_en === 'string' && p.name_en ? p.name_en : p.name;
    }
  }
  return null;
}
// If the map was moved further than this after picking a search result, the
// chosen point is no longer that place, so its name isn't kept.
const PLACE_MATCH_METERS = 40;

function distanceMeters([lng1, lat1]: [number, number], [lng2, lat2]: [number, number]) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(a));
}

export default function LocationPickerScreen() {
  const params = useLocalSearchParams<{
    lat?: string;
    lng?: string;
    name?: string;
    address?: string;
    /** The plan's trip and day, to open near the day's previous plan (#116). */
    tripId?: string;
    dayId?: string;
    /** Set when picking one end of a transport plan (#118); handed back with the point. */
    field?: 'from' | 'to';
    /** "lng,lat" to open at, e.g. the other end. */
    near?: string;
  }>();
  const router = useRouter();
  const { t, language } = useTranslation();
  const theme = useTheme();

  // Read initial coordinates if provided
  // Note: 0 is a valid latitude/longitude, so check for null, not truthiness.
  const parsedLat = params.lat ? parseFloat(params.lat) : NaN;
  const parsedLng = params.lng ? parseFloat(params.lng) : NaN;
  const initialLat = Number.isFinite(parsedLat) ? parsedLat : null;
  const initialLng = Number.isFinite(parsedLng) ? parsedLng : null;
  const hasInitialCoord = initialLat !== null && initialLng !== null;

  // Without a point of its own, open where the plan most likely is (#116):
  // the day's last located plan, else the trip's destination. Both come from
  // the cache, so the map shows at once.
  const tripQuery = useTrip(params.tripId);
  const itemsQuery = useTripItems(params.tripId);
  const near = (() => {
    if (hasInitialCoord) return null;
    const given = params.near?.split(',').map(Number);
    if (given?.length === 2 && given.every(Number.isFinite)) return { center: given as [number, number], zoom: 12 };
    const dayPlans = params.dayId ? orderDayItems((itemsQuery.data ?? []).filter((i) => i.trip_day_id === params.dayId)) : [];
    const last = dayPlans.filter((i) => i.latitude !== null && i.longitude !== null).pop();
    // A trip's own point is its departure; the next plan is near its arrival (#136).
    const arrival = last ? routeEnds(last)?.[1] : null;
    if (arrival) return { center: [arrival.longitude!, arrival.latitude!] as [number, number], zoom: 14 };
    if (last) return { center: [last.longitude!, last.latitude!] as [number, number], zoom: 14 };
    const trip = tripQuery.data;
    if (trip?.destination_lat != null && trip.destination_lng != null) {
      return { center: [trip.destination_lng, trip.destination_lat] as [number, number], zoom: 12 };
    }
    return null;
  })();

  const mapRef = useRef<Mapbox.MapView>(null);
  const cameraRef = useRef<Mapbox.Camera>(null);
  const [selecting, setSelecting] = useState(false);
  // Initial camera position only; the selected point is read from the map on "Select".
  const [centerCoord, setCenterCoord] = useState<[number, number] | null>(
    hasInitialCoord ? [initialLng, initialLat] : (near?.center ?? null)
  );
  const [initialZoom] = useState(hasInitialCoord ? 15 : (near?.zoom ?? 12));
  // Set once the user taps or drags the map; then the GPS fix no longer moves it.
  const userMoved = useRef(false);

  // Place search (#14)
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  // Query whose results are shown, so "no results" only appears after a search finished.
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<PickedPlace | null>(
    hasInitialCoord && params.name
      ? { name: params.name, address: params.address || null, latitude: initialLat, longitude: initialLng }
      : null
  );
  const sessionToken = useRef(createSearchSessionToken());
  // Set when the query text comes from picking a result, so it doesn't search again.
  const skipNextSearch = useRef(false);

  // Nowhere to start from: the phone's last known position (instant), then
  // the current one once found, unless the user has moved the map by then (#116).
  const needsGps = centerCoord === null;
  useEffect(() => {
    if (!needsGps) return;
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (!cancelled) setCenterCoord(DEFAULT_CENTER);
          return;
        }
        const last = await Location.getLastKnownPositionAsync();
        if (cancelled) return;
        setCenterCoord(last ? [last.coords.longitude, last.coords.latitude] : DEFAULT_CENTER);
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled || userMoved.current) return;
        cameraRef.current?.setCamera({
          centerCoordinate: [current.coords.longitude, current.coords.latitude],
          animationDuration: 500,
        });
      } catch (error) {
        console.warn('LOCATION_PERMISSION_ERROR', error);
        if (!cancelled) setCenterCoord((c) => c ?? DEFAULT_CENTER);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Runs once, for the first center.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The name of the point the map stopped on (#116). A tap on a labelled
  // place names it at once; anywhere else the address is looked up once the
  // map is still. Offline the point simply stays unnamed.
  const [lookingUp, setLookingUp] = useState(false);
  const reverseAbort = useRef<AbortController | null>(null);
  const reverseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Where the last lookup was made. The map also reports "idle" when it only
  // redraws (tiles loading, often offline), so the same spot isn't asked again.
  const lastLookup = useRef<[number, number] | null>(null);
  useEffect(
    () => () => {
      reverseAbort.current?.abort();
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
    },
    []
  );

  const lookUpAddress = (center: [number, number], keepName?: string) => {
    reverseAbort.current?.abort();
    if (reverseTimer.current) clearTimeout(reverseTimer.current);
    const controller = new AbortController();
    reverseAbort.current = controller;
    setLookingUp(!keepName);
    reverseTimer.current = setTimeout(async () => {
      try {
        const found = await reversePlace(center, { language, signal: controller.signal });
        if (controller.signal.aborted) return;
        if (keepName) {
          // A labelled place: the lookup only adds its address line.
          setSelectedPlace((p) => (p && p.name === keepName ? { ...p, address: found?.address ?? null } : p));
        } else if (found) {
          setSelectedPlace({ ...found, latitude: center[1], longitude: center[0], isAddress: true });
        }
      } catch (error) {
        if (!controller.signal.aborted) console.warn('PLACE_REVERSE_ERROR', error);
      } finally {
        if (!controller.signal.aborted) setLookingUp(false);
      }
    }, keepName ? 0 : REVERSE_DEBOUNCE_MS);
  };

  const handleCameraChanged = (state: Mapbox.MapState) => {
    if (!state.gestures.isGestureActive) return;
    userMoved.current = true;
    // Dragged away from the named point: its name no longer applies.
    reverseAbort.current?.abort();
    setLookingUp(false);
    setSelectedPlace((p) =>
      p && distanceMeters(state.properties.center as [number, number], [p.longitude, p.latitude]) > PLACE_MATCH_METERS
        ? null
        : p
    );
  };

  const handleMapIdle = (state: Mapbox.MapState) => {
    if (!userMoved.current) return;
    const center = state.properties.center as [number, number];
    if (selectedPlace && distanceMeters(center, [selectedPlace.longitude, selectedPlace.latitude]) <= PLACE_MATCH_METERS) {
      return;
    }
    if (lastLookup.current && distanceMeters(center, lastLookup.current) < 5) return;
    lastLookup.current = center;
    lookUpAddress(center);
  };

  // Debounced suggestions, biased towards what the map currently shows.
  useEffect(() => {
    if (skipNextSearch.current) {
      skipNextSearch.current = false;
      return;
    }
    // Short queries are cleared in handleQueryChange; nothing to fetch here.
    if (query.trim().length < 2) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(false);
      try {
        const proximity = ((await mapRef.current?.getCenter()) ?? centerCoord ?? undefined) as
          | [number, number]
          | undefined;
        const results = await suggestPlaces(query, {
          sessionToken: sessionToken.current,
          language,
          proximity,
          signal: controller.signal,
        });
        setSuggestions(results);
        setResultsFor(query.trim());
      } catch (error) {
        if (!controller.signal.aborted) {
          console.warn('PLACE_SEARCH_ERROR', error);
          setSearchError(true);
          setSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, language, centerCoord]);

  const handlePickSuggestion = async (suggestion: PlaceSuggestion) => {
    Keyboard.dismiss();
    setSuggestions([]);
    setSearching(true);
    try {
      const place = await retrievePlace(suggestion.id, { sessionToken: sessionToken.current, language });
      if (!place) {
        setSearchError(true);
        return;
      }
      setSelectedPlace(place);
      setResultsFor(null);
      skipNextSearch.current = true;
      setQuery(place.name);
      cameraRef.current?.setCamera({
        centerCoordinate: [place.longitude, place.latitude],
        zoomLevel: 16,
        animationDuration: 600,
      });
    } catch (error) {
      console.warn('PLACE_RETRIEVE_ERROR', error);
      setSearchError(true);
    } finally {
      // A retrieve ends the billing session; the next search starts a new one.
      sessionToken.current = createSearchSessionToken();
      setSearching(false);
    }
  };

  const handleQueryChange = (text: string) => {
    setQuery(text);
    if (text.trim().length < 2) {
      setSuggestions([]);
      setSearchError(false);
      setResultsFor(null);
    }
    if (!text) setSelectedPlace(null);
  };

  // Tapping the map moves the crosshair there (the first tap only closes the
  // keyboard while typing). The place's name is dropped when it's left behind.
  const handleMapPress = async (feature: GeoJSON.Feature<GeoJSON.Point>) => {
    if (Keyboard.isVisible()) {
      Keyboard.dismiss();
      return;
    }
    userMoved.current = true;
    const [lng, lat] = feature.geometry.coordinates;
    const moveThere = () => cameraRef.current?.setCamera({ centerCoordinate: [lng, lat], animationDuration: 300 });
    if (
      selectedPlace &&
      distanceMeters([lng, lat], [selectedPlace.longitude, selectedPlace.latitude]) <= PLACE_MATCH_METERS
    ) {
      moveThere();
      return;
    }

    // A labelled place under the finger names the point right away. The
    // map gives the tap's screen point in the units its query expects.
    let name: string | null = null;
    try {
      const point = await mapRef.current?.getPointInView([lng, lat]);
      if (point) {
        const [x, y] = point;
        const found = await mapRef.current?.queryRenderedFeaturesInRect(
          [y - TAP_SLOP, x - TAP_SLOP, y + TAP_SLOP, x + TAP_SLOP],
          [],
          null
        );
        name = placeNameFrom(found?.features, language);
      }
    } catch (error) {
      console.warn('MAP_QUERY_FEATURES_ERROR', error);
    }
    // Moved only after the query, which reads the map as it was tapped.
    moveThere();
    if (name) {
      setSelectedPlace({ name, address: null, latitude: lat, longitude: lng });
      lookUpAddress([lng, lat], name);
    } else {
      // Named on the map's next stop (handleMapIdle).
      setSelectedPlace(null);
    }
  };

  // Ask the map for its real center at the moment of selection. Region-change
  // events are debounced (~500 ms) and not always delivered, so tracking them
  // saved a stale point when "Select" was tapped right after panning.
  const handleSelect = async () => {
    if (selecting) return;
    setSelecting(true);
    try {
      const center = ((await mapRef.current?.getCenter()) ?? centerCoord) as [number, number] | null;
      if (center) {
        const keepPlace =
          selectedPlace !== null &&
          distanceMeters(center, [selectedPlace.longitude, selectedPlace.latitude]) <= PLACE_MATCH_METERS;
        setPickedLocation({
          ...(params.field ? { field: params.field } : {}),
          lat: center[1],
          lng: center[0],
          ...(keepPlace
            ? { name: selectedPlace.name, address: selectedPlace.address, isAddress: selectedPlace.isAddress === true }
            : {}),
        });
      }
    } catch (error) {
      console.warn('MAP_GET_CENTER_ERROR', error);
    } finally {
      setSelecting(false);
      router.back();
    }
  };

  if (!centerCoord) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('item.chooseOnMap') }} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </Screen>
    );
  }

  const showResults =
    searching || searchError || suggestions.length > 0 || (resultsFor !== null && resultsFor === query.trim());

  return (
    <Screen safeArea="bottom" padded={false}>
      <Stack.Screen options={{ title: t('item.chooseOnMap') }} />
      <View style={styles.container}>
        {/* The crosshair must be centered on the map only (not map + footer),
            because the selected coordinate is the map's center. */}
        <View style={styles.mapArea}>
          <Mapbox.MapView scaleBarEnabled={false}
            ref={mapRef}
            style={styles.map}
            onPress={handleMapPress}
            onCameraChanged={handleCameraChanged}
            onMapIdle={handleMapIdle}
          >
            <Mapbox.Camera
              ref={cameraRef}
              defaultSettings={{ centerCoordinate: centerCoord, zoomLevel: initialZoom }}
            />
          </Mapbox.MapView>

          <View style={styles.crosshairContainer} pointerEvents="none">
            <View style={[styles.crosshairVertical, { backgroundColor: theme.primary }]} />
            <View style={[styles.crosshairHorizontal, { backgroundColor: theme.primary }]} />
          </View>

          <View style={styles.searchOverlay} pointerEvents="box-none">
            <SearchField
              value={query}
              onChangeText={handleQueryChange}
              placeholder={t('item.searchPlace')}
              clearLabel={t('common.clear')}
            />

            {showResults && (
              <View style={[styles.results, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                {searching ? (
                  <ActivityIndicator style={styles.resultsMessage} color={theme.primary} />
                ) : searchError ? (
                  <ThemedText type="small" themeColor="error" style={styles.resultsMessage}>
                    {t('item.searchError')}
                  </ThemedText>
                ) : suggestions.length === 0 ? (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.resultsMessage}>
                    {t('item.noResults')}
                  </ThemedText>
                ) : (
                  <FlatList
                    data={suggestions}
                    keyExtractor={(s) => s.id}
                    keyboardShouldPersistTaps="handled"
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={[styles.resultRow, { borderBottomColor: theme.border }]}
                        onPress={() => handlePickSuggestion(item)}
                      >
                        <ThemedText type="smallBold" numberOfLines={1}>
                          {item.name}
                        </ThemedText>
                        {item.address ? (
                          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                            {item.address}
                          </ThemedText>
                        ) : null}
                      </TouchableOpacity>
                    )}
                  />
                )}
              </View>
            )}
          </View>
        </View>

        <View style={[styles.footer, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
          {lookingUp && !selectedPlace && (
            <View style={styles.lookingUp}>
              <ActivityIndicator size="small" color={theme.primary} />
              <ThemedText type="small" themeColor="textSecondary">
                {t('item.findingPlaceName')}
              </ThemedText>
            </View>
          )}
          {selectedPlace && (
            <View style={styles.selectedPlace}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <IconSymbol name="mappin" size={16} color={theme.primary} filled />
                <ThemedText type="smallBold" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {selectedPlace.name}
                </ThemedText>
              </View>
              {selectedPlace.address ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {selectedPlace.address}
                </ThemedText>
              ) : null}
            </View>
          )}
          <Button title={t('item.selectThisLocation')} onPress={handleSelect} loading={selecting} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
  },
  mapArea: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  crosshairContainer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  crosshairVertical: {
    width: 2,
    height: 20,
    position: 'absolute',
  },
  crosshairHorizontal: {
    width: 20,
    height: 2,
    position: 'absolute',
  },
  searchOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
  },
  results: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 12,
    maxHeight: 280,
    overflow: 'hidden',
  },
  resultsMessage: {
    padding: 14,
    textAlign: 'center',
  },
  resultRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    gap: 10,
  },
  selectedPlace: {
    gap: 2,
  },
  lookingUp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
