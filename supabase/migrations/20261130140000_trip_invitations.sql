-- #58: Trip invitations with accept / decline.
--
-- Until now the owner added a friend straight into trip_members. Now the owner
-- creates an invitation; the invitee becomes a member only after accepting.
-- trip_members and its policies are unchanged, so a pending invitee has no
-- access to the trip.
--
-- - Owner: create (editor/viewer), change the role, withdraw (delete).
-- - Invitee: see their invitations (with trip title/dates and owner via
--   list_my_trip_invitations), decline (delete) or accept (accept_trip_invitation).
-- - Deleting the trip or either account removes the invitation (cascade).

CREATE TABLE public.trip_invitations (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    invitee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('editor', 'viewer')),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (trip_id, invitee_id),
    CHECK (invitee_id <> invited_by)
);

CREATE INDEX trip_invitations_invitee_idx ON public.trip_invitations (invitee_id);

ALTER TABLE public.trip_invitations OWNER TO postgres;
ALTER TABLE public.trip_invitations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.trip_invitations TO authenticated;
GRANT ALL ON TABLE public.trip_invitations TO service_role;

-- True if the user is already a member of the trip. Runs as definer (used in
-- a policy); answers only for trips the caller is a member of.
CREATE OR REPLACE FUNCTION public.is_trip_member(trip_uuid uuid, user_uuid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT public.get_trip_member_role(trip_uuid) IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM public.trip_members WHERE trip_id = trip_uuid AND user_id = user_uuid
       );
$$;

REVOKE ALL ON FUNCTION public.is_trip_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_trip_member(uuid, uuid) TO authenticated;

CREATE POLICY "trip_invitations_select_policy"
ON public.trip_invitations
FOR SELECT
TO authenticated
USING (
    invitee_id = (SELECT auth.uid())
    OR public.get_trip_member_role(trip_id) = 'owner'
);

CREATE POLICY "trip_invitations_insert_policy"
ON public.trip_invitations
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_trip_member_role(trip_id) = 'owner'
    AND invited_by = (SELECT auth.uid())
    AND NOT public.is_trip_member(trip_id, invitee_id)
);

CREATE POLICY "trip_invitations_update_policy"
ON public.trip_invitations
FOR UPDATE
TO authenticated
USING (public.get_trip_member_role(trip_id) = 'owner')
WITH CHECK (public.get_trip_member_role(trip_id) = 'owner');

-- Only the role may change (trip, invitee and inviter stay fixed).
REVOKE UPDATE ON TABLE public.trip_invitations FROM authenticated;
GRANT UPDATE (role) ON TABLE public.trip_invitations TO authenticated;

CREATE POLICY "trip_invitations_delete_policy"
ON public.trip_invitations
FOR DELETE
TO authenticated
USING (
    invitee_id = (SELECT auth.uid())
    OR public.get_trip_member_role(trip_id) = 'owner'
);

-- The invitee's pending invitations with what they need to decide. The invitee
-- can't read a private trip yet, so this runs as definer and returns only
-- the title, dates and usernames.
CREATE OR REPLACE FUNCTION public.list_my_trip_invitations()
RETURNS TABLE (
    id uuid,
    trip_id uuid,
    role text,
    created_at timestamp with time zone,
    trip_title text,
    start_date date,
    end_date date,
    invited_by_username text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT i.id, i.trip_id, i.role, i.created_at, t.title, t.start_date, t.end_date, p.username
    FROM public.trip_invitations AS i
    JOIN public.trips AS t ON t.id = i.trip_id
    JOIN public.profiles AS p ON p.id = i.invited_by
    WHERE i.invitee_id = auth.uid()
    ORDER BY i.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.list_my_trip_invitations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_trip_invitations() TO authenticated;

-- Accept: become a member with the invited role. Returns the trip id.
-- (trip_members inserts are owner-only under RLS, hence definer.)
CREATE OR REPLACE FUNCTION public.accept_trip_invitation(invitation_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    invitation public.trip_invitations%ROWTYPE;
BEGIN
    DELETE FROM public.trip_invitations
    WHERE id = invitation_id AND invitee_id = auth.uid()
    RETURNING * INTO invitation;

    IF invitation.id IS NULL THEN
        RAISE EXCEPTION 'Invitation not found.' USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.trip_members (trip_id, user_id, role)
    VALUES (invitation.trip_id, invitation.invitee_id, invitation.role)
    ON CONFLICT (trip_id, user_id) DO NOTHING;

    RETURN invitation.trip_id;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_trip_invitation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_trip_invitation(uuid) TO authenticated;

-- Members now join only by accepting (accept_trip_invitation) or by creating
-- the trip (handle_new_trip_owner), both definer functions. Owners can no
-- longer add someone directly.
DROP POLICY IF EXISTS "trip_members_insert_policy" ON public.trip_members;
