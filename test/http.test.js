// The remote server: Streamable HTTP endpoints for each part and combined,
// health check, base path, per-request Jev key, and the rate limit.

import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setTransport } from '../src/core/http.js';
import { transport as mockNet, calls } from './mock-net.js';
import { createCiteHttpServer, RateLimiter, normaliseBasePath, clientIp } from '../src/http-server.js';

const servers = [];
after(() => Promise.all(servers.map((s) => new Promise((r) => s.close(r)))));

beforeEach(() => {
  setTransport(mockNet);
  calls.length = 0;
  delete process.env.TYPESAFE_API_KEY;
  delete process.env.JEV_API_KEY;
});

async function start(overrides = {}) {
  const s = createCiteHttpServer({ log: false, basePath: '/cite', perIpPerWindow: 100, globalPerWindow: 1000, clientIpSource: 'socket', ...overrides });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return `http://127.0.0.1:${s.address().port}`;
}

async function connect(url, headers = {}) {
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
  return client;
}

const rpc = (url, body, headers = {}) => fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('health answers at /health and under the base path, listing the endpoints', async () => {
  const base = await start();
  for (const p of ['/health', '/cite/health']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200);
    const h = await r.json();
    assert.equal(h.status, 'ok');
    assert.equal(h.access, 'free, no account');
    assert.equal(h.name, 'PracticePedia');
    assert.equal(h.version, '0.9.5');
    assert.ok('commit' in h);
    assert.deepEqual(h.endpoints, { all: '/cite/mcp', audit: '/cite/audit/mcp', tax: '/cite/tax/mcp', accounting: '/cite/accounting/mcp' });
  }
});

test('each part has its own endpoint, and /mcp serves all three with prefixed tool names', async () => {
  const base = await start();
  const names = async (path) => (await (await connect(base + path)).listTools()).tools.map((t) => t.name);

  const tax = await names('/cite/tax/mcp');
  assert.deepEqual(tax, ['research', 'get_source', 'verify_citation', 'status', 'taxpayer']);
  assert.ok((await names('/cite/audit/mcp')).includes('framework'));
  assert.ok((await names('/cite/accounting/mcp')).includes('filings'));

  const all = await names('/cite/mcp');
  for (const n of ['audit_research', 'tax_research', 'accounting_research', 'audit_framework', 'tax_status', 'accounting_status']) {
    assert.ok(all.includes(n), n);
  }
  assert.equal(new Set(all).size, all.length);
  assert.equal(all.length, 17);
  assert.ok(all.every((n) => /^(audit|tax|accounting)_/.test(n)));
});

test('a tool call works over HTTP on the combined endpoint', async () => {
  const base = await start();
  const client = await connect(base + '/cite/mcp');
  const r = await client.callTool({ name: 'tax_status', arguments: { topic_or_section: 'bonus depreciation', tax_year: 2026 } });
  assert.ok(!r.isError);
  assert.match(r.content[0].text, /bonus/i);
});

test('without a base path the endpoints sit at the root', async () => {
  const base = await start({ basePath: '' });
  const r = await rpc(base + '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal(r.status, 200);
  assert.equal((await fetch(base + '/cite/mcp', { method: 'POST' })).status, 404);
});

test('a caller can bring their own Jev key for one request; it is not logged', async () => {
  const base = await start({ log: true });
  const lines = [];
  const orig = console.log;
  console.log = (...a) => lines.push(a.join(' '));
  try {
    const client = await connect(base + '/cite/tax/mcp', { 'X-Jev-Key': 'caller-key-123' });
    await client.callTool({ name: 'research', arguments: { question: 'Can I deduct my home office?' } });
    const jevCall = calls.find((c) => c.url.includes('typesafe'));
    assert.equal(jevCall?.headers.Authorization, 'Bearer caller-key-123');

    calls.length = 0;
    const plain = await connect(base + '/cite/tax/mcp');
    await plain.callTool({ name: 'research', arguments: { question: 'Can I deduct my home office?' } });
    assert.ok(!calls.some((c) => c.url.includes('typesafe')), 'no key, no Jev call');
  } finally {
    console.log = orig;
  }
  assert.ok(lines.length > 0);
  assert.ok(lines.every((l) => !l.includes('caller-key-123')));
});

test('the server key still works when the caller brings none', async () => {
  process.env.TYPESAFE_API_KEY = 'server-key';
  const base = await start();
  const client = await connect(base + '/cite/tax/mcp');
  await client.callTool({ name: 'research', arguments: { question: 'Can I deduct my home office?' } });
  assert.equal(calls.find((c) => c.url.includes('typesafe'))?.headers.Authorization, 'Bearer server-key');
});

test('the per-address limit answers 429 with Retry-After', async () => {
  const base = await start({ perIpPerWindow: 2, perIpPerDay: 100, cheapPerMinute: 20 });
  const body = { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'tax_status', arguments: { topic_or_section: 'bonus', tax_year: 2026 } } };
  assert.equal((await rpc(base + '/cite/tax/mcp', body)).status, 200);
  const second = await rpc(base + '/cite/audit/mcp', body);
  assert.equal(second.status, 200);
  assert.equal(second.headers.get('ratelimit-remaining'), '0');
  const third = await rpc(base + '/cite/mcp', body);
  assert.equal(third.status, 429);
  assert.ok(Number(third.headers.get('retry-after')) >= 1);
  const err = await third.json();
  assert.equal(err.jsonrpc, '2.0');
  assert.equal(err.id, 9);
  assert.equal(err.error.code, -32029);
  assert.match(err.error.message, /Rate limit/);
  // Directory checks have their own allowance, and pages are not limited.
  assert.equal((await rpc(base + '/cite/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 200);
  assert.equal((await fetch(base + '/health')).status, 200);
  assert.equal((await fetch(base + '/llms.txt')).status, 200);
});

test('RateLimiter: per key, overall, and a new window resets', () => {
  let t = 0;
  const rl = new RateLimiter({ perKey: 2, global: 3, windowMs: 1000, now: () => t });
  assert.ok(rl.hit('a').ok);
  assert.ok(rl.hit('a').ok);
  assert.deepEqual([rl.hit('a').ok, rl.hit('a').scope], [false, 'ip']);
  assert.ok(rl.hit('b').ok);
  const busy = rl.hit('c');
  assert.deepEqual([busy.ok, busy.scope], [false, 'global']);
  t = 1000;
  assert.ok(rl.hit('a').ok);
});

test('client address: socket, first X-Forwarded-For entry, or a named header', () => {
  const req = { socket: { remoteAddress: '10.0.0.1' }, headers: { 'x-forwarded-for': '203.0.113.7, 10.1.1.1', 'cf-connecting-ip': '198.51.100.2' } };
  assert.equal(clientIp(req, 'socket'), '10.0.0.1');
  assert.equal(clientIp(req, 'xff-first'), '203.0.113.7');
  assert.equal(clientIp(req, 'cf-connecting-ip'), '198.51.100.2');
  assert.equal(clientIp({ socket: { remoteAddress: '10.0.0.1' }, headers: {} }, 'xff-first'), '10.0.0.1');
  assert.equal(clientIp({ ...req, headers: { ...req.headers, 'true-client-ip': '198.51.100.9' } }, 'render'), '198.51.100.9');
  assert.equal(clientIp(req, 'render'), '203.0.113.7');
});

test('GET on an endpoint is 405, an unknown path 404, bad JSON 400', async () => {
  const base = await start();
  assert.equal((await fetch(base + '/cite/mcp')).status, 405);
  assert.equal((await fetch(base + '/nope')).status, 404);
  assert.equal((await rpc(base + '/cite/mcp', '{not json')).status, 400);
  const pre = await fetch(base + '/cite/mcp', { method: 'OPTIONS' });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers'), /X-Jev-Key/);
});

test('base path is normalised and checked', () => {
  assert.equal(normaliseBasePath(''), '');
  assert.equal(normaliseBasePath('/'), '');
  assert.equal(normaliseBasePath('cite'), '/cite');
  assert.equal(normaliseBasePath('/cite/'), '/cite');
  assert.equal(normaliseBasePath('/audit/cite'), '/audit/cite');
  assert.throws(() => normaliseBasePath('/ci te'));
});
