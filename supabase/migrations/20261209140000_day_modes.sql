-- #72: Day types and the automatic time flow.
--
-- mode:        planned (ordered stops, times computed in the app),
--              list (unordered places, no times, no route),
--              free (no plan for the day; saved plans are kept and shown).
--              Existing days become 'planned', which is how they work today.
-- start_time:  when a planned day starts; NULL means the app default (09:00).
-- travel_mode: how travel times between stops are computed (and the day map's
--              default route profile).
--
-- Times of plans without a fixed time are computed on the device from
-- start_time, each plan's duration_minutes and the route legs; they aren't
-- stored. Editors can already update trip_days, so no policy changes.

ALTER TABLE public.trip_days
    ADD COLUMN mode text NOT NULL DEFAULT 'planned'
        CHECK (mode IN ('planned', 'list', 'free')),
    ADD COLUMN start_time time,
    ADD COLUMN travel_mode text NOT NULL DEFAULT 'walking'
        CHECK (travel_mode IN ('walking', 'driving'));
