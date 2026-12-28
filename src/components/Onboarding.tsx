/**
 * The first-launch tour (#89): three swipeable pages, shown once per phone
 * before the sign-in screen. The drawings are made of the app's own icons and
 * colours, so they follow the theme and need no image files.
 */
import { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { Radii } from '@/constants/theme';
import { usePreferences, type LanguagePreference } from '@/context/PreferencesContext';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation, type TranslationKey } from '@/localization';

const PAGES = [
  { key: 'plan', title: 'onboarding.planTitle', text: 'onboarding.planText', Art: PlanArt },
  { key: 'map', title: 'onboarding.mapTitle', text: 'onboarding.mapText', Art: MapArt },
  { key: 'trip', title: 'onboarding.tripTitle', text: 'onboarding.tripText', Art: TripArt },
] as const satisfies readonly { key: string; title: TranslationKey; text: TranslationKey; Art: () => React.ReactNode }[];

const LANGUAGES: LanguagePreference[] = ['tr', 'en'];
const ART_SIZE = 280;

export function Onboarding({ onDone }: { onDone: () => void }) {
  const theme = useTheme();
  const { t, language } = useTranslation();
  const { setLanguage } = usePreferences();
  const { width, height } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const isLast = index === PAGES.length - 1;
  // Low screens get a smaller drawing, so the text always fits.
  const artScale = Math.min(1, (height * 0.38) / ART_SIZE);

  const goTo = (page: number) => scrollRef.current?.scrollTo({ x: page * width, animated: true });

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(event.nativeEvent.contentOffset.x / width);
    setIndex(Math.min(PAGES.length - 1, Math.max(0, page)));
  };

  // Back goes to the previous page first.
  useEffect(() => {
    if (index === 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      scrollRef.current?.scrollTo({ x: (index - 1) * width, animated: true });
      return true;
    });
    return () => sub.remove();
  }, [index, width]);

  return (
    <Screen padded={false}>
      <View style={styles.topRow}>
        <View style={[styles.languages, { backgroundColor: theme.backgroundElement }]}>
          {LANGUAGES.map((code) => {
            const selected = code === language;
            return (
              <Pressable
                key={code}
                onPress={() => void setLanguage(code)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={code === 'tr' ? 'Türkçe' : 'English'}
                accessibilityState={{ selected }}
                style={[styles.language, selected && { backgroundColor: theme.primary }]}
              >
                <ThemedText type="smallBold" style={{ color: selected ? theme.onPrimary : theme.textSecondary }}>
                  {code.toUpperCase()}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
        {/* Keeps its place on the last page, so nothing jumps. */}
        <Pressable
          onPress={onDone}
          disabled={isLast}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityElementsHidden={isLast}
          importantForAccessibility={isLast ? 'no-hide-descendants' : 'auto'}
          style={isLast && styles.hidden}
        >
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.skip}>
            {t('onboarding.skip')}
          </ThemedText>
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.pages}
      >
        {PAGES.map(({ key, title, text, Art }, i) => (
          <View
            key={key}
            style={[styles.page, { width }]}
            accessibilityElementsHidden={i !== index}
            importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}
          >
            <View
              style={{ width: ART_SIZE * artScale, height: ART_SIZE * artScale }}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={[styles.art, { backgroundColor: theme.primarySoft, transform: [{ scale: artScale }] }]}>
                <Art />
              </View>
            </View>
            <ThemedText type="subtitle" accessibilityRole="header" style={styles.title}>
              {t(title)}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.text}>
              {t(text)}
            </ThemedText>
          </View>
        ))}
      </ScrollView>

      <View style={styles.bottom}>
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={t('onboarding.page')
            .replace('{n}', String(index + 1))
            .replace('{total}', String(PAGES.length))}
        >
          {PAGES.map(({ key }, i) => (
            <View
              key={key}
              style={[
                styles.dot,
                { backgroundColor: i === index ? theme.primary : theme.backgroundSelected },
                i === index && styles.dotActive,
              ]}
            />
          ))}
        </View>
        <Button
          title={t(isLast ? 'onboarding.start' : 'onboarding.next')}
          onPress={() => (isLast ? onDone() : goTo(index + 1))}
        />
      </View>
    </Screen>
  );
}

function Bubble({ icon, color, style }: { icon: IconSymbolName; color: string; style: object }) {
  const theme = useTheme();
  return (
    <View style={[styles.bubble, { backgroundColor: color, borderColor: theme.primarySoft }, style]}>
      <IconSymbol name={icon} size={26} color="#fff" filled />
    </View>
  );
}

/** A line of text, drawn. */
function Bar({ width, strong }: { width: number; strong?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.bar, { width, backgroundColor: strong ? theme.textSecondary : theme.backgroundSelected }]} />
  );
}

/** One trip, three people around it. */
function PlanArt() {
  const theme = useTheme();
  return (
    <>
      <View style={[styles.artCard, styles.planCard, { backgroundColor: theme.surface }]}>
        <View style={[styles.planCover, { backgroundColor: theme.primary }]}>
          <IconSymbol name="map" size={38} color={theme.onPrimary} filled />
        </View>
        <Bar width={92} strong />
        <Bar width={64} />
      </View>
      <Bubble icon="person.fill" color={theme.secondary} style={{ left: 22, top: 58 }} />
      <Bubble icon="person.fill" color={theme.accentLilac} style={{ right: 18, top: 92 }} />
      <Bubble icon="person.fill" color="#E0932B" style={{ left: 40, bottom: 34 }} />
    </>
  );
}

/** Three numbered stops on a dotted route. */
function MapArt() {
  const theme = useTheme();
  const stops = [
    { x: 66, y: 190 },
    { x: 128, y: 104 },
    { x: 212, y: 150 },
  ];
  const dots = stops.slice(1).flatMap((to, i) => {
    const from = stops[i];
    return [0.32, 0.44, 0.56, 0.68].map((f) => ({ x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f }));
  });
  return (
    <>
      <View style={[styles.artCard, styles.mapCard, { backgroundColor: theme.surface }]} />
      {dots.map((dot) => (
        <View
          key={`${dot.x}-${dot.y}`}
          style={[styles.routeDot, { left: dot.x - 4, top: dot.y - 4, backgroundColor: theme.secondary }]}
        />
      ))}
      {stops.map((stop, i) => (
        <View
          key={stop.x}
          style={[styles.stop, { left: stop.x - 20, top: stop.y - 20, backgroundColor: theme.primary }]}
        >
          <ThemedText style={[styles.stopText, { color: theme.onPrimary }]}>{i + 1}</ThemedText>
        </View>
      ))}
    </>
  );
}

/** A ticket, a stay and a plan, kept on the phone. */
function TripArt() {
  const theme = useTheme();
  const rows: { icon: IconSymbolName; color: string; width: number }[] = [
    { icon: 'ticket', color: theme.primary, width: 84 },
    { icon: 'calendar', color: theme.secondary, width: 64 },
    { icon: 'mappin', color: theme.accentLilac, width: 76 },
  ];
  return (
    <>
      <View style={[styles.artCard, styles.phone, { backgroundColor: theme.surface, borderColor: theme.text }]}>
        {rows.map((row) => (
          <View key={row.icon} style={styles.phoneRow}>
            <IconSymbol name={row.icon} size={24} color={row.color} filled />
            <View style={styles.phoneRowText}>
              <Bar width={row.width} strong />
              <Bar width={row.width - 24} />
            </View>
          </View>
        ))}
      </View>
      <Bubble icon="checkmark" color={theme.success} style={{ right: 34, bottom: 40 }} />
    </>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  languages: {
    flexDirection: 'row',
    borderRadius: Radii.chip,
    padding: 3,
  },
  language: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.chip,
  },
  skip: {
    fontSize: 16,
  },
  hidden: {
    opacity: 0,
  },
  pages: {
    flex: 1,
  },
  page: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  art: {
    width: ART_SIZE,
    height: ART_SIZE,
    borderRadius: ART_SIZE / 2,
    transformOrigin: 'top left',
  },
  title: {
    textAlign: 'center',
    marginTop: 32,
  },
  text: {
    textAlign: 'center',
    marginTop: 10,
    fontSize: 17,
    lineHeight: 26,
    maxWidth: 420,
    // Room for three lines, so the drawing stays put from page to page.
    minHeight: 78,
  },
  bottom: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 24,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    width: 24,
  },
  artCard: {
    position: 'absolute',
    borderRadius: 20,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  planCard: {
    left: 70,
    top: 60,
    width: 140,
    height: 160,
    padding: 14,
    gap: 10,
  },
  planCover: {
    height: 84,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapCard: {
    left: 36,
    top: 56,
    width: 208,
    height: 168,
  },
  phone: {
    left: 66,
    top: 36,
    width: 148,
    height: 208,
    borderRadius: 26,
    borderWidth: 4,
    paddingHorizontal: 14,
    justifyContent: 'space-evenly',
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  phoneRowText: {
    gap: 6,
    flexShrink: 1,
  },
  bar: {
    height: 8,
    borderRadius: 4,
    maxWidth: '100%',
  },
  // Above the cards' elevation on Android.
  bubble: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    zIndex: 1,
  },
  routeDot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    elevation: 5,
    zIndex: 1,
  },
  stop: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    zIndex: 2,
  },
  stopText: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
  },
});
