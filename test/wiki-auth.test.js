// Article pages, and write endpoints that require a verified Supabase user.
// MCP stays anonymous.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createCiteHttpServer } from '../src/http-server.js';
import { setTransport } from '../src/core/http.js';
import { transport as mockNet } from './mock-net.js';

const servers = [];
after(() => Promise.all(servers.map((s) => new Promise((r) => s.close(r)))));

const SNAPSHOTS = fileURLToPath(new URL('../data/snapshots/', import.meta.url));

async function start(overrides = {}) {
  const s = createCiteHttpServer({
    log: false,
    basePath: '',
    perIpPerWindow: 100,
    globalPerWindow: 1000,
    clientIpSource: 'socket',
    authFetch: async (url, init = {}) => {
      const auth = String(init.headers?.Authorization || '');
      if (String(url).includes('/auth/v1/user')) {
        if (auth === 'Bearer good-token') {
          return { ok: true, status: 200, json: async () => ({ id: 'user-1', email: 'reader@example.com' }) };
        }
        return { ok: false, status: 401, json: async () => ({}) };
      }
      return { ok: true, status: 200, text: async () => '[]', json: async () => [] };
    },
    ...overrides,
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return `http://127.0.0.1:${s.address().port}`;
}

test('MCP tools/list stays open without a login', async () => {
  setTransport(mockNet);
  const base = await start();
  const res = await fetch(base + '/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.result.tools));
  assert.ok(body.result.tools.length > 0);
});

test('write endpoints reject a missing or invalid token', async () => {
  const base = await start();
  for (const path of ['/api/edits', '/api/requests', '/api/saved']) {
    const missing = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(missing.status, 401, path);
    const bad = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer nope' }, body: '{}' });
    assert.equal(bad.status, 401, path);
  }
  const account = await fetch(base + '/api/account');
  assert.equal(account.status, 401);
});

test('a verified user can propose an edit, and the proposal is sent as pending', async () => {
  const prev = process.env.PRACTICEPEDIA_SNAPSHOT_DIR;
  process.env.PRACTICEPEDIA_SNAPSHOT_DIR = SNAPSHOTS;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'publishable-test';
  const seen = [];
  try {
    const base = await start({
      authFetch: async (url, init = {}) => {
        const auth = String(init.headers?.Authorization || '');
        if (String(url).includes('/auth/v1/user')) {
          return auth === 'Bearer good-token'
            ? { ok: true, status: 200, json: async () => ({ id: 'user-1', email: 'reader@example.com' }) }
            : { ok: false, status: 401, json: async () => ({}) };
        }
        seen.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
        return { ok: true, status: 201, text: async () => '[]', json: async () => [] };
      },
    });
    const page = await fetch(base + '/wiki/usc-t26-s179', { headers: { Accept: 'text/html' } });
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Election to expense certain depreciable business assets/);
    assert.match(html, /IRC § 179/);
    assert.match(html, /uscode\.house\.gov/);

    const res = await fetch(base + '/api/edits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer good-token' },
      body: JSON.stringify({ slug: 'usc-t26-s179', body: 'The saved text should name the current dollar limit and cite the statute.' }),
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, 'pending');
    const insert = seen.find((row) => row.url.includes('edit_proposals') && row.body);
    assert.equal(insert.body.status, 'pending');
    assert.equal(insert.body.user_id, 'user-1');
    assert.equal(JSON.stringify(insert.body).includes('good-token'), false);
  } finally {
    if (prev === undefined) delete process.env.PRACTICEPEDIA_SNAPSHOT_DIR;
    else process.env.PRACTICEPEDIA_SNAPSHOT_DIR = prev;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
  }
});

test('search suggestions, the page alias, and a missing article follow the encyclopedia flows', async () => {
  const prev = process.env.PRACTICEPEDIA_SNAPSHOT_DIR;
  process.env.PRACTICEPEDIA_SNAPSHOT_DIR = SNAPSHOTS;
  try {
    const base = await start();
    const suggest = await fetch(base + '/api/suggest?q=depreciable');
    assert.equal(suggest.status, 200);
    const body = await suggest.json();
    assert.ok(body.suggestions.some((row) => row.slug === 'usc-t26-s179'));
    const alias = await fetch(base + '/page/usc-t26-s179', { redirect: 'manual' });
    assert.equal(alias.status, 302);
    assert.equal(alias.headers.get('location'), '/wiki/usc-t26-s179');
    const missing = await fetch(base + '/wiki/not-a-saved-article', { headers: { Accept: 'text/html' } });
    assert.equal(missing.status, 404);
    const html = await missing.text();
    assert.match(html, /Not yet written/);
    assert.match(html, /Suggest article/);
    assert.match(html, /Maintained by Claude, ChatGPT, Grok, Gemini and overseen by <a href="https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju" rel="noopener" target="_blank">Naga Kethavath<\/a>/);
    assert.match(html, /Open source \(<a href="https:\/\/github\.com\/nagax-k\/practicepedia\/blob\/main\/LICENSE" target="_blank" rel="noopener">AGPL-3\.0<\/a>\) on <a href="https:\/\/github\.com\/nagax-k\/practicepedia" target="_blank" rel="noopener">GitHub<\/a>/);
    assert.doesNotMatch(html, /A product of/);
    const home = await fetch(base + '/', { headers: { Accept: 'text/html' } });
    const page = await home.text();
    assert.match(page, /id="home-suggest"/);
    assert.match(page, /class="account-menu"/);
    assert.match(page, /id="feat-list"/);
    assert.match(page, /hero-book/);
    assert.match(page, /Section 179/);
    const article = await fetch(base + '/wiki/usc-t26-s179', { headers: { Accept: 'text/html' } });
    const articleHtml = await article.text();
    assert.match(articleHtml, /Contents/);
    assert.match(articleHtml, /See also/);
    assert.match(articleHtml, /href="#edit-form"/);
    const login = await fetch(base + '/login?next=/wiki/usc-t26-s179%23edit-form', { headers: { Accept: 'text/html' } });
    assert.match(await login.text(), /PP_NEXT/);
  } finally {
    if (prev === undefined) delete process.env.PRACTICEPEDIA_SNAPSHOT_DIR;
    else process.env.PRACTICEPEDIA_SNAPSHOT_DIR = prev;
  }
});

test('search finds a saved section, and the sitemap lists article pages', async () => {
  const prev = process.env.PRACTICEPEDIA_SNAPSHOT_DIR;
  process.env.PRACTICEPEDIA_SNAPSHOT_DIR = SNAPSHOTS;
  try {
    const base = await start();
    const search = await fetch(base + '/search?q=section%20179', { headers: { Accept: 'text/html' } });
    assert.equal(search.status, 200);
    assert.match(await search.text(), /\/wiki\/usc-t26-s179/);
    const map = await fetch(base + '/sitemap.xml');
    assert.match(await map.text(), /\/wiki\/usc-t26-s179/);
  } finally {
    if (prev === undefined) delete process.env.PRACTICEPEDIA_SNAPSHOT_DIR;
    else process.env.PRACTICEPEDIA_SNAPSHOT_DIR = prev;
  }
});
