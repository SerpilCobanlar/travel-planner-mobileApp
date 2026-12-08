-- #69: Live updates for trip members (Supabase Realtime, postgres_changes).
--
-- Adds the trip tables to the supabase_realtime publication so the app can
-- listen to their changes (useTripRealtime). No policy changes:
-- - INSERT and UPDATE events reach only subscribers whose role can SELECT the
--   row, so the existing select policies decide who gets them (members, and
--   anyone for public trips, who can read those trips anyway).
-- - Realtime doesn't apply RLS to DELETE events and their `old` record holds
--   only the primary key (id), so a delete reveals nothing but a random uuid.
--   The app ignores deletes of rows it doesn't have in its cache.
--
-- Skips tables that are already in the publication, so it can run twice.

DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['trips', 'trip_days', 'trip_items'] LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = tbl
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        END IF;
    END LOOP;
END
$$;
