// Shared HTTP layer: timeouts, a small cache, an honest User-Agent, and a
// swappable transport so tests can run without network access.

import { SOURCE_USER_AGENT } from '../domains/country.js';

const DEFAULT_UA = process.env.SOURCE_MCP_USER_AGENT || SOURCE_USER_AGENT;

const cache = new Map(); // url -> { at, value }
const TTL_MS = Number(process.env.SOURCE_MCP_CACHE_TTL_MS || 60 * 60 * 1000);
const MAX_ENTRIES = 500;

let transport = async (url, init) => {
  const res = await fetch(url, init);
  const body = await res.text();
  return { status: res.status, url: res.url || url, headers: Object.fromEntries(res.headers), body };
};

/** Tests replace the network with a function (url, init) => {status, body, url?}. */
export function setTransport(fn) {
  transport = fn;
  cache.clear();
  inflight.clear();
}

export class SourceError extends Error {
  constructor(message, { status, url } = {}) {
    super(message);
    this.status = status;
    this.url = url;
  }
}

const inflight = new Map();

// The last outcome per source host (status code or error kind, never a body
// or a header), so /health shows which sources answer from this server.
const hostStatus = new Map();
function note(url, outcome) {
  let host;
  try { host = new URL(url).host; } catch { return; }
  hostStatus.set(host, { ...outcome, at: new Date().toISOString() });
}
export function sourceStatus() {
  return Object.fromEntries([...hostStatus.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export async function get(url, opts = {}) {
  if (!opts.noCache) {
    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
    if (inflight.has(url)) return inflight.get(url);
  }
  const p = fetchOnce(url, opts).finally(() => inflight.delete(url));
  inflight.set(url, p);
  return p;
}

async function fetchOnce(url, { headers = {}, timeoutMs = 15000 } = {}) {

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await transport(url, {
      // An honest client name; Accept and Accept-Language as for any page request.
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.8', ...headers },
      signal: controller.signal,
      redirect: 'follow',
    });
  } catch (err) {
    const kind = err.name === 'AbortError' ? 'timeout' : err.message;
    note(url, { ok: false, error: kind });
    throw new SourceError(`Request failed: ${kind}`, { url });
  } finally {
    clearTimeout(timer);
  }
  note(url, { ok: res.status < 400, status: res.status });
  if (res.status === 404) throw new SourceError('Not found', { status: 404, url });
  if (res.status >= 400) throw new SourceError(`HTTP ${res.status}`, { status: res.status, url });

  const value = { status: res.status, url: res.url || url, body: res.body };
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(url, { at: Date.now(), value });
  return value;
}

export async function getJson(url, opts = {}) {
  const r = await get(url, { ...opts, headers: { Accept: 'application/json', ...(opts.headers || {}) } });
  try {
    return JSON.parse(r.body);
  } catch {
    throw new SourceError('Response was not JSON', { url });
  }
}

export async function postJson(url, payload, { headers = {}, timeoutMs = 10000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await transport(url, {
      method: 'POST',
      headers: { 'User-Agent': DEFAULT_UA, 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (res.status >= 400) throw new SourceError(`HTTP ${res.status}`, { status: res.status, url });
    return JSON.parse(res.body);
  } finally {
    clearTimeout(timer);
  }
}
