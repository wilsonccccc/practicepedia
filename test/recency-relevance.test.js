// Recent peer filings first, and tax passages taken from the statute's own
// text rather than the amendment notes after it.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { citeTax, citeAccounting } from '../src/servers.js';
import { searchWindow, fullTextSearch, DEFAULT_LOOKBACK_YEARS } from '../src/sources/sec.js';
import { operativeText, uscSection } from '../src/sources/govinfo.js';
import { keepTopicPassage } from '../src/core/research.js';
import { terms, contentTerms, termCoverage, bestExcerpts } from '../src/core/text.js';

beforeEach(() => {
  setTransport(transport);
  calls.length = 0;
  delete process.env.TYPESAFE_API_KEY;
  delete process.env.COURTLISTENER_TOKEN;
  delete process.env.PRACTICEPEDIA_COUNTRY;
});

async function call(factory, name, args) {
  const server = factory();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name, arguments: args });
  return JSON.parse(r.content[0].text);
}

test('searchWindow: last two years by default, caller dates win', () => {
  assert.equal(DEFAULT_LOOKBACK_YEARS, 2);
  const today = new Date('2026-12-05T15:00:00Z');
  assert.deepEqual(searchWindow({}, today), { startdt: '2024-12-05', enddt: '2026-12-05' });
  assert.deepEqual(searchWindow({ enddt: '2020-06-30' }, today), { startdt: '2018-06-30', enddt: '2020-06-30' });
  assert.deepEqual(searchWindow({ startdt: '2009-01-01', enddt: '2011-12-31' }, today), { startdt: '2009-01-01', enddt: '2011-12-31' });
  assert.deepEqual(searchWindow({ startdt: '2009-01-01' }, today), { startdt: '2009-01-01', enddt: '2026-12-05' });
});

test('EDGAR search sends a date window and lists the newest filings first', async () => {
  const hits = await fullTextSearch('goodwill impairment', { today: new Date('2026-12-05T00:00:00Z') });
  const req = new URL(calls.find((c) => c.url.includes('efts.sec.gov')).url);
  assert.equal(req.searchParams.get('dateRange'), 'custom');
  assert.equal(req.searchParams.get('startdt'), '2024-12-05');
  assert.equal(req.searchParams.get('enddt'), '2026-12-05');
  assert.deepEqual(hits.map((h) => h.citation.match(/filed (\S+)/)[1]), ['2026-02-10', '2025-02-20']);
});

test('EDGAR search with old dates still reaches old filings, newest first', async () => {
  const hits = await fullTextSearch('goodwill impairment', { startdt: '2001-01-01', enddt: '2026-12-31' });
  assert.deepEqual(hits.map((h) => h.citation.match(/filed (\S+)/)[1]), ['2026-02-10', '2025-02-20', '2010-03-31']);
});

test('filings search: no dates gives recent filings, newest first', async () => {
  const r = await call(citeAccounting, 'filings', { phrase: 'goodwill impairment' });
  const list = Array.isArray(r) ? r : r.results || r.passages || r;
  const dates = list.map((h) => h.citation.match(/filed (\S+)/)[1]);
  assert.ok(dates.length >= 1);
  assert.ok(!dates.includes('2010-03-31'), 'the 2010 filing is outside the default window');
  assert.deepEqual(dates, [...dates].sort().reverse());
});

test('operativeText stops at the source credit and editorial notes', () => {
  const text = '§168. Accelerated cost recovery system\n (a) General rule. The deduction for tangible property.\n (b) Applicable method.\n (Aug. 16, 1954, ch. 736, 68A Stat. 51.)\n Editorial Notes\n Amendments\n 1986—Transition rule for section 179.';
  const op = operativeText(text, '168');
  assert.match(op, /\(b\) Applicable method/);
  assert.doesNotMatch(op, /Aug\. 16, 1954|Amendments|Transition rule/);
  const notesOnly = '§11. Tax imposed\n (a) A tax is imposed on the taxable income of every corporation.\n Amendments\n 2017—Pub. L. 115-97 rewrote section 11, which before read as follows.';
  assert.match(operativeText(notesOnly, '11'), /taxable income of every corporation/);
  assert.doesNotMatch(operativeText(notesOnly, '11'), /2017—Pub/);
  // Too little left: keep the whole text rather than an empty excerpt.
  assert.equal(operativeText('Amendments\n 2017 note only', '11'), 'Amendments\n 2017 note only');
});

test('uscSection excerpts the statute, not the amendment notes, and scores relevance', async () => {
  const terms = ['179', 'expensing', 'limit', 'corporation', '2026'];
  const p = await uscSection(26, '168', { queryTerms: terms });
  assert.doesNotMatch(p.excerpt, /Placeholder transition note/);
  assert.match(p.excerpt, /tangible property/);
  assert.ok(p.relevance < 0.5, `relevance ${p.relevance}`);
  assert.match(p.full_text, /Amendments/, 'full text is kept whole');
});

test('keepTopicPassage: with a cited section, weak topic passages go', () => {
  const cited = new Set(['179']);
  assert.equal(keepTopicPassage({ excerpt: 'old notes', relevance: 0.2 }, new Set()), true);
  assert.equal(keepTopicPassage({ excerpt: 'old notes', relevance: 0.2 }, cited), false);
  assert.equal(keepTopicPassage({ excerpt: 'on point', relevance: 0.67 }, cited), true);
  // Naming the cited section is not enough by itself.
  assert.equal(keepTopicPassage({ excerpt: 'property for which an election under section 179 applies', relevance: 0.33 }, cited), false);
  assert.equal(keepTopicPassage({ excerpt: 'no score' }, cited), false);
});

test('relevance counts only distinctive terms, matched as whole numbers and word starts', () => {
  const t = terms('Section 179 expensing limit for a C corporation in tax year 2026');
  assert.deepEqual(contentTerms(t), ['179', 'expensing', 'limit']);
  // The live § 168 excerpt: only generic words and a year in common. It scored 0.63 before.
  const offTopic = 'Tax-exempt use property of a foreign person or foreign corporation, for any taxable year beginning in 2026 under this section, and second generation biofuel plant property described in section 1798.';
  assert.equal(termCoverage(offTopic, t), 0);
  assert.equal(Math.round(termCoverage('the dollar limitation under section 179(b)', t) * 100) / 100, 0.67);
});

test('excerpt picker prefers the window about the question over generic matches', () => {
  const generic = 'In the case of any taxable year, the tax imposed under this section on a corporation shall be determined under this section. '.repeat(9);
  const onTopic = 'The taxpayer may elect to treat the cost of section 179 property as an expense, subject to the dollar limitation for the year. '.repeat(8);
  const text = `${generic}\n${onTopic}`;
  const t = terms('Section 179 expensing limit for a C corporation in tax year 2026');
  const ex = bestExcerpts(text, t, { n: 1, phrases: ['section 179'] });
  assert.equal(ex.length, 1);
  assert.match(ex[0], /section 179 property as an expense/);
});

test('Tax research on a cited § 179 drops off-point § 168 and § 11 passages', async () => {
  const r = await call(citeTax, 'research', { question: 'Section 179 expensing limit for a C corporation in tax year 2026' });
  const cites = r.passages.map((p) => p.citation);
  assert.ok(cites.some((c) => c.startsWith('IRC § 179')), cites.join(' | '));
  assert.ok(!cites.some((c) => /^IRC § (168|11) /.test(c)), cites.join(' | '));
  for (const p of r.passages) assert.doesNotMatch(p.excerpt || '', /Placeholder (transition|amendment) note|biofuel/);
  const p179 = r.passages.find((p) => p.citation.startsWith('IRC § 179'));
  assert.equal(p179.match, 'explicit');
});

test('Tax research without a citation keeps topic statute passages, with the on-topic excerpt', async () => {
  const r = await call(citeTax, 'research', { question: 'Can my client take bonus depreciation on equipment bought in 2026?' });
  const p168 = r.passages.find((p) => /^IRC § 168 /.test(p.citation));
  assert.ok(p168, r.passages.map((p) => p.citation).join(' | '));
  assert.match(p168.excerpt, /bonus depreciation/);
  assert.doesNotMatch(p168.excerpt, /biofuel/);
});
