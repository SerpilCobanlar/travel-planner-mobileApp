import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { showDialog } from '@/components/ui/Dialog';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/use-theme';
import { formatDayRangeLabel } from '@/lib/date';
import { InviteLinkError, isInviteToken, savePendingInvite } from '@/lib/inviteLinks';
import { useInviteLinkPreview, useJoinTripByLink } from '@/lib/queries/inviteLinks';
import { useTranslation } from '@/localization';

/**
 * Opened by an invite link (#82): `tripath://join/<token>`, from the page
 * the shared https link shows. Works signed out too: then the link is kept
 * and this screen opens again after sign-in or sign-up.
 */
export default function JoinTripScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { t, language } = useTranslation();
  const { session } = useAuth();
  const valid = isInviteToken(token);
  const signedIn = !!session;

  const preview = useInviteLinkPreview(valid && signedIn ? token : undefined);
  const join = useJoinTripByLink();

  useEffect(() => {
    if (valid && !signedIn) void savePendingInvite(token);
  }, [valid, signedIn, token]);

  const leave = () => router.replace('/(tabs)' as Href);
  const openTrip = (tripId: string) => router.replace(`/trips/${tripId}` as Href);

  const accept = () =>
    join.mutate(token, {
      onSuccess: openTrip,
      onError: (err) =>
        showDialog(
          t('auth.error'),
          err instanceof InviteLinkError && err.code === 'EXPIRED'
            ? t('inviteLinks.expiredText')
            : err instanceof InviteLinkError && err.code === 'NOT_FOUND'
              ? t('inviteLinks.goneText')
              : t('inviteLinks.joinError')
        ),
    });

  const message = (icon: IconSymbolName, title: string, text: string, button: React.ReactNode) => (
    <View style={styles.center}>
      <View style={[styles.icon, { backgroundColor: theme.primarySoft }]}>
        <IconSymbol name={icon} size={32} color={theme.primary} />
      </View>
      <ThemedText type="subtitle" style={styles.centerText}>
        {title}
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.centerText}>
        {text}
      </ThemedText>
      <View style={styles.buttons}>{button}</View>
    </View>
  );

  let content: React.ReactNode;
  const data = preview.data;
  if (!valid) {
    content = message(
      'link',
      t('inviteLinks.goneTitle'),
      t('inviteLinks.invalidText'),
      <Button title={t('inviteLinks.toHome')} onPress={leave} />
    );
  } else if (!signedIn) {
    content = message(
      'link',
      t('inviteLinks.invitedTitle'),
      t('inviteLinks.signInFirst'),
      <>
        <Button title={t('auth.login')} onPress={() => router.replace('/(auth)/login' as Href)} />
        <Button
          title={t('auth.register')}
          variant="outline"
          onPress={() => router.replace('/(auth)/register' as Href)}
        />
      </>
    );
  } else if (preview.isPending) {
    content = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  } else if (preview.isError) {
    content = message(
      'link',
      t('auth.error'),
      t('inviteLinks.loadError'),
      <Button title={t('inviteLinks.retry')} onPress={() => void preview.refetch()} />
    );
  } else if (!data) {
    content = message(
      'link',
      t('inviteLinks.goneTitle'),
      t('inviteLinks.goneText'),
      <Button title={t('inviteLinks.toHome')} onPress={leave} />
    );
  } else if (data.alreadyMember) {
    content = message(
      'checkmark',
      data.tripTitle,
      t('inviteLinks.alreadyMember'),
      <Button title={t('inviteLinks.openTrip')} onPress={() => openTrip(data.tripId)} />
    );
  } else if (data.expired) {
    content = message(
      'link',
      t('inviteLinks.expiredTitle'),
      t('inviteLinks.expiredText'),
      <Button title={t('inviteLinks.toHome')} onPress={leave} />
    );
  } else {
    content = (
      <View style={styles.center}>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {t('inviteLinks.invitedBy').replace('{username}', data.ownerUsername)}
        </ThemedText>
        <Card style={styles.card}>
          <ThemedText type="subtitle">{data.tripTitle}</ThemedText>
          {data.destination ? (
            <View style={styles.line}>
              <IconSymbol name="mappin" size={16} color={theme.textSecondary} />
              <ThemedText themeColor="textSecondary">{data.destination}</ThemedText>
            </View>
          ) : null}
          <View style={styles.line}>
            <IconSymbol name="calendar" size={16} color={theme.textSecondary} />
            <ThemedText themeColor="textSecondary">
              {formatDayRangeLabel(data.startDate, data.endDate, language)}
            </ThemedText>
          </View>
          <View style={[styles.roleChip, { backgroundColor: theme.primarySoft }]}>
            <ThemedText type="smallBold" style={{ color: theme.primary }}>
              {data.role === 'editor' ? t('members.roleEditor') : t('members.roleViewer')}
            </ThemedText>
          </View>
        </Card>
        <View style={styles.buttons}>
          <Button title={t('inviteLinks.join')} onPress={accept} loading={join.isPending} disabled={join.isPending} />
          <Button title={t('inviteLinks.notNow')} variant="ghost" onPress={leave} disabled={join.isPending} />
        </View>
      </View>
    );
  }

  return (
    <Screen safeArea="bottom">
      <Stack.Screen options={{ title: t('inviteLinks.screenTitle') }} />
      {content}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    padding: 8,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  buttons: {
    alignSelf: 'stretch',
    gap: 10,
    marginTop: 8,
  },
  card: {
    alignSelf: 'stretch',
    padding: 16,
    gap: 8,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roleChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 4,
  },
});
