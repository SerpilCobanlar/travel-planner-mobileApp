import React from 'react';
import { ActivityIndicator, FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { showDialog } from '@/components/ui/Dialog';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { ErrorState, LoadingState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { ThemedText } from '@/components/themed-text';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/context/AuthContext';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { useMyTripRole, useTrip } from '@/lib/queries/trips';
import { InviteLinksSection } from '@/components/trip/InviteLinksSection';
import {
  memberErrorKey,
  useLeaveTrip,
  useRemoveTripMember,
  useSentInvitations,
  useTripMembers,
  useUpdateInvitationRole,
  useUpdateTripMemberRole,
  useWithdrawInvitation,
} from '@/lib/queries/members';
import type { TripMember, TripRole } from '@/lib/tripMembers';
import type { SentInvitation } from '@/lib/tripInvitations';

/**
 * Trip members and their roles (#17), shown on the members screen (#68).
 * Owner can change roles and remove members, and sees pending invitations
 * (change role, withdraw, #58); editors and viewers can leave the trip.
 */
export function TripMembersPanel({ tripId: id }: { tripId: string }) {
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useTheme();
  const { user } = useAuth();

  const membersQuery = useTripMembers(id);
  const roleQuery = useMyTripRole(id, user?.id);
  const updateRole = useUpdateTripMemberRole(id);
  const removeMember = useRemoveTripMember(id);
  const leaveTrip = useLeaveTrip(id);
  const trip = useTrip(id).data;
  const isOwner = roleQuery.data === 'owner';
  // The owner can't leave (protect_trip_owner trigger).
  const canLeave = roleQuery.data === 'editor' || roleQuery.data === 'viewer';
  const invitationsQuery = useSentInvitations(isOwner ? id : undefined);
  const updateInvitationRole = useUpdateInvitationRole(id);
  const withdrawInvitation = useWithdrawInvitation(id);
  useRefreshOnFocus(membersQuery.refetch);
  useRefreshOnFocus(invitationsQuery.refetch);

  const members = membersQuery.data ?? [];
  const invitations = invitationsQuery.data ?? [];

  const roleLabel = (role: TripRole) =>
    role === 'owner' ? t('members.roleOwner') : role === 'editor' ? t('members.roleEditor') : t('members.roleViewer');

  const showError = (err: unknown) => showDialog(t('auth.error'), t(memberErrorKey(err)));

  // Owner taps the role chip: editor <-> viewer (immediate, easy to switch back).
  const toggleRole = (member: TripMember) => {
    const nextRole = member.role === 'editor' ? 'viewer' : 'editor';
    updateRole.mutate({ userId: member.userId, role: nextRole }, { onError: showError });
  };

  const confirmRemove = (member: TripMember) => {
    showDialog(
      t('members.removeConfirmTitle'),
      t('members.removeConfirmMessage').replace('{username}', member.username),
      [
        { text: t('trip.cancel'), style: 'cancel' },
        {
          text: t('members.remove'),
          style: 'destructive',
          onPress: () => removeMember.mutate(member.userId, { onError: showError }),
        },
      ]
    );
  };

  const toggleInvitationRole = (invitation: SentInvitation) => {
    const role = invitation.role === 'editor' ? 'viewer' : 'editor';
    updateInvitationRole.mutate({ invitationId: invitation.id, role }, { onError: showError });
  };

  const confirmWithdraw = (invitation: SentInvitation) => {
    showDialog(
      t('members.withdrawConfirmTitle'),
      t('members.withdrawConfirmMessage').replace('{username}', invitation.username),
      [
        { text: t('trip.cancel'), style: 'cancel' },
        {
          text: t('members.withdraw'),
          style: 'destructive',
          onPress: () => withdrawInvitation.mutate(invitation.id, { onError: showError }),
        },
      ]
    );
  };

  const confirmLeave = () => {
    showDialog(t('members.leaveConfirmTitle'), t('members.leaveConfirmMessage'), [
      { text: t('trip.cancel'), style: 'cancel' },
      {
        text: t('members.leave'),
        style: 'destructive',
        onPress: () =>
          leaveTrip.mutate(undefined, {
            onSuccess: () => {
              router.dismissAll();
              router.replace('/(tabs)');
            },
            onError: (err) => {
              console.error('LEAVE_TRIP_ERROR', err);
              showError(err);
            },
          }),
      },
    ]);
  };

  const renderInvitation = (invitation: SentInvitation) => {
    const busy =
      (updateInvitationRole.isPending && updateInvitationRole.variables?.invitationId === invitation.id) ||
      (withdrawInvitation.isPending && withdrawInvitation.variables === invitation.id);

    return (
      <Card key={invitation.id} style={styles.row}>
        <View style={styles.rowMain}>
          <ThemedText type="smallBold" numberOfLines={1}>
            @{invitation.username}
          </ThemedText>
          <TouchableOpacity
            disabled={busy}
            onPress={() => toggleInvitationRole(invitation)}
            accessibilityHint={t('members.changeRoleHint')}
            style={[styles.roleChip, { backgroundColor: theme.backgroundSelected }]}
          >
            <ThemedText type="small">{`${roleLabel(invitation.role)}  ⇄`}</ThemedText>
          </TouchableOpacity>
        </View>

        {busy ? (
          <ActivityIndicator size="small" color={theme.primary} />
        ) : (
          <TouchableOpacity onPress={() => confirmWithdraw(invitation)} hitSlop={8}>
            <ThemedText type="smallBold" themeColor="error">
              {t('members.withdraw')}
            </ThemedText>
          </TouchableOpacity>
        )}
      </Card>
    );
  };

  const renderMember = ({ item }: { item: TripMember }) => {
    const isMe = item.userId === user?.id;
    const canManage = isOwner && item.role !== 'owner';
    const busy =
      (updateRole.isPending && updateRole.variables?.userId === item.userId) ||
      (removeMember.isPending && removeMember.variables === item.userId);

    return (
      <Card style={styles.row}>
        <Avatar url={item.avatarUrl} name={item.username} size={40} />
        <View style={styles.rowMain}>
          <ThemedText type="smallBold" numberOfLines={1}>
            @{item.username}
            {isMe ? <ThemedText themeColor="textSecondary" type="small">{` (${t('members.you')})`}</ThemedText> : null}
          </ThemedText>

          <TouchableOpacity
            disabled={!canManage || busy}
            onPress={() => toggleRole(item)}
            accessibilityHint={canManage ? t('members.changeRoleHint') : undefined}
            style={[
              styles.roleChip,
              { backgroundColor: item.role === 'owner' ? theme.primary + '20' : theme.backgroundSelected },
            ]}
          >
            <ThemedText type="small" style={{ color: item.role === 'owner' ? theme.primary : theme.text }}>
              {roleLabel(item.role)}
              {canManage ? '  ⇄' : ''}
            </ThemedText>
          </TouchableOpacity>
        </View>

        {busy ? (
          <ActivityIndicator size="small" color={theme.primary} />
        ) : canManage ? (
          <TouchableOpacity onPress={() => confirmRemove(item)} hitSlop={8}>
            <ThemedText type="smallBold" themeColor="error">
              {t('members.remove')}
            </ThemedText>
          </TouchableOpacity>
        ) : null}
      </Card>
    );
  };

  if (membersQuery.isPending) {
    return (
      <View style={styles.center}>
        <LoadingState />
      </View>
    );
  }

  if (membersQuery.isError) {
    return (
      <View style={styles.center}>
        <ErrorState title={t('members.fetchError')} onRetry={membersQuery.refetch} />
      </View>
    );
  }

  return (
    <FlatList
      data={members}
      keyExtractor={(m) => m.userId}
      renderItem={renderMember}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        isOwner ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
            {t('members.changeRoleHint')}
          </ThemedText>
        ) : null
      }
      ListFooterComponent={
        <>
          {isOwner && invitations.length > 0 && (
            <View style={styles.pendingSection}>
              <ThemedText type="smallBold">{t('members.pendingTitle')}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                {t('members.pendingHint')}
              </ThemedText>
              {invitations.map(renderInvitation)}
            </View>
          )}
          {isOwner && (
            <Button
              title={t('members.inviteButton')}
              onPress={() => router.push(`/trips/${id}/members/invite`)}
              icon="person.fill"
              style={styles.footerButton}
            />
          )}
          {isOwner && trip ? <InviteLinksSection tripId={id} tripTitle={trip.title} members={members} /> : null}
          {canLeave && (
            <Button
              title={leaveTrip.isPending ? t('common.loading') : t('members.leave')}
              onPress={confirmLeave}
              disabled={leaveTrip.isPending}
              variant="outline"
              icon="rectangle.portrait.and.arrow.right"
              style={[styles.footerButton, { borderColor: theme.error }]}
              textStyle={{ color: theme.error }}
            />
          )}
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  list: {
    padding: 16,
    paddingBottom: 40,
  },
  hint: {
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
    padding: 12,
  },
  rowMain: {
    flex: 1,
    gap: 6,
  },
  roleChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  footerButton: {
    marginTop: 8,
  },
  pendingSection: {
    marginTop: 16,
    gap: 2,
  },
});
