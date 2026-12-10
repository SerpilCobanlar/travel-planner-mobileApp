-- #104: Airports and airlines to pick from when adding a flight.
--
-- Both lists are reference data filled by the `reference-sync` Edge Function
-- (OurAirports for airports, Wikidata for airlines) and refreshed monthly by
-- pg_cron. Signed-in users can read and search them; only the service role
-- (the function) writes.
--
-- `search` holds a lower-case, accent-free text of the codes and names,
-- built by the function. The app normalizes the query the same way, so
-- "İstanbul", "istanbul" and "Istanbul" all match.

CREATE TABLE public.airports (
    iata text PRIMARY KEY CHECK (iata ~ '^[A-Z]{3}$'),
    icao text,
    name text NOT NULL,
    city text,
    country_code text,
    latitude double precision NOT NULL,
    longitude double precision NOT NULL,
    -- 1 large, 2 medium, 3 small: bigger airports come first in results.
    size smallint NOT NULL DEFAULT 3,
    search text NOT NULL,
    synced_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.airlines (
    -- Wikidata item id, e.g. Q4548.
    id text PRIMARY KEY,
    iata text NOT NULL CHECK (iata ~ '^[A-Z0-9]{2}$'),
    icao text,
    name text NOT NULL,
    name_tr text,
    country_code text,
    search text NOT NULL,
    synced_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX airlines_iata_idx ON public.airlines (iata);

ALTER TABLE public.airports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.airlines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users can read airports"
    ON public.airports FOR SELECT TO authenticated USING (true);

CREATE POLICY "Signed-in users can read airlines"
    ON public.airlines FOR SELECT TO authenticated USING (true);

REVOKE ALL ON public.airports, public.airlines FROM anon;
GRANT SELECT ON public.airports, public.airlines TO authenticated;

-- `q` must already be normalized by the caller (lower case, no accents, LIKE
-- wildcards escaped). An exact code comes first, then names that start with
-- the query, then bigger airports.
CREATE FUNCTION public.search_airports(q text, max_results integer DEFAULT 20)
RETURNS SETOF public.airports
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT a.*
    FROM public.airports a
    WHERE length(q) >= 2
      AND (a.iata = upper(q) OR a.search LIKE '%' || q || '%')
    ORDER BY (a.iata = upper(q)) DESC,
             (a.search LIKE q || '%' OR a.search LIKE '% ' || q || '%') DESC,
             a.size,
             a.name
    LIMIT least(max_results, 50);
$$;

CREATE FUNCTION public.search_airlines(q text, max_results integer DEFAULT 20)
RETURNS SETOF public.airlines
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT a.*
    FROM public.airlines a
    WHERE length(q) >= 2
      AND (a.iata = upper(q) OR a.icao = upper(q) OR a.search LIKE '%' || q || '%')
    ORDER BY (a.iata = upper(q) OR a.icao = upper(q)) DESC,
             (a.search LIKE q || '%' OR a.search LIKE '% ' || q || '%') DESC,
             a.name
    LIMIT least(max_results, 50);
$$;

REVOKE EXECUTE ON FUNCTION public.search_airports(text, integer), public.search_airlines(text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.search_airports(text, integer), public.search_airlines(text, integer) TO authenticated;

-- Refresh both lists on the 1st of every month. The secret header value lives
-- in Vault as `reference_sync_secret` (set once outside migrations, never in
-- git) and in the function's REFERENCE_SYNC_SECRET secret.
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
    'reference-sync',
    '23 3 1 * *',
    $job$
    SELECT net.http_post(
        url := 'https://qhlmthdzkqnszolxkwvh.supabase.co/functions/v1/reference-sync',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-sync-secret', (
                SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reference_sync_secret'
            )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 120000
    );
    $job$
);
