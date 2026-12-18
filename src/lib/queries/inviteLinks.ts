/** Invite link queries and mutations (#82). Data access: src/lib/inviteLinks.ts. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createInviteLink,
  deleteInviteLink,
  getInviteLinkPreview,
  joinTripByLink,
  listInviteLinks,
  type LinkDays,
} from '@/lib/inviteLinks';
import { memberKeys } from '@/lib/queries/members';
import { tripKeys } from '@/lib/queries/trips';
import type { AssignableTripRole } from '@/lib/tripMembers';

export const inviteLinkKeys = {
  list: (tripId: string) => [...tripKeys.detail(tripId), 'inviteLinks'] as const,
  preview: (token: string) => ['inviteLink', token] as const,
};

/** Owner only; pass undefined for others. */
export function useInviteLinks(tripId: string | undefined) {
  return useQuery({
    queryKey: inviteLinkKeys.list(tripId ?? ''),
    queryFn: () => listInviteLinks(tripId!),
    enabled: !!tripId,
  });
}

export function useCreateInviteLink(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ role, days }: { role: AssignableTripRole; days: LinkDays }) => createInviteLink(tripId, role, days),
    onSettled: () => queryClient.invalidateQueries({ queryKey: inviteLinkKeys.list(tripId) }),
  });
}

export function useDeleteInviteLink(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteInviteLink,
    onSettled: () => queryClient.invalidateQueries({ queryKey: inviteLinkKeys.list(tripId) }),
  });
}

export function useInviteLinkPreview(token: string | undefined) {
  return useQuery({
    queryKey: inviteLinkKeys.preview(token ?? ''),
    queryFn: () => getInviteLinkPreview(token!),
    enabled: !!token,
    staleTime: 0,
  });
}

export function useJoinTripByLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: joinTripByLink,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tripKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: memberKeys.receivedInvitations() }),
      ]),
  });
}
