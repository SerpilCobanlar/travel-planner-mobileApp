-- #71: New plan form with categories, subtypes and durations.
--
-- trip_items.type now stores a subtype; the app derives the category from it
-- (src/constants/categories.ts). The ten existing values stay valid as each
-- category's "other" subtype or as the transport subtypes they already were,
-- so no row changes:
--   transport: flight, bus, train, car, ferry, walk, transport (other)
--   food:      breakfast, lunch, dinner, cafe, snack, bar, restaurant (other)
--   sight:     museum, historic, nature, shopping, viewpoint, place (other)
--   event:     concert, theater, workshop, tour, activity (other)
--   stay:      hotel, home, hostel, camping, accommodation (other)
--   note:      note
--
-- duration_minutes: how long a plan takes when it has no fixed time. A plan
-- with start_at keeps its fixed time; #72 will compute the times of the rest
-- from the day's start and these durations. Up to one day (1440 minutes).
-- Subtype specific fields (flight no, seat, check-in...) go to details.fields.

ALTER TABLE public.trip_items DROP CONSTRAINT trip_items_type_check;

ALTER TABLE public.trip_items
    ADD CONSTRAINT trip_items_type_check CHECK (type IN (
        'flight', 'bus', 'train', 'car', 'ferry', 'walk', 'transport',
        'breakfast', 'lunch', 'dinner', 'cafe', 'snack', 'bar', 'restaurant',
        'museum', 'historic', 'nature', 'shopping', 'viewpoint', 'place',
        'concert', 'theater', 'workshop', 'tour', 'activity',
        'hotel', 'home', 'hostel', 'camping', 'accommodation',
        'note'
    ));

ALTER TABLE public.trip_items
    ADD COLUMN duration_minutes integer
        CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 1440);
