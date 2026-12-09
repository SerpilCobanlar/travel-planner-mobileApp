-- #76 + #73: a private idea's booking codes, seats and contacts are only for
-- its author, like the idea itself and its files. Same rules as
-- 20261209163500_trip_item_secrets plus can_see_trip_item (from #73).

DROP POLICY IF EXISTS "trip_item_secrets_select_policy" ON public.trip_item_secrets;
DROP POLICY IF EXISTS "trip_item_secrets_insert_policy" ON public.trip_item_secrets;
DROP POLICY IF EXISTS "trip_item_secrets_update_policy" ON public.trip_item_secrets;
DROP POLICY IF EXISTS "trip_item_secrets_delete_policy" ON public.trip_item_secrets;

CREATE POLICY "trip_item_secrets_select_policy"
ON public.trip_item_secrets
FOR SELECT
TO authenticated
USING (
    public.get_trip_member_role(trip_id) IS NOT NULL
    AND public.can_see_trip_item(item_id)
);

CREATE POLICY "trip_item_secrets_insert_policy"
ON public.trip_item_secrets
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND public.can_see_trip_item(item_id)
);

CREATE POLICY "trip_item_secrets_update_policy"
ON public.trip_item_secrets
FOR UPDATE
TO authenticated
USING (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND public.can_see_trip_item(item_id)
)
WITH CHECK (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND public.can_see_trip_item(item_id)
);

CREATE POLICY "trip_item_secrets_delete_policy"
ON public.trip_item_secrets
FOR DELETE
TO authenticated
USING (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND public.can_see_trip_item(item_id)
);
