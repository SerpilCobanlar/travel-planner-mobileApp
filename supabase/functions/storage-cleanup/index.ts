/**
 * Removes files of deleted attachments from Storage (#75).
 *
 * Deleting a trip_attachments row (also by cascade from a plan, trip or
 * account) queues its storage path; Supabase doesn't allow deleting Storage
 * objects from SQL, so this function removes them with the Storage API.
 *
 * Callers:
 * - the app, right after it deletes something (any signed-in user; the queue
 *   only ever holds paths of rows that were already deleted),
 * - pg_cron every hour as a safety net, with the `x-cleanup-secret` header.
 *
 * JWT verification is off at the gateway (supabase/config.toml) so the cron
 * call can come in without a user token; this code checks the caller itself.
 *
 * Secret: STORAGE_CLEANUP_SECRET (the same value is in Vault for pg_cron).
 */

const BUCKET = 'trip-files';
const BATCH = 100;

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Constant-time string comparison for the cron secret. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function isAllowed(req: Request): Promise<boolean> {
  const secret = Deno.env.get('STORAGE_CLEANUP_SECRET');
  const given = req.headers.get('x-cleanup-secret');
  if (secret && given && safeEqual(given, secret)) return true;

  const auth = req.headers.get('Authorization');
  if (!auth) return false;
  const res = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: auth, apikey: anonKey } });
  return res.ok;
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`rpc ${name} ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!(await isAllowed(req))) return json({ error: 'unauthorized' }, 401);

  let removed = 0;
  // A few batches per call keeps one run short; the next run picks up the rest.
  for (let round = 0; round < 5; round++) {
    const paths = await rpc<string[]>('take_storage_cleanup_batch', { batch_size: BATCH });
    if (!paths?.length) break;

    // Storage treats missing files as success, so retries are safe.
    const res = await fetch(`${url}/storage/v1/object/${BUCKET}`, {
      method: 'DELETE',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: paths }),
    });
    if (!res.ok) return json({ error: 'storage_error', removed }, 502);

    await rpc('finish_storage_cleanup', { paths });
    removed += paths.length;
    if (paths.length < BATCH) break;
  }

  return json({ removed });
});
