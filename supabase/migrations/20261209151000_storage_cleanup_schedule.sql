-- #75: Run the storage-cleanup Edge Function every hour as a safety net.
--
-- The app calls it right after deletes; this catches the rest (for example
-- files of an account that was just deleted). The secret header value lives
-- in Vault as `storage_cleanup_secret` (set once outside migrations, never in
-- git) and in the function's STORAGE_CLEANUP_SECRET secret.

CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
    'storage-cleanup',
    '17 * * * *',
    $job$
    SELECT net.http_post(
        url := 'https://qhlmthdzkqnszolxkwvh.supabase.co/functions/v1/storage-cleanup',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cleanup-secret', (
                SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'storage_cleanup_secret'
            )
        ),
        body := '{}'::jsonb
    );
    $job$
);
