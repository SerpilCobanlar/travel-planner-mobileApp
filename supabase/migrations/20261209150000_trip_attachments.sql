-- #75: File attachments (tickets, booking PDFs, screenshots) and uploaded covers.
--
-- Files live in the private Storage bucket `trip-files`:
--   <trip_id>/items/<attachment_id>.<ext>   attached to a plan, members only
--   <trip_id>/cover/<attachment_id>.<ext>   the trip's own cover photo; also
--                                            readable when the trip is public
-- `trip_attachments` holds one row per file. Deleting a row (directly, or by
-- cascade when its plan, trip or the owner's account is deleted) queues its
-- file for removal: Supabase doesn't allow deleting Storage objects from SQL,
-- so the `storage-cleanup` Edge Function empties the queue with the Storage API.

-- ---------- Bucket ----------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'trip-files',
    'trip-files',
    false,
    10 * 1024 * 1024,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- First path segment as a trip id; NULL when it isn't a uuid (never errors).
CREATE OR REPLACE FUNCTION public.storage_path_trip_id(path text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
    RETURN split_part(path, '/', 1)::uuid;
EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
END;
$$;

-- ---------- Attachments table ----------

CREATE TABLE public.trip_attachments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    -- NULL for a cover; set for a file attached to a plan.
    item_id uuid REFERENCES public.trip_items(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('item', 'cover')),
    storage_path text NOT NULL UNIQUE,
    file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 200),
    mime_type text NOT NULL
        CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp')),
    size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10 * 1024 * 1024),
    -- Kept when the uploader deletes their account; the file belongs to the trip.
    uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT trip_attachments_kind_item CHECK ((kind = 'item') = (item_id IS NOT NULL)),
    -- The file must sit in this trip's folder, in the folder for its kind.
    CONSTRAINT trip_attachments_path CHECK (
        storage_path LIKE trip_id::text || '/' || CASE kind WHEN 'item' THEN 'items' ELSE 'cover' END || '/%'
    )
);

CREATE INDEX trip_attachments_trip_id_idx ON public.trip_attachments (trip_id);
CREATE INDEX trip_attachments_item_id_idx ON public.trip_attachments (item_id) WHERE item_id IS NOT NULL;

-- An item attachment must belong to a plan of the same trip.
CREATE OR REPLACE FUNCTION public.check_attachment_item_trip()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.item_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.trip_items WHERE id = NEW.item_id AND trip_id = NEW.trip_id
    ) THEN
        RAISE EXCEPTION 'ATTACHMENT_ITEM_TRIP_MISMATCH' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER tr_trip_attachments_item_trip
BEFORE INSERT OR UPDATE ON public.trip_attachments
FOR EACH ROW EXECUTE FUNCTION public.check_attachment_item_trip();

ALTER TABLE public.trip_attachments ENABLE ROW LEVEL SECURITY;

-- Members see a trip's files; anyone who can see a public trip sees its cover row.
CREATE POLICY "trip_attachments_select_policy"
ON public.trip_attachments
FOR SELECT
TO anon, authenticated
USING (
    public.get_trip_member_role(trip_id) IS NOT NULL
    OR (kind = 'cover' AND public.is_trip_public(trip_id))
);

CREATE POLICY "trip_attachments_insert_policy"
ON public.trip_attachments
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
    AND uploaded_by = (SELECT auth.uid())
);

-- No UPDATE policy: an attachment is replaced, not edited.

CREATE POLICY "trip_attachments_delete_policy"
ON public.trip_attachments
FOR DELETE
TO authenticated
USING (
    public.get_trip_member_role(trip_id) IN ('owner', 'editor')
);

-- ---------- Storage policies (bucket trip-files) ----------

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
);

CREATE POLICY "trip_files_insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'trip-files'
    AND split_part(name, '/', 2) IN ('items', 'cover')
    AND public.get_trip_member_role(public.storage_path_trip_id(name)) IN ('owner', 'editor')
);

CREATE POLICY "trip_files_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'trip-files'
    AND public.get_trip_member_role(public.storage_path_trip_id(name)) IN ('owner', 'editor')
);

-- ---------- Cleanup queue ----------

-- Not exposed to the API: RLS on with no policies, and no grants.
CREATE TABLE public.storage_cleanup_queue (
    storage_path text PRIMARY KEY,
    queued_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.storage_cleanup_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.storage_cleanup_queue FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.queue_attachment_file_cleanup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.storage_cleanup_queue (storage_path)
    VALUES (OLD.storage_path)
    ON CONFLICT (storage_path) DO NOTHING;
    RETURN OLD;
END;
$$;

CREATE TRIGGER tr_trip_attachments_cleanup
AFTER DELETE ON public.trip_attachments
FOR EACH ROW EXECUTE FUNCTION public.queue_attachment_file_cleanup();

-- Hands the Edge Function (service role) a batch of paths to remove.
CREATE OR REPLACE FUNCTION public.take_storage_cleanup_batch(batch_size integer DEFAULT 100)
RETURNS SETOF text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT storage_path
    FROM public.storage_cleanup_queue
    ORDER BY queued_at
    LIMIT LEAST(GREATEST(batch_size, 1), 1000);
$$;

CREATE OR REPLACE FUNCTION public.finish_storage_cleanup(paths text[])
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
    DELETE FROM public.storage_cleanup_queue WHERE storage_path = ANY (paths);
$$;

REVOKE ALL ON FUNCTION public.take_storage_cleanup_batch(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_storage_cleanup(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_storage_cleanup_batch(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_storage_cleanup(text[]) TO service_role;

-- ---------- Realtime (#69) ----------

-- Members see files others attach without refreshing.
ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_attachments;
