/**
 * Trip membership queries and mutations (#16, used by #17's member list).
 * Data access lives in src/lib/tripMembers.ts; this file adds caching.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AssignableTripRole,
  leaveTrip,
  listTripMembers,
  removeTripMember,
  TripMemberError,
  TripMemberErrorCode,
  updateTripMemberRole,
} from '@/lib/tripMembers';
import {
  acceptInvitation,
  deleteInvitation,
  findInvitee,
  listReceivedInvitations,
  listSentInvitations,
  sendInvitation,
  updateInvitationRole,
} from '@/lib/tripInvitations';
import { tripKeys } from '@/lib/queries/trips';
import type { TranslationKey } from '@/localization';

export const memberKeys = {
  list: (tripId: string) => [...tripKeys.detail(tripId), 'members'] as const,
  sentInvitations: (tripId: string) => [...tripKeys.detail(tripId), 'invitations'] as const,
  /** The signed-in user's received invitations (cleared with the cache on sign-out). */
  receivedInvitations: () => ['invitations', 'received'] as const,
};

const ERROR_KEYS: Record<TripMemberErrorCode, TranslationKey> = {
  USER_NOT_FOUND: 'members.errors.userNotFound',
  ALREADY_MEMBER: 'members.errors.alreadyMember',
  ALREADY_INVITED: 'members.errors.alreadyInvited',
  INVITATION_GONE: 'members.errors.invitationGone',
  CANNOT_ADD_SELF: 'members.errors.cannotAddSelf',
  NO_PERMISSION: 'common.noPermission',
  OWNER_CANNOT_LEAVE: 'members.errors.ownerCannotLeave',
  UNKNOWN: 'auth.error',
};

/** Translation key for any error thrown by a membership mutation. */
export function memberErrorKey(error: unknown): TranslationKey {
  return error instanceof TripMemberError ? ERROR_KEYS[error.code] : 'auth.error';
}

export function useTripMembers(tripId: string | undefined) {
  return useQuery({
    queryKey: memberKeys.list(tripId ?? ''),
    queryFn: () => listTripMembers(tripId!),
    enabled: !!tripId,
  });
}

// ---------- Invitations (#58) ----------

/** Owner: look up a username before inviting (shows whom you're about to invite). */
export function useFindInvitee(tripId: string) {
  return useMutation({ mutationFn: (username: string) => findInvitee(tripId, username) });
}

/** Owner: invite a user found with useFindInvitee. */
export function useSendInvitation(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ inviteeId, role }: { inviteeId: string; role: AssignableTripRole }) =>
      sendInvitation(tripId, inviteeId, role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: memberKeys.sentInvitations(tripId) }),
  });
}

/** Owner: pending invitations of a trip (pass undefined for non-owners). */
export function useSentInvitations(tripId: string | undefined) {
  return useQuery({
    queryKey: memberKeys.sentInvitations(tripId ?? ''),
    queryFn: () => listSentInvitations(tripId!),
    enabled: !!tripId,
  });
}

/** Owner: change the role a pending invitation will grant. */
export function useUpdateInvitationRole(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ invitationId, role }: { invitationId: string; role: AssignableTripRole }) =>
      updateInvitationRole(invitationId, role),
    onSettled: () => queryClient.invalidateQueries({ queryKey: memberKeys.sentInvitations(tripId) }),
  });
}

/** Owner: withdraw a pending invitation. */
export function useWithdrawInvitation(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => deleteInvitation(invitationId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: memberKeys.sentInvitations(tripId) }),
  });
}

/** Invitee: my pending invitations. */
export function useReceivedInvitations(enabled: boolean) {
  return useQuery({
    queryKey: memberKeys.receivedInvitations(),
    queryFn: listReceivedInvitations,
    enabled,
  });
}

/** Invitee: accept (join the trip) or decline. */
export function useRespondToInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ invitationId, accept }: { invitationId: string; accept: boolean }) => {
      if (accept) await acceptInvitation(invitationId);
      else await deleteInvitation(invitationId);
    },
    onSettled: (_data, _error, { accept }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: memberKeys.receivedInvitations() }),
        accept ? queryClient.invalidateQueries({ queryKey: tripKeys.lists() }) : undefined,
      ]),
  });
}

/** Owner only. */
export function useUpdateTripMemberRole(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: AssignableTripRole }) =>
      updateTripMemberRole(tripId, userId, role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: memberKeys.list(tripId) }),
  });
}

/** Owner only: remove another member. */
export function useRemoveTripMember(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => removeTripMember(tripId, userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: memberKeys.list(tripId) }),
  });
}

/** Non-owner members: leave the trip. A private trip then disappears for them. */
export function useLeaveTrip(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => leaveTrip(tripId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: tripKeys.detail(tripId) });
      return queryClient.invalidateQueries({ queryKey: tripKeys.lists() });
    },
  });
}
