/**
 * Unsplash proxy for trip cover photos (#70).
 *
 * The Access Key must stay secret (Unsplash API guidelines), so the app calls
 * this function instead of Unsplash. Signed-in users only: the platform checks
 * that the JWT is valid, and `isSignedIn` rejects the public anon key so the
 * Unsplash quota can't be used without an account.
 *
 * Secret: UNSPLASH_ACCESS_KEY (Supabase → Edge Functions → Secrets).
 *
 * Body:
 *   { "action": "search", "query": "Roma", "page": 1 }  → { "photos": CoverPhoto[] }
 *   { "action": "download", "photoId": "abc123" }        → { "ok": true }
 *     Unsplash requires this call when a photo is used (set as a cover).
 */

const API = 'https://api.unsplash.com';
// Attribution links must carry these (Unsplash guidelines).
const UTM = 'utm_source=tripath&utm_medium=referral';

type UnsplashPhoto = {
  id: string;
  color: string | null;
  alt_description: string | null;
  urls: { regular: string; small: string };
  links: { html: string };
  user: { name: string; links: { html: string } };
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const withUtm = (url: string) => `${url}${url.includes('?') ? '&' : '?'}${UTM}`;

async function unsplash(path: string, key: string) {
  return fetch(`${API}${path}`, {
    headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' },
  });
}

/** True when the bearer token belongs to a real user (not the anon key). */
async function isSignedIn(req: Request): Promise<boolean> {
  const auth = req.headers.get('Authorization');
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!auth || !url || !anonKey) return false;
  const res = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: auth, apikey: anonKey } });
  return res.ok;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!(await isSignedIn(req))) return json({ error: 'unauthorized' }, 401);

  const key = Deno.env.get('UNSPLASH_ACCESS_KEY');
  if (!key) return json({ error: 'not_configured' }, 500);

  let body: { action?: unknown; query?: unknown; page?: unknown; photoId?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }

  if (body.action === 'search') {
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const page = typeof body.page === 'number' && Number.isInteger(body.page) ? Math.min(Math.max(body.page, 1), 5) : 1;
    if (query.length < 2 || query.length > 100) return json({ error: 'bad_query' }, 400);

    const params = new URLSearchParams({
      query,
      page: String(page),
      per_page: '8',
      orientation: 'landscape',
      content_filter: 'high',
    });
    const res = await unsplash(`/search/photos?${params}`, key);
    if (res.status === 403 || res.status === 429) return json({ error: 'rate_limited' }, 429);
    if (!res.ok) return json({ error: 'upstream_error' }, 502);

    const data = (await res.json()) as { results?: UnsplashPhoto[] };
    const photos = (data.results ?? []).map((p) => ({
      source: 'unsplash',
      id: p.id,
      url: p.urls.regular,
      thumb: p.urls.small,
      color: p.color,
      alt: p.alt_description,
      photographer: p.user.name,
      photographerUrl: withUtm(p.user.links.html),
      photoUrl: withUtm(p.links.html),
    }));
    return json({ photos });
  }

  if (body.action === 'download') {
    // Only a photo id is accepted, never a URL, so this can't be pointed elsewhere.
    const photoId = typeof body.photoId === 'string' ? body.photoId : '';
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(photoId)) return json({ error: 'bad_photo_id' }, 400);

    const res = await unsplash(`/photos/${photoId}/download`, key);
    if (!res.ok) return json({ error: 'upstream_error' }, 502);
    return json({ ok: true });
  }

  return json({ error: 'unknown_action' }, 400);
});
