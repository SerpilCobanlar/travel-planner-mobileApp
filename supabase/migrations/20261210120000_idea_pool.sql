-- #73: Idea pool.
--
-- An idea is a trip_items row without a day (trip_day_id NULL), which the
-- schema already allowed. This adds who added a plan or idea, and private
-- ideas that only their author can see.
--
-- - created_by: set by a trigger to the signed-in user on insert and never
--   changed, so nobody can add an item in someone else's name. Rows from
--   before #73 keep NULL (unknown). Deleting the author's account sets it to
--   NULL on shared items.
-- - is_private: only for ideas (no day). A private item is invisible to
--   everyone but its author, including the trip owner and visitors of a
--   public trip, and so are its attachments and their files.
-- - delete_my_account() also deletes the user's private ideas.

-- ---------- Columns ----------

ALTER TABLE public.trip_items
    ADD COLUMN created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN is_private boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT trip_items_private_is_idea CHECK (NOT is_private OR trip_day_id IS NULL);

CREATE INDEX trip_items_created_by_idx ON public.trip_items (created_by) WHERE created_by IS NOT NULL;

-- Definer so the profile check below isn't hidden by RLS on profiles.
CREATE OR REPLACE FUNCTION public.set_trip_item_created_by()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- The signed-in user; keeps the given value only without a user
        -- (service role, e.g. seed scripts).
        NEW.created_by := COALESCE(auth.uid(), NEW.created_by);
    ELSIF NEW.created_by IS NULL
        AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = OLD.created_by) THEN
        -- ON DELETE SET NULL after the author's profile was deleted: allow it.
        NULL;
    ELSE
        NEW.created_by := OLD.created_by;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER tr_trip_items_created_by
BEFORE INSERT OR UPDATE ON public.trip_items
FOR EACH ROW EXECUTE FUNCTION public.set_trip_item_created_by();

-- ---------- trip_items policies ----------
-- Same rules as before, plus: a private item exists only for its author.

DROP POLICY "trip_items_select_policy" ON public.trip_items;
DROP POLICY "trip_items_insert_policy" ON public.trip_items;
DROP POLICY "trip_items_update_policy" ON public.trip_items;
DROP POLICY "trip_items_delete_policy" ON public.trip_items;

CREATE POLICY "trip_items_select_policy"
ON public.trip_items
FOR SELECT
TO anon, authenticated
USING (
    (public.is_trip_public(trip_id) OR public.get_trip_member_role(trip_id) IS NOT NULL)
    AND (NOT is_private OR created_by = (SELECT auth.uid()))
);

CREATE POLICY "trip_items_insert_policy"
ON public.trip_items
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND (NOT is_private OR created_by = (SELECT auth.uid()))
);

CREATE POLICY "trip_items_update_policy"
ON public.trip_items
FOR UPDATE
TO authenticated
USING (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND (NOT is_private OR created_by = (SELECT auth.uid()))
)
WITH CHECK (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND (NOT is_private OR created_by = (SELECT auth.uid()))
);

CREATE POLICY "trip_items_delete_policy"
ON public.trip_items
FOR DELETE
TO authenticated
USING (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND (NOT is_private OR created_by = (SELECT auth.uid()))
);

-- ---------- Attachments of private ideas ----------

-- False only for a private item of someone else (definer: the caller may not see the row).
CREATE OR REPLACE FUNCTION public.can_see_trip_item(item uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT NOT EXISTS (
        SELECT 1 FROM public.trip_items AS i
        WHERE i.id = item AND i.is_private AND i.created_by IS DISTINCT FROM auth.uid()
    );
$$;

-- False only for a file attached to someone else's private item.
CREATE OR REPLACE FUNCTION public.can_see_trip_file(path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT NOT EXISTS (
        SELECT 1
        FROM public.trip_attachments AS a
        JOIN public.trip_items AS i ON i.id = a.item_id
        WHERE a.storage_path = path AND i.is_private AND i.created_by IS DISTINCT FROM auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.can_see_trip_item(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_see_trip_file(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_see_trip_item(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_see_trip_file(text) TO anon, authenticated;

DROP POLICY "trip_attachments_select_policy" ON public.trip_attachments;
DROP POLICY "trip_attachments_insert_policy" ON public.trip_attachments;
DROP POLICY "trip_attachments_delete_policy" ON public.trip_attachments;

CREATE POLICY "trip_attachments_select_policy"
ON public.trip_attachments
FOR SELECT
TO anon, authenticated
USING (
    (
        public.get_trip_member_role(trip_id) IS NOT NULL
        OR (kind = 'cover' AND public.is_trip_public(trip_id))
    )
    AND (item_id IS NULL OR public.can_see_trip_item(item_id))
);

CREATE POLICY "trip_attachments_insert_policy"
ON public.trip_attachments
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND uploaded_by = (SELECT auth.uid())
    AND (item_id IS NULL OR public.can_see_trip_item(item_id))
);

CREATE POLICY "trip_attachments_delete_policy"
ON public.trip_attachments
FOR DELETE
TO authenticated
USING (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND (item_id IS NULL OR public.can_see_trip_item(item_id))
);

DROP POLICY "trip_files_select" ON storage.objects;
DROP POLICY "trip_files_delete" ON storage.objects;

CREATE POLICY "trip_files_select"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (
    bucket_id = 'trip-files'
    AND (
        public.get_trip_member_role(public.storage_path_trip_id(name)) IS NOT NULL
        OR (
            split_part(name, '/', 2) = 'cover'
            AND public.is_trip_public(public.storage_path_trip_id(name))
        )
    )
    AND public.can_see_trip_file(name)
);

CREATE POLICY "trip_files_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'trip-files'
    AND public.get_trip_member_role(public.storage_path_trip_id(name)) IN ('owner', 'editor')
    AND public.can_see_trip_file(name)
);

-- ---------- Account deletion ----------
-- As in 20261130120000_delete_my_account.sql, plus deleting the user's private
-- ideas first (nobody else can see them, so nobody should inherit them).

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

    DELETE FROM public.trip_items WHERE created_by = me AND is_private;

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

    -- Cascades to auth sessions, profiles and remaining trip_members rows;
    -- created_by on shared items becomes NULL.
    DELETE FROM auth.users WHERE id = me;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
