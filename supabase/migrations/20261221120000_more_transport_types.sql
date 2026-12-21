-- #117: taxi, metro/tram and bicycle as transport subtypes.
-- Same list as 20261209120000_plan_subtypes_and_duration.sql plus the three
-- new types. The "other" subtypes can carry a typed name in
-- details.customType (no schema change).

ALTER TABLE public.trip_items DROP CONSTRAINT trip_items_type_check;

ALTER TABLE public.trip_items
    ADD CONSTRAINT trip_items_type_check CHECK (type IN (
        'flight', 'bus', 'train', 'metro', 'taxi', 'car', 'bicycle', 'ferry', 'walk', 'transport',
        'breakfast', 'lunch', 'dinner', 'cafe', 'snack', 'bar', 'restaurant',
        'museum', 'historic', 'nature', 'shopping', 'viewpoint', 'place',
        'concert', 'theater', 'workshop', 'tour', 'activity',
        'hotel', 'home', 'hostel', 'camping', 'accommodation',
        'note'
    ));
