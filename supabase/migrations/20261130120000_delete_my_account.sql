-- #21: In-app account deletion (required by Google Play).
--
-- delete_my_account() deletes the signed-in user:
-- - Trips they own that have other members are handed to another member
--   (an editor first, otherwise the earliest to join), so friends keep the trip.
-- - Trips they own alone are deleted (days and plans cascade).
-- - Their auth user is deleted; profile and memberships cascade.

-- Deleting an auth user must remove its profile too.
ALTER TABLE public.profiles
    DROP CONSTRAINT profiles_id_fkey,
    ADD CONSTRAINT profiles_id_fkey
        FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    me uuid := auth.uid();
    owned record;
    heir uuid;
BEGIN
    IF me IS NULL THEN
        RAISE EXCEPTION 'Not authenticated.' USING ERRCODE = '42501';
    END IF;

    FOR owned IN SELECT id FROM public.trips WHERE owner_id = me FOR UPDATE LOOP
        SELECT m.user_id INTO heir
        FROM public.trip_members AS m
        WHERE m.trip_id = owned.id AND m.user_id <> me
        ORDER BY (m.role = 'editor') DESC, m.created_at ASC
        LIMIT 1;

        IF heir IS NULL THEN
            DELETE FROM public.trips WHERE id = owned.id;
        ELSE
            -- Runs as the function owner, so prevent_owner_transfer allows it.
            UPDATE public.trips SET owner_id = heir WHERE id = owned.id;
            UPDATE public.trip_members SET role = 'owner'
            WHERE trip_id = owned.id AND user_id = heir;
        END IF;
    END LOOP;

    -- Cascades to auth sessions, profiles and remaining trip_members rows.
    DELETE FROM auth.users WHERE id = me;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
