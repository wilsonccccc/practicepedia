// Anonymous usage: one structured line per MCP call, plus in-process daily totals.
// The IP is stored only as a salted SHA-256. The question and tool arguments are never stored.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const BOT_AGENTS = [
  /glama/i,
  /sentineloracle/i,
  /contextdog/i,
  /nulladrift/i,
  /agensus/i,
  /mcpqueen/i,
  /stackduke/i,
  /pulsemcp/i,
  /smithery/i,
];

const REAL_AGENTS = [
  /claude-user/i,
  /claude/i,
  /cursor/i,
  /vscode/i,
  /\bvs ?code\b/i,
  /visual studio code/i,
  /chatgpt/i,
  /openai/i,
];

/** 'bot', 'client', or 'unknown' from the User-Agent only. */
export function classifyAgent(userAgent) {
  const ua = String(userAgent || '');
  if (BOT_AGENTS.some((re) => re.test(ua))) return 'bot';
  if (REAL_AGENTS.some((re) => re.test(ua))) return 'client';
  return 'unknown';
}

export function hashIp(ip, salt) {
  return createHash('sha256').update(`${salt}\n${String(ip)}`).digest('hex');
}

export function usageSalt(env = process.env) {
  const set = String(env.CITE_USAGE_IP_SALT || '').trim();
  return set || randomBytes(32).toString('hex');
}

/** Constant-time bearer check. A missing token never matches. */
export function bearerMatches(header, token) {
  const expected = String(token || '');
  if (!expected) return false;
  const match = /^Bearer\s+(\S+)\s*$/.exec(String(header || ''));
  if (!match) return false;
  const got = Buffer.from(match[1]);
  const want = Buffer.from(expected);
  if (got.length !== want.length) return false;
  return timingSafeEqual(got, want);
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

function emptyDay() {
  return {
    calls: 0,
    errors: 0,
    latencies: [],
    ips: new Set(),
    tools: new Map(),
    clients: new Map(),
    bots: 0,
    clientsReal: 0,
    unknown: 0,
  };
}

/**
 * In-process totals for /admin/stats. Each record is also written as one
 * `usage ` line. There is no database on this service; the line is the durable copy.
 */
export class UsageStore {
  constructor({ salt, now = () => Date.now(), log = console.log, maxLatencies = 4000 } = {}) {
    if (!salt) throw new Error('usage salt is required');
    this.salt = salt;
    this.now = now;
    this.log = log;
    this.maxLatencies = maxLatencies;
    this.days = new Map();
    this.clientsByHash = new Map();
    this.clientsBySession = new Map();
  }

  hash(ip) {
    return hashIp(ip, this.salt);
  }

  rememberClient(ipHash, sessionId, info) {
    if (!info) return;
    const row = { name: info.name, version: info.version, at: this.now() };
    this.clientsByHash.set(ipHash, row);
    if (sessionId) this.clientsBySession.set(String(sessionId).slice(0, 200), row);
  }

  clientFor(ipHash, sessionId) {
    if (sessionId && this.clientsBySession.has(String(sessionId))) return this.clientsBySession.get(String(sessionId));
    return this.clientsByHash.get(ipHash) || null;
  }

  /**
   * Record one MCP call. `ip` is hashed before anything is kept or logged.
   * `tool` is the tool name only.
   */
  record({ ip, method, tool, userAgent, status, latencyMs, sessionId }) {
    const ipHash = this.hash(ip);
    const known = this.clientFor(ipHash, sessionId);
    const audience = classifyAgent(userAgent);
    const day = new Date(this.now()).toISOString().slice(0, 10);
    const row = this.days.get(day) || emptyDay();
    row.calls += 1;
    if (status >= 400) row.errors += 1;
    if (row.latencies.length < this.maxLatencies) row.latencies.push(Math.max(0, latencyMs | 0));
    row.ips.add(ipHash);
    if (tool) row.tools.set(tool, (row.tools.get(tool) || 0) + 1);
    if (known) {
      const key = `${known.name} ${known.version}`.trim();
      row.clients.set(key, (row.clients.get(key) || 0) + 1);
    }
    if (audience === 'bot') row.bots += 1;
    else if (audience === 'client') row.clientsReal += 1;
    else row.unknown += 1;
    this.days.set(day, row);
    this.prune();
    const line = {
      t: new Date(this.now()).toISOString(),
      method: String(method || '').slice(0, 80),
      tool: tool ? String(tool).slice(0, 80) : null,
      client: known ? known.name : null,
      client_version: known ? known.version : null,
      ua: String(userAgent || '').slice(0, 200),
      audience,
      ok: status < 400,
      status,
      ms: Math.max(0, latencyMs | 0),
      ip_hash: ipHash,
    };
    this.log(`usage ${JSON.stringify(line)}`);
    return line;
  }

  prune() {
    const cutoff = new Date(this.now());
    cutoff.setUTCDate(cutoff.getUTCDate() - 31);
    const keep = cutoff.toISOString().slice(0, 10);
    for (const day of this.days.keys()) if (day < keep) this.days.delete(day);
  }

  /** Totals for the last `days` UTC days, including today. */
  window(days) {
    const end = new Date(this.now());
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - (days - 1));
    const from = start.toISOString().slice(0, 10);
    const to = end.toISOString().slice(0, 10);
    let calls = 0;
    let errors = 0;
    let bots = 0;
    let real = 0;
    let unknown = 0;
    const ips = new Set();
    const tools = new Map();
    const clients = new Map();
    const latencies = [];
    for (const [day, row] of this.days) {
      if (day < from || day > to) continue;
      calls += row.calls;
      errors += row.errors;
      bots += row.bots;
      real += row.clientsReal;
      unknown += row.unknown;
      for (const ip of row.ips) ips.add(ip);
      for (const [name, n] of row.tools) tools.set(name, (tools.get(name) || 0) + n);
      for (const [name, n] of row.clients) clients.set(name, (clients.get(name) || 0) + n);
      latencies.push(...row.latencies);
    }
    const top = (map) => [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20)
      .map(([name, count]) => ({ name, count }));
    return {
      days,
      from,
      to,
      calls,
      errors,
      error_rate: calls ? Math.round((errors / calls) * 1000) / 1000 : 0,
      unique_ips: ips.size,
      p50_ms: percentile(latencies, 50),
      p95_ms: percentile(latencies, 95),
      tools: top(tools),
      clients: top(clients),
      audience: { bots, clients: real, unknown },
    };
  }

  summary() {
    return {
      storage: 'memory',
      note: 'Totals are for this process and reset on deploy. Each call is also one usage line in the logs.',
      windows: { '1': this.window(1), '7': this.window(7), '30': this.window(30) },
    };
  }
}
