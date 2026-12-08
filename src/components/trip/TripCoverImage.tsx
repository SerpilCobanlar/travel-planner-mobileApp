import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Linking, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useTranslation } from '@/localization';
import { useSignedUrl } from '@/lib/queries/attachments';
import { patternCover, UNSPLASH_URL, type CoverValue } from '@/lib/tripCover';

/**
 * A trip's cover (#70): the Unsplash photo, the user's own photo (#75), or a pattern in one of the
 * category colours when there is none. Children are drawn on top, over a
 * dark gradient at the bottom so white text stays readable.
 *
 * `credit` shows "Photo by X on Unsplash" with links, which Unsplash
 * requires wherever its photo is shown large (trip header, picker).
 */
export function TripCoverImage({
  cover,
  seed,
  size = 'large',
  credit = false,
  style,
  children,
}: {
  cover: CoverValue | null;
  /** Picks the pattern colour and icon; use the trip id so it never changes. */
  seed: string;
  size?: 'large' | 'small';
  credit?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const pattern = patternCover(seed, cover);
  const photo = cover?.source === 'unsplash' ? cover : null;
  // Own photos sit in a private bucket and are read through a signed URL.
  const signed = useSignedUrl(cover?.source === 'upload' ? cover.path : null);
  const imageUri = photo
    ? size === 'large'
      ? photo.url
      : photo.thumb
    : cover?.source === 'upload'
      ? signed.data
      : cover?.source === 'local'
        ? cover.file.uri
        : undefined;
  const iconSize = size === 'large' ? 120 : 64;

  return (
    <View style={[styles.container, { backgroundColor: photo?.color ?? pattern.color }, style]}>
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          accessibilityIgnoresInvertColors
        />
      ) : cover?.source === 'upload' ? null : (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Ionicons name={pattern.icon} size={iconSize} color="rgba(255,255,255,0.22)" style={styles.patternMain} />
          <Ionicons
            name={pattern.icon}
            size={iconSize / 2}
            color="rgba(255,255,255,0.14)"
            style={styles.patternSmall}
          />
        </View>
      )}

      {/* Bottom shade for text on top; a few stacked layers stand in for a gradient. */}
      {children ? (
        <View style={styles.shade} pointerEvents="none">
          <View style={[styles.shadeLayer, { opacity: 0.12 }]} />
          <View style={[styles.shadeLayer, { opacity: 0.22 }]} />
          <View style={[styles.shadeLayer, { opacity: 0.32 }]} />
        </View>
      ) : null}

      {children}

      {credit && photo ? (
        <ThemedText style={styles.credit} numberOfLines={1}>
          {t('tripMeta.photoBy')}
          <ThemedText style={styles.creditLink} onPress={() => Linking.openURL(photo.photographerUrl)}>
            {photo.photographer}
          </ThemedText>
          {t('tripMeta.photoOn')}
          <ThemedText style={styles.creditLink} onPress={() => Linking.openURL(UNSPLASH_URL)}>
            Unsplash
          </ThemedText>
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  patternMain: {
    position: 'absolute',
    right: -18,
    top: -14,
    transform: [{ rotate: '-12deg' }],
  },
  patternSmall: {
    position: 'absolute',
    left: 18,
    bottom: 12,
    transform: [{ rotate: '10deg' }],
  },
  shade: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
  },
  shadeLayer: {
    height: '22%',
    backgroundColor: '#000',
    marginTop: -1,
  },
  credit: {
    position: 'absolute',
    top: 8,
    right: 10,
    fontSize: 11,
    lineHeight: 14,
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  creditLink: {
    fontSize: 11,
    lineHeight: 14,
    color: '#FFFFFF',
    textDecorationLine: 'underline',
  },
});
