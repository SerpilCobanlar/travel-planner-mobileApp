-- #86: Profile photos.
--
-- One photo per user in the public Storage bucket `avatars`:
--   <user_id>/avatar.jpg
-- profiles.avatar_url (already in the schema) holds its public URL with a
-- `?v=` version, so a new photo shows at once instead of a cached old one.
--
-- The bucket is public like profiles themselves (profiles_public_read): the
-- photo appears next to the username for trip members and later on public
-- trips. Only the owner can add, replace or remove their photo.
-- The app removes the photo before deleting the account (delete_my_account).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 2 * 1024 * 1024, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Own folder only: the first path segment is the user's id.
-- SELECT is needed too, because replacing (upsert) and removing a file read it first.

DROP POLICY IF EXISTS "avatars_select_own" ON storage.objects;
CREATE POLICY "avatars_select_own"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "avatars_insert_own" ON storage.objects;
CREATE POLICY "avatars_insert_own"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "avatars_update_own" ON storage.objects;
CREATE POLICY "avatars_update_own"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "avatars_delete_own" ON storage.objects;
CREATE POLICY "avatars_delete_own"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

-- avatar_url may only point at a Supabase avatars bucket (or be empty), so
-- nobody can make their profile show an image from just any server.
ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_avatar_url_own_bucket;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_avatar_url_own_bucket
    CHECK (
        avatar_url IS NULL
        OR avatar_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/avatars/'
        -- local Supabase (supabase start)
        OR avatar_url ~ '^http://(127\.0\.0\.1|localhost):[0-9]+/storage/v1/object/public/avatars/'
    );
