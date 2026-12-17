import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { showDialog } from '@/components/ui/Dialog';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import TripCard from '@/components/TripCard';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { TabHeader } from '@/components/TabHeader';
import { InvitationCard } from '@/components/InvitationCard';
import { HomeTodayCard } from '@/components/trip/HomeTodayCard';
import { tripTimingLabel } from '@/components/trip/TripTimingBadge';
import { elevation, Radii } from '@/constants/theme';
import { useTranslation, type TranslationKey } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { TripListItem, useProfileUsername, useTrips } from '@/lib/queries/trips';
import { memberErrorKey, useReceivedInvitations, useRespondToInvitation } from '@/lib/queries/members';
import { tripTiming } from '@/lib/date';
import type { ReceivedInvitation } from '@/lib/tripInvitations';
import { onlineManager } from '@tanstack/react-query';

type Section = { key: 'ongoing' | 'upcoming' | 'past'; title: TranslationKey; data: TripListItem[] };

function greetingKey(hour: number): TranslationKey {
  if (hour >= 5 && hour < 12) return 'home.greetingMorning';
  if (hour >= 18 || hour < 5) return 'home.greetingEvening';
  return 'home.greetingDay';
}

/**
 * Home (#70, layout D): a greeting panel with quick actions on top, then my
 * trips grouped as ongoing, upcoming and past. Public trips live in Discover.
 */
export default function HomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { activeTheme } = usePreferences();
  const router = useRouter();
  const { user } = useAuth();
  const { data: username } = useProfileUsername(user?.id);

  const tripsQuery = useTrips('mine', user?.id);
  const loading = tripsQuery.isPending;
  // With trips on screen (e.g. the copy kept offline, #83), a failed refresh shows no error.
  const error = tripsQuery.error && !tripsQuery.data ? tripsQuery.error.message : null;
  useRefreshOnFocus(tripsQuery.refetch);

  // Trip invitations waiting for my answer (#58), shown above the trips.
  const invitationsQuery = useReceivedInvitations(!!user);
  const invitations = invitationsQuery.data ?? [];
  const respond = useRespondToInvitation();
  useRefreshOnFocus(invitationsQuery.refetch);

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    // Android's spinner stops only after `refreshing` goes true and back to
    // false, so it is set even when there's nothing to do.
    setRefreshing(true);
    try {
      if (onlineManager.isOnline()) {
        await Promise.all([tripsQuery.refetch(), invitationsQuery.refetch()]);
      } else {
        // Offline (#83) a refetch would wait for the network; just end the pull.
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    } finally {
      setRefreshing(false);
    }
  };

  const sections = useMemo<Section[]>(() => {
    const ongoing: TripListItem[] = [];
    const upcoming: TripListItem[] = [];
    const past: TripListItem[] = [];
    for (const trip of tripsQuery.data ?? []) {
      const kind = tripTiming(trip.start_date, trip.end_date).kind;
      (kind === 'ongoing' ? ongoing : kind === 'upcoming' ? upcoming : past).push(trip);
    }
    // The list comes sorted by start date; past trips read best newest first.
    past.reverse();
    return (
      [
        { key: 'ongoing', title: 'home.ongoing', data: ongoing },
        { key: 'upcoming', title: 'home.upcoming', data: upcoming },
        { key: 'past', title: 'home.past', data: past },
      ] satisfies Section[]
    ).filter((section) => section.data.length > 0);
  }, [tripsQuery.data]);

  const current = sections.find((s) => s.key === 'ongoing')?.data[0] ?? null;
  const next = sections.find((s) => s.key === 'upcoming')?.data[0] ?? null;
  const focus = current ?? next;
  const focusTiming = focus ? tripTiming(focus.start_date, focus.end_date) : null;

  const greetingText = (() => {
    if (focusTiming?.kind === 'ongoing') return t('home.greetingTextOngoing').replace('{n}', String(focusTiming.dayNumber));
    if (focusTiming?.kind === 'upcoming') {
      return focusTiming.daysLeft === 1
        ? t('home.greetingTextTomorrow')
        : t('home.greetingTextUpcoming').replace('{n}', String(focusTiming.daysLeft));
    }
    return t('home.greetingTextNone');
  })();

  // During a trip, "Today" opens the Today screen (#77); otherwise the next trip.
  const openFocus = () => {
    if (!focus) return;
    router.push(focusTiming?.kind === 'ongoing' ? `/trips/${focus.id}/today` : `/trips/${focus.id}`);
  };

  const answer = (invitation: ReceivedInvitation, accept: boolean) =>
    respond.mutate(
      { invitationId: invitation.id, accept },
      { onError: (err) => showDialog(t('auth.error'), t(memberErrorKey(err))) }
    );

  const confirmDecline = (invitation: ReceivedInvitation) =>
    showDialog(
      t('members.declineConfirmTitle'),
      t('members.declineConfirmMessage').replace('{trip}', invitation.tripTitle),
      [
        { text: t('trip.cancel'), style: 'cancel' },
        { text: t('members.decline'), style: 'destructive', onPress: () => answer(invitation, false) },
      ]
    );

  const quickActions: {
    key: string;
    icon: IconSymbolName;
    color: string;
    title: string;
    caption?: string;
    onPress?: () => void;
  }[] = [
    {
      key: 'new',
      icon: 'plus',
      color: theme.primary,
      title: t('home.newTrip'),
      onPress: () => router.push('/trips/new'),
    },
    {
      key: 'focus',
      icon: focusTiming?.kind === 'ongoing' ? 'calendar.today' : 'calendar',
      color: theme.secondary,
      title: focusTiming?.kind === 'ongoing' ? t('home.today') : t('home.nextTrip'),
      caption: focusTiming ? tripTimingLabel(focusTiming, t) : t('home.noNextTrip'),
      onPress: focus ? openFocus : undefined,
    },
    {
      key: 'discover',
      icon: 'paperplane.fill',
      color: theme.accentLilac,
      title: t('home.discover'),
      onPress: () => router.push('/discover'),
    },
  ];

  const header = (
    <View>
      <View style={[styles.panel, { backgroundColor: theme.surface }, elevation(activeTheme)]}>
        <ThemedText type="subtitle" style={styles.greetingTitle} numberOfLines={1}>
          {t(greetingKey(new Date().getHours()))}
          {username ? `, ${username}` : ''}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.greetingText}>
          {greetingText}
        </ThemedText>

        <View style={styles.quickRow}>
          {quickActions.map((action) => (
            <Pressable
              key={action.key}
              onPress={action.onPress}
              disabled={!action.onPress}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.quick,
                { backgroundColor: theme.background, borderColor: theme.border },
                pressed && styles.pressed,
                !action.onPress && styles.disabled,
              ]}
            >
              <View style={[styles.quickIcon, { backgroundColor: action.color + '22' }]}>
                <IconSymbol name={action.icon} size={20} color={action.color} filled />
              </View>
              <ThemedText type="smallBold" numberOfLines={1}>
                {action.title}
              </ThemedText>
              {action.caption ? (
                <ThemedText style={styles.quickCaption} themeColor="textSecondary" numberOfLines={1}>
                  {action.caption}
                </ThemedText>
              ) : null}
            </Pressable>
          ))}
        </View>
      </View>

      {current && focusTiming?.kind === 'ongoing' && (
        <HomeTodayCard tripId={current.id} title={current.title} caption={tripTimingLabel(focusTiming, t)} />
      )}

      {invitations.length > 0 && (
        <View style={styles.invitations}>
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            {t('members.invitationsTitle')} ({invitations.length})
          </ThemedText>
          {invitations.map((invitation) => (
            <InvitationCard
              key={invitation.id}
              invitation={invitation}
              busy={respond.isPending && respond.variables?.invitationId === invitation.id}
              onAccept={() => answer(invitation, true)}
              onDecline={() => confirmDecline(invitation)}
            />
          ))}
        </View>
      )}

      {error && (
        <View style={[styles.errorContainer, { backgroundColor: theme.error + '20' }]}>
          <ThemedText style={styles.errorText} themeColor="error">
            {t('auth.error')}: {error}
          </ThemedText>
        </View>
      )}
    </View>
  );

  return (
    <Screen safeArea padded={false}>
      {/* Stays put while the list scrolls, so the profile is always one tap away. */}
      <TabHeader title="Tripath" />
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TripCard
            trip={item}
            ownerUsername={item.owner_id !== user?.id ? item.ownerUsername : null}
            onPress={() => router.push(`/trips/${item.id}`)}
          />
        )}
        renderSectionHeader={({ section }) => (
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
            {t(section.title).toLocaleUpperCase()}
          </ThemedText>
        )}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={styles.loader} size="large" color={theme.primary} />
          ) : error ? null : (
            <View style={styles.empty}>
              <ThemedText themeColor="textSecondary" style={styles.emptyText}>
                {t('home.empty')}
              </ThemedText>
            </View>
          )
        }
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[theme.primary]} tintColor={theme.primary} />
        }
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
  },
  panel: {
    borderRadius: Radii.card,
    padding: 16,
    marginBottom: 20,
  },
  greetingTitle: {
    fontSize: 24,
    lineHeight: 32,
  },
  greetingText: {
    marginTop: 2,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  quick: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: Radii.control,
    borderWidth: 1,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  quickCaption: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.55,
  },
  invitations: {
    marginBottom: 12,
  },
  sectionTitle: {
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  loader: {
    marginTop: 40,
  },
  empty: {
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },
  errorContainer: {
    padding: 12,
    borderRadius: Radii.control,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 14,
  },
});
