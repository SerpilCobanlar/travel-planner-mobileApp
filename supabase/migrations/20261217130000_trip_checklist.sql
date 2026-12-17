-- #79: Shared list (packing and to-dos).
--
-- One row per list item. Items are shared by default; a personal item exists
-- only for its owner. Who may do what:
--
--                         shared item          personal item
--   see                   every member         its owner
--   add / edit / delete   owner and editors    its owner (viewers too)
--   tick / claim          owner and editors    its owner
--
-- A guard trigger keeps the bookkeeping honest: created_by is the signed-in
-- user and never changes, done_by is whoever ticked the item, and an item can
-- only be claimed (assigned_to) by the user themselves. When an account is
-- deleted these become NULL on shared items, and its personal items go.

CREATE TABLE public.trip_checklist_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('packing', 'todo')),
    text text NOT NULL CHECK (char_length(btrim(text)) BETWEEN 1 AND 200),
    is_done boolean NOT NULL DEFAULT false,
    done_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    is_private boolean NOT NULL DEFAULT false,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    -- Claiming is for shared items only.
    CONSTRAINT trip_checklist_private_unassigned CHECK (NOT is_private OR assigned_to IS NULL)
);

CREATE INDEX trip_checklist_items_trip_id_idx ON public.trip_checklist_items (trip_id);

-- ---------- Guard trigger ----------

-- Definer so the "profile is gone" checks aren't hidden by RLS on profiles.
CREATE OR REPLACE FUNCTION public.guard_trip_checklist_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    me uuid := auth.uid();
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Without a user (service role, seed scripts) the given values stay.
        NEW.created_by := COALESCE(me, NEW.created_by);
        NEW.done_by := CASE WHEN NEW.is_done THEN COALESCE(me, NEW.done_by) ELSE NULL END;
        IF me IS NOT NULL AND NEW.assigned_to IS NOT NULL AND NEW.assigned_to <> me THEN
            RAISE EXCEPTION 'CHECKLIST_CLAIM_SELF_ONLY' USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    -- UPDATE. created_by never changes, except to NULL when the author's
    -- profile was deleted (ON DELETE SET NULL).
    IF NOT (NEW.created_by IS NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = OLD.created_by)) THEN
        NEW.created_by := OLD.created_by;
    END IF;

    IF NEW.is_done IS DISTINCT FROM OLD.is_done THEN
        NEW.done_by := CASE WHEN NEW.is_done THEN COALESCE(me, NEW.done_by) ELSE NULL END;
    ELSIF NOT (NEW.done_by IS NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = OLD.done_by)) THEN
        NEW.done_by := OLD.done_by;
    END IF;

    -- Claim for yourself or let go; never claim for someone else.
    IF me IS NOT NULL AND NEW.assigned_to IS DISTINCT FROM OLD.assigned_to
        AND NEW.assigned_to IS NOT NULL AND NEW.assigned_to <> me THEN
        RAISE EXCEPTION 'CHECKLIST_CLAIM_SELF_ONLY' USING ERRCODE = '42501';
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER tr_trip_checklist_items_guard
BEFORE INSERT OR UPDATE ON public.trip_checklist_items
FOR EACH ROW EXECUTE FUNCTION public.guard_trip_checklist_item();

-- ---------- RLS ----------

ALTER TABLE public.trip_checklist_items ENABLE ROW LEVEL SECURITY;

-- Members only (a public trip doesn't open its list).
CREATE POLICY "trip_checklist_select_policy"
ON public.trip_checklist_items
FOR SELECT
TO authenticated
USING (
    public.get_trip_member_role(trip_id) IS NOT NULL
    AND (NOT is_private OR created_by = (SELECT auth.uid()))
);

CREATE POLICY "trip_checklist_insert_policy"
ON public.trip_checklist_items
FOR INSERT
TO authenticated
WITH CHECK (
    CASE
        WHEN is_private THEN created_by = (SELECT auth.uid())
            AND public.get_trip_member_role(trip_id) IS NOT NULL
        ELSE public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    END
);

CREATE POLICY "trip_checklist_update_policy"
ON public.trip_checklist_items
FOR UPDATE
TO authenticated
USING (
    CASE
        WHEN is_private THEN created_by = (SELECT auth.uid())
            AND public.get_trip_member_role(trip_id) IS NOT NULL
        ELSE public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    END
)
-- The row after the change must pass the same rule, so a viewer can't turn
-- their personal item into a shared one.
WITH CHECK (
    CASE
        WHEN is_private THEN created_by = (SELECT auth.uid())
            AND public.get_trip_member_role(trip_id) IS NOT NULL
        ELSE public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    END
);

CREATE POLICY "trip_checklist_delete_policy"
ON public.trip_checklist_items
FOR DELETE
TO authenticated
USING (
    CASE
        WHEN is_private THEN created_by = (SELECT auth.uid())
            AND public.get_trip_member_role(trip_id) IS NOT NULL
        ELSE public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    END
);

-- ---------- Realtime (#69) ----------

ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_checklist_items;

-- ---------- Account deletion ----------
-- As in 20261210120000_idea_pool.sql, plus deleting the user's personal list
-- items (nobody else can see them).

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
    DELETE FROM public.trip_checklist_items WHERE created_by = me AND is_private;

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
    -- created_by, done_by and assigned_to on shared rows become NULL.
    DELETE FROM auth.users WHERE id = me;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
