-- #82: Invite links. The owner makes a link with a role and an expiry and
-- sends it (WhatsApp etc.); whoever opens it, signs in and taps Join becomes
-- a member with that role. Inviting by username (#58) stays as it is.
--
-- - Owner: create, list and delete (revoke) the trip's links; sees who joined
--   through each (trip_members.invite_link_id).
-- - Anyone signed in with the token: sees the trip's title, dates and owner
--   (get_trip_invite_link) and joins (join_trip_by_link). Without the token
--   nothing can be read; tokens are 128 random bits.

CREATE TABLE public.trip_invite_links (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', '')
        || replace(gen_random_uuid()::text, '-', ''),
    role text NOT NULL CHECK (role IN ('editor', 'viewer')),
    created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CHECK (expires_at > created_at AND expires_at <= created_at + interval '31 days')
);

CREATE INDEX trip_invite_links_trip_idx ON public.trip_invite_links (trip_id);

ALTER TABLE public.trip_invite_links OWNER TO postgres;
ALTER TABLE public.trip_invite_links ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON TABLE public.trip_invite_links TO authenticated;
GRANT ALL ON TABLE public.trip_invite_links TO service_role;

CREATE POLICY "trip_invite_links_select_policy"
ON public.trip_invite_links
FOR SELECT
TO authenticated
USING (public.get_trip_member_role(trip_id) = 'owner');

-- The token comes from the default, never from the client.
CREATE POLICY "trip_invite_links_insert_policy"
ON public.trip_invite_links
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_trip_member_role(trip_id) = 'owner'
    AND created_by = (SELECT auth.uid())
);
REVOKE INSERT ON TABLE public.trip_invite_links FROM authenticated;
GRANT INSERT (trip_id, role, created_by, expires_at) ON TABLE public.trip_invite_links TO authenticated;

CREATE POLICY "trip_invite_links_delete_policy"
ON public.trip_invite_links
FOR DELETE
TO authenticated
USING (public.get_trip_member_role(trip_id) = 'owner');

-- Which link a member joined through; cleared if the link is deleted.
ALTER TABLE public.trip_members
    ADD COLUMN invite_link_id uuid REFERENCES public.trip_invite_links(id) ON DELETE SET NULL;

-- What the person opening a link sees before joining. Runs as definer since
-- they can't read the trip yet; returns nothing for an unknown token.
CREATE OR REPLACE FUNCTION public.get_trip_invite_link(link_token text)
RETURNS TABLE (
    trip_id uuid,
    trip_title text,
    start_date date,
    end_date date,
    destination_name text,
    owner_username text,
    role text,
    expired boolean,
    already_member boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT t.id, t.title, t.start_date, t.end_date, t.destination_name, p.username, l.role,
           l.expires_at <= now(),
           EXISTS (SELECT 1 FROM public.trip_members m WHERE m.trip_id = t.id AND m.user_id = auth.uid())
    FROM public.trip_invite_links AS l
    JOIN public.trips AS t ON t.id = l.trip_id
    JOIN public.trip_members AS o ON o.trip_id = t.id AND o.role = 'owner'
    JOIN public.profiles AS p ON p.id = o.user_id
    WHERE l.token = link_token
      AND auth.uid() IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.get_trip_invite_link(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_trip_invite_link(text) TO authenticated;

-- Join with the link's role. Members already in the trip keep their role.
-- A pending username invitation to the same trip is no longer needed.
-- Returns the trip id.
CREATE OR REPLACE FUNCTION public.join_trip_by_link(link_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    link public.trip_invite_links%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not signed in.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO link FROM public.trip_invite_links WHERE token = link_token;

    IF link.id IS NULL THEN
        RAISE EXCEPTION 'Invite link not found.' USING ERRCODE = 'P0002';
    END IF;
    IF link.expires_at <= now() THEN
        RAISE EXCEPTION 'Invite link expired.' USING ERRCODE = 'P0003';
    END IF;

    INSERT INTO public.trip_members (trip_id, user_id, role, invite_link_id)
    VALUES (link.trip_id, auth.uid(), link.role, link.id)
    ON CONFLICT (trip_id, user_id) DO NOTHING;

    DELETE FROM public.trip_invitations WHERE trip_id = link.trip_id AND invitee_id = auth.uid();

    RETURN link.trip_id;
END;
$$;

REVOKE ALL ON FUNCTION public.join_trip_by_link(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_trip_by_link(text) TO authenticated;
