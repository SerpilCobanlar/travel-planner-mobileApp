import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ProfileButton } from '@/components/ProfileButton';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { useTranslation, TranslationKey } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { BorderRadius } from '@/constants/theme';

// Placeholder until the real Blog (travel journals, #32) arrives in Aşama 4 (#19).
type Feature = {
  icon: IconSymbolName;
  title: TranslationKey;
  text: TranslationKey;
};

const FEATURES: Feature[] = [
  {
    icon: 'book',
    title: 'blog.featureJournalTitle',
    text: 'blog.featureJournalText',
  },
  {
    icon: 'mail.open',
    title: 'blog.featurePostcardsTitle',
    text: 'blog.featurePostcardsText',
  },
  {
    icon: 'share',
    title: 'blog.featureShareTitle',
    text: 'blog.featureShareText',
  },
];

export default function BlogScreen() {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <Screen scrollable safeArea>
      <View style={styles.header}>
        <ThemedText type="title" style={styles.headerTitle}>
          {t('tabs.blog')}
        </ThemedText>
        <ProfileButton />
      </View>

      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: theme.primarySoft }]}>
          <IconSymbol name="book" size={40} color={theme.primary} filled />
        </View>

        <View style={[styles.badge, { backgroundColor: theme.primary }]}>
          <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
            {t('blog.comingSoon')}
          </ThemedText>
        </View>

        <ThemedText type="subtitle" style={styles.title}>
          {t('blog.title')}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.description}>
          {t('blog.description')}
        </ThemedText>
      </View>

      <View style={styles.features}>
        {FEATURES.map((feature) => (
          <View
            key={feature.title}
            style={[styles.featureRow, { backgroundColor: theme.surface }]}
          >
            <IconSymbol name={feature.icon} size={24} color={theme.primary} />
            <View style={styles.featureTextBlock}>
              <ThemedText type="smallBold">{t(feature.title)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.featureText}>
                {t(feature.text)}
              </ThemedText>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  headerTitle: {
    fontSize: 24,
  },
  hero: {
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 32,
  },
  heroIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    marginBottom: 12,
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 8,
  },
  features: {
    gap: 12,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 16,
    borderRadius: BorderRadius.lg,
  },
  featureTextBlock: {
    flex: 1,
  },
  featureText: {
    marginTop: 2,
    lineHeight: 20,
  },
});
