// Supabase Auth for reader accounts. The publishable key is public.
// Writes go to Supabase with the user's JWT so row security applies.
// No service-role key.

export function supabaseConfig(env = process.env) {
  return {
    url: String(env.SUPABASE_URL || '').replace(/\/$/, ''),
    key: String(env.SUPABASE_PUBLISHABLE_KEY || ''),
    google: env.CITE_GOOGLE_AUTH === '1',
  };
}

export function supabaseReady(cfg = supabaseConfig()) {
  return Boolean(cfg.url && cfg.key);
}

export function bearerToken(header) {
  const match = /^Bearer\s+(\S+)\s*$/.exec(String(header || ''));
  return match ? match[1] : '';
}

/** Ask Supabase Auth who this JWT is. Null when the token is missing or rejected. */
export async function userFromToken(token, { cfg = supabaseConfig(), fetchImpl = fetch } = {}) {
  if (!token) return null;
  const res = await fetchImpl(`${cfg.url}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: cfg.key },
  });
  if (!res.ok) return null;
  const user = await res.json();
  if (!user?.id) return null;
  return { id: user.id, email: user.email || '' };
}

async function rest(path, { cfg, token, fetchImpl, method = 'GET', body, prefer }) {
  const headers = {
    apikey: cfg.key,
    Authorization: `Bearer ${token || cfg.key}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetchImpl(`${cfg.url}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { ok: res.ok, status: res.status, data };
}

export async function approvedEdits({ cfg = supabaseConfig(), fetchImpl = fetch, slug } = {}) {
  if (!cfg.url || !cfg.key) return [];
  const filter = slug ? `&article_slug=eq.${encodeURIComponent(slug)}` : '';
  const got = await rest(`edit_proposals?status=eq.approved&select=id,article_slug,body,created_at,reviewed_at&order=created_at.desc&limit=20${filter}`, { cfg, fetchImpl });
  return got.ok && Array.isArray(got.data) ? got.data : [];
}

export async function viewCounts({ cfg = supabaseConfig(), fetchImpl = fetch } = {}) {
  if (!cfg.url || !cfg.key) return new Map();
  const got = await rest('article_views?select=slug,views', { cfg, fetchImpl });
  const map = new Map();
  if (got.ok && Array.isArray(got.data)) {
    for (const row of got.data) map.set(row.slug, Number(row.views) || 0);
  }
  return map;
}

export async function recordView(slug, { cfg = supabaseConfig(), fetchImpl = fetch } = {}) {
  if (!cfg.url || !cfg.key) return;
  try {
    await fetchImpl(`${cfg.url}/rest/v1/rpc/record_article_view`, {
      method: 'POST',
      headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: slug }),
    });
  } catch {
    // A missing table must not break the article page.
  }
}

export async function insertEdit({ cfg, fetchImpl, token, userId, slug, body }) {
  return rest('edit_proposals', {
    cfg, token, fetchImpl, method: 'POST', prefer: 'return=representation',
    body: { user_id: userId, article_slug: slug, body, status: 'pending' },
  });
}

export async function insertRequest({ cfg, fetchImpl, token, userId, topic }) {
  return rest('topic_requests', {
    cfg, token, fetchImpl, method: 'POST', prefer: 'return=representation',
    body: { user_id: userId, topic, status: 'pending' },
  });
}

export async function saveArticle({ cfg, fetchImpl, token, userId, slug }) {
  return rest('saved_articles', {
    cfg, token, fetchImpl, method: 'POST', prefer: 'return=representation',
    body: { user_id: userId, article_slug: slug },
  });
}

export async function accountHistory({ cfg, fetchImpl, token, userId }) {
  const q = `user_id=eq.${encodeURIComponent(userId)}`;
  const [edits, requests, saved] = await Promise.all([
    rest(`edit_proposals?${q}&select=id,article_slug,body,status,created_at&order=created_at.desc&limit=50`, { cfg, token, fetchImpl }),
    rest(`topic_requests?${q}&select=id,topic,status,created_at&order=created_at.desc&limit=50`, { cfg, token, fetchImpl }),
    rest(`saved_articles?${q}&select=article_slug,created_at&order=created_at.desc&limit=50`, { cfg, token, fetchImpl }),
  ]);
  return {
    edits: edits.ok && Array.isArray(edits.data) ? edits.data : [],
    requests: requests.ok && Array.isArray(requests.data) ? requests.data : [],
    saved: saved.ok && Array.isArray(saved.data) ? saved.data : [],
  };
}
