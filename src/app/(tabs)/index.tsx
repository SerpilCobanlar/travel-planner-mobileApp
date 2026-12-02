import React, { useState } from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, RefreshControl } from 'react-native';
import { showDialog } from '@/components/ui/Dialog';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import TripCard from '@/components/TripCard';
import { Screen } from '@/components/ui/Screen';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { TripListItem, useTrips } from '@/lib/queries/trips';
import { memberErrorKey, useReceivedInvitations, useRespondToInvitation } from '@/lib/queries/members';
import { PROFILE_BUTTON_SIZE, ProfileButton } from '@/components/ProfileButton';
import { InvitationCard } from '@/components/InvitationCard';
import type { ReceivedInvitation } from '@/lib/tripInvitations';

export default function HomeScreen() {
  const [activeTab, setActiveTab] = useState<'my_trips' | 'public_trips'>('my_trips');

  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();

  const tripsQuery = useTrips(activeTab === 'my_trips' ? 'mine' : 'public', user?.id);
  const trips = tripsQuery.data ?? [];
  const loading = tripsQuery.isPending;
  const error = tripsQuery.error ? tripsQuery.error.message : null;
  useRefreshOnFocus(tripsQuery.refetch);

  // Trip invitations waiting for my answer (#58), shown above My Trips.
  const isMyTrips = activeTab === 'my_trips';
  const invitationsQuery = useReceivedInvitations(!!user && isMyTrips);
  const invitations = isMyTrips ? (invitationsQuery.data ?? []) : [];
  const respond = useRespondToInvitation();
  useRefreshOnFocus(invitationsQuery.refetch);

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([tripsQuery.refetch(), isMyTrips ? invitationsQuery.refetch() : null]);
    setRefreshing(false);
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

  const renderInvitations = () =>
    invitations.length > 0 ? (
      <View style={styles.invitations}>
        <ThemedText type="smallBold" style={styles.invitationsTitle}>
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
    ) : null;

  // Shared trips (someone else's) show "@owner"; my own trips don't.
  const renderTrip = ({ item }: { item: TripListItem }) => (
    <TripCard
      trip={item}
      ownerUsername={item.owner_id !== user?.id ? item.ownerUsername : null}
      onPress={() => router.push(`/trips/${item.id}`)}
    />
  );

  const renderEmptyComponent = () => {
    if (loading) return null;
    const emptyText = activeTab === 'my_trips' ? t('common.emptyMyTrips') : t('common.emptyTrips');
    return (
      <View style={styles.emptyContainer}>
        <ThemedText style={styles.emptyText} themeColor="textSecondary">
          {emptyText}
        </ThemedText>
      </View>
    );
  };

  return (
    <Screen safeArea padded={false}>
      <View style={styles.container}>
        <View style={styles.header}>
          <ThemedText style={styles.headerTitle} type="title">
            Tripath
          </ThemedText>
          <View style={styles.headerActions}>
            {user && (
              <Button
                title={`+ ${t('trip.newTrip')}`}
                onPress={() => router.push('/trips/new')}
                style={styles.newTripButton}
              />
            )}
            <ProfileButton />
          </View>
        </View>

        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'my_trips' && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
            onPress={() => setActiveTab('my_trips')}
          >
            <ThemedText
              style={[styles.tabText, activeTab === 'my_trips' && { color: theme.primary, fontWeight: 'bold' }]}
            >
              {t('common.myTrips')}
            </ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'public_trips' && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
            onPress={() => setActiveTab('public_trips')}
          >
            <ThemedText
              style={[styles.tabText, activeTab === 'public_trips' && { color: theme.primary, fontWeight: 'bold' }]}
            >
              {t('common.publicTrips')}
            </ThemedText>
          </TouchableOpacity>
        </View>

        {error && (
          <View style={[styles.errorContainer, { backgroundColor: theme.error + '20' }]}>
            <ThemedText style={styles.errorText} themeColor="error">
              {t('auth.error')}: {error}
            </ThemedText>
          </View>
        )}

        {loading && trips.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={theme.primary} />
          </View>
        ) : (
          <FlatList
            data={trips}
            keyExtractor={(item) => item.id}
            renderItem={renderTrip}
            contentContainerStyle={
              trips.length === 0 ? styles.emptyListContent : styles.listContent
            }
            ListHeaderComponent={renderInvitations()}
            ListEmptyComponent={renderEmptyComponent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[theme.primary]} tintColor={theme.primary} />
            }
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 24,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // Pill as tall as the profile avatar beside it.
  newTripButton: {
    height: PROFILE_BUTTON_SIZE,
    paddingHorizontal: 16,
    borderRadius: PROFILE_BUTTON_SIZE / 2,
  },
  tabsContainer: {
    flexDirection: 'row',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#ccc',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 16,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: 20,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  invitations: {
    marginBottom: 8,
  },
  invitationsTitle: {
    marginBottom: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
    fontStyle: 'italic',
    lineHeight: 24,
  },
  errorContainer: {
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 14,
  },
});
