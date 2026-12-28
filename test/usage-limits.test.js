// Per-address limits, the usage line, and the private stats page.

import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setTransport } from '../src/core/http.js';
import { transport as mockNet, calls } from './mock-net.js';
import { createCiteHttpServer } from '../src/http-server.js';
import { McpLimiter } from '../src/core/rate-limit.js';
import { UsageStore, classifyAgent, hashIp, bearerMatches } from '../src/core/usage.js';

const servers = [];
after(() => Promise.all(servers.map((s) => new Promise((r) => s.close(r)))));

beforeEach(() => {
  setTransport(mockNet);
  calls.length = 0;
});

async function start(overrides = {}) {
  const s = createCiteHttpServer({
    log: false,
    basePath: '',
    perIpPerWindow: 60,
    perIpPerDay: 1000,
    cheapPerMinute: 300,
    globalPerWindow: 1000,
    clientIpSource: 'xff-first',
    usageSalt: 'unit-salt',
    adminToken: 'admin-test-token',
    ...overrides,
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return `http://127.0.0.1:${s.address().port}`;
}

const rpc = (url, body, headers = {}) => fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'x-forwarded-for': '203.0.113.8', ...headers },
  body: JSON.stringify(body),
});

test('McpLimiter: burst, daily cap, cheap calls, and a new day', () => {
  let t = Date.parse('2026-12-10T12:00:00Z');
  const rl = new McpLimiter({ perMinute: 2, perDay: 3, cheapPerMinute: 4, globalPerMinute: 100, now: () => t });
  assert.ok(rl.hit('a', 'work').ok);
  assert.ok(rl.hit('a', 'work').ok);
  const minute = rl.hit('a', 'work');
  assert.equal(minute.ok, false);
  assert.equal(minute.scope, 'minute');
  assert.ok(minute.retryAfterSec >= 1);
  assert.ok(rl.hit('a', 'cheap').ok);
  t += 60_000;
  assert.ok(rl.hit('a', 'work').ok);
  const day = rl.hit('a', 'work');
  assert.equal(day.ok, false);
  assert.equal(day.scope, 'day');
  t = Date.parse('2026-12-11T00:00:01Z');
  assert.ok(rl.hit('a', 'work').ok);
});

test('usage line hashes the address and drops the question', () => {
  const lines = [];
  const store = new UsageStore({ salt: 'unit-salt', log: (line) => lines.push(line) });
  store.rememberClient(store.hash('203.0.113.8'), '', { name: 'Cursor', version: '1.0' });
  const recorded = store.record({
    ip: '203.0.113.8',
    method: 'tools/call',
    tool: 'tax_research',
    userAgent: 'Cursor/1.0',
    status: 200,
    latencyMs: 12,
    sessionId: '',
  });
  assert.equal(recorded.ip_hash, hashIp('203.0.113.8', 'unit-salt'));
  assert.equal(recorded.ip_hash.length, 64);
  assert.equal(recorded.client, 'Cursor');
  assert.equal(recorded.tool, 'tax_research');
  assert.equal(JSON.stringify(recorded).includes('203.0.113.8'), false);
  assert.equal(JSON.stringify(lines).includes('QUESTION'), false);
  assert.match(lines[0], /^usage \{/);
  const parsed = JSON.parse(lines[0].slice('usage '.length));
  assert.equal(parsed.ip_hash, recorded.ip_hash);
  assert.equal('arguments' in parsed, false);
  assert.equal(store.summary().windows['1'].unique_ips, 1);
  assert.equal(store.summary().windows['1'].tools[0].name, 'tax_research');
});

test('agents are split into directory bots and likely clients', () => {
  assert.equal(classifyAgent('Glama crawler'), 'bot');
  assert.equal(classifyAgent('SentinelOracle/1'), 'bot');
  assert.equal(classifyAgent('contextdogbot'), 'bot');
  assert.equal(classifyAgent('nulladrift'), 'bot');
  assert.equal(classifyAgent('Agensus'), 'bot');
  assert.equal(classifyAgent('mcpqueen'), 'bot');
  assert.equal(classifyAgent('stackduke'), 'bot');
  assert.equal(classifyAgent('Claude-User'), 'client');
  assert.equal(classifyAgent('Cursor/1.2'), 'client');
  assert.equal(classifyAgent('VS Code'), 'client');
  assert.equal(classifyAgent('ChatGPT-User'), 'client');
  assert.equal(classifyAgent('Mozilla/5.0'), 'unknown');
  assert.equal(bearerMatches('Bearer secret', 'secret'), true);
  assert.equal(bearerMatches('Bearer no', 'secret'), false);
  assert.equal(bearerMatches('', ''), false);
});

test('pages and directory checks stay up when source calls are limited', async () => {
  const base = await start({ perIpPerWindow: 10, perIpPerDay: 2, cheapPerMinute: 3 });
  const headers = { 'x-forwarded-for': '203.0.113.9' };
  for (const path of ['/health', '/', '/llms.txt', '/llms-full.txt', '/sitemap.xml', '/robots.txt', '/assets/site.css', '/.well-known/mcp.json']) {
    const first = await fetch(base + path, { headers });
    const second = await fetch(base + path, { headers });
    assert.notEqual(first.status, 429, path);
    assert.notEqual(second.status, 429, path);
  }
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  assert.equal((await rpc(base + '/mcp', list, headers)).status, 200);
  assert.equal((await rpc(base + '/mcp', list, headers)).status, 200);
  assert.equal((await rpc(base + '/mcp', list, headers)).status, 200);
  const blocked = await rpc(base + '/mcp', list, headers);
  assert.equal(blocked.status, 429);
  assert.match((await blocked.json()).error.message, /directory checks/);

  const call = { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'tax_status', arguments: { topic_or_section: 'bonus', tax_year: 2026 } } };
  assert.equal((await rpc(base + '/mcp', call, headers)).status, 200);
  assert.equal((await rpc(base + '/mcp', call, headers)).status, 200);
  const day = await rpc(base + '/mcp', call, headers);
  assert.equal(day.status, 429);
  assert.match((await day.json()).error.message, /a day/);
  assert.ok(Number(day.headers.get('retry-after')) >= 1);
});

test('a tool call logs a hash and the stats page hides itself', async () => {
  const lines = [];
  const orig = console.log;
  console.log = (line) => lines.push(String(line));
  let base;
  try {
    base = await start({ log: true });
    const headers = { 'x-forwarded-for': '203.0.113.50', 'user-agent': 'Cursor/1.0' };
    const init = await rpc(base + '/mcp', {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'Cursor', version: '1.0' } },
    }, headers);
    assert.equal(init.status, 200);
    const call = await rpc(base + '/mcp', {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'tax_research', arguments: { question: 'QUESTION-SHOULD-NOT-LEAK' } },
    }, headers);
    assert.equal(call.status, 200);
  } finally {
    console.log = orig;
  }
  const usageLines = lines.filter((line) => line.startsWith('usage '));
  assert.ok(usageLines.length >= 2);
  const joined = usageLines.join('\n');
  assert.equal(joined.includes('203.0.113.50'), false);
  assert.equal(joined.includes('QUESTION-SHOULD-NOT-LEAK'), false);
  assert.equal(joined.includes('arguments'), false);
  const parsed = usageLines.map((line) => JSON.parse(line.slice('usage '.length)));
  assert.ok(parsed.some((row) => row.tool === 'tax_research' && row.ip_hash === hashIp('203.0.113.50', 'unit-salt') && row.client === 'Cursor'));

  assert.equal((await fetch(base + '/admin/stats')).status, 404);
  assert.equal((await fetch(base + '/admin/stats', { headers: { Authorization: 'Bearer wrong' } })).status, 404);
  const page = await fetch(base + '/admin/stats', { headers: { Authorization: 'Bearer admin-test-token' } });
  assert.equal(page.status, 200);
  assert.match(page.headers.get('x-robots-tag'), /noindex/);
  const html = await page.text();
  assert.match(html, /noindex/);
  assert.match(html, /tax_research/);
  assert.equal(html.includes('203.0.113.50'), false);
  const json = await (await fetch(base + '/admin/stats?format=json', { headers: { Authorization: 'Bearer admin-test-token' } })).json();
  assert.ok(json.windows['1'].calls >= 2);
  assert.equal(json.windows['1'].unique_ips, 1);
  assert.equal(json.windows['7'].unique_ips, 1);
  assert.ok(json.windows['1'].audience.clients >= 1);
});
