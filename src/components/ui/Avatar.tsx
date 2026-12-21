import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/**
 * A round profile photo (#86), or the first letter of the name on the
 * app's orange when there is no photo (or it doesn't load).
 */
export function Avatar({
  url,
  name,
  size = 40,
  style,
}: {
  url: string | null | undefined;
  name: string | null | undefined;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initial = (name || '?').charAt(0).toLocaleUpperCase();
  const showPhoto = !!url && failedUrl !== url;

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.primary },
        style,
      ]}
    >
      {showPhoto ? (
        <Image
          source={{ uri: url }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          onError={() => setFailedUrl(url)}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <ThemedText
          style={{ color: theme.onPrimary, fontSize: size * 0.42, lineHeight: size * 0.56, fontWeight: '800' }}
        >
          {initial}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
