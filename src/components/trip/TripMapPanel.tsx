/**
 * The trip's map tab (#74): every saved place of the trip on one map, day
 * plans and ideas. Only what the trip saved; no general places.
 *
 * - Pins are circles in the category colour with the day number inside;
 *   ideas are white with a coloured ring. Many pins cluster when zoomed out.
 * - Day and category filters; the camera fits the pins that are shown.
 * - Tapping a pin opens a card: open in Google Maps, get directions, and for
 *   editors add an idea to a day or move a plan back to the ideas.
 * Private ideas reach this screen only for their author (RLS).
 */
import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { ShapeSource } from '@rnmapbox/maps';
import Mapbox, { initializeMapbox } from '@/lib/mapbox';
import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/EmptyState';
import { DayPickerModal } from '@/components/DayPickerModal';
import { showDialog } from '@/components/ui/Dialog';
import { CategoryIconView, IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { CATEGORIES, CATEGORY_ORDER, categoryForType, iconForType, readCustomType, type CategoryKey } from '@/constants/categories';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation, type TranslationKey } from '@/localization';
import { directionsUrl, openGoogleMaps, placeUrl, type GoogleTravelMode } from '@/lib/googleMaps';
import { useAddIdeaToDay, useMovePlanToIdeas } from '@/lib/queries/ideas';
import { useTripMembers } from '@/lib/queries/members';
import { NoRowsAffectedError, type TripDay, type TripItem } from '@/lib/queries/trips';
import { hasLocation } from '@/lib/schedule';
import { readPlace } from '@/lib/validation/tripItem';

initializeMapbox();

const DEFAULT_CENTER: [number, number] = [28.9784, 41.0082]; // Istanbul
const EDGE = 48;
/** Room for the pin card at the bottom. */
const CARD_SPACE = 220;

type DayFilter = 'all' | 'ideas' | string;

interface TripMapPanelProps {
  tripId: string;
  items: TripItem[];
  days: TripDay[];
  canEdit: boolean;
}

function cameraFor(points: [number, number][]) {
  const padding = { paddingLeft: EDGE, paddingRight: EDGE, paddingTop: EDGE + 72, paddingBottom: CARD_SPACE };
  if (points.length <= 1) {
    return { centerCoordinate: points[0] ?? DEFAULT_CENTER, zoomLevel: points.length ? 13 : 10, padding, animationDuration: 500 };
  }
  let [minLng, minLat, maxLng, maxLat] = [180, 90, -180, -90];
  for (const [lng, lat] of points) {
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
  }
  return {
    bounds: { ne: [maxLng, maxLat] as [number, number], sw: [minLng, minLat] as [number, number], ...padding },
    animationDuration: 500,
  };
}

export function TripMapPanel({ tripId, items, days, canEdit }: TripMapPanelProps) {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const [dayFilter, setDayFilter] = useState<DayFilter>('all');
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [placing, setPlacing] = useState<TripItem | null>(null);
  const cameraRef = useRef<React.ComponentRef<typeof Mapbox.Camera>>(null);
  const sourceRef = useRef<ShapeSource>(null);

  const membersQuery = useTripMembers(tripId);
  const usernames = new Map((membersQuery.data ?? []).map((m) => [m.userId, m.username]));
  const addToDay = useAddIdeaToDay(tripId);
  const moveToIdeas = useMovePlanToIdeas(tripId);
  const dayById = new Map(days.map((d) => [d.id, d]));

  const located = items.filter(hasLocation);
  const visible = located
    .filter((i) =>
      dayFilter === 'all' ? true : dayFilter === 'ideas' ? i.trip_day_id === null : i.trip_day_id === dayFilter
    )
    .filter((i) => (category ? categoryForType(i.type).key === category : true));
  const usedCategories = CATEGORY_ORDER.filter((key) => located.some((i) => categoryForType(i.type).key === key));
  const hasIdeas = located.some((i) => i.trip_day_id === null);
  const daysWithPins = days.filter((d) => located.some((i) => i.trip_day_id === d.id));

  const shape = {
    type: 'FeatureCollection' as const,
    features: visible.map((item) => ({
      type: 'Feature' as const,
      id: item.id,
      properties: {
        itemId: item.id,
        color: categoryForType(item.type).color,
        isIdea: item.trip_day_id === null,
        label: item.trip_day_id ? String(dayById.get(item.trip_day_id)?.day_number ?? '') : '',
      },
      geometry: { type: 'Point' as const, coordinates: [item.longitude!, item.latitude!] },
    })),
  };
  // React Compiler keeps this object stable while the shown places don't
  // change, so selecting a pin doesn't move the camera back.
  const camera = cameraFor(visible.map((i) => [i.longitude!, i.latitude!]));
  const selected = visible.find((i) => i.id === selectedId) ?? null;
  const isSelected = ['==', ['get', 'itemId'], selectedId ?? ''];
  const isIdea = ['==', ['get', 'isIdea'], true];

  const changeDay = (value: DayFilter) => {
    setDayFilter(value);
    setSelectedId(null);
  };
  const changeCategory = (value: CategoryKey | null) => {
    setCategory(value);
    setSelectedId(null);
  };

  const onPinPress = async (feature: GeoJSON.Feature | undefined) => {
    if (!feature || feature.geometry.type !== 'Point') return;
    if (feature.properties?.cluster) {
      try {
        const zoom = await sourceRef.current?.getClusterExpansionZoom(feature);
        if (zoom !== undefined) {
          cameraRef.current?.setCamera({
            centerCoordinate: feature.geometry.coordinates as [number, number],
            zoomLevel: zoom,
            animationDuration: 500,
          });
        }
      } catch (error) {
        console.error('TRIP_MAP_CLUSTER_ZOOM_ERROR', error);
      }
      return;
    }
    const itemId = feature.properties?.itemId;
    if (typeof itemId === 'string') setSelectedId(itemId);
  };

  const showError = (err: Error, fallback: TranslationKey) =>
    showDialog(t('auth.error'), err instanceof NoRowsAffectedError ? t('common.noPermission') : t(fallback));

  const open = async (url: string) => {
    if (!(await openGoogleMaps(url))) showDialog(t('auth.error'), t('tripMap.openError'));
  };

  const startPlacing = (idea: TripItem) => {
    if (!idea.is_private) {
      setPlacing(idea);
      return;
    }
    showDialog(t('ideas.makeSharedTitle'), t('ideas.makeSharedText'), [
      { text: t('item.cancel'), style: 'cancel' },
      { text: t('ideas.continue'), onPress: () => setPlacing(idea) },
    ]);
  };

  const placeOnDay = (day: TripDay) => {
    const idea = placing;
    setPlacing(null);
    if (!idea) return;
    addToDay.add(idea, day.id, { onError: (err) => showError(err, 'ideas.moveError') });
  };

  const chip = (selectedChip: boolean, color: string) => [
    styles.chip,
    {
      backgroundColor: selectedChip ? color : theme.surface,
      borderColor: selectedChip ? color : theme.border,
    },
  ];
  const chipText = (selectedChip: boolean) => [styles.chipText, { color: selectedChip ? theme.onPrimary : theme.text }];

  const renderCard = (item: TripItem) => {
    const cat = categoryForType(item.type);
    const day = item.trip_day_id ? dayById.get(item.trip_day_id) : undefined;
    const mode = ((day?.travel_mode as GoogleTravelMode | undefined) ?? 'walking') as GoogleTravelMode;
    const searched = readPlace(item.details);
    const place = {
      latitude: item.latitude!,
      longitude: item.longitude!,
      name: searched?.name,
      address: searched?.address,
    };
    const author = item.created_by ? usernames.get(item.created_by) : undefined;

    const action = (icon: IconSymbolName, label: string, onPress: () => void, primary = false) => (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.action,
          { backgroundColor: primary ? theme.primary : theme.backgroundElement },
          pressed && styles.pressed,
        ]}
      >
        <IconSymbol name={icon} size={15} color={primary ? theme.onPrimary : theme.text} />
        <ThemedText style={[styles.actionText, { color: primary ? theme.onPrimary : theme.text }]}>{label}</ThemedText>
      </Pressable>
    );

    return (
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.cardHeader}>
          <View style={[styles.badge, { backgroundColor: cat.color + '1F' }]}>
            <CategoryIconView icon={iconForType(item.type)} size={14} color={cat.color} filled />
            <ThemedText style={[styles.badgeText, { color: cat.color }]}>
              {readCustomType(item.type, item.details) ?? t(`item.types.${item.type}` as TranslationKey)}
            </ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.cardWhen}>
            {day ? `${t('trip.day')} ${day.day_number}` : t('tripMap.idea')}
          </ThemedText>
          <Pressable onPress={() => setSelectedId(null)} hitSlop={10} accessibilityLabel={t('item.cancel')}>
            <IconSymbol name="xmark" size={20} color={theme.textSecondary} />
          </Pressable>
        </View>
        <ThemedText type="subtitle" numberOfLines={2} style={styles.cardTitle}>
          {item.title}
        </ThemedText>
        {author ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('ideas.addedBy').replace('{username}', author)}
          </ThemedText>
        ) : null}
        <View style={styles.actions}>
          {action('map', t('tripMap.openInGoogleMaps'), () => open(placeUrl(place)))}
          {action('location.fill', t('tripMap.directions'), () => open(directionsUrl(place, mode)), true)}
          {canEdit && !day && action('plus', t('ideas.addToDay'), () => startPlacing(item))}
          {canEdit &&
            day &&
            action('lightbulb', t('ideas.moveToIdeas'), () => {
              setSelectedId(null);
              moveToIdeas.move(item, { onError: (err) => showError(err, 'item.moveError') });
            })}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Mapbox.MapView scaleBarEnabled={false} style={StyleSheet.absoluteFill} onPress={() => setSelectedId(null)}>
        <Mapbox.Camera ref={cameraRef} {...camera} />
        <Mapbox.ShapeSource
          ref={sourceRef}
          id="tripPlaces"
          shape={shape}
          cluster
          clusterRadius={44}
          clusterMaxZoomLevel={15}
          hitbox={{ width: 32, height: 32 }}
          onPress={(event) => onPinPress(event.features[0])}
        >
          <Mapbox.CircleLayer
            id="tripPlaceClusters"
            filter={['has', 'point_count']}
            style={{
              circleColor: theme.primary,
              circleRadius: ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
              circleStrokeColor: '#FFFFFF',
              circleStrokeWidth: 3,
            }}
          />
          <Mapbox.SymbolLayer
            id="tripPlaceClusterCount"
            filter={['has', 'point_count']}
            style={{
              textField: ['get', 'point_count_abbreviated'],
              textSize: 13,
              textColor: '#FFFFFF',
              textAllowOverlap: true,
              textIgnorePlacement: true,
            }}
          />
          <Mapbox.CircleLayer
            id="tripPlacePins"
            filter={['!', ['has', 'point_count']]}
            style={{
              circleRadius: ['case', isSelected, 14, 11],
              circleColor: ['case', isIdea, '#FFFFFF', ['get', 'color']],
              circleStrokeColor: ['case', isIdea, ['get', 'color'], '#FFFFFF'],
              circleStrokeWidth: ['case', isSelected, 4, 3],
            }}
          />
          <Mapbox.SymbolLayer
            id="tripPlaceDayNumbers"
            filter={['!', ['has', 'point_count']]}
            style={{
              textField: ['get', 'label'],
              textSize: 12,
              textColor: '#FFFFFF',
              textAllowOverlap: true,
              textIgnorePlacement: true,
            }}
          />
        </Mapbox.ShapeSource>
      </Mapbox.MapView>

      {/* Filters */}
      <View style={styles.filters} pointerEvents="box-none">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <TouchableOpacity style={chip(dayFilter === 'all', theme.primary)} onPress={() => changeDay('all')}>
            <ThemedText style={chipText(dayFilter === 'all')}>{t('tripMap.allDays')}</ThemedText>
          </TouchableOpacity>
          {hasIdeas && (
            <TouchableOpacity style={chip(dayFilter === 'ideas', theme.primary)} onPress={() => changeDay('ideas')}>
              <IconSymbol name="lightbulb" size={14} color={dayFilter === 'ideas' ? theme.onPrimary : theme.text} />
              <ThemedText style={chipText(dayFilter === 'ideas')}>{t('tripTabs.ideas')}</ThemedText>
            </TouchableOpacity>
          )}
          {daysWithPins.map((day) => (
            <TouchableOpacity
              key={day.id}
              style={chip(dayFilter === day.id, theme.primary)}
              onPress={() => changeDay(dayFilter === day.id ? 'all' : day.id)}
            >
              <ThemedText style={chipText(dayFilter === day.id)}>
                {t('trip.day')} {day.day_number}
              </ThemedText>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {usedCategories.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {usedCategories.map((key) => {
              const on = category === key;
              const cat = CATEGORIES[key];
              return (
                <TouchableOpacity key={key} style={chip(on, cat.color)} onPress={() => changeCategory(on ? null : key)}>
                  <CategoryIconView icon={cat.icon} size={14} color={on ? '#FFFFFF' : cat.color} filled={on} />
                  <ThemedText style={[styles.chipText, { color: on ? '#FFFFFF' : theme.text }]}>
                    {t(`item.categories.${key}` as TranslationKey)}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      {located.length === 0 ? (
        <View style={[styles.emptyNote, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <EmptyState
            compact
            icon="map"
            title={t('tripMap.emptyTitle')}
            text={t('tripMap.emptyText')}
            action={
              canEdit
                ? { title: t('ideas.add'), onPress: () => router.push(`/trips/${tripId}/ideas/new`) }
                : undefined
            }
          />
        </View>
      ) : null}

      {selected ? <View style={styles.cardWrap}>{renderCard(selected)}</View> : null}

      <DayPickerModal
        visible={placing !== null}
        title={t('ideas.addToDay')}
        days={days}
        onSelect={placeOnDay}
        onClose={() => setPlacing(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filters: {
    position: 'absolute',
    top: 12,
    left: 0,
    right: 0,
    gap: 8,
  },
  chipRow: {
    gap: 8,
    paddingHorizontal: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyNote: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: '30%',
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
  },
  card: {
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardWhen: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 18,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.6,
  },
});
