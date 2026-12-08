-- #70: a trip's destination and its cover image.
--
-- destination_*: the city/region the trip goes to, picked with Mapbox search.
-- Maps, weather (#78) and the cover photo search use it.
--
-- cover: which image heads the trip. NULL = the app draws a pattern cover.
--   { "source": "unsplash", "id", "url", "thumb", "color", "photographer",
--     "photographerUrl", "photoUrl" }
-- Unsplash photos are hotlinked (their rules), so only the URLs are stored.
-- A user-uploaded cover ("source": "upload") comes with the attachments
-- infrastructure (#75).

alter table public.trips
  add column destination_name text
    check (destination_name is null or char_length(destination_name) between 1 and 200),
  add column destination_country text
    check (destination_country is null or destination_country ~ '^[A-Z]{2}$'),
  add column destination_lat double precision
    check (destination_lat is null or destination_lat between -90 and 90),
  add column destination_lng double precision
    check (destination_lng is null or destination_lng between -180 and 180),
  add column cover jsonb
    check (cover is null or (jsonb_typeof(cover) = 'object' and cover ? 'source'));

-- Coordinates come as a pair or not at all.
alter table public.trips
  add constraint trips_destination_coords_pair
    check ((destination_lat is null) = (destination_lng is null));

comment on column public.trips.destination_name is 'Destination shown to users, e.g. "Roma" (#70).';
comment on column public.trips.destination_country is 'ISO 3166-1 alpha-2 country code of the destination (#70).';
comment on column public.trips.cover is 'Cover image; NULL means the app draws a pattern cover (#70).';
