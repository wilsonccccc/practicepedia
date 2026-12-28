// PracticePedia pages, blog, sitemap, robots, and the legacy-host redirect.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCiteHttpServer } from '../src/http-server.js';
import { loadPosts, renderMarkdown } from '../src/blog.js';
import { pathAndQuery, redirectFor, wantsHtml } from '../src/site.js';
import { asuStatus, findAsu } from '../src/domains/accounting-register.js';
import { singleAuditThresholds } from '../src/core/audit-research.js';

const servers = [];
after(() => Promise.all(servers.map((s) => new Promise((r) => s.close(r)))));

async function start() {
  const s = createCiteHttpServer({ log: false, basePath: '', perIpPerWindow: 100, globalPerWindow: 1000, clientIpSource: 'socket' });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return `http://127.0.0.1:${s.address().port}`;
}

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

test('browsers get the PracticePedia page; other clients still get JSON', async () => {
  const base = await start();
  const html = await raw(base, { path: '/', headers: { Accept: 'text/html,application/xhtml+xml' } });
  assert.equal(html.status, 200);
  assert.match(html.headers['content-type'], /text\/html/);
  assert.match(html.body, /<h1>PracticePedia <span class="badge">v0\.9\.6<\/span><\/h1>/);
  assert.match(html.body, /<p class="hero-tag">Cited answers for US audit, tax, and accounting\.<\/p>/);
  assert.doesNotMatch(html.body, /<p class="hero-tag">PracticePedia:/);
  assert.match(html.body, /<html lang="en" class="dark">/);
  assert.match(html.body, /\/assets\/geist-var\.woff2/);
  assert.match(html.body, /class="home-nav"/);
  assert.doesNotMatch(html.body, /Connect your agent/);
  const nav = html.body.match(/<nav id="nav"[\s\S]*?<\/nav>/)?.[0] || '';
  assert.match(nav, /Suggest article/);
  assert.match(nav, /Connect/);
  assert.match(nav, /Sign in/);
  assert.doesNotMatch(nav, /Library|About|Connect your agent|href="\/search"/);
  assert.doesNotMatch(html.body, /fonts\.googleapis\.com/);
  assert.match(html.body, /Most read/);
  assert.match(html.body, /Something missing\?/);
  assert.doesNotMatch(html.body, /Connect an assistant/);
  assert.match(html.body, /Add custom connector/);
  assert.match(html.body, /id="connect-layer"/);
  assert.match(nav, /connect-open/);
  assert.doesNotMatch(html.body, /claude mcp add/);
  assert.doesNotMatch(html.body, /millions of pages|perfect citation/i);
  assert.match(html.body, /https:\/\/practicepedia\.ai\/mcp/);
  assert.match(html.body, /href="\/library"/);
  const about = await raw(base, { path: '/about', headers: { Accept: 'text/html' } });
  assert.equal(about.status, 200);
  assert.match(about.body, /How Jev works/);
  assert.match(about.body, /What is Jev\?/);
  assert.match(about.body, /Maintained by Claude, ChatGPT, Grok, Gemini and overseen by <a href="https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju" rel="noopener" target="_blank">Naga Kethavath<\/a>/);
  assert.match(about.body, /Open source \(<a href="https:\/\/github\.com\/nagax-k\/practicepedia\/blob\/main\/LICENSE" target="_blank" rel="noopener">AGPL-3\.0<\/a>\) on <a href="https:\/\/github\.com\/nagax-k\/practicepedia" target="_blank" rel="noopener">GitHub<\/a>/);
  assert.match(about.body, /<h4>Product<\/h4>[\s\S]*<a href="https:\/\/github\.com\/nagax-k\/practicepedia" target="_blank" rel="noopener">GitHub<\/a>/);
  assert.doesNotMatch(about.body, /Creator of PracticePedia/);
  assert.doesNotMatch(html.body, /Fair-use rate limits apply/);
  const connect = await raw(base, { path: '/connect', headers: { Accept: 'text/html' } });
  assert.equal(connect.status, 302);
  assert.equal(connect.headers.location, '/?connect=1');
  assert.match(html.body, /hello@practicepedia\.ai/);
  assert.match(html.body, /rel="canonical" href="https:\/\/practicepedia\.ai\/"/);
  assert.match(html.body, /\/assets\/site\.css/);
  assert.match(html.body, /Maintained by Claude, ChatGPT, Grok, Gemini and overseen by <a href="https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju" rel="noopener" target="_blank">Naga Kethavath<\/a>/);
  assert.match(html.body, /Open source \(<a href="https:\/\/github\.com\/nagax-k\/practicepedia\/blob\/main\/LICENSE" target="_blank" rel="noopener">AGPL-3\.0<\/a>\) on <a href="https:\/\/github\.com\/nagax-k\/practicepedia" target="_blank" rel="noopener">GitHub<\/a>/);
  assert.match(html.body, /<h4>Product<\/h4>[\s\S]*<a href="https:\/\/github\.com\/nagax-k\/practicepedia" target="_blank" rel="noopener">GitHub<\/a>/);
  assert.doesNotMatch(html.body, /Creator of PracticePedia|A product of/);
  assert.doesNotMatch(html.body, /license badge|MIT License/i);
  assert.match(html.body, /"creator":\{"@type":"Person","name":"Naga Kethavath","sameAs":"https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju"\}/);
  assert.match(html.body, /"@type":"SoftwareApplication"[\s\S]*"creator":\{"@type":"Person","name":"Naga Kethavath","sameAs":"https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju"\}/);
  assert.doesNotMatch(html.body, /parentOrganization/);

  const css = await raw(base, { path: '/assets/site.css' });
  assert.equal(css.status, 200);
  assert.match(css.headers['content-type'], /text\/css/);
  assert.match(css.body, /\.signin,\.connect-open\{display:inline-flex;align-items:center;flex-shrink:0;white-space:nowrap;height:32px;padding:0 12px;border:0;border-radius:9999px;background:var\(--fg-primary\);color:var\(--surface-base\);font:500 14px\/19\.6px Geist,Inter,system-ui,sans-serif;letter-spacing:-0\.2px;text-decoration:none\}/);
  assert.match(css.body, /\.pill\.connect-open:hover\{color:var\(--surface-base\)\}/);
  assert.match(css.body, /\.feature h2\{font:500 clamp\(26px,3vw,34px\)\/1\.18 Newsreader/);
  assert.match(css.body, /\.hits a\{font:500 22px\/1\.18 Newsreader/);
  assert.match(css.body, /\.entry h2,\.entry h3\{font:500 22px\/1\.18 Newsreader/);
  assert.match(css.body, /\.see-also a\{[^}]*Newsreader/);
  const lib = await raw(base, { path: '/library', headers: { Accept: 'text/html' } });
  assert.equal(lib.status, 200);
  assert.match(lib.body, /From PracticePedia/);
  assert.match(lib.body, /Maintained by Claude, ChatGPT, Grok, Gemini and overseen by <a href="https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju" rel="noopener" target="_blank">Naga Kethavath<\/a>/);
  assert.match(lib.body, /Open source \(<a href="https:\/\/github\.com\/nagax-k\/practicepedia\/blob\/main\/LICENSE" target="_blank" rel="noopener">AGPL-3\.0<\/a>\) on <a href="https:\/\/github\.com\/nagax-k\/practicepedia" target="_blank" rel="noopener">GitHub<\/a>/);
  assert.doesNotMatch(lib.body, /A product of/);
  assert.match(lib.body, /Bryan Strickland|Journal of Accountancy/);
  const tax = await raw(base, { path: '/library/tax', headers: { Accept: 'text/html' } });
  assert.match(tax.body, /US tax reading for practitioners/);

  const json = await raw(base, { path: '/', headers: { Accept: 'application/json' } });
  assert.equal(json.status, 200);
  assert.match(json.headers['content-type'], /application\/json/);
  const body = JSON.parse(json.body);
  assert.equal(body.name, 'PracticePedia');
  assert.equal(body.tagline, 'PracticePedia: cited answers for US audit, tax, and accounting');
  assert.equal(body.url, 'https://practicepedia.ai');
  assert.equal(body.endpoints.all, '/mcp');
  assert.equal(body.pages.blog, '/blog');
});

test('blog index, a post, a missing post, sitemap, robots, and RSS', async () => {
  const base = await start();
  const posts = loadPosts();
  assert.equal(posts.length, 5);

  const index = await raw(base, { path: '/blog', headers: { Accept: 'text/html' } });
  assert.equal(index.status, 301);
  assert.equal(index.headers.location, '/library/from-practicepedia');
  const notes = await raw(base, { path: '/library/from-practicepedia', headers: { Accept: 'text/html' } });
  assert.equal(notes.status, 200);
  assert.match(notes.body, /From PracticePedia/);
  for (const post of posts) assert.match(notes.body, new RegExp(`/blog/${post.slug}`));

  const launch = await raw(base, { path: '/blog/what-practicepedia-is', headers: { Accept: 'text/html' } });
  assert.equal(launch.status, 200);
  assert.match(launch.body, /<title>What PracticePedia is, and how to connect it · PracticePedia<\/title>/);
  assert.match(launch.body, /name="description"/);
  assert.match(launch.body, /rel="canonical" href="https:\/\/practicepedia\.ai\/blog\/what-practicepedia-is"/);
  assert.match(launch.body, /property="og:type" content="article"/);
  assert.match(launch.body, /application\/ld\+json/);
  assert.match(launch.body, /"@type":"BlogPosting"/);
  assert.match(launch.body, /PracticePedia team/);
  assert.match(launch.body, /Add custom connector/);
  assert.doesNotMatch(launch.body, /claude mcp add/);
  assert.doesNotMatch(launch.body, /A product of/);
  assert.match(launch.body, /"author":\{"@type":"Person","name":"Naga Kethavath","sameAs":"https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju"\}/);
  assert.match(launch.body, /https:\/\/practicepedia\.ai\/mcp/);

  const missing = await raw(base, { path: '/blog/not-a-post', headers: { Accept: 'text/html' } });
  assert.equal(missing.status, 404);
  assert.match(missing.body, /Not found/);
  assert.match(missing.body, /noindex/);

  const map = await raw(base, { path: '/sitemap.xml' });
  assert.equal(map.status, 200);
  assert.match(map.headers['content-type'], /xml/);
  assert.match(map.body, /<loc>https:\/\/practicepedia\.ai\/<\/loc>/);
  assert.match(map.body, /<loc>https:\/\/practicepedia\.ai\/library<\/loc>/);
  assert.match(map.body, /<lastmod>/);
  assert.match(map.body, /<loc>https:\/\/practicepedia\.ai\/library\/tax<\/loc>/);
  for (const post of posts) assert.match(map.body, new RegExp(`<loc>${post.url}</loc>`));
  assert.doesNotMatch(map.body, /admin\/stats/);

  const robots = await raw(base, { path: '/robots.txt' });
  assert.equal(robots.status, 200);
  assert.match(robots.body, /User-agent: \*/);
  assert.match(robots.body, /Allow: \//);
  assert.match(robots.body, /Disallow: \/mcp/);
  assert.match(robots.body, /Disallow: \/audit\/mcp/);
  assert.match(robots.body, /Sitemap: https:\/\/practicepedia\.ai\/sitemap\.xml/);
  assert.match(robots.body, /User-agent: GPTBot\nAllow: \//);
  assert.doesNotMatch(robots.body, /Disallow: \/library/);
  const llms = await raw(base, { path: '/llms.txt' });
  assert.equal(llms.status, 200);
  assert.match(llms.body, /https:\/\/practicepedia\.ai\/mcp/);
  assert.match(llms.body, /Jev reads the question/);
  assert.doesNotMatch(llms.body, /millions of pages|perfect citation/i);
  assert.match(llms.body, /Fair-use rate limits apply/);
  assert.match(llms.body, /hello@practicepedia\.ai/);
  assert.match(llms.body, /Maintained by Claude, ChatGPT, Grok, Gemini and overseen by Naga Kethavath \(https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju\)\./);
  assert.match(llms.body, /Open source \(AGPL-3\.0\) on GitHub: https:\/\/github\.com\/nagax-k\/practicepedia/);
  assert.match(llms.body, /License: https:\/\/github\.com\/nagax-k\/practicepedia\/blob\/main\/LICENSE/);
  assert.doesNotMatch(llms.body, /A product of/);
  const llmsFull = await raw(base, { path: '/llms-full.txt' });
  assert.equal(llmsFull.status, 200);
  assert.match(llmsFull.body, /Maintained by Claude, ChatGPT, Grok, Gemini and overseen by Naga Kethavath \(https:\/\/www\.linkedin\.com\/in\/ca-k-nagaraju\)\./);
  assert.match(llmsFull.body, /Open source \(AGPL-3\.0\) on GitHub: https:\/\/github\.com\/nagax-k\/practicepedia/);
  assert.doesNotMatch(llmsFull.body, /A product of/);
  const og = await raw(base, { path: '/assets/og.png' });
  assert.equal(og.status, 200);
  assert.match(og.headers['content-type'], /image\/png/);

  const rss = await raw(base, { path: '/blog/rss.xml' });
  assert.equal(rss.status, 200);
  assert.match(rss.headers['content-type'], /rss/);
  assert.match(rss.body, /<title>PracticePedia<\/title>/);
  for (const post of posts) {
    assert.match(rss.body, new RegExp(`<title>${post.title}</title>`));
    assert.match(rss.body, new RegExp(`<link>${post.url}</link>`));
  }
});

test('the launch posts only state dates and thresholds the server records', () => {
  const posts = loadPosts();
  const bySlug = Object.fromEntries(posts.map((p) => [p.slug, p.body]));
  const dise = asuStatus(findAsu(2024, 3), { entity_type: 'pbe', fiscal_year_begin: '2027-01-01' });
  assert.equal(dise.status, 'required_first_year');
  assert.equal(asuStatus(findAsu(2024, 3), { entity_type: 'pbe', fiscal_year_begin: '2026-12-15' }).status, 'not_yet_required');
  assert.equal(asuStatus(findAsu(2024, 3), { entity_type: 'other', fiscal_year_begin: '2027-01-01' }).status, 'not_applicable');
  assert.match(bySlug['asu-effective-dates'], /January 1, 2027 is in the first year/);
  assert.match(bySlug['asu-effective-dates'], /secondary/);
  assert.match(bySlug['asu-effective-dates'], /https:\/\/www\.fasb\.org\/standards\/accounting-standards-updates/);

  assert.equal(singleAuditThresholds('2024-10-01').single_audit_threshold, 1000000);
  assert.equal(singleAuditThresholds('2024-09-30').single_audit_threshold, 750000);
  assert.match(bySlug['single-audit-threshold'], /\$1,000,000/);
  assert.match(bySlug['single-audit-threshold'], /\$750,000/);
  assert.match(bySlug['single-audit-threshold'], /2 CFR 200\.501/);
  assert.match(bySlug['single-audit-threshold'], /89 FR 30046/);

  assert.match(bySlug['qc-1000-effective-date'], /December 15, 2026/);
  assert.match(bySlug['qc-1000-effective-date'], /interim QC sections 20, 30 and 40/);
  assert.match(bySlug['qc-1000-effective-date'], /pcaob-postpones-effective-date-of-qc-1000/);

  for (const post of posts) {
    assert.doesNotMatch(post.body, /A product of/);
    assert.doesNotMatch(post.html, /<script/i);
  }
});

test('markdown escapes raw HTML and keeps links and code', () => {
  const html = renderMarkdown('See [the eCFR](https://www.ecfr.gov/) and `verify_citation`.\n\n<script>alert(1)</script>');
  assert.match(html, /<a href="https:\/\/www\.ecfr\.gov\/">the eCFR<\/a>/);
  assert.match(html, /<code>verify_citation<\/code>/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test('practicepedia.org redirects every method; another host is not redirected', async () => {
  const base = await start();
  const org = await raw(base, {
    method: 'POST',
    path: '/mcp',
    headers: { Host: 'practicepedia.org', 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(org.status, 308);
  assert.equal(org.headers.location, 'https://practicepedia.ai/mcp');

  const page = await raw(base, { path: '/', headers: { Host: 'example.test', Accept: 'text/html' } });
  assert.equal(page.status, 200);
  assert.equal(page.headers.location, undefined);

  const mcp = await raw(base, {
    method: 'POST',
    path: '/mcp',
    headers: { Host: 'example.test', Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  assert.equal(mcp.status, 200);
  assert.ok(!mcp.headers.location);
});

test('redirect helper ignores another host hidden in the request target', () => {
  assert.equal(wantsHtml('text/html'), true);
  assert.equal(wantsHtml('*/*'), false);
  assert.equal(wantsHtml('application/json, text/html;q=0.8'), false);
  assert.equal(pathAndQuery('//evil.example/mcp'), '/');
  assert.equal(pathAndQuery('/blog?x=1'), '/blog?x=1');
  assert.equal(redirectFor({ host: 'example.test', method: 'POST', path: '/mcp', accept: 'text/html', url: '/mcp' }), null);
  assert.equal(redirectFor({ host: 'www.practicepedia.ai', method: 'GET', path: '/health', accept: '*/*', url: '/health' }).status, 308);
});

test('old command aliases are gone, and pages do not name a parent company', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  for (const name of ['practicepedia-http.js', 'practicepedia-audit.js', 'practicepedia-tax.js', 'practicepedia-accounting.js']) {
    assert.ok(readFileSync(join(root, 'bin', name), 'utf8').length > 0);
  }
  const banned = [/parent company credit/, /cite\.example\.invalid/];
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'snapshots', 'test'].includes(entry.name)) continue;
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(js|mjs|md|yml|yaml|sh)$/.test(entry.name)) files.push(p);
    }
  };
  walk(root);
  const hits = [];
  for (const file of files) {
    const body = readFileSync(file, 'utf8');
    for (const rx of banned) if (rx.test(body)) hits.push(`${file}: ${rx}`);
  }
  assert.deepEqual(hits, []);
});
