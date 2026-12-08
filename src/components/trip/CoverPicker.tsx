import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { TripCoverImage } from '@/components/trip/TripCoverImage';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CoverSearchError, PATTERN_COLORS, patternCover, searchCoverPhotos, type TripCover } from '@/lib/tripCover';
import { useTranslation } from '@/localization';

const PAGE_SIZE = 8;
const MAX_PAGES = 5;

/**
 * Cover section of the trip form (#70). When a destination is picked, the
 * best Unsplash photo becomes the cover automatically; "Change cover" shows
 * alternatives and the pattern option.
 */
export function CoverPicker({
  destinationName,
  value,
  onChange,
  seed,
}: {
  destinationName: string | null;
  value: TripCover | null;
  onChange: (cover: TripCover | null) => void;
  /** Same seed the saved trip will use, so the pattern preview matches. */
  seed: string;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // The destination the current cover was chosen for. Editing a trip starts
  // with its saved destination, so its saved cover is not replaced on open.
  const chosenFor = useRef(destinationName);

  const photos = useInfiniteQuery({
    queryKey: ['coverPhotos', destinationName],
    queryFn: ({ pageParam }) => searchCoverPhotos(destinationName!, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.length === PAGE_SIZE && all.length < MAX_PAGES ? all.length + 1 : undefined),
    enabled: !!destinationName,
    staleTime: 60 * 60 * 1000,
    retry: (count, error) => !(error instanceof CoverSearchError && error.reason === 'rate_limited') && count < 1,
  });
  const list = useMemo(() => photos.data?.pages.flat() ?? [], [photos.data]);

  // New destination: its best photo becomes the cover (or the pattern if none).
  useEffect(() => {
    if (destinationName === chosenFor.current) return;
    if (!destinationName) {
      chosenFor.current = null;
      onChange(null);
      return;
    }
    if (photos.isSuccess) {
      chosenFor.current = destinationName;
      onChange(list[0] ?? null);
    } else if (photos.isError) {
      chosenFor.current = destinationName;
      onChange(null);
    }
  }, [destinationName, photos.isSuccess, photos.isError, list, onChange]);

  const status = (() => {
    if (!destinationName) return null;
    if (photos.isPending) return t('tripMeta.coverLoading');
    if (photos.error instanceof CoverSearchError && photos.error.reason === 'rate_limited') {
      return t('tripMeta.coverRateLimited');
    }
    if (photos.isError) return t('tripMeta.coverError');
    if (list.length === 0) return t('tripMeta.coverNoResults');
    return null;
  })();

  const pattern = patternCover(seed, value);

  return (
    <View>
      <TripCoverImage cover={value} seed={seed} credit style={styles.preview}>
        {photos.isPending && destinationName ? <ActivityIndicator color="#fff" style={styles.previewLoader} /> : null}
      </TripCoverImage>

      <View style={styles.row}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.status}>
          {status ?? t('tripMeta.coverHint')}
        </ThemedText>
        <Pressable onPress={() => setOpen((o) => !o)} hitSlop={8} accessibilityRole="button">
          <ThemedText type="smallBold" themeColor="primary">
            {t('tripMeta.changeCover')}
          </ThemedText>
        </Pressable>
      </View>

      {open && (
        <>
          {/* Pattern colours: always available, also when there are no photos. */}
          <View style={styles.colors}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.colorsLabel}>
              {t('tripMeta.coverNone')}
            </ThemedText>
            {PATTERN_COLORS.map((color) => {
              const selected = value?.source !== 'unsplash' && pattern.color === color;
              return (
                <Pressable
                  key={color}
                  onPress={() => onChange({ source: 'pattern', color })}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  hitSlop={4}
                  style={[
                    styles.swatch,
                    { backgroundColor: color },
                    selected && [styles.swatchSelected, { borderColor: theme.text }],
                  ]}
                />
              );
            })}
          </View>

          {list.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
              {list.map((photo) => (
                <Pressable
                  key={photo.id}
                  onPress={() => onChange(photo)}
                  accessibilityRole="button"
                  accessibilityLabel={photo.photographer}
                  style={[
                    styles.thumb,
                    { backgroundColor: photo.color ?? theme.backgroundElement },
                    value?.source === 'unsplash' &&
                      value.id === photo.id && [styles.thumbSelected, { borderColor: theme.primary }],
                  ]}
                >
                  <Image source={{ uri: photo.thumb }} style={StyleSheet.absoluteFill} contentFit="cover" />
                </Pressable>
              ))}

              {photos.hasNextPage && (
                <Pressable
                  onPress={() => photos.fetchNextPage()}
                  disabled={photos.isFetchingNextPage}
                  accessibilityRole="button"
                  style={[styles.thumb, { backgroundColor: theme.backgroundElement }]}
                >
                  {photos.isFetchingNextPage ? (
                    <ActivityIndicator color={theme.primary} />
                  ) : (
                    <ThemedText type="smallBold" themeColor="primary">
                      {t('tripMeta.coverMore')}
                    </ThemedText>
                  )}
                </Pressable>
              )}
            </ScrollView>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    height: 160,
    borderRadius: Radii.card,
  },
  previewLoader: {
    position: 'absolute',
    alignSelf: 'center',
    top: 70,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 8,
  },
  status: {
    flex: 1,
  },
  strip: {
    gap: 8,
    paddingVertical: 10,
  },
  thumb: {
    width: 96,
    height: 64,
    borderRadius: Radii.control,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbSelected: {
    borderWidth: 3,
  },
  colors: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 12,
  },
  colorsLabel: {
    marginRight: 4,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchSelected: {
    borderWidth: 3,
  },
});
