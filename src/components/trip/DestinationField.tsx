import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { SearchField } from '@/components/ui/SearchField';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { createSearchSessionToken, retrievePlace, suggestPlaces, type PlaceSuggestion } from '@/lib/mapboxSearch';
import { useTranslation } from '@/localization';
import type { Destination } from '@/lib/validation/trip';

export type { Destination };

// Cities, regions and countries: a trip goes to a place, not to a café.
const DESTINATION_TYPES = ['place', 'locality', 'district', 'region', 'country'];
const DEBOUNCE_MS = 300;

/**
 * "Where to?" field of the trip form (#70). Searches Mapbox as the user
 * types and resolves the chosen suggestion to coordinates.
 */
export function DestinationField({
  value,
  onChange,
}: {
  value: Destination | null;
  onChange: (destination: Destination | null) => void;
}) {
  const theme = useTheme();
  const { t, language } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const sessionToken = useRef(createSearchSessionToken());

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const found = await suggestPlaces(trimmed, {
          sessionToken: sessionToken.current,
          language,
          types: DESTINATION_TYPES,
          signal: controller.signal,
        });
        setResults(found);
        setSearched(true);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setError(t('tripMeta.destinationSearchError'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, language, t]);

  const pick = async (suggestion: PlaceSuggestion) => {
    setLoading(true);
    setError(null);
    try {
      const place = await retrievePlace(suggestion.id, { sessionToken: sessionToken.current, language });
      // A retrieve ends the billing session; the next search starts a new one.
      sessionToken.current = createSearchSessionToken();
      if (!place) throw new Error('NoPlace');
      onChange({
        name: suggestion.name,
        countryCode: place.countryCode ?? null,
        latitude: place.latitude,
        longitude: place.longitude,
      });
      setQuery('');
      setResults([]);
    } catch {
      setError(t('tripMeta.destinationSearchError'));
    } finally {
      setLoading(false);
    }
  };

  // Short queries show nothing; old results stay in state but are hidden.
  const active = query.trim().length >= 2;

  if (value) {
    return (
      <View style={[styles.selected, { backgroundColor: theme.primarySoft }]}>
        <IconSymbol name="mappin" size={20} color={theme.primary} filled />
        <ThemedText type="smallBold" style={styles.selectedName} numberOfLines={1}>
          {value.name}
        </ThemedText>
        <Pressable onPress={() => onChange(null)} hitSlop={8} accessibilityRole="button">
          <ThemedText type="smallBold" themeColor="primary">
            {t('tripMeta.changeDestination')}
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('tripMeta.destinationPlaceholder')}
        clearLabel={t('common.clear')}
      />
      {active && (loading || error || results.length > 0 || searched) && (
        <View style={[styles.results, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {loading && <ActivityIndicator style={styles.loader} color={theme.primary} />}
          {!loading && error && (
            <ThemedText type="small" themeColor="error" style={styles.message}>
              {error}
            </ThemedText>
          )}
          {!loading && !error && searched && results.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
              {t('tripMeta.noDestinationResults')}
            </ThemedText>
          )}
          {!loading &&
            results.map((result, index) => (
              <Pressable
                key={result.id}
                onPress={() => pick(result)}
                style={({ pressed }) => [
                  styles.result,
                  index > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth },
                  pressed && { backgroundColor: theme.backgroundElement },
                ]}
              >
                <IconSymbol name="mappin" size={18} color={theme.textSecondary} />
                <View style={styles.resultText}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {result.name}
                  </ThemedText>
                  {result.address ? (
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                      {result.address}
                    </ThemedText>
                  ) : null}
                </View>
              </Pressable>
            ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  selected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: Radii.control,
  },
  selectedName: {
    flex: 1,
  },
  results: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: Radii.control,
    overflow: 'hidden',
  },
  loader: {
    padding: 12,
  },
  message: {
    padding: 12,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resultText: {
    flex: 1,
  },
});
