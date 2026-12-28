// The snapshot job's network: an honest User-Agent, one request at a time
// per host with a pause between them, and robots.txt respected. No crawling:
// the job only opens the addresses its source lists name.

import { SOURCE_USER_AGENT } from '../domains/country.js';

const HTML = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
const DEFAULT_UA = process.env.SOURCE_MCP_USER_AGENT || SOURCE_USER_AGENT;

/** Disallow rules for "*" (or our agent) from a robots.txt body. */
export function parseRobots(body, agent = 'practicepedia') {
  const groups = [];
  let cur = null;
  for (const raw of String(body).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const k = m[1].toLowerCase();
    const v = m[2].trim();
    if (k === 'user-agent') {
      if (!cur || cur.rules.length) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(v.toLowerCase());
    } else if (cur && (k === 'disallow' || k === 'allow')) {
      cur.rules.push({ allow: k === 'allow', path: v });
    }
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== '*' && agent.toLowerCase().includes(a)));
  return (mine || groups.find((g) => g.agents.includes('*')) || { rules: [] }).rules;
}

/** Longest matching rule wins; an empty Disallow allows everything. */
export function robotsAllows(rules, path) {
  let best = null;
  for (const r of rules) {
    if (!r.path) continue;
    const rx = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (rx.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}

export function makeNet({ ua = DEFAULT_UA, delayMs = 1500, hostDelayMs = { 'pcaobus.org': 5000 }, fetchImpl = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const robots = new Map();
  const lastAt = new Map();

  async function polite(url) {
    const u = new URL(url);
    if (!robots.has(u.host)) {
      let rules = [];
      try {
        const r = await fetchImpl(`${u.protocol}//${u.host}/robots.txt`, { headers: { 'User-Agent': ua } });
        if (r.ok) rules = parseRobots(await r.text());
      } catch {
        rules = [];
      }
      robots.set(u.host, rules);
    }
    if (!robotsAllows(robots.get(u.host), u.pathname + u.search)) {
      const err = new Error(`robots.txt asks agents not to fetch ${u.pathname} (${u.host})`);
      err.url = url;
      err.robots = true;
      throw err;
    }
    const wait = (lastAt.get(u.host) || 0) + (hostDelayMs?.[u.host] ?? delayMs) - Date.now();
    if (wait > 0) await sleep(wait);
    lastAt.set(u.host, Date.now());
  }

  async function request(url, accept) {
    await polite(url);
    const res = await fetchImpl(url, { headers: { 'User-Agent': ua, Accept: accept, 'Accept-Language': 'en-US' }, redirect: 'follow' });
    if (!res.ok) {
      const server = res.headers?.get?.('server');
      const retryAfter = res.headers?.get?.('retry-after');
      const extra = [server && `server ${server}`, retryAfter && `retry-after ${retryAfter}`].filter(Boolean).join(', ');
      const err = new Error(`HTTP ${res.status} for ${url}${extra ? ` (${extra})` : ''}`);
      err.status = res.status;
      err.url = url;
      throw err;
    }
    return res;
  }

  async function safeRequest(url, accept) {
    try {
      return await request(url, accept);
    } catch (err) {
      if (err.status || err.robots || err.url) throw err;
      const e = new Error(`${err.message} for ${url}`);
      e.url = url;
      throw e;
    }
  }

  return {
    ua,
    text: async (url, accept = HTML) => (await safeRequest(url, accept)).text(),
    /** The body plus the date the server says the file last changed (YYYY-MM-DD or null). */
    textWithDate: async (url, accept = HTML) => {
      const res = await safeRequest(url, accept);
      const lm = res.headers?.get?.('last-modified');
      const d = lm ? new Date(lm) : null;
      return { text: await res.text(), lastModified: d && !isNaN(d) ? d.toISOString().slice(0, 10) : null };
    },
    bytes: async (url) => Buffer.from(await (await safeRequest(url, 'application/zip,application/octet-stream,*/*')).arrayBuffer()),
  };
}
