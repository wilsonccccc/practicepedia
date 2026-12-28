// Limits on the remote server's own Jev key: per address per minute and per
// UTC day. Over a limit, routing falls back to keywords and the call still
// succeeds. A caller's own X-Jev-Key is never counted.

import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setTransport } from '../src/core/http.js';
import { transport as mockNet, calls } from './mock-net.js';
import { createCiteHttpServer, configFromEnv } from '../src/http-server.js';
import { JevBudget } from '../src/core/jev-budget.js';

const servers = [];
after(() => Promise.all(servers.map((s) => new Promise((r) => s.close(r)))));

beforeEach(() => {
  setTransport(mockNet);
  calls.length = 0;
  delete process.env.TYPESAFE_API_KEY;
  delete process.env.JEV_API_KEY;
});

async function start(overrides = {}) {
  const s = createCiteHttpServer({ log: false, basePath: '', perIpPerWindow: 100, globalPerWindow: 1000, clientIpSource: 'socket', ...overrides });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return `http://127.0.0.1:${s.address().port}`;
}

async function connect(url, headers = {}) {
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
  return client;
}

const jevCalls = () => calls.filter((c) => c.url.includes('typesafe'));
const ask = (client) => client.callTool({ name: 'research', arguments: { question: 'Can I deduct my home office?' } });
const textOf = (r) => r.content.map((c) => c.text || '').join('\n');

test('defaults: 10 server-key Jev calls a minute per address and 1000 a day', () => {
  const cfg = configFromEnv({});
  assert.equal(cfg.jevPerIpPerMinute, 10);
  assert.equal(cfg.jevPerDay, 1000);
  const set = configFromEnv({ CITE_JEV_PER_IP_PER_MINUTE: '3', CITE_JEV_PER_DAY: '50' });
  assert.equal(set.jevPerIpPerMinute, 3);
  assert.equal(set.jevPerDay, 50);
});

test('over the per-address limit, the call still succeeds and keywords route it', async () => {
  process.env.JEV_API_KEY = 'server-key';
  const client = await connect((await start({ jevPerIpPerMinute: 2, jevPerDay: 0 })) + '/tax/mcp');
  for (let i = 0; i < 2; i++) assert.ok(!(await ask(client)).isError);
  const before = jevCalls().length;
  assert.ok(before >= 1);
  const over = await ask(client);
  assert.ok(!over.isError, 'no error over the limit');
  assert.equal(jevCalls().length, before, 'no Jev call over the limit');
  assert.match(textOf(over), /X-Jev-Key/);
  assert.ok(!textOf(over).includes('server-key'));
});

test('the daily total caps server-key calls across addresses', async () => {
  process.env.TYPESAFE_API_KEY = 'server-key';
  const client = await connect((await start({ jevPerIpPerMinute: 0, jevPerDay: 1 })) + '/tax/mcp');
  await ask(client);
  const first = jevCalls().length;
  assert.equal(first, 1);
  const r = await ask(client);
  assert.ok(!r.isError);
  assert.equal(jevCalls().length, 1);
  assert.match(textOf(r), /daily limit/);
});

test("a caller's own X-Jev-Key skips the limits", async () => {
  process.env.JEV_API_KEY = 'server-key';
  const client = await connect((await start({ jevPerIpPerMinute: 1, jevPerDay: 1 })) + '/tax/mcp', { 'X-Jev-Key': 'caller-key-9' });
  for (let i = 0; i < 3; i++) await ask(client);
  const used = jevCalls();
  assert.equal(used.length, 3);
  assert.ok(used.every((c) => c.headers.Authorization === 'Bearer caller-key-9'));
});

test('health says whether a shared key is set and shows its limits, never the key', async () => {
  const base = await start({ jevPerIpPerMinute: 7, jevPerDay: 70 });
  let h = await (await fetch(base + '/health')).json();
  assert.equal(h.jev.shared_key, false);
  process.env.JEV_API_KEY = 'secret-server-key';
  const raw = await (await fetch(base + '/health')).text();
  h = JSON.parse(raw);
  assert.equal(h.jev.shared_key, true);
  assert.equal(h.jev.per_ip_per_minute, 7);
  assert.equal(h.jev.per_day, 70);
  assert.ok(!raw.includes('secret-server-key'));
});

test('JevBudget resets per minute and per UTC day', () => {
  let t = Date.parse('2026-12-05T23:59:00Z');
  const b = new JevBudget({ perIpPerMinute: 1, perDay: 2, now: () => t });
  assert.equal(b.take('a').ok, true);
  assert.deepEqual(b.take('a'), { ok: false, reason: 'ip' });
  assert.equal(b.take('b').ok, true);
  assert.deepEqual(b.take('c'), { ok: false, reason: 'day' });
  t += 61_000; // next minute and next UTC day
  assert.equal(b.take('a').ok, true);
  assert.equal(b.usage().used_today, 1);
});
