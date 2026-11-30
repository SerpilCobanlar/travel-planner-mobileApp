/**
 * Trip invitations (#58).
 *
 * The owner invites a friend by username; the friend becomes a member only
 * after accepting. Until then they can't see the trip (only its title, dates
 * and who invited them, via list_my_trip_invitations).
 * See supabase/migrations/*_trip_invitations.sql.
 */
import { supabase } from '@/lib/supabaseClient';
import {
  AssignableTripRole,
  findProfileByUsername,
  ProfileSummary,
  requireUserId,
  toMemberError,
  TripMemberError,
} from '@/lib/tripMembers';

/** A pending invitation as the trip owner sees it. */
export interface SentInvitation {
  id: string;
  inviteeId: string;
  username: string;
  role: AssignableTripRole;
  createdAt: string;
}

/** A pending invitation as the invitee sees it. */
export interface ReceivedInvitation {
  id: string;
  tripId: string;
  role: AssignableTripRole;
  createdAt: string;
  tripTitle: string;
  startDate: string;
  endDate: string;
  invitedByUsername: string;
}

function toAssignableRole(role: string): AssignableTripRole {
  return role === 'editor' ? 'editor' : 'viewer';
}

/**
 * Owner: find who a username belongs to before inviting, so the owner sees
 * exactly whom they are about to invite.
 */
export async function findInvitee(tripId: string, username: string): Promise<ProfileSummary> {
  const [userId, profile] = await Promise.all([requireUserId(), findProfileByUsername(username)]);
  if (!profile) throw new TripMemberError('USER_NOT_FOUND');
  if (profile.id === userId) throw new TripMemberError('CANNOT_ADD_SELF');

  const [{ data: member, error: memberError }, { data: invite, error: inviteError }] = await Promise.all([
    supabase.from('trip_members').select('user_id').eq('trip_id', tripId).eq('user_id', profile.id).maybeSingle(),
    supabase.from('trip_invitations').select('id').eq('trip_id', tripId).eq('invitee_id', profile.id).maybeSingle(),
  ]);
  if (memberError) throw toMemberError(memberError);
  if (inviteError) throw toMemberError(inviteError);
  if (member) throw new TripMemberError('ALREADY_MEMBER');
  if (invite) throw new TripMemberError('ALREADY_INVITED');
  return profile;
}

/** Owner: invite a user found with `findInvitee`. */
export async function sendInvitation(tripId: string, inviteeId: string, role: AssignableTripRole): Promise<void> {
  const userId = await requireUserId();
  const { error } = await supabase
    .from('trip_invitations')
    .insert({ trip_id: tripId, invitee_id: inviteeId, invited_by: userId, role });
  if (!error) return;
  if (error.code === '23505') throw new TripMemberError('ALREADY_INVITED', error.message);
  throw toMemberError(error);
}

/** Owner: pending invitations of a trip, newest first. */
export async function listSentInvitations(tripId: string): Promise<SentInvitation[]> {
  const { data, error } = await supabase
    .from('trip_invitations')
    .select('id, invitee_id, role, created_at, invitee:profiles!trip_invitations_invitee_id_fkey(username)')
    .eq('trip_id', tripId)
    .order('created_at', { ascending: false });
  if (error) throw toMemberError(error);
  return (data ?? []).map((row) => ({
    id: row.id,
    inviteeId: row.invitee_id,
    username: row.invitee?.username ?? '',
    role: toAssignableRole(row.role),
    createdAt: row.created_at,
  }));
}

/** Owner: change the role an invitation will grant. */
export async function updateInvitationRole(invitationId: string, role: AssignableTripRole): Promise<void> {
  const { data, error } = await supabase
    .from('trip_invitations')
    .update({ role })
    .eq('id', invitationId)
    .select('id');
  if (error) throw toMemberError(error);
  if (!data || data.length === 0) throw new TripMemberError('INVITATION_GONE');
}

/** Owner withdraws, or invitee declines. */
export async function deleteInvitation(invitationId: string): Promise<void> {
  const { data, error } = await supabase.from('trip_invitations').delete().eq('id', invitationId).select('id');
  if (error) throw toMemberError(error);
  if (!data || data.length === 0) throw new TripMemberError('INVITATION_GONE');
}

/** Invitee: my pending invitations, newest first. */
export async function listReceivedInvitations(): Promise<ReceivedInvitation[]> {
  const { data, error } = await supabase.rpc('list_my_trip_invitations');
  if (error) throw toMemberError(error);
  return (data ?? []).map((row) => ({
    id: row.id,
    tripId: row.trip_id,
    role: toAssignableRole(row.role),
    createdAt: row.created_at,
    tripTitle: row.trip_title,
    startDate: row.start_date,
    endDate: row.end_date,
    invitedByUsername: row.invited_by_username,
  }));
}

/** Invitee: accept and join the trip. Returns the trip id. */
export async function acceptInvitation(invitationId: string): Promise<string> {
  const { data, error } = await supabase.rpc('accept_trip_invitation', { invitation_id: invitationId });
  if (error) {
    if (error.code === 'P0002') throw new TripMemberError('INVITATION_GONE', error.message);
    throw toMemberError(error);
  }
  return data;
}
