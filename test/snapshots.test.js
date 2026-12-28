// The nightly snapshot job and the read path that uses its saved copies.
// All network traffic is fake; the legal text is placeholder wording.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { save, load, versions, summary, savedAsOf } from '../src/core/snapshots.js';
import { listZip, readZipEntry } from '../src/snapshot/zip.js';
import { sections, releasePoint, uslmText } from '../src/snapshot/uslm.js';
import { parseRobots, robotsAllows, makeNet } from '../src/snapshot/net.js';
import { runSnapshot } from '../src/snapshot/run.js';
import { extractCitations } from '../src/core/cite.js';
import { cfrSections, irsPages, olrcZipLinks, pcaobLinksFor, rankPcaobPages, ecfrSections } from '../src/snapshot/sources.js';
import { setTransport } from '../src/core/http.js';
import { transport } from './mock-net.js';
import * as pcaob from '../src/sources/pcaob.js';
import * as govinfo from '../src/sources/govinfo.js';
import * as ecfr from '../src/sources/ecfr.js';
import * as irs from '../src/sources/irs.js';

const LONG = (s) => s + ' Placeholder text.'.repeat(10);
let dir;
const prevEnv = { ...process.env };
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'snap-'));
  process.env.PRACTICEPEDIA_SNAPSHOT_DIR = dir;
  process.env.PRACTICEPEDIA_USC_SECTIONS = '';
});
after(() => {
  for (const k of ['PRACTICEPEDIA_SNAPSHOT_DIR', 'PRACTICEPEDIA_USC_SECTIONS']) {
    if (prevEnv[k] === undefined) delete process.env[k];
    else process.env[k] = prevEnv[k];
  }
});

// ---------- the store ----------

test('save writes a dated version only when the text changes, and load picks the version in force on a date', () => {
  const d = mkdtempSync(join(tmpdir(), 'store-'));
  const rec = (t) => ({ citation: 'X', title: 'X', url: 'https://example.gov/x', text: LONG(t) });
  assert.equal(save('irs', 'p1', rec('first'), { date: '2026-01-01', dir: d }), 'new');
  assert.equal(save('irs', 'p1', rec('first'), { date: '2026-02-01', dir: d }), 'same');
  assert.equal(save('irs', 'p1', rec('second'), { date: '2026-03-01', dir: d }), 'changed');
  const files = readdirSync(join(d, 'irs', 'p1')).sort();
  assert.deepEqual(files, ['2026-01-01.json', '2026-03-01.json', 'index.json'], 'an unchanged text writes no new file');
  assert.equal(versions('irs', 'p1', d).last_checked, '2026-03-01');

  const early = load('irs', 'p1', { asOf: '2026-02-15', dir: d });
  assert.match(early.text, /^first/);
  assert.equal(early.version_date, '2026-01-01');
  assert.equal(early.superseded_on, '2026-03-01');
  assert.match(savedAsOf(early), /text as of 2026-01-01.*replaced by a newer version on 2026-03-01/);
  assert.match(load('irs', 'p1', { dir: d }).text, /^second/);
  assert.equal(load('irs', 'p1', { asOf: '2025-12-31', dir: d }), null, 'nothing saved before the first version');
  assert.equal(load('fasb', 'x', { dir: d }), null);
});

test('licensed text is never stored, and empty pages are refused', () => {
  const d = mkdtempSync(join(tmpdir(), 'store-'));
  assert.throws(() => save('pcaob', 'x', { url: 'https://asc.fasb.org/606', text: LONG('x') }, { dir: d }), /never stored/);
  assert.throws(() => save('irs', 'x', { url: 'https://www.aicpa-cima.com/x', text: LONG('x') }, { dir: d }), /never stored/);
  assert.throws(() => save('irs', 'x', { url: 'https://www.irs.gov/x', text: 'short' }, { dir: d }), /No text/);
  assert.throws(() => save('fasb', 'x', { url: 'https://x.gov', text: LONG('x') }, { dir: d }), /Unknown snapshot source/);
});

// ---------- zip, USLM and robots ----------

function makeZip(name, data) {
  const comp = deflateRawSync(data);
  const nameBuf = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(comp.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(comp.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  const cdStart = local.length + nameBuf.length + comp.length;
  const cd = Buffer.concat([central, nameBuf]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(cdStart, 16);
  return Buffer.concat([local, nameBuf, comp, cd, end]);
}

const USLM = `<?xml version="1.0"?><uscDoc><meta><docPublicationName>Online@119-43</docPublicationName></meta><main>
<section identifier="/us/usc/t26/s179"><num value="179">§ 179.</num><heading>Election to expense certain depreciable business assets</heading>
<subsection identifier="/us/usc/t26/s179/a"><num value="a">(a)</num><heading>Treatment as expenses</heading><content>Placeholder statute text: a taxpayer may elect to treat the cost of section 179 property as an expense &amp; deduct it.</content></subsection>
<notes><note>Editorial note that must not appear.</note></notes></section>
<section identifier="/us/usc/t26/s199A"><num value="199A">§ 199A.</num><heading>Qualified business income</heading><content>Placeholder text on qualified business income of a pass-through owner, long enough to keep.</content></section>
</main></uscDoc>`;

test('zip reading and USLM parsing give the sections as printed, without notes', () => {
  const zip = makeZip('usc26.xml', Buffer.from(USLM));
  assert.deepEqual(listZip(zip).map((e) => e.name), ['usc26.xml']);
  const xml = readZipEntry(zip, /usc26\.xml$/).toString('utf8');
  assert.equal(xml, USLM);
  assert.equal(releasePoint(xml), 'Public Law 119-43');
  assert.equal(releasePoint('', 'xml_usc26@118-200.zip'), 'Public Law 118-200');
  const s = sections(xml, { title: 26, wanted: ['179'] });
  assert.equal(s.length, 1);
  assert.equal(s[0].heading, 'Election to expense certain depreciable business assets');
  assert.match(s[0].text, /^§179\. /);
  assert.match(s[0].text, /\(a\) Treatment as expenses/);
  assert.match(s[0].text, /expense & deduct/);
  assert.doesNotMatch(s[0].text, /Editorial note/);
  assert.equal(sections(xml, { title: 26 }).length, 2, 'no list means every section');
  assert.doesNotMatch(uslmText('<x><note>n</note>keep</x>'), /\bn\b/);
});

test('robots.txt rules: our group or *, longest match wins', () => {
  const rules = parseRobots('User-agent: *\nDisallow: /private\nAllow: /private/ok\n\nUser-agent: other\nDisallow: /');
  assert.equal(robotsAllows(rules, '/public'), true);
  assert.equal(robotsAllows(rules, '/private/x'), false);
  assert.equal(robotsAllows(rules, '/private/ok/x'), true);
  assert.equal(robotsAllows(parseRobots('User-agent: *\nDisallow:'), '/a'), true);
  const mine = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: PracticePedia\nDisallow: /x');
  assert.equal(robotsAllows(mine, '/a'), true);
  assert.equal(robotsAllows(mine, '/x'), false);
});

// ---------- the job, with a fake network ----------

const PCAOB_PAGE = (n) => `<html><h1>AS ${n}: Placeholder standard</h1><main>${LONG(`AS ${n} .01 Placeholder standard text on the auditor's responsibilities. `).repeat(4)}</main></html>`;
const IRS_PAGE = (t) => `<html><h1>${t}</h1><main>${LONG(`${t}: placeholder guidance text on depreciation and expensing. `).repeat(2)}</main></html>`;
const ECFR_XML = (s) => `<DIV8 N="${s}"><HEAD>§ ${s} Placeholder heading.</HEAD><P>${LONG('(a) Placeholder regulation text.')}</P></DIV8>`;

function fakeFetch({ robots = {}, refuse = [] } = {}) {
  const seen = [];
  const zip = makeZip('usc26.xml', Buffer.from(USLM));
  const res = (status, body, lastModified) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (h) => (h.toLowerCase() === 'last-modified' ? lastModified || null : null) },
    text: async () => (Buffer.isBuffer(body) ? body.toString('utf8') : body),
    arrayBuffer: async () => { const b = Buffer.isBuffer(body) ? body : Buffer.from(body); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); },
  });
  const fn = async (url, init) => {
    seen.push({ url, ua: init?.headers?.['User-Agent'] });
    const u = new URL(url);
    if (u.pathname === '/robots.txt') return robots[u.host] ? res(200, robots[u.host]) : res(404, '');
    if (refuse.some((h) => u.host.includes(h))) return res(403, 'Forbidden');
    if (u.host === 'pcaobus.org') return res(200, PCAOB_PAGE(u.pathname.match(/AS(\d+)/)[1]));
    if (u.host === 'uscode.house.gov' && u.pathname.endsWith('download.html')) return res(200, '<p>current through Public Law 119-43</p><a href="releasepoints/us/pl/119/43/xml_usc26@119-43.zip">Title 26</a>');
    if (u.host === 'uscode.house.gov' && u.pathname.endsWith('.zip')) return res(200, zip);
    const bulk = u.host === 'www.govinfo.gov' && u.pathname.match(/^\/bulkdata\/ECFR\/title-(\d+)\/ECFR-title\d+\.xml$/);
    if (bulk) return res(200, `<ECFR>${cfrSections().filter(([t]) => t === Number(bulk[1])).map(([, s]) => ECFR_XML(s)).join('\n')}</ECFR>`, 'Wed, 02 Dec 2026 21:53:00 GMT');
    if (u.host === 'www.irs.gov') return res(200, IRS_PAGE(u.pathname));
    return res(404, '');
  };
  return { fn, seen };
}

const net = (f) => makeNet({ fetchImpl: f.fn, delayMs: 0, sleep: async () => {} });

test('the job saves every source with an honest agent name, and a second run adds no versions', async () => {
  const f = fakeFetch();
  const run = await runSnapshot({ net: net(f), date: '2026-12-05', retryMs: 0 });
  for (const s of ['pcaob', 'usc', 'ecfr', 'irs']) assert.ok(run.sources[s].new > 0, `${s}: ${JSON.stringify(run.sources[s])}`);
  assert.ok(f.seen.every((r) => r.ua && r.ua.startsWith('PracticePedia (') && r.ua.includes('hello@practicepedia.ai')));
  assert.ok(!f.seen.some((r) => /Mozilla|Chrome/.test(r.ua || '')), 'never a browser agent name');

  const s179 = load('usc', 't26-s179');
  assert.equal(s179.meta.current_through, 'Public Law 119-43');
  assert.match(s179.text, /^§179\./);
  assert.match(load('ecfr', 't2-200.501').text, /Placeholder regulation text/);
  assert.match(load('irs', 'p946').text, /placeholder guidance/);
  assert.match(load('pcaob', 'AS2401').text, /auditor's responsibilities/);

  const again = await runSnapshot({ net: net(fakeFetch()), date: '2026-12-06' });
  assert.equal(again.sources.pcaob.new + again.sources.pcaob.changed, 0);
  assert.ok(again.sources.pcaob.same > 0);
  const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  assert.equal(m.runs.at(-1).date, '2026-12-06');
  const sum = summary();
  assert.ok(sum.documents.pcaob > 0 && sum.documents.usc > 0);
  assert.equal(sum.last_run.date, '2026-12-06');
});

test('the job obeys robots.txt and stops asking a site that refuses it', async () => {
  const d = mkdtempSync(join(tmpdir(), 'snap-'));
  process.env.PRACTICEPEDIA_SNAPSHOT_DIR = d;
  try {
    const f = fakeFetch({ robots: { 'www.irs.gov': 'User-agent: *\nDisallow: /publications' }, refuse: ['pcaobus.org'] });
    const run = await runSnapshot({ net: net(f), only: ['irs', 'pcaob'], date: '2026-12-05', retryMs: 0 });
    assert.ok(run.sources.irs.failed.some((x) => /robots\.txt/.test(x)));
    assert.ok(!f.seen.some((r) => /irs\.gov\/publications/.test(r.url)), 'no request to a disallowed path');
    assert.ok(run.sources.irs.new > 0, 'allowed pages are still saved');
    const pcaobCalls = f.seen.filter((r) => /pcaobus\.org\/oversight/.test(r.url)).length;
    assert.equal(pcaobCalls, 10, 'five pages refused, each tried twice, then it stops');
    assert.match(run.sources.pcaob.failed.at(-1), /five pages in a row/);
    assert.equal(run.sources.pcaob.new, 0);
  } finally {
    process.env.PRACTICEPEDIA_SNAPSHOT_DIR = dir;
  }
});

// ---------- the read path ----------

test('read path: a source that refuses the server falls back to the saved copy, and as_of picks the dated version', async () => {
  // Saved copies from the job above (2026-12-05), plus an older IRC version.
  save('usc', 't26-s179', { citation: 'IRC § 179', title: 'Old heading', url: 'https://uscode.house.gov/x', text: LONG('§179. Older placeholder text from before the change.') }, { date: '2025-01-02' });
  const refuseAll = (url, init) => (/pcaobus\.org|uscode\.house\.gov|ecfr\.gov|irs\.gov/.test(url) ? { url, status: 403, body: 'Forbidden' } : transport(url, init));
  setTransport(refuseAll);

  const as = await pcaob.standard('2401', { queryTerms: ['auditor'] });
  assert.equal(as.text_status, 'saved_copy');

  const irc = await govinfo.uscSection(26, '179', {});
  assert.equal(irc.text_source, 'olrc_saved_copy', 'the job\'s OLRC copy comes before the annual edition');
  assert.match(irc.as_of, /current through Public Law 119-43/);

  const old = await govinfo.uscSection(26, '179', { asOf: '2025-06-30' });
  assert.match(old.excerpt || old.full_text || '', /Older placeholder text/);
  assert.match(old.as_of, /text as of 2025-01-02/);

  const reg = await ecfr.section(2, '200.501', {});
  assert.match(reg.as_of, /Saved copy/);

  const pub = await irs.publication('946', []);
  assert.equal(pub.text_status, 'saved_copy');
  assert.match(pub.live_status, /403/);
  setTransport(transport);
});

test('read path: a live source is used when it answers, and as_of with no dated copy says so', async () => {
  setTransport(transport);
  const reg = await ecfr.section(26, '1.274-12', { asOf: '2020-01-01' });
  assert.equal(reg.as_of, '2026-12-03', 'live eCFR text when nothing is saved for that date');
  const irc = await govinfo.uscSection(26, '274', { asOf: '2020-01-01' });
  assert.match(irc.snapshot_note, /No saved copy dated on or before 2020-01-01/);
});

test('get_source takes as_of and returns the saved text in force that day', async () => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');
  const { citeTax } = await import('../src/servers.js');
  setTransport(transport);
  const server = citeTax();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name: 'get_source', arguments: { citation: 'IRC 179', as_of: '2025-06-30' } });
  const p = JSON.parse(r.content[0].text);
  assert.ok(!r.isError, r.content[0].text);
  assert.equal(p.text_source, 'olrc_saved_copy');
  assert.match(p.as_of, /text as of 2025-01-02/);
  const bad = await client.callTool({ name: 'get_source', arguments: { citation: 'IRC 179', as_of: 'June 2025' } });
  assert.ok(bad.isError, 'as_of must be a YYYY-MM-DD date');
});

// ---------- fixes from the first Mac mini runs ----------

test('snapshot sources: IRS addresses, OLRC release point, moved PCAOB pages and eCFR bulk sections', () => {
  const pages = Object.fromEntries(irsPages().map((p) => [p.key, p.url]));
  assert.equal(pages.p15a, 'https://www.irs.gov/publications/p15a');
  assert.equal(pages.i1099nec, 'https://www.irs.gov/instructions/i1099mec');
  assert.equal(pages.i1040, 'https://www.irs.gov/instructions/i1040gi');
  assert.ok(!('p1779' in pages), 'a PDF-only publication is linked live, not saved');
  assert.equal(irs.publicationUrl('1779'), 'https://www.irs.gov/pub/irs-pdf/p1779.pdf');
  assert.equal(extractCitations('Publication 15-A').find((c) => c.type === 'irs_pub').num, '15-A', 'the letter is kept');
  assert.equal(extractCitations('Publication 946 for depreciation').find((c) => c.type === 'irs_pub').num, '946');

  assert.deepEqual(olrcZipLinks('<p>current through Public Law 119-118 (September 30, 2026)</p>', 'https://uscode.house.gov/download/download.html'),
    ['https://uscode.house.gov/download/releasepoints/us/pl/119/118/xml_usc26@119-118.zip']);
  assert.equal(olrcZipLinks("<a href='/download/releasepoints/us/pl/119/118/xml_usc26@119-118.zip;jsessionid=AB'>x</a>", 'https://uscode.house.gov/download/download.html')[0],
    'https://uscode.house.gov/download/releasepoints/us/pl/119/118/xml_usc26@119-118.zip');

  const idx = '<a href="/oversight/standards/auditing-standards/details/as-2101--audit-planning-%28effective-on-12-15-2026%29">new</a>'
    + '<a href="/oversight/standards/auditing-standards/details/as-2101-audit-planning-2022">in force</a>'
    + '<a href="/oversight/standards/auditing-standards/details/AS2101">old</a><a href="/oversight/standards/auditing-standards/details/as-21010">no</a>';
  const links = rankPcaobPages(pcaobLinksFor(idx, 2101));
  assert.equal(links.length, 2);
  assert.match(links[0], /as-2101-audit-planning-2022$/, 'the version in force comes first');

  const found = ecfrSections('<DIV8 N="&#167; 200.500" TYPE="SECTION"><HEAD>x</HEAD></DIV8><DIV8 N="1.263(a)-1"><HEAD>y</HEAD></DIV8><DIV8 N="1.263(a)-2"></DIV8>', ['200.500', '1.263(a)-1']);
  assert.deepEqual([...found.keys()], ['200.500', '1.263(a)-1']);
});

test('the job never asks ecfr.gov, finds moved PCAOB pages, and every failure names its address', async () => {
  const d = mkdtempSync(join(tmpdir(), 'snap-'));
  process.env.PRACTICEPEDIA_SNAPSHOT_DIR = d;
  try {
    const base = fakeFetch();
    const moved = '/oversight/standards/auditing-standards/details/as-2101-audit-planning-2022';
    const seen = [];
    const fn = async (url, init) => {
      seen.push(url);
      const u = new URL(url);
      if (u.host === 'pcaobus.org' && u.pathname.endsWith('/details/AS2101')) return { ok: false, status: 404, headers: { get: () => null }, text: async () => '' };
      if (u.host === 'pcaobus.org' && u.pathname === '/oversight/standards/auditing-standards') return { ok: true, status: 200, headers: { get: () => null }, text: async () => `<a href="${moved}">AS 2101</a>` };
      if (u.host === 'pcaobus.org' && u.pathname === moved) return base.fn(url.replace(moved, '/x/AS2101'), init);
      if (u.host === 'www.irs.gov' && u.pathname === '/publications/p946') return { ok: false, status: 404, headers: { get: () => null }, text: async () => '' };
      return base.fn(url, init);
    };
    const run = await runSnapshot({ net: makeNet({ fetchImpl: fn, delayMs: 0, sleep: async () => {} }), date: '2026-12-06', retryMs: 0 });
    assert.ok(!seen.some((u) => /ecfr\.gov/.test(u)), 'no request to ecfr.gov');
    assert.ok(run.sources.ecfr.new > 0);
    assert.equal(load('ecfr', 't26-1.263(a)-1').meta.ecfr_date, '2026-12-02');
    const as2101 = load('pcaob', 'AS2101');
    assert.match(as2101.url, /as-2101-audit-planning-2022$/);
    assert.ok(!run.sources.pcaob.failed.length, JSON.stringify(run.sources.pcaob.failed));
    assert.ok(run.sources.irs.failed.some((f) => f.includes('https://www.irs.gov/publications/p946')), 'the failing address is named');
    assert.equal(load('usc', 't26-s179').meta.release_file, 'https://uscode.house.gov/download/releasepoints/us/pl/119/43/xml_usc26@119-43.zip');
  } finally {
    process.env.PRACTICEPEDIA_SNAPSHOT_DIR = dir;
  }
});

test('a passing PCAOB 403 is retried, an empty eCFR section is listed, and the OLRC release point comes from the currency page', async () => {
  const d = mkdtempSync(join(tmpdir(), 'snap-'));
  process.env.PRACTICEPEDIA_SNAPSHOT_DIR = d;
  try {
    const base = fakeFetch();
    const tries = new Map();
    const fn = async (url, init) => {
      const u = new URL(url);
      const r = (status, body) => ({ ok: status === 200, status, headers: { get: (h) => (h === 'server' && status === 403 ? 'AkamaiGHost' : null) }, text: async () => body });
      if (u.host === 'pcaobus.org' && u.pathname.endsWith('/details/AS1000') && !tries.get('1000')) { tries.set('1000', 1); return r(403, 'Forbidden'); }
      if (u.host === 'uscode.house.gov' && /download\.(s?html)$/.test(u.pathname)) return r(404, '');
      if (u.host === 'uscode.house.gov' && u.pathname === '/currency.html') return r(200, 'The United States Code Online is current through Public Law 119-43 (November 23, 2026).');
      if (u.host === 'www.govinfo.gov' && u.pathname.includes('title-2/')) {
        const real = await (await base.fn(url, init)).text();
        return { ...r(200, real.replace(/<DIV8 N="200.506"[\s\S]*?<\/DIV8>/, '<DIV8 N="200.506" TYPE="SECTION"><HEAD>§ 200.506 [Reserved]</HEAD></DIV8>')), headers: { get: () => null } };
      }
      return base.fn(url, init);
    };
    const run = await runSnapshot({ net: makeNet({ fetchImpl: fn, delayMs: 0, sleep: async () => {} }), only: ['pcaob', 'usc', 'ecfr'], date: '2026-12-06', retryMs: 0 });
    assert.ok(load('pcaob', 'AS1000'), 'the refused page was saved on the second try');
    assert.equal(run.sources.pcaob.failed.length, 0);
    assert.equal(load('usc', 't26-s179').meta.release_file, 'https://uscode.house.gov/download/releasepoints/us/pl/119/43/xml_usc26@119-43.zip');
    assert.ok(run.sources.ecfr.failed.some((f) => /200\.506.*no text \(reserved\)/.test(f)), JSON.stringify(run.sources.ecfr.failed));
    assert.ok(load('ecfr', 't2-200.507'), 'the sections after it are still saved');
  } finally {
    process.env.PRACTICEPEDIA_SNAPSHOT_DIR = dir;
  }
});
