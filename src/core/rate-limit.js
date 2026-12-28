// Per-address limits for MCP calls that can reach a source.
// A token bucket allows a burst, then refills. A separate daily counter
// caps the calls that do real work. Directory checks (initialize, tools/list)
// use a higher bucket and do not spend the daily allowance.

/** JSON-RPC methods that only describe the server. They do not fetch a source. */
export const CHEAP_METHODS = new Set([
  'initialize',
  'notifications/initialized',
  'ping',
  'tools/list',
  'resources/list',
  'resources/templates/list',
  'prompts/list',
]);

/** What kind of limit a parsed body falls under. Unreadable bodies count as work. */
export function requestKind(body) {
  const msg = body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  const method = msg && typeof msg.method === 'string' ? msg.method : '';
  const id = msg && (msg.id === null || typeof msg.id === 'string' || typeof msg.id === 'number') ? msg.id : null;
  const tool = method === 'tools/call' && msg.params && typeof msg.params.name === 'string'
    ? msg.params.name.slice(0, 80)
    : null;
  return { method, id, tool, kind: CHEAP_METHODS.has(method) ? 'cheap' : 'work' };
}

/** Name and version from an initialize call. Nothing else from the body is kept. */
export function clientInfoOf(body) {
  if (!body || body.method !== 'initialize' || !body.params || typeof body.params !== 'object') return null;
  const info = body.params.clientInfo;
  if (!info || typeof info.name !== 'string' || !info.name.trim()) return null;
  return { name: info.name.trim().slice(0, 80), version: String(info.version ?? '').slice(0, 40) };
}

class Bucket {
  constructor({ perMinute, burst, now }) {
    this.perMinute = perMinute;
    this.capacity = burst > 0 ? burst : perMinute;
    this.ratePerSec = perMinute > 0 ? perMinute / 60 : 0;
    this.now = now;
    this.entries = new Map();
  }

  take(key) {
    if (!(this.perMinute > 0) || !(this.capacity > 0)) return { ok: true, remaining: null, retryAfterSec: 0 };
    const t = this.now();
    let entry = this.entries.get(key);
    if (!entry) entry = { tokens: this.capacity, updated: t };
    const elapsed = Math.max(0, t - entry.updated) / 1000;
    entry.tokens = Math.min(this.capacity, entry.tokens + elapsed * this.ratePerSec);
    entry.updated = t;
    if (entry.tokens < 1) {
      const retryAfterSec = Math.max(1, Math.ceil((1 - entry.tokens) / this.ratePerSec));
      this.entries.set(key, entry);
      return { ok: false, remaining: 0, retryAfterSec };
    }
    entry.tokens -= 1;
    this.entries.set(key, entry);
    return { ok: true, remaining: Math.floor(entry.tokens), retryAfterSec: 0 };
  }

  refund(key) {
    const entry = this.entries.get(key);
    if (!entry) return;
    entry.tokens = Math.min(this.capacity, entry.tokens + 1);
  }

  prune(maxAgeMs) {
    if (this.entries.size < 2000) return;
    const t = this.now();
    for (const [key, entry] of this.entries) {
      if (t - entry.updated > maxAgeMs) this.entries.delete(key);
    }
  }
}

function utcDay(t) {
  return new Date(t).toISOString().slice(0, 10);
}

function secondsUntilUtcMidnight(t) {
  const d = new Date(t);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - t) / 1000));
}

/**
 * Minute buckets (work, cheap, global) plus a per-address daily cap on work.
 * perMinute or perDay of 0 turns that cap off.
 */
export class McpLimiter {
  constructor({
    perMinute = 60,
    burst = 0,
    perDay = 1000,
    cheapPerMinute = 300,
    globalPerMinute = 600,
    now = () => Date.now(),
  } = {}) {
    this.perMinute = perMinute;
    this.perDay = perDay;
    this.cheapPerMinute = cheapPerMinute;
    this.now = now;
    this.work = new Bucket({ perMinute, burst: burst > 0 ? burst : perMinute, now });
    this.cheap = new Bucket({ perMinute: cheapPerMinute, burst: cheapPerMinute, now });
    this.global = new Bucket({ perMinute: globalPerMinute, burst: globalPerMinute, now });
    this.days = new Map();
    this.dayStamp = utcDay(now());
  }

  hit(ip, kind) {
    const t = this.now();
    const stamp = utcDay(t);
    if (stamp !== this.dayStamp) {
      this.dayStamp = stamp;
      this.days.clear();
    }
    this.work.prune(24 * 60 * 60 * 1000);
    const bucket = kind === 'cheap' ? this.cheap : this.work;
    if (kind !== 'cheap' && this.perDay > 0) {
      const used = this.days.get(ip) || 0;
      if (used >= this.perDay) {
        return {
          ok: false,
          scope: 'day',
          limit: this.perDay,
          remaining: 0,
          retryAfterSec: secondsUntilUtcMidnight(t),
        };
      }
    }
    const minute = bucket.take(ip);
    if (!minute.ok) {
      return {
        ok: false,
        scope: kind === 'cheap' ? 'cheap' : 'minute',
        limit: kind === 'cheap' ? this.cheapPerMinute : this.perMinute,
        remaining: 0,
        retryAfterSec: minute.retryAfterSec,
      };
    }
    const overall = this.global.take('all');
    if (!overall.ok) {
      bucket.refund(ip);
      return { ok: false, scope: 'global', limit: this.perMinute, remaining: minute.remaining, retryAfterSec: overall.retryAfterSec };
    }
    if (kind !== 'cheap' && this.perDay > 0) this.days.set(ip, (this.days.get(ip) || 0) + 1);
    return { ok: true, scope: null, limit: kind === 'cheap' ? this.cheapPerMinute : this.perMinute, remaining: minute.remaining, retryAfterSec: 0 };
  }
}
