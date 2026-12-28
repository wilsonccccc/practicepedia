// Digest files, pages, and the double opt-in list (Resend is mocked).

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createCiteHttpServer } from '../src/http-server.js';
import { DIGEST_TAGS, issueProblems, loadIssues } from '../src/digest.js';
import { confirmSubscribe, readToken, requestSubscribe, signToken, subscribeConfig, unsubscribeContact } from '../src/subscribe.js';

const servers = [];
after(() => Promise.all(servers.map((s) => new Promise((r) => s.close(r)))));

function raw(base, { method = 'GET', path = '/', headers = {}, body } = {}) {
  const u = new URL(base);
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: u.hostname, port: u.port, path, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function start(subscribe) {
  const s = createCiteHttpServer({ log: false, basePath: '', perIpPerWindow: 1000, globalPerWindow: 1000, clientIpSource: 'socket', subscribe });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return `http://127.0.0.1:${s.address().port}`;
}

const cfg = subscribeConfig({
  RESEND_API_KEY: 're_test_secret',
  RESEND_AUDIENCE_ID: 'seg_test',
  RESEND_FROM: 'PracticePedia <hello@practicepedia.ai>',
});

test('issue 1 matches the schema and only uses recent, tagged, https items', () => {
  const issues = loadIssues();
  assert.equal(issues.length, 1);
  assert.equal(issues[0].number, 1);
  assert.ok(issues[0].items.length >= 8 && issues[0].items.length <= 12);
  const floor = '2026-10-10';
  for (const item of issues[0].items) {
    assert.ok(item.published >= floor && item.published <= '2026-12-09', item.id);
    assert.ok(item.url.startsWith('https://'));
    assert.ok(item.tags.every((tag) => DIGEST_TAGS.includes(tag)));
    const { url, ...rest } = issues[0];
    assert.equal(issueProblems({ ...rest, items: [item] }).length, 0);
  }
  assert.ok(issueProblems({ number: 0, title: 'x', published: 'nope', intro: 'short', items: [] }).length > 0);
});

test('digest pages, filters, issue permalink, sitemap, and RSS', async () => {
  const base = await start();
  const index = await raw(base, { path: '/digest', headers: { Accept: 'text/html' } });
  assert.equal(index.status, 301);
  assert.equal(index.headers.location, '/library');
  const library = await raw(base, { path: '/library', headers: { Accept: 'text/html' } });
  assert.match(library.body, /Bryan Strickland/);
  assert.match(library.body, /ItemList/);

  const audit = await raw(base, { path: '/digest?tag=audit', headers: { Accept: 'text/html' } });
  assert.equal(audit.status, 301);
  assert.equal(audit.headers.location, '/library/audit');
  const auditPage = await raw(base, { path: '/library/audit', headers: { Accept: 'text/html' } });
  assert.match(auditPage.body, /pcaobus\.org/);

  const ai = await raw(base, { path: '/digest?tag=ai', headers: { Accept: 'text/html' } });
  assert.equal(ai.status, 301);
  assert.equal(ai.headers.location, '/library');

  const issue = await raw(base, { path: '/digest/1', headers: { Accept: 'text/html' } });
  assert.equal(issue.status, 200);
  assert.match(issue.body, /PublicationIssue/);
  assert.match(issue.body, /Clearly trivial is doing a lot of work/);
  assert.equal((await raw(base, { path: '/digest/99' })).status, 404);

  const map = await raw(base, { path: '/sitemap.xml' });
  assert.match(map.body, /<lastmod>/);
  assert.match(map.body, /<loc>https:\/\/practicepedia\.ai\/digest\/1<\/loc>/);
  assert.match(map.body, /<loc>https:\/\/practicepedia\.ai\/privacy<\/loc>/);

  const rss = await raw(base, { path: '/digest/rss.xml' });
  assert.match(rss.headers['content-type'], /rss/);
  assert.match(rss.body, /PracticePedia Digest/);
  assert.match(rss.body, /pcaob-publishes-staff-guidance|pcaobus\.org/);

  const privacy = await raw(base, { path: '/privacy', headers: { Accept: 'text/html' } });
  assert.match(privacy.body, /we do not sell it/i);
  const sub = await raw(base, { path: '/subscribe', headers: { Accept: 'text/html' } });
  assert.match(sub.body, /confirmation link/);
});

test('signup without Resend env fails calmly', async () => {
  const base = await start({ env: {} });
  const res = await raw(base, {
    method: 'POST',
    path: '/api/subscribe',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ada@firm.example', consent: 'yes' }),
  });
  assert.equal(res.status, 503);
  const body = JSON.parse(res.body);
  assert.equal(body.configured, false);
  assert.match(body.message, /not open yet/);
});

test('double opt-in sends mail first and adds the contact only after confirm', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init: { ...init, body: init.body } });
    return { ok: true, status: 200, json: async () => ({ id: 'msg_1' }) };
  };
  const asked = await requestSubscribe({
    email: 'Ada@Firm.example',
    consent: 'yes',
    cfg,
    fetchImpl,
  });
  assert.equal(asked.status, 200);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/emails$/);
  const mail = JSON.parse(calls[0].init.body);
  assert.equal(mail.to[0], 'ada@firm.example');
  assert.match(mail.text, /\/api\/subscribe\/confirm\?token=/);
  assert.match(mail.text, /\/unsubscribe\?token=/);
  assert.doesNotMatch(JSON.stringify(calls), /\/contacts/);

  const token = new URL(mail.text.match(/https:\S+/)[0]).searchParams.get('token');
  const confirmed = await confirmSubscribe({ token, cfg, fetchImpl });
  assert.equal(confirmed.status, 200);
  const contact = calls.find((c) => c.url.endsWith('/contacts'));
  assert.ok(contact);
  assert.deepEqual(JSON.parse(contact.init.body), {
    email: 'ada@firm.example',
    unsubscribed: false,
    segments: [{ id: 'seg_test' }],
  });

  const unsubToken = new URL(mail.text.match(/https:\S+unsubscribe\S+/)[0]).searchParams.get('token');
  const removed = await unsubscribeContact({ token: unsubToken, cfg, fetchImpl });
  assert.equal(removed.status, 200);
  const patch = calls.find((c) => c.init.method === 'PATCH');
  assert.match(patch.url, /contacts\/ada%40firm\.example/);
  assert.equal(JSON.parse(patch.init.body).unsubscribed, true);
});

test('honeypot, bad email, bad token, and the rate limit', async () => {
  const calls = [];
  const fetchImpl = async () => {
    calls.push(1);
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const quiet = await requestSubscribe({ email: 'ada@firm.example', consent: 'yes', honeypot: 'http://spam', cfg, fetchImpl });
  assert.equal(quiet.status, 200);
  assert.equal(calls.length, 0);
  assert.equal((await requestSubscribe({ email: 'not-an-email', consent: 'yes', cfg, fetchImpl })).status, 400);
  assert.equal((await requestSubscribe({ email: 'ada@firm.example', consent: '', cfg, fetchImpl })).status, 400);
  assert.equal((await confirmSubscribe({ token: 'nope', cfg, fetchImpl })).body.error, 'bad-token');
  const expired = signToken({ e: 'ada@firm.example', p: 'confirm', exp: 1 }, cfg.secret);
  assert.equal((await confirmSubscribe({ token: expired, cfg, fetchImpl })).body.error, 'expired');
  assert.equal(readToken(signToken({ e: 'a@b.co', p: 'confirm', exp: Date.now() + 1000 }, cfg.secret), 'other').ok, false);

  const base = await start({
    config: cfg,
    fetchImpl,
    limiter: { hit: () => ({ ok: false, retryAfterSec: 10 }) },
  });
  const limited = await raw(base, {
    method: 'POST',
    path: '/api/subscribe',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ada@firm.example', consent: 'yes' }),
  });
  assert.equal(limited.status, 429);
});
