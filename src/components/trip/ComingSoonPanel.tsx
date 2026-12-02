import { ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';

/**
 * Placeholder for a trip tab whose feature is planned but not built yet (#68),
 * so the tab already shows what it will hold.
 */
export function ComingSoonPanel({ icon, title, text }: { icon: IconSymbolName; title: string; text: string }) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={[styles.iconCircle, { backgroundColor: theme.primary + '1A' }]}>
        <IconSymbol name={icon} size={36} color={theme.primary} />
      </View>
      <View style={[styles.badge, { backgroundColor: theme.primary }]}>
        <ThemedText type="smallBold" style={styles.badgeText}>
          {t('blog.comingSoon')}
        </ThemedText>
      </View>
      <ThemedText type="subtitle" style={styles.title}>
        {title}
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.text}>
        {text}
      </ThemedText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 12,
  },
  badgeText: {
    color: '#fff',
  },
  title: {
    fontSize: 20,
    textAlign: 'center',
    marginBottom: 8,
  },
  text: {
    textAlign: 'center',
    lineHeight: 22,
  },
});
