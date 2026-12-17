import React, { useState, useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator, Pressable, TouchableOpacity } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import Mapbox, { initializeMapbox } from '@/lib/mapbox';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import TripItemCard from '@/components/TripItemCard';
import { useTripDays, useTripItems } from '@/lib/queries/trips';
import { isStay } from '@/lib/reservations';
import type { DirectionProfile } from '@/lib/mapboxDirections';
import { planDayRoute } from '@/lib/dayRoute';
import { useDayRoute } from '@/lib/queries/directions';
import { MAX_GOOGLE_ROUTE_STOPS, openGoogleMaps, routeUrl } from '@/lib/googleMaps';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { showDialog } from '@/components/ui/Dialog';

initializeMapbox();

export default function DayMapScreen() {
  const { id, dayId, focusItemId } = useLocalSearchParams<{ id: string; dayId: string; focusItemId?: string }>();
  const { t } = useTranslation();
  const theme = useTheme();

  const [selectedItemId, setSelectedItemId] = useState<string | null>(focusItemId || null);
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
  const arrivals = routePlan.tripLegs;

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

  const routeShape = useMemo(() => {
    const lines = routeQuery.routes.flatMap((r) => (r?.geometry ? [r.geometry] : []));
    return lines.length
      ? {
          type: 'FeatureCollection' as const,
          features: lines.map((geometry) => ({ type: 'Feature' as const, properties: {}, geometry })),
        }
      : null;
  }, [routeQuery.routes]);

  const tripLegShape = useMemo(
    () =>
      arrivals.length
        ? {
            type: 'FeatureCollection' as const,
            features: arrivals.map((leg) => ({
              type: 'Feature' as const,
              properties: {},
              geometry: { type: 'LineString' as const, coordinates: [leg.from, leg.to] },
            })),
          }
        : null,
    [arrivals]
  );

  const googleRoute = routeUrl(
    items.map((i) => ({ latitude: i.latitude!, longitude: i.longitude! })),
    profile
  );
  const openRouteInGoogleMaps = async () => {
    if (googleRoute && !(await openGoogleMaps(googleRoute))) showDialog(t('auth.error'), t('tripMap.openError'));
  };

  const formatDistance = (meters: number) => {
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} km`;
  };

  const formatDuration = (seconds: number) => {
    const min = Math.round(seconds / 60);
    const mStr = t('common.minutesShort');
    const hStr = t('common.hoursShort');

    if (min < 60) return `${min} ${mStr}`;
    const hr = Math.floor(min / 60);
    const m = min % 60;
    return m > 0 ? `${hr} ${hStr} ${m} ${mStr}` : `${hr} ${hStr}`;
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
        <Mapbox.MapView style={styles.map}>
          {cameraSettings && (
            <Mapbox.Camera {...cameraSettings} />
          )}

          {tripLegShape && (
            <Mapbox.ShapeSource id="tripLegSource" shape={tripLegShape}>
              <Mapbox.LineLayer
                id="tripLegLine"
                style={{
                  lineColor: theme.secondary,
                  lineWidth: 3,
                  lineOpacity: 0.8,
                  lineDasharray: [2, 2],
                  lineCap: 'round',
                }}
              />
            </Mapbox.ShapeSource>
          )}

          {routeShape && (
            <Mapbox.ShapeSource id="routeSource" shape={routeShape}>
              <Mapbox.LineLayer
                id="routeLine"
                style={{
                  // Aegean turquoise, not the orange primary: the map style
                  // draws motorways orange, so an orange route was hard to tell apart (#74).
                  lineColor: theme.secondary,
                  lineWidth: 5,
                  lineOpacity: 0.85,
                  lineJoin: 'round',
                  lineCap: 'round',
                }}
              />
              {/* Arrows along the line show which way the route goes (#49).
                  keepUpright must be off, or arrows flip on westbound parts. */}
              <Mapbox.SymbolLayer
                id="routeArrows"
                aboveLayerID="routeLine"
                style={{
                  symbolPlacement: 'line',
                  symbolSpacing: 80,
                  textField: '>',
                  textSize: 16,
                  textColor: theme.secondary,
                  textHaloColor: '#ffffff',
                  textHaloWidth: 1.5,
                  textKeepUpright: false,
                  textRotationAlignment: 'map',
                  textAllowOverlap: true,
                  textIgnorePlacement: true,
                }}
              />
            </Mapbox.ShapeSource>
          )}

          {arrivals.map((leg) => (
            <Mapbox.PointAnnotation
              key={`arrival-${items[leg.itemIndex].id}`}
              id={`arrival-${items[leg.itemIndex].id}`}
              coordinate={leg.to}
              onSelected={() => setSelectedItemId(items[leg.itemIndex].id)}
            >
              <View style={[styles.markerContainer, { backgroundColor: theme.secondary, borderColor: theme.background }]}>
                <IconSymbol name="stop.to" size={14} color="#ffffff" />
              </View>
            </Mapbox.PointAnnotation>
          ))}

          {items.map((item, index) => {
            const isSelected = item.id === selectedItemId;
            return (
              <Mapbox.PointAnnotation
                key={item.id}
                id={item.id}
                coordinate={[item.longitude!, item.latitude!]}
                onSelected={() => setSelectedItemId(item.id)}
              >
                <View
                  style={[
                    styles.markerContainer,
                    {
                      backgroundColor: isSelected ? theme.primary : theme.backgroundElement,
                      borderColor: isSelected ? theme.background : theme.border,
                    },
                  ]}
                >
                  <ThemedText
                    style={[
                      styles.markerText,
                      { color: isSelected ? '#ffffff' : theme.text },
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

          {!routeLoading && routeQuery.hasRoute && (
            <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <ThemedText type="smallBold">
                {profile === 'walking' ? t('trip.walking') : t('trip.driving')}
              </ThemedText>
              <ThemedText type="default">
                {formatDistance(routeQuery.distance)} • {formatDuration(routeQuery.duration)}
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

        {selectedItem && (
          <View style={styles.bottomCardContainer} pointerEvents="box-none">
            <TripItemCard
              item={selectedItem}
              canEdit={false} // Map view is read-only
            />
          </View>
        )}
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
    padding: 16,
    paddingBottom: 32,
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
