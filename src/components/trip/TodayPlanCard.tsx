import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { showDialog } from '@/components/ui/Dialog';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { categoryForType, iconForType } from '@/constants/categories';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { MyLocation } from '@/hooks/use-my-location';
import { toTimeString } from '@/lib/date';
import { directionsUrl, openGoogleMaps, type GoogleTravelMode } from '@/lib/googleMaps';
import type { TripItem } from '@/lib/queries/trips';
import type { ScheduledTime } from '@/lib/schedule';
import { distanceMeters, formatDistance, planDestination } from '@/lib/today';
import { routeLabel } from '@/lib/transportRoute';
import { readPlace } from '@/lib/validation/tripItem';
import { useTranslation } from '@/localization';

/** "14:30 - 16:00", "14:30", or empty. */
export function scheduleText(time: ScheduledTime | undefined): string {
  if (!time?.start) return '';
  const start = toTimeString(time.start);
  return time.end ? `${start} - ${toTimeString(time.end)}` : start;
}

/** "1,2 km" from where the user is, when both are known. */
export function useDistanceText(item: TripItem, location: MyLocation): string | null {
  const { language } = useTranslation();
  const destination = planDestination(item);
  if (!destination || location.status !== 'granted') return null;
  return formatDistance(distanceMeters(location.coordinate, destination), language);
}

export function DirectionsButton({
  item,
  travelMode,
  compact = false,
}: {
  item: TripItem;
  travelMode: GoogleTravelMode;
  compact?: boolean;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const destination = planDestination(item);
  if (!destination) return null;

  const open = async () => {
    if (!(await openGoogleMaps(directionsUrl(destination, travelMode)))) {
      showDialog(t('auth.error'), t('tripMap.openError'));
    }
  };

  return compact ? (
    <Pressable
      onPress={open}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${t('today.directions')}: ${item.title}`}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: theme.primarySoft }, pressed && styles.pressed]}
    >
      <IconSymbol name="location.fill" size={16} color={theme.primary} />
    </Pressable>
  ) : (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, { backgroundColor: theme.primary }, pressed && styles.pressed]}
    >
      <IconSymbol name="location.fill" size={16} color={theme.onPrimary} />
      <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
        {t('today.directions')}
      </ThemedText>
    </Pressable>
  );
}

/** The plan going on now or coming next, with how far it is and directions. */
export function TodayPlanCard({
  item,
  time,
  label,
  location,
  travelMode,
  onPress,
}: {
  item: TripItem;
  time: ScheduledTime | undefined;
  label: string;
  location: MyLocation;
  travelMode: GoogleTravelMode;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const category = categoryForType(item.type);
  const distance = useDistanceText(item, location);
  const where = routeLabel(item) ?? readPlace(item.details)?.name ?? null;
  const when = scheduleText(time);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.background, borderColor: theme.border },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.label, { backgroundColor: category.color + '22' }]}>
          <ThemedText style={[styles.labelText, { color: category.color }]}>{label}</ThemedText>
        </View>
        {when ? (
          <ThemedText type="smallBold" themeColor="textSecondary">
            {when}
          </ThemedText>
        ) : null}
      </View>
      <View style={styles.body}>
        <View style={[styles.icon, { backgroundColor: category.color + '1F' }]}>
          <CategoryIconView icon={iconForType(item.type)} size={20} color={category.color} filled />
        </View>
        <View style={styles.text}>
          <ThemedText type="smallBold" numberOfLines={2}>
            {item.title}
          </ThemedText>
          {where || distance ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {[where, distance].filter(Boolean).join(' · ')}
            </ThemedText>
          ) : null}
        </View>
      </View>
      <DirectionsButton item={item} travelMode={travelMode} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: 14,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  labelText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 42,
    borderRadius: Radii.control,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
