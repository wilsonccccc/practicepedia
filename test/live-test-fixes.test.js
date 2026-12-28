// Fixes from the first live test of PracticePedia (Dec 5, 2026).

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { citeTax, citeAccounting, citeAudit } from '../src/servers.js';
import * as ecfr from '../src/sources/ecfr.js';
import * as fedreg from '../src/sources/fedreg.js';
import { asusForTopic } from '../src/domains/accounting-register.js';

const json = (o) => ({ status: 200, body: JSON.stringify(o) });
const ugRow = (starts_on, ends_on, excerpt) => ({ starts_on, ends_on, removed: false, reserved: false, hierarchy: { title: '2', section: '200.518' },
  headings: { section: '<strong>Major</strong> program determination.' }, full_text_excerpt: excerpt });

function withRoutes(extra) {
  return (url, init = {}) => {
    calls.push({ url });
    for (const [rx, fn] of extra) if (rx.test(url)) return { url, ...fn(url, init) };
    return transport(url, init);
  };
}

beforeEach(() => {
  setTransport(transport);
  calls.length = 0;
});

async function call(factory, name, args) {
  const server = factory();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name, arguments: args });
  const data = JSON.parse(r.content[0].text);
  return Array.isArray(data) ? data : { error: r.isError, ...data };
}

test('eCFR search keeps one current version per section, strips tags from titles and scores relevance', async () => {
  setTransport(withRoutes([[/ecfr\.gov\/api\/search\/v1\/results/, () => json({ results: [
    ugRow('2014-12-26', '2024-09-30', 'Old text on <strong>major</strong> program determination and risk.'),
    ugRow('2024-10-01', null, 'Current text: the auditor must use a risk-based approach to determine which federal programs are major programs.'),
    ugRow('2020-11-12', '2024-09-30', 'Middle text.'),
  ] })]]));
  const rows = await ecfr.search('major program determination risk', { title: 2, part: 200, perPage: 5 });
  assert.equal(rows.length, 1, 'one row per section');
  assert.equal(rows[0].title, 'Major program determination.');
  assert.equal(rows[0].effective, '2024-10-01', 'the current version');
  assert.ok(rows[0].score > 0.5);
});

test('IRS rulemaking search quotes a named section and drops rules that do not mention it', async () => {
  setTransport(withRoutes([[/federalregister\.gov\/api\/v1\/documents\.json/, () => json({ results: [
    { title: 'Guidance under section 951A', type: 'Rule', document_number: '2020-1', html_url: 'https://www.federalregister.gov/d/2020-1', publication_date: '2020-07-23', abstract: 'Global intangible low-taxed income under sections 951A and 250.' },
    { title: 'Domestic research or experimental expenditures', type: 'Proposed Rule', document_number: '2026-2', html_url: 'https://www.federalregister.gov/d/2026-2', publication_date: '2026-06-01', abstract: 'Rules under section 174A for domestic research or experimental expenditures.' },
  ] })]]));
  const r = await call(citeTax, 'research', { question: 'section 174A research expenditures', source: 'irs_rulemaking' });
  assert.equal(r.length, 1);
  assert.match(r[0].title, /Domestic research/);
  const fr = calls.find((c) => /federalregister/.test(c.url));
  assert.equal(new URL(fr.url).searchParams.get('conditions[term]'), '"section 174A" research expenditures');
  assert.equal(fedreg.searchTerm('bonus depreciation'), 'bonus depreciation', 'no section, no change');
});

test('asc_lookup maps warrants to ASC 815 first', async () => {
  const r = await call(citeAccounting, 'research', { question: 'warrants', source: 'asc_topics' });
  assert.equal(r[0].citation.match(/ASC (\d+)/)[1], '815');
  assert.ok(r.some((x) => /ASC 480/.test(x.citation)));
});

test('a cloud-computing question lists the internal-use software ASU, not the crypto one', () => {
  const cloud = asusForTopic([350, 985], 'how do we account for implementation costs of a cloud computing arrangement').map((a) => a.asu);
  assert.ok(cloud.includes('2025-06'));
  assert.ok(!cloud.includes('2023-08'));
  const crypto = asusForTopic([350], 'fair value of bitcoin held').map((a) => a.asu);
  assert.deepEqual(crypto, ['2023-08']);
  assert.equal(asusForTopic([350]).length, 2, 'with no text, every ASU on the topic');
});

test('EDGAR passages carry the text around the phrase', async () => {
  setTransport(withRoutes([[/sec\.gov\/Archives\/edgar\/data\/222222\//, () => ({ status: 200, body: '<html><p>Other notes. Goodwill is tested for impairment annually. We performed a quantitative goodwill impairment test as of October 1 and found no impairment.</p></html>' })]]));
  const r = await call(citeAccounting, 'filings', { phrase: 'goodwill impairment test', to_date: '2026-06-30' });
  const newer = r.find((p) => /Newer/.test(p.citation));
  assert.match(newer.excerpt, /quantitative goodwill impairment test/);
  const older = r.find((p) => /Older/.test(p.citation));
  assert.equal(older.excerpt, null);
  assert.match(older.excerpt_note, /could not be read/);
});

test('IRC text from the annual edition is labelled and points to the recorded law changes', async () => {
  const old = await call(citeTax, 'get_source', { citation: 'IRC 168' });
  assert.equal(old.text_source, 'govinfo_annual');
  assert.match(old.edition_warning, /2024 annual edition/);
  assert.match(old.edition_warning, /law_changes/);
  assert.ok(old.law_changes.some((c) => c.id === 'bonus_depreciation'));
  const current = await call(citeTax, 'get_source', { citation: 'IRC 179' });
  assert.equal(current.text_source, 'olrc');
  assert.equal(current.edition_warning, undefined);
  assert.ok(current.law_changes.some((c) => c.id === 'section_179'), 'changes are listed with current text too');
});

test('2026 section 179 amounts cite Rev. Proc. 2025-32 as a primary source', async () => {
  const r = await call(citeTax, 'taxpayer', { tax_year: 2026, item: '179' });
  for (const a of r.amounts) {
    assert.equal(a.kind, 'primary');
    assert.match(a.cite, /Rev\. Proc\. 2025-32 § 4\.24/);
  }
  assert.equal(r.amounts.find((a) => a.item === 'section_179_limit').value, 2560000);
  assert.equal(r.amounts.find((a) => a.item === 'section_179_phaseout_threshold').value, 4090000);
});

test('research passages carry a non-zero score when they match the question', async () => {
  const r = await call(citeAudit, 'research', { question: 'Which programs are major programs in a single audit under 2 CFR 200.518?' });
  const withText = r.passages.filter((p) => p.excerpt);
  assert.ok(withText.length);
  assert.ok(withText.some((p) => p.score > 0));
});
