// Fixes from the full live test of all 33 tools (Dec 5, 2026, second pass).

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { citeTax, citeAccounting, citeAudit } from '../src/servers.js';
import { tidy } from '../src/core/passage.js';
import { edgarPhrase, scorePassage } from '../src/core/research.js';
import { accounting, detectReportingBasis } from '../src/domains/accounting.js';
import { ircSubtitle } from '../src/domains/irc-sections.js';

const json = (o) => ({ status: 200, body: JSON.stringify(o) });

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

test('IRS rulemaking: a rule that names 174A only in passing is left out', async () => {
  setTransport(withRoutes([[/federalregister\.gov\/api\/v1\/documents\.json/, () => json({ results: [
    { title: 'Guidance under section 951A', type: 'Rule', document_number: '2026-18645', html_url: 'https://www.federalregister.gov/d/2026-18645', publication_date: '2026-10-01', abstract: 'Global intangible low-taxed income under sections 951A, 250 and 174A.' },
  ] })]]));
  const r = await call(citeTax, 'research', { question: 'section 174A research expenditures', source: 'irs_rulemaking' });
  assert.equal(r.length, 0);
});

test('IRS rulemaking: a rule titled for another section is left out even if an example uses 174A', async () => {
  setTransport(withRoutes([[/federalregister\.gov\/api\/v1\/documents\.json/, () => json({ results: [
    { title: 'Allocation and Apportionment of Deductions to Foreign Source Section 951A Category Income', type: 'Proposed Rule', document_number: '2026-18645', html_url: 'https://www.federalregister.gov/d/2026-18645', publication_date: '2026-09-11', abstract: 'Placeholder.', excerpts: 'Example 4: Research and Experimental Expenditures. USP deducted research and experimental expenditures under section 174A.' },
    { title: 'Domestic Research or Experimental Expenditures', type: 'Proposed Rule', document_number: '2026-2', html_url: 'https://www.federalregister.gov/d/2026-2', publication_date: '2026-06-01', abstract: 'Rules under section 174A for domestic research or experimental expenditures.' },
  ] })]]));
  const r = await call(citeTax, 'research', { question: 'section 174A research expenditures', source: 'irs_rulemaking' });
  assert.deepEqual(r.map((p) => p.citation), ['FR Doc. 2026-2']);
});

test('Accounting: the EDGAR phrase comes from the question, and PBE and fiscal year are read', () => {
  const sw = accounting.topics.filter((t) => t.id === 'software_costs');
  const q = 'When must a public business entity with fiscal 2026 adopt the cloud computing arrangement guidance?';
  assert.equal(edgarPhrase(sw, q), 'cloud computing arrangement');
  assert.equal(edgarPhrase(sw, 'how do we account for software?'), 'capitalized software');
  assert.deepEqual(detectReportingBasis(q), { basis: 'public_business_entity', fiscal_year: 2026, conduit: false });
  assert.equal(detectReportingBasis('Is a PBE required to adopt in FY2027?').basis, 'public_business_entity');
});

test('Accounting research on cloud computing: ASU 2025-06 status no longer asks for the entity type', async () => {
  const r = await call(citeAccounting, 'research', { question: 'When must a public business entity with fiscal 2026 adopt the guidance on implementation costs of a cloud computing arrangement?' });
  const asu = r.standard_updates.find((x) => x.asu === 'ASU 2025-06');
  assert.equal(asu.status, 'not_yet_required', JSON.stringify(asu));
  for (const p of r.passages.filter((x) => x.authority === 'filing')) assert.match(p.excerpt, /cloud computing/i);
  const efts = calls.find((c) => c.url.includes('efts.sec.gov'));
  if (efts) assert.equal(new URL(efts.url).searchParams.get('q'), '"cloud computing arrangement"');
});

test('Tax research on §179 does not pull other IRC sections or off-topic regulations', async () => {
  setTransport(withRoutes([[/ecfr\.gov\/api\/search\/v1\/results/, () => json({ results: [
    { starts_on: '2020-01-01', ends_on: null, removed: false, reserved: false, hierarchy: { title: '26', section: '1.444-1T' }, headings: { section: 'Election to use a taxable year other than the required taxable year.' }, full_text_excerpt: 'S corporation tax year election.' },
    { starts_on: '2020-01-01', ends_on: null, removed: false, reserved: false, hierarchy: { title: '26', section: '1.179-1' }, headings: { section: 'Election to expense certain depreciable assets.' }, full_text_excerpt: 'The section 179 expensing limit for an S corporation applies at the entity level.' },
  ] })]]));
  const r = await call(citeTax, 'research', { question: 'What is the section 179 expensing limit for an S corporation in tax year 2026?' });
  const cites = r.passages.map((p) => p.citation);
  assert.ok(cites.some((c) => /IRC § 179/.test(c)), cites.join(' | '));
  assert.ok(!cites.some((c) => /IRC § 168\b/.test(c)), cites.join(' | '));
  assert.ok(!cites.some((c) => /1\.444-1T|1\.59A-3/.test(c)), cites.join(' | '));
});

test('verify_citation: an IRC section number outside the Code is false, not null', async () => {
  const v = await call(citeTax, 'verify_citation', { citation: 'IRC 9999' });
  assert.equal(v.valid, false);
  assert.equal((await call(citeTax, 'verify_citation', { citation: 'IRC 179' })).valid, true);
  assert.equal(ircSubtitle('9999'), null);
  assert.equal(ircSubtitle('1700'), null);
  assert.match(ircSubtitle('199A'), /^Subtitle A\b/);
  assert.match(ircSubtitle('5000C'), /^Subtitle D\b/);
});

test('titles and excerpts lose the stray space before punctuation', () => {
  assert.equal(tidy('Major program determination .'), 'Major program determination.');
  assert.equal(tidy('the rule ( see below ) , and more ;'), 'the rule (see below), and more;');
  assert.equal(tidy('multiplied by .50 for year 1 .'), 'multiplied by .50 for year 1.');
});

test('scores: explicit matches score high and nothing scores 0', async () => {
  assert.ok(scorePassage({ match: 'explicit', authority_rank: 1, title: 'x', excerpt: 'y' }, ['depreciation']) >= 0.9);
  assert.ok(scorePassage({ match: 'topic', authority_rank: 6, title: 'FASB ASC 842', excerpt: null }, ['lease']) > 0);
  const g = await call(citeTax, 'get_source', { citation: 'IRC 179' });
  assert.ok(g.score >= 0.9, JSON.stringify(g.score));
  const r = await call(citeAccounting, 'research', { question: 'How do we measure the right-of-use asset for an operating lease under ASC 842?' });
  for (const p of [...r.passages, ...r.references]) assert.ok(p.score > 0, `${p.citation}: ${p.score}`);
});

test('filings search fills excerpts from the filings', async () => {
  const r = await call(citeAccounting, 'filings', { phrase: 'goodwill', from_date: '2025-01-01', to_date: '2026-12-01' });
  assert.ok(r.length >= 2);
  assert.ok(r.every((p) => p.excerpt && /goodwill/i.test(p.excerpt)), JSON.stringify(r.map((p) => p.excerpt)));
});

test('Audit: a public company fraud question returns quotable text even when PCAOB refuses', async () => {
  setTransport(withRoutes([[/pcaobus\.org/, () => ({ status: 403, body: '' })]]));
  const r = await call(citeAudit, 'research', { question: 'auditor responsibilities for fraud risk in an audit of a public company' });
  assert.ok(r.passages.length > 0);
  assert.ok(r.passages.some((p) => /15 U\.S\.C\. § 78j-1/.test(p.citation)), r.passages.map((p) => p.citation).join(' | '));
});
