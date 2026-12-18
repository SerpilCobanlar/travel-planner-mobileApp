/**
 * Invite links (#82). See supabase/migrations/*_trip_invite_links.sql.
 *
 * - The owner makes a link with a role and an expiry and sends it. The link is
 *   an https page (site/join.html) so chat apps show it as a link; the page
 *   opens the app at `tripath://join/<token>`.
 * - Someone not signed in yet: the token is kept on the phone and the join
 *   screen opens again after sign-in or sign-up.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { joinPageUrl } from '@/constants/site';
import { supabase } from '@/lib/supabaseClient';
import { requireUserId, type AssignableTripRole } from '@/lib/tripMembers';

export type InviteLink = {
  id: string;
  token: string;
  role: AssignableTripRole;
  createdAt: string;
  expiresAt: string;
  url: string;
};

export type InviteLinkPreview = {
  tripId: string;
  tripTitle: string;
  startDate: string;
  endDate: string;
  destination: string | null;
  ownerUsername: string;
  role: AssignableTripRole;
  expired: boolean;
  alreadyMember: boolean;
};

export type InviteLinkErrorCode = 'NOT_FOUND' | 'EXPIRED' | 'UNKNOWN';

export class InviteLinkError extends Error {
  readonly code: InviteLinkErrorCode;
  constructor(code: InviteLinkErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'InviteLinkError';
    this.code = code;
  }
}

/** How long a new link works. */
export const LINK_DAYS = [1, 7, 30] as const;
export type LinkDays = (typeof LINK_DAYS)[number];

/** Tokens are 64 hex characters (two uuids without dashes). */
const TOKEN_REGEX = /^[a-f0-9]{64}$/;

export function isInviteToken(token: string | undefined | null): token is string {
  return !!token && TOKEN_REGEX.test(token);
}

const toRole = (role: string): AssignableTripRole => (role === 'editor' ? 'editor' : 'viewer');

export async function listInviteLinks(tripId: string): Promise<InviteLink[]> {
  const { data, error } = await supabase
    .from('trip_invite_links')
    .select('id, token, role, created_at, expires_at')
    .eq('trip_id', tripId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    token: row.token,
    role: toRole(row.role),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    url: joinPageUrl(row.token),
  }));
}

export async function createInviteLink(tripId: string, role: AssignableTripRole, days: LinkDays): Promise<InviteLink> {
  const userId = await requireUserId();
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60_000).toISOString();
  const { data, error } = await supabase
    .from('trip_invite_links')
    .insert({ trip_id: tripId, role, created_by: userId, expires_at: expiresAt })
    .select('id, token, role, created_at, expires_at')
    .single();
  if (error) throw error;
  return {
    id: data.id,
    token: data.token,
    role: toRole(data.role),
    createdAt: data.created_at,
    expiresAt: data.expires_at,
    url: joinPageUrl(data.token),
  };
}

export async function deleteInviteLink(linkId: string): Promise<void> {
  const { error } = await supabase.from('trip_invite_links').delete().eq('id', linkId);
  if (error) throw error;
}

/** What the link is for; null when no such link (deleted or mistyped). */
export async function getInviteLinkPreview(token: string): Promise<InviteLinkPreview | null> {
  const { data, error } = await supabase.rpc('get_trip_invite_link', { link_token: token });
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  return {
    tripId: row.trip_id,
    tripTitle: row.trip_title,
    startDate: row.start_date,
    endDate: row.end_date,
    destination: row.destination_name,
    ownerUsername: row.owner_username,
    role: toRole(row.role),
    expired: row.expired,
    alreadyMember: row.already_member,
  };
}

/** Joins the trip; returns its id. */
export async function joinTripByLink(token: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_trip_by_link', { link_token: token });
  if (error) {
    if (error.code === 'P0002') throw new InviteLinkError('NOT_FOUND', error.message);
    if (error.code === 'P0003') throw new InviteLinkError('EXPIRED', error.message);
    throw new InviteLinkError('UNKNOWN', error.message);
  }
  return data;
}

// ---------------------------------------------------------------------------
// A link opened before signing in

const PENDING_KEY = 'pending_invite_link';
/** A kept link is forgotten after this long (e.g. sign-up never finished). */
const PENDING_MAX_AGE = 7 * 24 * 60 * 60_000;

export async function savePendingInvite(token: string): Promise<void> {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify({ token, savedAt: Date.now() }));
}

/** The kept link, removed as it is read. */
export async function takePendingInvite(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    await AsyncStorage.removeItem(PENDING_KEY);
    const { token, savedAt } = JSON.parse(raw) as { token: string; savedAt: number };
    return isInviteToken(token) && Date.now() - savedAt < PENDING_MAX_AGE ? token : null;
  } catch {
    return null;
  }
}
