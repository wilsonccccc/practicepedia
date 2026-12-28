import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { extractCitations } from '../src/core/cite.js';
import { classify } from '../src/core/classify.js';
import { citeTax, citeAudit, citeAccounting } from '../src/servers.js';
import { tax } from '../src/domains/tax.js';
import { audit } from '../src/domains/audit.js';
import { accounting } from '../src/domains/accounting.js';

beforeEach(() => {
  setTransport(transport);
  calls.length = 0;
  delete process.env.TYPESAFE_API_KEY;
  delete process.env.COURTLISTENER_TOKEN;
});

async function connect(factory) {
  const server = factory();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}
async function call(client, name, args) {
  const r = await client.callTool({ name, arguments: args });
  return { ...JSON.parse(r.content[0].text), _isError: r.isError };
}

test('citations are read from plain questions', () => {
  const c = (q, ctx) => extractCitations(q, ctx);
  assert.deepEqual(c('Does Treas. Reg. 1.168(k)-1 cover used property?')[0], { type: 'cfr', title: 26, section: '1.168(k)-1' });
  assert.deepEqual(c('IRC 274(n) meals')[0], { type: 'irc', section: '274', subsection: '(n)' });
  assert.deepEqual(c('per Rev. Proc. 2024-40')[0], { type: 'irs_guidance', kind: 'Rev. Proc.', year: 2024, num: 40 });
  assert.deepEqual(c('2 CFR 200.501 threshold')[0], { type: 'cfr', title: 2, section: '200.501' });
  assert.equal(c('AS 2310.05 says')[0].paragraph, '.05');
  assert.equal(c('AU-C 540 estimates')[0].num, '540');
  assert.deepEqual(c('ASC 606-10-25-1')[0], { type: 'asc', topic: '606', subtopic: '10', section: '25', paragraph: '1' });
  assert.deepEqual(c('ITA s. 18(12) home office')[0], { type: 'ca_act', act: 'ITA', section: '18', subsection: '(12)' });
  assert.equal(c('section 67.1', { canada: true, domain: 'tax' })[0].act, 'ITA');
  assert.equal(c('section 179 on a truck', { domain: 'tax' })[0].type, 'irc');
  assert.ok(!c('Treas. Reg. 1.274-12').some((x) => x.type === 'irc'), 'reg cite is not also an IRC cite');
});

test('keyword router picks topic and jurisdiction', async () => {
  let r = await classify('Can a client take bonus depreciation on a used truck?', tax);
  assert.equal(r.topics[0], 'depreciation');
  assert.equal(r.jurisdiction, 'us_federal');
  r = await classify('How much of client meals can an Ontario corporation deduct for CRA?', tax);
  assert.equal(r.jurisdiction, 'canada', 'the router still notices a Canadian question; the server then scopes it to the US');
  r = await classify('When must we evaluate substantial doubt about going concern?', audit);
  assert.equal(r.topics[0], 'going_concern');
  r = await classify('How do we measure the right-of-use asset for an operating lease?', accounting);
  assert.equal(r.topics[0], 'leases');
});

test('Jev routes when a key is set, and falls back when it fails', async () => {
  process.env.TYPESAFE_API_KEY = 'test-key';
  let r = await classify('My client works from a spare bedroom; what can they deduct?', tax);
  assert.equal(r.topics[0], 'home_office');
  assert.match(r.method, /jev/);
  const jevCall = calls.find((c) => c.url.includes('typesafe'));
  assert.equal(jevCall.headers.Authorization, 'Bearer test-key');
  r = await classify('JEVFAIL depreciation question', tax);
  assert.equal(r.method, 'keywords');
  assert.match(r.note, /Jev classifier unavailable/);
});

test('PracticePedia: Tax research: statute first, then regulation and guidance, all quotable', async () => {
  const client = await connect(citeTax);
  const r = await call(client, 'research', { question: 'Can my client take section 179 and bonus depreciation on a used truck?' });
  assert.equal(r.interpretation.domain, 'PracticePedia: Tax');
  assert.equal(r.interpretation.country, 'US');
  assert.ok(r.passages.length >= 4, 'several passages');
  assert.equal(r.passages[0].authority, 'statute');
  assert.match(r.passages[0].citation, /IRC § 179/);
  assert.ok(r.passages.some((p) => p.citation === '26 CFR § 1.168(k)-1'));
  assert.ok(r.passages.some((p) => p.source === 'IRS.gov'));
  assert.ok(r.passages.some((p) => p.source === 'Federal Register'));
  assert.ok(r.passages.every((p) => p.quote_allowed && p.url.startsWith('https://')));
  assert.equal(r.gaps.length, 0, JSON.stringify(r.gaps));
});

test('PracticePedia: Tax is US only: a Canadian question gets a note and no Canadian law', async () => {
  const client = await connect(citeTax);
  const r = await call(client, 'research', { question: 'Under ITA s. 67.1, how much of client meals can a Canadian corporation deduct?' });
  assert.equal(r.interpretation.jurisdiction, 'us_federal');
  assert.equal(r.interpretation.country_scope.asked_jurisdiction, 'canada');
  assert.equal(r.interpretation.country_scope.citations_not_covered[0].type, 'ca_act');
  assert.match(r.interpretation.note, /covers US federal tax sources only/);
  assert.ok(!calls.some((c) => c.url.includes('justice.gc.ca')), 'Justice Laws not read');
  assert.ok(![...r.passages, ...r.references].some((p) => /Canada|Income Tax Act/.test(p.source || '')));
  const v = await call(client, 'verify_citation', { citation: 'ITA s. 18(12)' });
  assert.equal(v.valid, null);
  assert.match(v.reason, /another country/);
});

test('PracticePedia: Audit research: PCAOB text is quoted, AU-C is citation-only', async () => {
  const client = await connect(citeAudit);
  const r = await call(client, 'research', { question: 'What does AS 2310 require when confirming receivables, and what is the AU-C equivalent?' });
  const pc = r.passages.find((p) => p.citation.startsWith('PCAOB AS 2310'));
  assert.ok(pc && pc.quote_allowed && pc.excerpt.includes('confirmation'));
  assert.match(pc.attribution, /PCAOB/);
  const auc = r.references.find((x) => x.citation === 'AU-C 505');
  assert.ok(auc);
  assert.equal(auc.excerpt, null);
  assert.equal(auc.quote_allowed, false);
});

test('PracticePedia: Audit: single audit questions reach 2 CFR 200 and the crosswalk works', async () => {
  const client = await connect(citeAudit);
  const r = await call(client, 'research', { question: 'What is the single audit threshold for federal awards expended?' });
  assert.ok(r.passages.some((p) => p.citation.startsWith('2 CFR § 200.')));
  const x = await call(client, 'framework', { topic_or_standard: 'going concern' });
  assert.equal(x.country, 'US');
  const row = x.topics[0];
  assert.equal(row.pcaob[0].citation, 'AS 2415');
  assert.equal(row.aicpa[0].citation, 'AU-C 570');
});

test('PracticePedia: Accounting research: ASC is cited, never quoted; S-X and EDGAR are included', async () => {
  const client = await connect(citeAccounting);
  const r = await call(client, 'research', { question: 'How do we measure the right-of-use asset for an operating lease under ASC 842?' });
  const asc = r.references.find((x) => x.citation === 'FASB ASC 842');
  assert.ok(asc);
  assert.equal(asc.excerpt, null);
  assert.ok(!r.passages.some((p) => p.source.startsWith('FASB')), 'no ASC text in passages');
  assert.ok(r.passages.some((p) => p.authority === 'filing'));
  const x = await call(client, 'filings', { company: 'MSFT', concept: 'OperatingLeaseLiability' });
  assert.equal(x.values[0].period_end, '2025-06-30');
  assert.ok(calls.some((c) => c.url.includes('data.sec.gov') && c.headers['User-Agent']));
});

test('verify_citation catches made-up citations', async () => {
  const t = await connect(citeTax);
  assert.equal((await call(t, 'verify_citation', { citation: 'IRC 179' })).valid, true);
  assert.equal((await call(t, 'verify_citation', { citation: 'Treas. Reg. 1.9999-9' })).valid, false);
  assert.equal((await call(t, 'verify_citation', { citation: 'Rev. Proc. 2099-99' })).valid, false);
  const a = await connect(citeAudit);
  assert.equal((await call(a, 'verify_citation', { citation: 'AS 9999' })).valid, false);
  assert.equal((await call(a, 'verify_citation', { citation: 'AU-C 999' })).valid, false);
  const c = await connect(citeAccounting);
  const v = await call(c, 'verify_citation', { citation: 'ASC 842-20-30-1' });
  assert.equal(v.valid, null, 'only the topic was checked');
  assert.equal(v.valid_topic, true);
  assert.match(v.warning, /Only the topic number/);
  assert.equal((await call(c, 'verify_citation', { citation: 'ASC 842' })).valid, true);
  assert.equal((await call(c, 'verify_citation', { citation: 'ASU 2024-99' })).valid, false, 'the 2024 list is complete');
  assert.equal((await call(c, 'verify_citation', { citation: 'ASU 2025-06' })).valid, true);
  assert.equal((await call(c, 'verify_citation', { citation: 'ASU 2019-12' })).valid, null, 'older than the list');
  assert.equal((await call(c, 'verify_citation', { citation: 'ASC 999' })).valid, false);
});

test('every server lists its tools and sources', async () => {
  for (const [f, extra] of [[citeTax, 'taxpayer'], [citeAudit, 'framework'], [citeAccounting, 'reporting_basis']]) {
    const client = await connect(f);
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const n of ['research', 'get_source', 'verify_citation', 'status', extra]) assert.ok(names.includes(n), n);
    assert.ok(names.length <= 6);
    const s = await call(client, 'verify_citation', {});
    assert.ok(s.sources.length >= 6);
  }
});

test('case search stays off without the customer\'s own token', async () => {
  const client = await connect(citeTax);
  const r = await call(client, 'research', { question: 'reasonable compensation', source: 'tax_cases' });
  assert.equal(r._isError, true);
  assert.match(r.error, /COURTLISTENER_TOKEN/);
});
