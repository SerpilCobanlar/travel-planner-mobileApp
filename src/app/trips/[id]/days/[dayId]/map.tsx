import React, { useRef, useState, useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator, Pressable, ScrollView, TouchableOpacity } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import Mapbox, { initializeMapbox } from '@/lib/mapbox';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { useTranslation, type TranslationKey } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import TripItemCard from '@/components/TripItemCard';
import { useTripDays, useTripItems } from '@/lib/queries/trips';
import { isStay } from '@/lib/reservations';
import type { DirectionProfile } from '@/lib/mapboxDirections';
import { buildMapLegs, LEG_COLORS, markerColors, planDayRoute, type MapLeg, type TripLeg } from '@/lib/dayRoute';
import { useDayRoute, useTripLegRoutes } from '@/lib/queries/directions';
import { iconForType, readCustomType } from '@/constants/categories';
import { formatDistance, formatDuration } from '@/lib/validation/tripItem';
import { endStop, readRoute, readTravel, roadProfileFor, routeEnds, stopLabel } from '@/lib/transportRoute';
import { MAX_GOOGLE_ROUTE_STOPS, openGoogleMaps, routeUrl } from '@/lib/googleMaps';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { showDialog } from '@/components/ui/Dialog';

initializeMapbox();

const NO_LEGS: TripLeg[] = [];
/**
 * Pixels to the right of the road, in the direction of travel. Only close up:
 * from afar the offset makes spikes at sharp bends (#128).
 */
const LEG_OFFSET = ['interpolate', ['linear'], ['zoom'], 11, 0, 14, 2.5] as unknown as number;
/** The style is named so its label layer is sure to exist. */
const MAP_STYLE = 'mapbox://styles/mapbox/streets-v12';
/** Lines go under the street names, and so also under the plans' markers. */
const LINES_BELOW = 'road-label';

export default function DayMapScreen() {
  const { id, dayId, focusItemId } = useLocalSearchParams<{ id: string; dayId: string; focusItemId?: string }>();
  const { t, language } = useTranslation();
  const theme = useTheme();
  const cameraRef = useRef<Mapbox.Camera>(null);

  // One thing is selected at a time: a plan or a leg between plans (#118).
  const [selectedItemId, setSelectedItemId] = useState<string | null>(focusItemId || null);
  const [selectedLegKey, setSelectedLegKey] = useState<string | null>(null);
  const selectItem = (itemId: string) => {
    setSelectedItemId(itemId);
    setSelectedLegKey(null);
  };
  const selectLeg = (key: string) => {
    setSelectedLegKey(key);
    setSelectedItemId(null);
  };
  // Starts with the day's travel mode (#72); switching here only changes this map.
  const [profileOverride, setProfile] = useState<DirectionProfile | null>(null);

  const daysQuery = useTripDays(id);
  const itemsQuery = useTripItems(id);
  useRefreshOnFocus(itemsQuery.refetch);

  const day = daysQuery.data?.find((d) => d.id === dayId);
  const dayBelongsToTrip = day !== undefined;
  const profile: DirectionProfile = profileOverride ?? ((day?.travel_mode as DirectionProfile | undefined) ?? 'walking');
  // List and free days have no order, so no route and no stop numbers (#72).
  const ordered = (day?.mode ?? 'planned') === 'planned';
  const loading = daysQuery.isPending || itemsQuery.isPending;
  const error =
    (daysQuery.error && !daysQuery.data) || (itemsQuery.error && !itemsQuery.data) || (!loading && !dayBelongsToTrip)
      ? t('trip.fetchError')
      : null;

  // Plans of this day that have a location, in plan order
  const items = useMemo(
    () =>
      (itemsQuery.data ?? []).filter(
        (i) => i.trip_day_id === dayId && !isStay(i) && i.latitude !== null && i.longitude !== null
      ),
    [itemsQuery.data, dayId]
  );

  // Transport plans with a route add their arrival and split the route at the
  // trip leg, drawn dashed (#104).
  const routePlan = useMemo(() => planDayRoute(items), [items]);
  const arrivals = ordered ? routePlan.tripLegs : NO_LEGS;

  // Cached per profile + coordinates and shared with the day screen's time
  // flow: switching walking/driving back and forth doesn't call the API again.
  const routeQuery = useDayRoute(profile, routePlan, ordered);
  const { canRoute } = routeQuery;
  const routeLoading = canRoute && routeQuery.isLoading;
  let routeError: string | null = null;
  if (!ordered) routeError = null;
  else if (routePlan.points.length === 1) routeError = t('trip.routeMinTwoLocations');
  else if (routeQuery.tooMany) routeError = t('trip.routeMax25Locations');
  else if (canRoute && routeQuery.isError) routeError = t('trip.routeCreateError');

  // Each leg has its own colour (#118): travel between plans, and the day's
  // own trips. A trip the map has no road for (a flight) is dashed.
  const tripRoutes = useTripLegRoutes(routePlan, items);
  const legs = ordered ? buildMapLegs(routePlan, routeQuery.routes, tripRoutes) : [];
  const selectedLeg = legs.find((leg) => leg.key === selectedLegKey) ?? null;
  const numberColors = markerColors(legs, items.length);
  const legShape = {
    type: 'FeatureCollection' as const,
    features: legs.map((leg) => ({
      type: 'Feature' as const,
      properties: { key: leg.key, color: leg.color, dashed: leg.dashed },
      geometry: { type: 'LineString' as const, coordinates: leg.line },
    })),
  };
  // The chosen leg is thicker and on top, the others fade.
  const isChosen = ['==', ['get', 'key'], selectedLeg?.key ?? ''];
  const legWidth = (normal: number, chosen: number) => ['case', isChosen, chosen, normal] as unknown as number;
  const legOpacity = (selectedLeg ? ['case', isChosen, 1, 0.3] : 0.9) as unknown as number;

  // Time and distance of a leg: for a trip what its plan says, else the route's.
  const legFacts = (leg: MapLeg) => {
    const item = items[leg.toItem];
    const saved = leg.kind === 'trip' ? readTravel(item) : null;
    const planned =
      leg.kind === 'trip' && !saved
        ? (item.duration_minutes ??
          (item.start_at && item.end_at ? Math.round((Date.parse(item.end_at) - Date.parse(item.start_at)) / 60_000) : null))
        : null;
    const minutes = saved?.minutes ?? planned ?? leg.minutes;
    const meters = saved?.meters ?? leg.meters;
    return {
      time: minutes === null ? null : formatDuration(minutes, t),
      distance: meters === null ? null : formatDistance(meters, language),
    };
  };
  // "1 → 2" between plans; a trip goes from its own number to where it arrives.
  const legNumbers = (leg: MapLeg) => {
    if (leg.kind === 'travel') return `${leg.fromItem + 1} → ${leg.toItem + 1}`;
    const { to } = readRoute(items[leg.toItem].details);
    return `${leg.toItem + 1}${to ? ` → ${stopLabel(to)}` : ''}`;
  };
  const legIcon = (leg: MapLeg) =>
    iconForType(leg.kind === 'trip' ? items[leg.toItem].type : profile === 'driving' ? 'car' : 'walk');
  const legName = (leg: MapLeg) => {
    if (leg.kind === 'travel') return profile === 'walking' ? t('trip.walking') : t('trip.driving');
    const { type, details } = items[leg.toItem];
    return readCustomType(type, details) ?? t(`item.types.${type}` as TranslationKey);
  };
  const legRoute = (leg: MapLeg) => {
    const { from, to } = readRoute(items[leg.toItem].details);
    if (leg.kind === 'travel') {
      // From where the last plan ended (a trip's arrival) to where the next begins.
      const start = endStop(items[leg.fromItem]);
      const end = routeEnds(items[leg.toItem]) && from ? stopLabel(from) : items[leg.toItem].title;
      return `${start ? stopLabel(start) : items[leg.fromItem].title} → ${end}`;
    }
    return from && to ? `${stopLabel(from)} → ${stopLabel(to)}` : items[leg.toItem].title;
  };

  // From the list a leg may be off screen, so the map goes there.
  const showLeg = (leg: MapLeg) => {
    selectLeg(leg.key);
    const lngs = leg.line.map((c) => c[0]);
    const lats = leg.line.map((c) => c[1]);
    cameraRef.current?.fitBounds(
      [Math.max(...lngs), Math.max(...lats)],
      [Math.min(...lngs), Math.min(...lats)],
      [140, 60, 240, 60],
      500
    );
  };

  const googleRoute = routeUrl(
    // A trip by road also ends somewhere the route should pass (#118).
    routePlan.points
      .filter((p) => p.entry || roadProfileFor(items[p.itemIndex].type) !== null)
      .map((p) => ({ latitude: p.coordinate[1], longitude: p.coordinate[0] }))
      .filter((p, i, all) => i === 0 || p.latitude !== all[i - 1].latitude || p.longitude !== all[i - 1].longitude),
    profile
  );
  const openRouteInGoogleMaps = async () => {
    if (googleRoute && !(await openGoogleMaps(googleRoute))) showDialog(t('auth.error'), t('tripMap.openError'));
  };

  const cameraSettings = useMemo(() => {
    if (items.length === 0) return null;

    if (focusItemId) {
      const focusItem = items.find((i) => i.id === focusItemId);
      if (focusItem && focusItem.latitude !== null && focusItem.longitude !== null) {
        return {
          centerCoordinate: [focusItem.longitude, focusItem.latitude] as [number, number],
          zoomLevel: 14,
          animationDuration: 500,
        };
      }
    }

    if (routePlan.points.length === 1) {
      const item = items[0];
      return {
        centerCoordinate: [item.longitude!, item.latitude!] as [number, number],
        zoomLevel: 14,
        animationDuration: 500,
      };
    }

    let minLat = 90;
    let maxLat = -90;
    let minLng = 180;
    let maxLng = -180;

    for (const { coordinate: [lng, lat] } of routePlan.points) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }

    return {
      bounds: {
        ne: [maxLng, maxLat] as [number, number],
        sw: [minLng, minLat] as [number, number],
        paddingLeft: 40,
        paddingRight: 40,
        paddingTop: 40,
        paddingBottom: 200, // Make room for bottom card
      },
      animationDuration: 500,
    };
  }, [items, routePlan, focusItemId]);

  if (loading) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('trip.dayMap') }} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('trip.dayMap') }} />
        <View style={styles.center}>
          <ThemedText style={styles.errorText} themeColor="error">
            {error}
          </ThemedText>
        </View>
      </Screen>
    );
  }

  if (items.length === 0) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('trip.dayMap') }} />
        <View style={styles.center}>
          <ThemedText style={styles.emptyText} themeColor="textSecondary">
            {t('trip.noLocations')}
          </ThemedText>
        </View>
      </Screen>
    );
  }

  const selectedItem = items.find((i) => i.id === selectedItemId);

  return (
    <Screen safeArea={false} padded={false}>
      <Stack.Screen options={{ title: t('trip.dayMap') }} />
      <View style={styles.container}>
        <Mapbox.MapView scaleBarEnabled={false} style={styles.map} styleURL={MAP_STYLE} onPress={() => setSelectedLegKey(null)}>
          {cameraSettings && (
            <Mapbox.Camera ref={cameraRef} {...cameraSettings} />
          )}

          {legs.length > 0 && (
            <Mapbox.ShapeSource
              id="legSource"
              shape={legShape}
              onPress={({ features }) => {
                const key = features[0]?.properties?.key;
                if (typeof key === 'string') selectLeg(key);
              }}
            >
              {/* A white edge keeps lines apart where they cross. */}
              <Mapbox.LineLayer
                id="legCasing"
                belowLayerID={LINES_BELOW}
                filter={['!', ['get', 'dashed']]}
                style={{
                  lineColor: '#ffffff',
                  lineWidth: legWidth(8, 12),
                  lineOpacity: legOpacity,
                  lineOffset: LEG_OFFSET,
                  lineJoin: 'round',
                  lineCap: 'round',
                }}
              />
              {/* Colours avoid the orange of the map's motorways (#74). Each line
                  sits a little to its right, so a way there and back both show. */}
              <Mapbox.LineLayer
                id="legLine"
                belowLayerID={LINES_BELOW}
                filter={['!', ['get', 'dashed']]}
                style={{
                  lineColor: ['get', 'color'],
                  lineWidth: legWidth(5, 8),
                  lineOpacity: legOpacity,
                  lineOffset: LEG_OFFSET,
                  lineSortKey: legWidth(0, 1),
                  lineJoin: 'round',
                  lineCap: 'round',
                }}
              />
              <Mapbox.LineLayer
                id="legDashed"
                belowLayerID={LINES_BELOW}
                filter={['get', 'dashed']}
                style={{
                  lineColor: ['get', 'color'],
                  lineWidth: legWidth(3, 6),
                  lineOpacity: legOpacity,
                  lineDasharray: [2, 2],
                }}
              />
            </Mapbox.ShapeSource>
          )}
          {/* Arrows along the line show which way the route goes (#49).
              keepUpright must be off, or arrows flip on westbound parts.
              One layer per colour: within a layer Mapbox joins lines with
              the same text, and they all took the first one's colour. */}
          {legs.length > 0 && (
            <Mapbox.ShapeSource id="legArrowSource" shape={legShape}>
              {LEG_COLORS.map((color) => (
                <Mapbox.SymbolLayer
                  key={color}
                  id={`legArrows-${color.slice(1)}`}
                  belowLayerID={LINES_BELOW}
                  filter={['all', ['!', ['get', 'dashed']], ['==', ['get', 'color'], color]]}
                  style={{
                    symbolPlacement: 'line',
                    symbolSpacing: 80,
                    textField: '>',
                    textSize: 16,
                    textColor: color,
                    textOpacity: legOpacity,
                    textHaloColor: '#ffffff',
                    textHaloWidth: 1.5,
                    textKeepUpright: false,
                    textRotationAlignment: 'map',
                    textAllowOverlap: true,
                    textIgnorePlacement: true,
                  }}
                />
              ))}
            </Mapbox.ShapeSource>
          )}

          {arrivals.map((leg) => (
            <Mapbox.PointAnnotation
              key={`arrival-${items[leg.itemIndex].id}`}
              id={`arrival-${items[leg.itemIndex].id}`}
              coordinate={leg.to}
              onSelected={() => selectItem(items[leg.itemIndex].id)}
            >
              <View
                style={[
                  styles.markerContainer,
                  {
                    backgroundColor:
                      legs.find((l) => l.kind === 'trip' && l.toItem === leg.itemIndex)?.color ?? theme.secondary,
                    borderColor: theme.background,
                  },
                ]}
              >
                <IconSymbol name="stop.to" size={14} color="#ffffff" />
              </View>
            </Mapbox.PointAnnotation>
          ))}

          {items.map((item, index) => {
            const isSelected = item.id === selectedItemId;
            const color = numberColors[index];
            return (
              <Mapbox.PointAnnotation
                // Android draws a marker once, so a new colour needs a new one.
                key={`${item.id}-${color}`}
                id={item.id}
                coordinate={[item.longitude!, item.latitude!]}
                onSelected={() => selectItem(item.id)}
              >
                <View
                  style={[
                    styles.markerContainer,
                    {
                      backgroundColor: isSelected ? theme.primary : (color ?? theme.backgroundElement),
                      borderColor: isSelected || color ? theme.background : theme.border,
                    },
                  ]}
                >
                  <ThemedText
                    style={[
                      styles.markerText,
                      { color: isSelected || color ? '#ffffff' : theme.text },
                    ]}
                  >
                    {ordered ? index + 1 : '•'}
                  </ThemedText>
                </View>
              </Mapbox.PointAnnotation>
            );
          })}
        </Mapbox.MapView>

        <View style={styles.topOverlay} pointerEvents="box-none">
          {ordered && canRoute && (
            <View style={[styles.segmentedControl, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <TouchableOpacity
                style={[styles.segmentBtn, profile === 'walking' && { backgroundColor: theme.background }]}
                onPress={() => setProfile('walking')}
              >
                <ThemedText style={[styles.segmentText, profile === 'walking' && { color: theme.primary }]}>
                  {t('trip.walking')}
                </ThemedText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segmentBtn, profile === 'driving' && { backgroundColor: theme.background }]}
                onPress={() => setProfile('driving')}
              >
                <ThemedText style={[styles.segmentText, profile === 'driving' && { color: theme.primary }]}>
                  {t('trip.driving')}
                </ThemedText>
              </TouchableOpacity>
            </View>
          )}

          {routeLoading && (
            <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <ActivityIndicator size="small" color={theme.primary} />
            </View>
          )}

          {!routeLoading && routeQuery.hasRoute && routeQuery.distance >= 1 && (
            <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <ThemedText type="smallBold">
                {arrivals.length > 0
                  ? t('travel.between').replace('{mode}', profile === 'walking' ? t('trip.walking') : t('trip.driving'))
                  : profile === 'walking'
                    ? t('trip.walking')
                    : t('trip.driving')}
              </ThemedText>
              <ThemedText type="default">
                {formatDistance(routeQuery.distance, language)} • {formatDuration(Math.round(routeQuery.duration / 60), t)}
              </ThemedText>
            </View>
          )}

          {!routeLoading && routeError && (
            <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <ThemedText type="small" themeColor="error">
                {routeError}
              </ThemedText>
            </View>
          )}

          {/* Hand the day's route to Google Maps (#74), stops in plan order. */}
          {ordered && items.length >= 2 && (
            googleRoute ? (
              <Pressable
                onPress={openRouteInGoogleMaps}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.googleButton,
                  { backgroundColor: theme.primary },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <IconSymbol name="location.fill" size={16} color={theme.onPrimary} />
                <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
                  {t('tripMap.openRoute')}
                </ThemedText>
              </Pressable>
            ) : (
              <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('tripMap.routeTooLong').replace('{max}', String(MAX_GOOGLE_ROUTE_STOPS))}
                </ThemedText>
              </View>
            )
          )}
        </View>

        <View style={styles.bottomCardContainer} pointerEvents="box-none">
          {legs.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.legList}
              contentContainerStyle={styles.legListContent}
            >
              {legs.map((leg) => {
                const chosen = leg.key === selectedLeg?.key;
                const { time } = legFacts(leg);
                return (
                  <Pressable
                    key={leg.key}
                    onPress={() => (chosen ? setSelectedLegKey(null) : showLeg(leg))}
                    accessibilityRole="button"
                    accessibilityState={{ selected: chosen }}
                    accessibilityLabel={`${legNumbers(leg)} ${legName(leg)} ${time ?? ''}`}
                    style={({ pressed }) => [
                      styles.legChip,
                      { backgroundColor: theme.surface, borderColor: chosen ? leg.color : theme.border },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={[styles.legDot, { backgroundColor: leg.color }]} />
                    <CategoryIconView icon={legIcon(leg)} size={14} color={theme.text} />
                    <ThemedText type="smallBold" numberOfLines={1} style={styles.legName}>
                      {legNumbers(leg)}
                    </ThemedText>
                    {time ? <ThemedText type="small">{time}</ThemedText> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          {selectedItem && (
            <View style={styles.bottomCard}>
              <TripItemCard
                item={selectedItem}
                canEdit={false} // Map view is read-only
              />
            </View>
          )}
          {selectedLeg && (
            <View
              style={[
                styles.bottomCard,
                styles.legCard,
                { backgroundColor: theme.surface, borderColor: theme.border, borderLeftColor: selectedLeg.color },
              ]}
            >
              <ThemedText type="smallBold">
                {[
                  legNumbers(selectedLeg),
                  legName(selectedLeg),
                  legFacts(selectedLeg).time,
                  legFacts(selectedLeg).distance,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {legRoute(selectedLeg)}
              </ThemedText>
            </View>
          )}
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
    padding: 20,
  },
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
  },
  markerContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  markerText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  bottomCardContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    gap: 8,
    paddingBottom: 32,
  },
  bottomCard: {
    marginHorizontal: 16,
  },
  legList: {
    flexGrow: 0,
  },
  legListContent: {
    gap: 8,
    paddingHorizontal: 16,
  },
  legChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 2,
  },
  legName: {
    maxWidth: 160,
  },
  legDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legCard: {
    gap: 2,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderLeftWidth: 6,
  },
  pressed: {
    opacity: 0.6,
  },
  topOverlay: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    alignItems: 'center',
    gap: 12,
  },
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    padding: 2,
  },
  segmentBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '500',
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  summaryCard: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  }
});
