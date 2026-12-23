import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { DirectionsButton } from '@/components/trip/TodayPlanCard';
import { Button } from '@/components/ui/Button';
import { showDialog } from '@/components/ui/Dialog';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { categoryForType, iconForType } from '@/constants/categories';
import { useTheme } from '@/hooks/use-theme';
import { openGoogleMaps, placeUrl } from '@/lib/googleMaps';
import Mapbox, { initializeMapbox } from '@/lib/mapbox';
import { useTripDays, useTripItems } from '@/lib/queries/trips';
import { hasStopLocation, readRoute, stopLabel } from '@/lib/transportRoute';
import { readPlace } from '@/lib/validation/tripItem';
import { useTranslation } from '@/localization';

initializeMapbox();

/**
 * Only this plan's place on a map (#119), without the day's route. A
 * transport plan with both ends shows its departure and arrival.
 */
export default function PlanPlaceScreen() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const itemsQuery = useTripItems(id);
  const daysQuery = useTripDays(id);
  const item = itemsQuery.data?.find((i) => i.id === itemId);
  const day = daysQuery.data?.find((d) => d.id === item?.trip_day_id);

  if (!item || item.latitude === null || item.longitude === null) {
    return (
      <Screen safeArea="bottom">
        <Stack.Screen options={{ title: t('planDetail.place') }} />
        <View style={styles.center}>
          {itemsQuery.isPending ? (
            <ActivityIndicator size="large" color={theme.primary} />
          ) : (
            <ThemedText themeColor="textSecondary">{t('trip.noLocations')}</ThemedText>
          )}
        </View>
      </Screen>
    );
  }

  const category = categoryForType(item.type);
  const place = readPlace(item.details);
  const route = category.key === 'transport' ? readRoute(item.details) : null;
  const from = route?.from && hasStopLocation(route.from) ? route.from : null;
  const to = route?.to && hasStopLocation(route.to) ? route.to : null;
  const here: [number, number] = [item.longitude, item.latitude];

  const camera =
    from && to
      ? {
          bounds: {
            ne: [Math.max(from.longitude, to.longitude), Math.max(from.latitude, to.latitude)] as [number, number],
            sw: [Math.min(from.longitude, to.longitude), Math.min(from.latitude, to.latitude)] as [number, number],
            paddingLeft: 60,
            paddingRight: 60,
            paddingTop: 80,
            paddingBottom: 260,
          },
        }
      : { centerCoordinate: here, zoomLevel: 15 };

  const openInMaps = async () => {
    const ok = await openGoogleMaps(
      placeUrl({ latitude: item.latitude!, longitude: item.longitude!, name: place?.name, address: place?.address })
    );
    if (!ok) showDialog(t('auth.error'), t('tripMap.openError'));
  };

  const pin = (coordinate: [number, number], key: string, icon?: 'stop.to') => (
    <Mapbox.PointAnnotation key={key} id={key} coordinate={coordinate}>
      <View style={[styles.pin, { backgroundColor: category.color, borderColor: theme.background }]}>
        {icon ? (
          <IconSymbol name={icon} size={16} color="#FFFFFF" />
        ) : (
          <CategoryIconView icon={iconForType(item.type)} size={16} color="#FFFFFF" filled />
        )}
      </View>
    </Mapbox.PointAnnotation>
  );

  return (
    <Screen safeArea={false} padded={false}>
      <Stack.Screen options={{ title: t('planDetail.place') }} />
      <View style={styles.container}>
        <Mapbox.MapView scaleBarEnabled={false} style={styles.map}>
          <Mapbox.Camera {...camera} animationDuration={0} />
          {from && to ? (
            <Mapbox.ShapeSource
              id="legSource"
              shape={{
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: [
                    [from.longitude, from.latitude],
                    [to.longitude, to.latitude],
                  ],
                },
              }}
            >
              <Mapbox.LineLayer
                id="legLine"
                style={{ lineColor: category.color, lineWidth: 3, lineDasharray: [2, 2], lineCap: 'round' }}
              />
            </Mapbox.ShapeSource>
          ) : null}
          {pin(here, 'place')}
          {from && to ? pin([to.longitude, to.latitude], 'arrival', 'stop.to') : null}
        </Mapbox.MapView>

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.cardTitle}>
            <CategoryIconView icon={iconForType(item.type)} size={18} color={category.color} filled />
            <ThemedText type="smallBold" numberOfLines={2} style={styles.flex}>
              {item.title}
            </ThemedText>
          </View>
          {from || to ? (
            <ThemedText type="small" themeColor="textSecondary">
              {`${route?.from ? stopLabel(route.from) : '…'} → ${route?.to ? stopLabel(route.to) : '…'}`}
            </ThemedText>
          ) : place ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
              {place.address ? `${place.name}, ${place.address}` : place.name}
            </ThemedText>
          ) : null}
          <View style={styles.actions}>
            <Button
              title={t('planDetail.openInMaps')}
              icon="map"
              variant="outline"
              onPress={openInMaps}
              style={styles.flex}
            />
            <DirectionsButton item={item} travelMode={day?.travel_mode === 'driving' ? 'driving' : 'walking'} compact />
          </View>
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
  map: {
    flex: 1,
  },
  pin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 32,
    padding: 14,
    gap: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    elevation: 4,
  },
  cardTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  flex: {
    flex: 1,
  },
});
