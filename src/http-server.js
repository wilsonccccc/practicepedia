// PracticePedia over the network: MCP Streamable HTTP, free and open.
//
// One Node process serves every part:
//   {base}/audit/mcp       PracticePedia: Audit
//   {base}/tax/mcp         PracticePedia: Tax
//   {base}/accounting/mcp  PracticePedia: Accounting
//   {base}/mcp             all three on one server, tool names prefixed
//                          audit_, tax_ and accounting_
//   /health, {base}/health health check
//
// No account and no auth for now. A per-IP limit and an overall limit keep the
// government sources and the host from being hammered. A caller may bring
// their own Jev key in the X-Jev-Key header; it is used for that request only
// and is never logged, stored or echoed back.
//
// Stateless: every POST gets a fresh server and transport, so any number of
// instances can run behind a load balancer.

import { sourceStatus } from './core/http.js';
import { summary as snapshotSummary } from './core/snapshots.js';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { citeAudit, citeTax, citeAccounting, citeAll } from './servers.js';
import { VERSION, BUILD_COMMIT } from './core/server.js';
import { withRequestContext } from './core/context.js';
import { JevBudget } from './core/jev-budget.js';
import { McpLimiter, clientInfoOf, requestKind } from './core/rate-limit.js';
import { UsageStore, bearerMatches, usageSalt } from './core/usage.js';
import { renderAdminStats } from './admin-stats.js';
import { CANONICAL_ORIGIN, PRODUCT_NAME, SUPPORTED_COUNTRIES, TAGLINE } from './domains/country.js';
import { loadPosts, robotsTxt, rssXml, sitemapXml } from './blog.js';
import { digestRss, issuesCached } from './digest.js';
import { renderIssue, renderPrivacy, renderSubscribe, renderUnsubscribe } from './digest-pages.js';
import { redirectFor, wantsHtml } from './site.js';
import { libraryRss, llmsFullTxt, llmsTxt, renderDesignHome, renderDesignNotFound, renderDesignPost, renderLibrary } from './design-pages.js';
import { article, suggestArticles, validSlug } from './wiki.js';
import { renderAccount, renderArticle, renderLogin, renderMissingArticle, renderSearch, renderWikiHome, wikiSitemapEntries } from './wiki-pages.js';
import { accountHistory, approvedEdits, bearerToken, insertEdit, insertRequest, recordView, saveArticle, supabaseConfig, userFromToken, viewCounts } from './accounts.js';
import { confirmSubscribe, createSubscribeLimiter, requestSubscribe, subscribeConfig, unsubscribeContact } from './subscribe.js';

const ASSET_DIR = join(dirname(fileURLToPath(import.meta.url)), '../public/assets');
const ASSET_TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2' };

const PARTS = {
  audit: { name: `${PRODUCT_NAME}: Audit`, make: citeAudit },
  tax: { name: `${PRODUCT_NAME}: Tax`, make: citeTax },
  accounting: { name: `${PRODUCT_NAME}: Accounting`, make: citeAccounting },
};

const num = (v, dflt) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? dflt : Number(v));

/** Normalise a base path: '' or '/cite' (leading slash, no trailing slash). */
export function normaliseBasePath(p) {
  if (!p || p === '/') return '';
  const s = ('/' + String(p).trim()).replace(/\/+/g, '/').replace(/\/$/, '');
  if (!/^(\/[A-Za-z0-9._~-]+)+$/.test(s)) throw new Error(`CITE_BASE_PATH must look like "/cite", got "${p}"`);
  return s;
}

/** Settings from the environment, with defaults for a small free service. */
export function configFromEnv(env = process.env) {
  return {
    basePath: normaliseBasePath(env.CITE_BASE_PATH || ''),
    perIpPerWindow: num(env.CITE_RATE_LIMIT_PER_MINUTE, 60),
    perIpPerDay: num(env.CITE_RATE_LIMIT_PER_DAY, 1000),
    burst: num(env.CITE_RATE_LIMIT_BURST, 0),
    cheapPerMinute: num(env.CITE_RATE_LIMIT_CHEAP_PER_MINUTE, 300),
    globalPerWindow: num(env.CITE_RATE_LIMIT_GLOBAL_PER_MINUTE, 600),
    windowMs: num(env.CITE_RATE_LIMIT_WINDOW_MS, 60_000),
    // Where the caller's IP comes from. 'socket' (direct), 'xff-first' (left-most
    // X-Forwarded-For), 'render' (True-Client-IP, else left-most X-Forwarded-For;
    // the default when RENDER is set), or the name of one header.
    clientIpSource: (env.CITE_CLIENT_IP_SOURCE || (env.RENDER ? 'render' : 'socket')).toLowerCase(),
    usageSalt: String(env.CITE_USAGE_IP_SALT || '').trim(),
    adminToken: String(env.ADMIN_TOKEN || '').trim(),
    maxBodyBytes: num(env.CITE_MAX_BODY_BYTES, 256 * 1024),
    // Limits on the server's own Jev key (JEV_API_KEY). 0 means no limit.
    // A caller's own X-Jev-Key is never counted.
    jevPerIpPerMinute: num(env.CITE_JEV_PER_IP_PER_MINUTE, 10),
    jevPerDay: num(env.CITE_JEV_PER_DAY, 1000),
    log: env.CITE_LOG !== '0',
  };
}

/** Fixed-window counter: one bucket per key, plus one overall. */
export class RateLimiter {
  constructor({ perKey, global, windowMs, now = () => Date.now() }) {
    Object.assign(this, { perKey, global, windowMs, now });
    this.windowStart = now();
    this.counts = new Map();
    this.total = 0;
  }

  /** Count one request for key. Returns { ok, limit, remaining, retryAfterSec, scope }. */
  hit(key) {
    const t = this.now();
    if (t - this.windowStart >= this.windowMs) {
      this.windowStart = t;
      this.counts.clear();
      this.total = 0;
    }
    const retryAfterSec = Math.max(1, Math.ceil((this.windowStart + this.windowMs - t) / 1000));
    const used = this.counts.get(key) || 0;
    if (this.perKey > 0 && used >= this.perKey) return { ok: false, limit: this.perKey, remaining: 0, retryAfterSec, scope: 'ip' };
    if (this.global > 0 && this.total >= this.global) return { ok: false, limit: this.perKey, remaining: Math.max(0, this.perKey - used), retryAfterSec, scope: 'global' };
    this.counts.set(key, used + 1);
    this.total += 1;
    return { ok: true, limit: this.perKey, remaining: this.perKey > 0 ? this.perKey - used - 1 : null, retryAfterSec, scope: null };
  }
}

function headerValue(req, name) {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v || '').trim();
}

export function clientIp(req, source) {
  const socket = req.socket?.remoteAddress || 'unknown';
  const xff = () => headerValue(req, 'x-forwarded-for').split(',')[0].trim();
  if (source === 'socket') return socket;
  if (source === 'render') return headerValue(req, 'true-client-ip').split(',')[0].trim() || xff() || socket;
  if (source === 'xff-first') return xff() || socket;
  return headerValue(req, source) || socket;
}

/** The caller's own Jev key, if they sent a plausible one. */
function jevKeyFrom(req) {
  const v = req.headers['x-jev-key'];
  const key = (Array.isArray(v) ? v[0] : v || '').trim();
  return key && key.length <= 512 && /^[\x21-\x7e]+$/.test(key) ? key : null;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID, X-Jev-Key',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, Mcp-Protocol-Version, RateLimit-Limit, RateLimit-Remaining, Retry-After',
  'Access-Control-Max-Age': '86400',
};

function sendJson(res, status, body, headers = {}) {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS, ...headers });
  res.end(JSON.stringify(body));
}

function sendBody(res, status, body, contentType, { method = 'GET', cache = 'public, max-age=300' } = {}) {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': contentType, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff', ...CORS });
  res.end(method === 'HEAD' ? undefined : body);
}
const rpcError = (code, message, id = null) => ({ jsonrpc: '2.0', error: { code, message }, id: id ?? null });

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** The endpoints, with full paths, for /health and the README. */
export function endpoints(basePath) {
  return {
    all: `${basePath}/mcp`,
    ...Object.fromEntries(Object.keys(PARTS).map((p) => [p, `${basePath}/${p}/mcp`])),
  };
}

/**
 * Build the HTTP server (not yet listening).
 * @param {Partial<ReturnType<typeof configFromEnv>>} [overrides]
 */
export function createCiteHttpServer(overrides = {}) {
  const { subscribe: subscribeOverrides = {}, authFetch = fetch, ...rest } = overrides;
  const cfg = { ...configFromEnv(), ...rest };
  const subCfg = subscribeOverrides.config || subscribeConfig(subscribeOverrides.env || process.env);
  const subFetch = subscribeOverrides.fetchImpl || globalThis.fetch;
  const subLimiter = subscribeOverrides.limiter || createSubscribeLimiter();
  if (!cfg.usageSalt) {
    cfg.usageSalt = usageSalt();
    if (cfg.log) console.warn('CITE_USAGE_IP_SALT is not set. Address hashes change when the process restarts.');
  }
  const limiter = new McpLimiter({
    perMinute: cfg.perIpPerWindow,
    burst: cfg.burst,
    perDay: cfg.perIpPerDay,
    cheapPerMinute: cfg.cheapPerMinute,
    globalPerMinute: cfg.globalPerWindow,
    now: cfg.now,
  });
  const usage = new UsageStore({ salt: cfg.usageSalt, now: cfg.now, log: cfg.log ? console.log : () => {} });
  const jevBudget = new JevBudget({ perIpPerMinute: cfg.jevPerIpPerMinute, perDay: cfg.jevPerDay, now: cfg.now });
  const serverJevKey = () => Boolean(process.env.TYPESAFE_API_KEY || process.env.JEV_API_KEY);
  const routes = new Map([[`${cfg.basePath}/mcp`, { name: PRODUCT_NAME, make: citeAll }]]);
  for (const [id, part] of Object.entries(PARTS)) routes.set(`${cfg.basePath}/${id}/mcp`, part);
  const healthPaths = new Set(['/health', `${cfg.basePath}/health`]);

  const posts = loadPosts();
  const digestIssues = issuesCached();
  const health = () => ({
    status: 'ok',
    name: PRODUCT_NAME,
    tagline: TAGLINE,
    version: VERSION,
    commit: BUILD_COMMIT,
    url: CANONICAL_ORIGIN,
    countries: SUPPORTED_COUNTRIES,
    endpoints: endpoints(cfg.basePath),
    pages: { home: '/', blog: '/blog', digest: '/digest', rss: '/blog/rss.xml', digest_rss: '/digest/rss.xml', sitemap: '/sitemap.xml', robots: '/robots.txt' },
    access: 'free, no account',
    rate_limit: {
      per_ip: cfg.perIpPerWindow,
      per_ip_per_day: cfg.perIpPerDay,
      cheap_per_minute: cfg.cheapPerMinute,
      overall: cfg.globalPerWindow,
      window_seconds: Math.round(cfg.windowMs / 1000),
    },
    // Whether a shared key is set (never the key) and its limits; X-Jev-Key skips them.
    jev: { shared_key: serverJevKey(), ...jevBudget.usage(), own_key_header: 'X-Jev-Key' },
    // Last answer from each source host since the server started (status only).
    sources: sourceStatus(),
    snapshots: snapshotSummary(),
  });

  async function handle(req, res) {
    const path = new URL(req.url, 'http://x').pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      return res.end();
    }
    const redir = redirectFor({ host: req.headers.host, method: req.method, path, accept: req.headers.accept, url: req.url });
    if (redir) {
      res.writeHead(redir.status, { Location: redir.location, 'Cache-Control': 'no-store', ...CORS });
      return res.end();
    }
    if (healthPaths.has(path) && (req.method === 'GET' || req.method === 'HEAD')) return sendJson(res, 200, health());
    if ((req.method === 'GET' || req.method === 'HEAD') && (path === '/admin/stats' || path === `${cfg.basePath}/admin/stats`)) {
      return adminStats(req, res);
    }
    if (req.method === 'POST' && (path === '/api/subscribe' || path === '/api/unsubscribe')) {
      return subscribePost(req, res, path);
    }
    if (path === '/api/suggest' && (req.method === 'GET' || req.method === 'HEAD')) {
      const q = new URL(req.url, 'http://127.0.0.1').searchParams.get('q') || '';
      return sendJson(res, 200, { suggestions: suggestArticles(q) });
    }
    if (path === '/api/auth-config' && (req.method === 'GET' || req.method === 'HEAD')) {
      const cfgAuth = supabaseConfig();
      return sendJson(res, 200, { url: cfgAuth.url, key: cfgAuth.key, google: cfgAuth.google });
    }
    if (path === '/api/edits' || path === '/api/requests' || path === '/api/saved' || path === '/api/account') {
      return accountApi(req, res, path);
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && await servePage(path, req)) return;

    async function servePage(pagePath, request) {
      const method = request.method;
      if (pagePath === '/robots.txt') return sendBody(res, 200, robotsTxt(cfg.basePath), 'text/plain; charset=utf-8', { method }), true;
      if (pagePath === '/sitemap.xml') {
        const libraryDate = digestIssues[0]?.published || posts[0]?.date;
        const extra = [
          { loc: `${CANONICAL_ORIGIN}/library`, lastmod: libraryDate },
          { loc: `${CANONICAL_ORIGIN}/library/tax`, lastmod: libraryDate },
          { loc: `${CANONICAL_ORIGIN}/library/audit`, lastmod: libraryDate },
          { loc: `${CANONICAL_ORIGIN}/library/accounting`, lastmod: libraryDate },
          { loc: `${CANONICAL_ORIGIN}/library/from-practicepedia`, lastmod: posts[0]?.date },
          { loc: `${CANONICAL_ORIGIN}/subscribe`, lastmod: libraryDate },
          { loc: `${CANONICAL_ORIGIN}/privacy` },
          ...digestIssues.map((issue) => ({ loc: issue.url, lastmod: issue.published })),
          ...wikiSitemapEntries(),
        ];
        return sendBody(res, 200, sitemapXml(posts, extra), 'application/xml; charset=utf-8', { method }), true;
      }
      if (pagePath.startsWith('/assets/')) {
        const name = pagePath.slice('/assets/'.length);
        if (!/^[\w.-]+$/.test(name)) return false;
        const ext = name.slice(name.lastIndexOf('.'));
        if (!ASSET_TYPES[ext]) return false;
        try {
          const file = readFileSync(join(ASSET_DIR, name));
          return sendBody(res, 200, file, ASSET_TYPES[ext], { method }), true;
        } catch {
          return false;
        }
      }
      if (pagePath === '/blog/rss.xml') return sendBody(res, 200, rssXml(posts), 'application/rss+xml; charset=utf-8', { method }), true;
      if (pagePath === '/digest/rss.xml') return sendBody(res, 200, digestRss(digestIssues), 'application/rss+xml; charset=utf-8', { method }), true;
      if (pagePath === '/feed.xml') return sendBody(res, 200, libraryRss(), 'application/rss+xml; charset=utf-8', { method }), true;
      if (pagePath === '/llms.txt') return sendBody(res, 200, llmsTxt(), 'text/plain; charset=utf-8', { method }), true;
      if (pagePath === '/llms-full.txt') return sendBody(res, 200, llmsFullTxt(), 'text/plain; charset=utf-8', { method }), true;
      if (pagePath === '/blog') {
        res.writeHead(301, { Location: '/library/from-practicepedia', 'Cache-Control': 'public, max-age=3600', ...CORS });
        res.end();
        return true;
      }
      if (pagePath === '/digest') {
        const tag = new URL(request.url, 'http://127.0.0.1').searchParams.get('tag');
        const dest = tag === 'tax' || tag === 'audit' || tag === 'accounting' ? `/library/${tag}` : '/library';
        res.writeHead(301, { Location: dest, 'Cache-Control': 'public, max-age=3600', ...CORS });
        res.end();
        return true;
      }
      if (pagePath === '/library' || pagePath === '/library/') return sendBody(res, 200, renderLibrary({ area: 'all' }), 'text/html; charset=utf-8', { method }), true;
      if (pagePath === '/library/tax') return sendBody(res, 200, renderLibrary({ area: 'tax' }), 'text/html; charset=utf-8', { method }), true;
      if (pagePath === '/library/audit') return sendBody(res, 200, renderLibrary({ area: 'audit' }), 'text/html; charset=utf-8', { method }), true;
      if (pagePath === '/library/accounting') return sendBody(res, 200, renderLibrary({ area: 'accounting' }), 'text/html; charset=utf-8', { method }), true;
      if (pagePath === '/library/from-practicepedia') return sendBody(res, 200, renderLibrary({ area: 'ours' }), 'text/html; charset=utf-8', { method }), true;
      const issueMatch = pagePath.match(/^\/digest\/(\d+)$/);
      if (issueMatch) {
        const issue = digestIssues.find((i) => i.number === Number(issueMatch[1]));
        const html = issue ? renderIssue(issue) : renderDesignNotFound();
        return sendBody(res, issue ? 200 : 404, html, 'text/html; charset=utf-8', { method }), true;
      }
      if (pagePath === '/subscribe') {
        const status = new URL(request.url, 'http://127.0.0.1').searchParams.get('status') || '';
        return sendBody(res, 200, renderSubscribe({ status }), 'text/html; charset=utf-8', { method }), true;
      }
      if (pagePath === '/privacy') return sendBody(res, 200, renderPrivacy(), 'text/html; charset=utf-8', { method }), true;
      if (pagePath === '/unsubscribe') {
        const token = new URL(request.url, 'http://127.0.0.1').searchParams.get('token') || '';
        return sendBody(res, 200, renderUnsubscribe({ token }), 'text/html; charset=utf-8', { method }), true;
      }
      if (pagePath === '/api/subscribe/confirm') {
        const token = new URL(request.url, 'http://127.0.0.1').searchParams.get('token') || '';
        const result = await confirmSubscribe({ token, cfg: subCfg, fetchImpl: subFetch });
        const status = result.body.configured === false ? 'unavailable' : (result.body.error || 'confirmed');
        res.writeHead(303, { Location: `/subscribe?status=${encodeURIComponent(status)}`, 'Cache-Control': 'no-store', ...CORS });
        res.end();
        return true;
      }
      const slug = pagePath.match(/^\/blog\/([a-z0-9-]+)$/);
      if (slug) {
        const post = posts.find((p) => p.slug === slug[1]);
        const html = post ? renderDesignPost(post) : renderDesignNotFound();
        return sendBody(res, post ? 200 : 404, html, 'text/html; charset=utf-8', { method }), true;
      }
      if (pagePath === '/about') return sendBody(res, 200, renderDesignHome(), 'text/html; charset=utf-8', { method }), true;
      if (pagePath === '/connect') {
        res.writeHead(302, { Location: '/?connect=1', 'Cache-Control': 'no-store', ...CORS });
        res.end();
        return true;
      }
      if (pagePath === '/search') {
        const q = new URL(request.url, 'http://127.0.0.1').searchParams.get('q') || '';
        return sendBody(res, 200, renderSearch(q), 'text/html; charset=utf-8', { method }), true;
      }
      if (pagePath === '/login') {
        const next = new URL(request.url, 'http://127.0.0.1').searchParams.get('next') || '';
        return sendBody(res, 200, renderLogin(next), 'text/html; charset=utf-8', { method, cache: 'no-store' }), true;
      }
      const alias = pagePath.match(/^\/page\/([a-z0-9][a-z0-9.-]{0,120})$/);
      if (alias) {
        res.writeHead(302, { Location: `/wiki/${alias[1]}`, 'Cache-Control': 'no-store', ...CORS });
        res.end();
        return true;
      }
      if (pagePath === '/account') return sendBody(res, 200, renderAccount(), 'text/html; charset=utf-8', { method, cache: 'no-store' }), true;
      const wiki = pagePath.match(/^\/wiki\/([a-z0-9][a-z0-9.-]{0,120})$/);
      if (wiki) {
        const row = article(wiki[1]);
        if (!row) return sendBody(res, 404, renderMissingArticle(wiki[1]), 'text/html; charset=utf-8', { method }), true;
        const cfgAuth = supabaseConfig();
        const [edits, views] = await Promise.all([
          approvedEdits({ cfg: cfgAuth, fetchImpl: authFetch, slug: row.slug }),
          viewCounts({ cfg: cfgAuth, fetchImpl: authFetch }),
        ]);
        recordView(row.slug, { cfg: cfgAuth, fetchImpl: authFetch });
        return sendBody(res, 200, renderArticle(row, { edits, views: views.get(row.slug) || 0 }), 'text/html; charset=utf-8', { method }), true;
      }
      const home = pagePath === '/' || pagePath === (cfg.basePath || '/');
      if (!home) return false;
      if (wantsHtml(request.headers.accept)) {
        const cfgAuth = supabaseConfig();
        const [edits, views] = await Promise.all([
          approvedEdits({ cfg: cfgAuth, fetchImpl: authFetch }),
          viewCounts({ cfg: cfgAuth, fetchImpl: authFetch }),
        ]);
        sendBody(res, 200, await renderWikiHome({ edits, views }), 'text/html; charset=utf-8', { method });
      } else {
        sendJson(res, 200, {
          ...health(),
          tagline: TAGLINE,
          docs: 'Add one of the endpoints to an MCP client as a remote server (Streamable HTTP). No key needed. Pages for people: / and /blog.',
        });
      }
      return true;
    }

    async function subscribePost(request, response, pagePath) {
      let fields = {};
      try {
        const raw = await readBody(request, cfg.maxBodyBytes);
        const type = String(request.headers['content-type'] || '');
        fields = type.includes('application/json') ? JSON.parse(raw || '{}') : Object.fromEntries(new URLSearchParams(raw));
      } catch {
        return sendJson(response, 400, { ok: false, error: 'bad-body', message: 'Could not read that form.' });
      }
      const limited = subLimiter.hit(clientIp(request, cfg.clientIpSource));
      if (!limited.ok) {
        return finishSubscribe(request, response, { status: 429, body: { ok: false, error: 'limited', message: 'Too many tries from this network. Wait and try again.' } });
      }
      const result = pagePath === '/api/unsubscribe'
        ? await unsubscribeContact({ token: fields.token, cfg: subCfg, fetchImpl: subFetch })
        : await requestSubscribe({
          email: fields.email,
          consent: fields.consent,
          honeypot: fields.company_website,
          cfg: subCfg,
          fetchImpl: subFetch,
        });
      return finishSubscribe(request, response, result);
    }

    async function accountApi(request, response, pagePath) {
      const cfgAuth = supabaseConfig();
      if (request.method === 'GET' && pagePath === '/api/account') {
        const user = await userFromToken(bearerToken(request.headers.authorization), { cfg: cfgAuth, fetchImpl: authFetch });
        if (!user) return sendJson(response, 401, { error: 'Sign in required.' });
        const history = await accountHistory({ cfg: cfgAuth, fetchImpl: authFetch, token: bearerToken(request.headers.authorization), userId: user.id });
        return sendJson(response, 200, { email: user.email, ...history });
      }
      if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' }, { Allow: 'GET, POST' });
      const user = await userFromToken(bearerToken(request.headers.authorization), { cfg: cfgAuth, fetchImpl: authFetch });
      if (!user) return sendJson(response, 401, { error: 'Sign in required.' });
      let body = {};
      try {
        body = JSON.parse(await readBody(request, cfg.maxBodyBytes) || '{}');
      } catch {
        return sendJson(response, 400, { error: 'Could not read that request.' });
      }
      const token = bearerToken(request.headers.authorization);
      if (pagePath === '/api/edits') {
        const slug = String(body.slug || '');
        const text = String(body.body || '').trim();
        if (!validSlug(slug) || !article(slug)) return sendJson(response, 400, { error: 'Unknown article.' });
        if (text.length < 20 || text.length > 4000) return sendJson(response, 400, { error: 'Write between 20 and 4000 characters.' });
        const saved = await insertEdit({ cfg: cfgAuth, fetchImpl: authFetch, token, userId: user.id, slug, body: text });
        return sendJson(response, saved.ok ? 200 : 502, saved.ok ? { ok: true, status: 'pending' } : { error: 'Could not save that proposal.' });
      }
      if (pagePath === '/api/requests') {
        const topic = String(body.topic || '').trim();
        if (topic.length < 3 || topic.length > 200) return sendJson(response, 400, { error: 'Name a topic between 3 and 200 characters.' });
        const saved = await insertRequest({ cfg: cfgAuth, fetchImpl: authFetch, token, userId: user.id, topic });
        return sendJson(response, saved.ok ? 200 : 502, saved.ok ? { ok: true, status: 'pending' } : { error: 'Could not save that request.' });
      }
      const slug = String(body.slug || '');
      if (!validSlug(slug) || !article(slug)) return sendJson(response, 400, { error: 'Unknown article.' });
      const saved = await saveArticle({ cfg: cfgAuth, fetchImpl: authFetch, token, userId: user.id, slug });
      return sendJson(response, saved.ok ? 200 : 502, saved.ok ? { ok: true } : { error: 'Could not save that article.' });
    }

    function notFound() {
      return sendJson(res, 404, { error: 'Not found', endpoints: endpoints(cfg.basePath) });
    }

    function adminStats(request, response) {
      if (!bearerMatches(request.headers.authorization, cfg.adminToken)) return notFound();
      const summary = usage.summary();
      const format = new URL(request.url, 'http://127.0.0.1').searchParams.get('format');
      const hidden = { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' };
      if (format === 'json') return sendJson(response, 200, summary, hidden);
      if (response.headersSent) return;
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...hidden, ...CORS });
      response.end(request.method === 'HEAD' ? undefined : renderAdminStats(summary));
    }

    function finishSubscribe(request, response, result) {
      if (String(request.headers.accept || '').includes('application/json')) return sendJson(response, result.status, result.body);
      const status = result.body.configured === false ? 'unavailable'
        : result.body.error === 'invalid-email' || result.body.error === 'consent' ? 'invalid'
        : result.body.error === 'limited' ? 'limited'
        : result.body.error === 'expired' ? 'expired'
        : result.body.error === 'bad-token' ? 'bad-token'
        : result.body.error ? 'failed'
        : result.body.message && result.body.message.startsWith('You are unsubscribed') ? 'unsubscribed'
        : 'sent';
      const dest = status === 'unsubscribed' ? '/unsubscribe' : '/subscribe';
      response.writeHead(303, { Location: `${dest}?status=${status}`, 'Cache-Control': 'no-store', ...CORS });
      response.end();
    }

    const route = routes.get(path);
    if (!route) return notFound();
    if (req.method !== 'POST') {
      // Stateless server: no SSE stream to resume and no session to delete.
      return sendJson(res, 405, rpcError(-32000, 'Method not allowed. Send MCP requests with POST.'), { Allow: 'POST, OPTIONS' });
    }

    const ip = clientIp(req, cfg.clientIpSource);
    const sessionId = headerValue(req, 'mcp-session-id');
    const userAgent = headerValue(req, 'user-agent');
    res.citeUsage = { ip, method: '', tool: null, sessionId, userAgent };

    let body;
    let parseError = null;
    try {
      const raw = await readBody(req, cfg.maxBodyBytes);
      body = raw ? JSON.parse(raw) : undefined;
    } catch (err) {
      parseError = err;
      body = undefined;
    }

    const kind = requestKind(parseError ? null : body);
    const ipHash = usage.hash(ip);
    res.citeUsage.method = kind.method;
    res.citeUsage.tool = kind.tool;
    if (!parseError) {
      const info = clientInfoOf(body);
      if (info) usage.rememberClient(ipHash, sessionId, info);
    }
    const verdict = limiter.hit(ipHash, kind.kind);
    const limitHeaders = verdict.limit > 0 ? { 'RateLimit-Limit': String(verdict.limit), 'RateLimit-Remaining': String(verdict.remaining ?? 0) } : {};
    if (!verdict.ok) {
      const wait = `Try again in ${verdict.retryAfterSec} seconds.`;
      const msg = verdict.scope === 'day'
        ? `Rate limit reached: ${cfg.perIpPerDay} source requests a day from one address. ${wait}`
        : verdict.scope === 'minute'
          ? `Rate limit reached: ${cfg.perIpPerWindow} source requests a minute from one address. ${wait}`
          : verdict.scope === 'cheap'
            ? `Rate limit reached: ${cfg.cheapPerMinute} directory checks a minute from one address. ${wait}`
            : `${PRODUCT_NAME} is busy. ${wait}`;
      return sendJson(res, 429, rpcError(-32029, msg, kind.id), { ...limitHeaders, 'Retry-After': String(verdict.retryAfterSec) });
    }
    if (parseError) {
      return parseError.status === 413
        ? sendJson(res, 413, rpcError(-32600, 'Request body too large.', kind.id))
        : sendJson(res, 400, rpcError(-32700, 'Parse error: the body is not valid JSON.', kind.id));
    }
    for (const [k, v] of Object.entries({ ...CORS, ...limitHeaders })) res.setHeader(k, v);

    const server = route.make();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await withRequestContext({ jevKey: jevKeyFrom(req), clientIp: ip, jevBudget }, async () => {
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    });
  }

  const httpServer = http.createServer((req, res) => {
    const started = Date.now();
    res.on('finish', () => {
      // Method, path and status only: never headers, keys or bodies.
      if (cfg.log) console.log(`${req.method} ${req.url.split('?')[0]} ${res.statusCode} ${Date.now() - started}ms`);
      if (res.citeUsage) {
        usage.record({ ...res.citeUsage, status: res.statusCode, latencyMs: Date.now() - started });
      }
    });
    handle(req, res).catch((err) => {
      if (cfg.log) console.error('request failed:', err?.message || err);
      sendJson(res, 500, rpcError(-32603, 'Internal error.'));
    });
  });
  httpServer.requestTimeout = 120_000;
  httpServer.headersTimeout = 30_000;
  return Object.assign(httpServer, { citeConfig: cfg });
}
