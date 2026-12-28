/**
 * What a screen shows when it has nothing to show (#89): an icon, a short
 * text and one next step. ErrorState and LoadingState build on it, so failed
 * and offline screens look the same everywhere.
 */
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';
import { useIsOnline } from '@/lib/network';
import { useTranslation } from '@/localization';

interface EmptyStateProps {
  icon: IconSymbolName;
  title: string;
  text?: string;
  /** The one next step; leave it out for people who can't do it. */
  action?: { title: string; onPress: () => void; loading?: boolean };
  secondaryAction?: { title: string; onPress: () => void };
  /** Smaller, without the icon, for sheets and sections inside a screen. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon, title, text, action, secondaryAction, compact, style }: EmptyStateProps) {
  const theme = useTheme();
  return (
    <View style={[styles.container, compact && styles.compact, style]}>
      {compact ? null : (
        <View style={[styles.icon, { backgroundColor: theme.primarySoft }]}>
          <IconSymbol name={icon} size={36} color={theme.primary} filled />
        </View>
      )}
      <ThemedText style={styles.title}>{title}</ThemedText>
      {text ? (
        <ThemedText themeColor="textSecondary" style={styles.text}>
          {text}
        </ThemedText>
      ) : null}
      {action ? (
        <Button title={action.title} onPress={action.onPress} loading={action.loading} style={styles.action} />
      ) : null}
      {secondaryAction ? (
        <Button
          title={secondaryAction.title}
          onPress={secondaryAction.onPress}
          variant="ghost"
          style={styles.secondaryAction}
        />
      ) : null}
    </View>
  );
}

interface ErrorStateProps {
  /** Loads again; the button spins until it settles. */
  onRetry: () => Promise<unknown>;
  title?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Loading failed. Offline there is nothing to retry: queries continue on their own (#83). */
export function ErrorState({ onRetry, title, compact, style }: ErrorStateProps) {
  const { t } = useTranslation();
  const online = useIsOnline();
  const [retrying, setRetrying] = useState(false);

  if (!online) return <OfflineState compact={compact} style={style} />;

  const retry = () => {
    setRetrying(true);
    void onRetry()
      .catch(() => undefined)
      .finally(() => setRetrying(false));
  };
  return (
    <EmptyState
      icon="cloud.offline"
      title={title ?? t('states.errorTitle')}
      text={t('states.errorText')}
      action={{ title: t('states.retry'), onPress: retry, loading: retrying }}
      compact={compact}
      style={style}
    />
  );
}

function OfflineState({ compact, style }: { compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon="cloud.offline"
      title={t('states.offlineTitle')}
      text={t('states.offlineText')}
      compact={compact}
      style={style}
    />
  );
}

/** A spinner; offline, a paused query would spin forever, so it says so instead. */
export function LoadingState({ compact, style }: { compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const online = useIsOnline();
  if (!online) return <OfflineState compact={compact} style={style} />;
  return <ActivityIndicator size="large" color={theme.primary} style={[styles.loading, style]} />;
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    alignSelf: 'stretch',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  compact: {
    paddingVertical: 12,
  },
  icon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '800',
    textAlign: 'center',
  },
  text: {
    textAlign: 'center',
    marginTop: 6,
  },
  action: {
    marginTop: 20,
    minWidth: 200,
    paddingHorizontal: 24,
  },
  secondaryAction: {
    marginTop: 4,
  },
  loading: {
    paddingVertical: 32,
  },
});
