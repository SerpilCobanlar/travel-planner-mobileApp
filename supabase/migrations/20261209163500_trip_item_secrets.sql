-- #76: Reservation details only trip members may read.
--
-- trip_items of a public trip are readable by everyone (anon included), so
-- booking codes must not live in trip_items.details. They go to this table,
-- one row per plan, readable by members only. Visitors of a public trip
-- still see the plan itself (a flight in the day's flow), not its codes.
--
-- `fields` holds only these keys (src/constants/categories.ts, SECRET_FIELDS):
-- pnr, passengers, bookingNo, room, contact, ticketNo, seat.

CREATE TABLE public.trip_item_secrets (
    item_id uuid PRIMARY KEY REFERENCES public.trip_items(id) ON DELETE CASCADE,
    trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    fields jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(fields) = 'object' AND pg_column_size(fields) <= 4096),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX trip_item_secrets_trip_id_idx ON public.trip_item_secrets (trip_id);

-- The row must belong to a plan of the same trip; keeps updated_at current.
CREATE OR REPLACE FUNCTION public.check_item_secret()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.trip_items WHERE id = NEW.item_id AND trip_id = NEW.trip_id
    ) THEN
        RAISE EXCEPTION 'ITEM_SECRET_TRIP_MISMATCH' USING ERRCODE = '23514';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER tr_trip_item_secrets_check
BEFORE INSERT OR UPDATE ON public.trip_item_secrets
FOR EACH ROW EXECUTE FUNCTION public.check_item_secret();

ALTER TABLE public.trip_item_secrets ENABLE ROW LEVEL SECURITY;

-- Members only; being public doesn't open this table.
CREATE POLICY "trip_item_secrets_select_policy"
ON public.trip_item_secrets
FOR SELECT
TO authenticated
USING (public.get_trip_member_role(trip_id) IS NOT NULL);

CREATE POLICY "trip_item_secrets_insert_policy"
ON public.trip_item_secrets
FOR INSERT
TO authenticated
WITH CHECK (public.get_trip_member_role(trip_id) IN ('owner', 'editor'));

CREATE POLICY "trip_item_secrets_update_policy"
ON public.trip_item_secrets
FOR UPDATE
TO authenticated
USING (public.get_trip_member_role(trip_id) IN ('owner', 'editor'))
WITH CHECK (public.get_trip_member_role(trip_id) IN ('owner', 'editor'));

CREATE POLICY "trip_item_secrets_delete_policy"
ON public.trip_item_secrets
FOR DELETE
TO authenticated
USING (public.get_trip_member_role(trip_id) IN ('owner', 'editor'));

-- ---------- Move existing seats out of trip_items.details ----------

-- #71 stored the seat with the other plan fields; it is personal enough to move.
INSERT INTO public.trip_item_secrets (item_id, trip_id, fields)
SELECT id, trip_id, jsonb_build_object('seat', details -> 'fields' -> 'seat')
FROM public.trip_items
WHERE details -> 'fields' ? 'seat'
ON CONFLICT (item_id) DO NOTHING;

UPDATE public.trip_items
SET details = details #- '{fields,seat}'
WHERE details -> 'fields' ? 'seat';

-- ---------- Realtime (#69) ----------

ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_item_secrets;
