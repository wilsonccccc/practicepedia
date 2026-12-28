// Fixes from Naga's third full test (Dec 5, 2026): sorted search results,
// rulemaking types and paperwork notices, § 274(o), law_status no-match,
// XBRL periods.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { citeTax, citeAccounting } from '../src/servers.js';
import { periodLabel, fiscalYearEnd } from '../src/sources/sec.js';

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

const ecfrRow = (section, heading, excerpt) => ({ hierarchy: { title: '26', section }, headings: { section: heading }, full_text_excerpt: excerpt, starts_on: '2020-01-01' });

test('Treasury regs search: the best match comes first', async () => {
  setTransport(withRoutes([[/ecfr\.gov\/api\/search\/v1\/results/, () => json({ results: [
    ecfrRow('1.263(a)-3', 'Amounts paid to improve tangible property.', 'An improvement under the de minimis rules.'),
    ecfrRow('1.162-3', 'Materials and supplies.', 'Materials and supplies and the safe harbor.'),
    ecfrRow('1.263(a)-1', 'Capital expenditures; in general.', 'De minimis safe harbor election for amounts paid to acquire property.'),
  ] })]]));
  const r = await call(citeTax, 'research', { question: 'de minimis safe harbor', source: 'treasury_regs' });
  assert.equal(r[0].citation, '26 CFR § 1.263(a)-1');
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].score >= r[i].score);
});

test('IRS rulemaking: rules and proposed rules by default, paperwork notices out, sorted by score', async () => {
  setTransport(withRoutes([[/federalregister\.gov\/api\/v1\/documents\.json/, () => json({ results: [
    { title: 'Proposed Collection; Comment Request for Notice 2026-11', type: 'Notice', document_number: 'n1', html_url: 'https://www.federalregister.gov/d/n1', publication_date: '2026-10-01', abstract: 'Paperwork notice on additional first-year depreciation (Notice 2026-11).' },
    { title: 'Guidance on Cloud Transactions', type: 'Proposed Rule', document_number: 'r1', html_url: 'https://www.federalregister.gov/d/r1', publication_date: '2026-09-01', abstract: 'Rules for cloud income.', excerpts: 'property eligible for additional first-year depreciation under section 168(k).' },
    { title: 'Additional First Year Depreciation Deduction', type: 'Rule', document_number: 'r2', html_url: 'https://www.federalregister.gov/d/r2', publication_date: '2026-08-01', abstract: 'Final regulations on the deduction for qualified property under section 168(k).' },
  ] })]]));
  const r = await call(citeTax, 'research', { question: 'additional first-year depreciation', source: 'irs_rulemaking' });
  const fr = calls.find((c) => /federalregister/.test(c.url)).url;
  const types = new URL(fr).searchParams.getAll('conditions[type][]');
  assert.deepEqual(types, ['RULE', 'PRORULE']);
  assert.deepEqual(r.map((p) => p.citation), ['FR Doc. r2']);
});

test('§ 274(o): law_status lists it and a meals research answer warns about it for 2026', async () => {
  const s = await call(citeTax, 'status', { topic_or_section: '274', tax_year: 2026 });
  const c = s.changes.find((x) => x.id === 'section_274o');
  assert.ok(c);
  assert.equal(c.for_period.status, 'applies');
  assert.match(c.law, /Pub\. L\. 115-97/);
  assert.ok(c.sources.some((x) => x.kind === 'primary'));
  const r = await call(citeTax, 'research', { question: 'Can our company deduct meals provided to employees in the office cafeteria in 2026?' });
  assert.ok((r.warnings || []).some((w) => /274\(o\)/.test(w)), JSON.stringify(r.warnings));
  const old = await call(citeTax, 'status', { topic_or_section: '274', tax_year: 2025 });
  assert.equal(old.changes.find((x) => x.id === 'section_274o').for_period.status, 'does_not_apply');
});

test('law_status: no match is an empty result, not an error', async () => {
  const r = await call(citeTax, 'status', { topic_or_section: 'section 1031 like kind zzz' });
  assert.equal(r.error, undefined);
  assert.deepEqual(r.changes, []);
  assert.match(r.note, /No recorded law change matched/);
});

test('XBRL facts: one row per period, labeled by its own fiscal period', async () => {
  assert.equal(periodLabel(null, '2026-06-30', '06-30'), 'FY2026 year end');
  assert.equal(periodLabel('2026-07-01', '2026-09-30', '06-30'), 'FY2027 Q1');
  assert.equal(periodLabel('2025-07-01', '2026-06-30', '06-30'), 'FY2026');
  assert.equal(fiscalYearEnd([{ fp: 'FY', form: '10-K', end: '2025-06-30' }, { fp: 'Q1', form: '10-Q', end: '2025-09-30' }]), '06-30');
  setTransport(withRoutes([[/companyconcept\/CIK0000789019\/us-gaap\/OperatingLeaseLiability/, () => json({ entityName: 'MICROSOFT CORPORATION', label: 'Operating Lease, Liability', description: 'x', units: { USD: [
    { end: '2026-06-30', val: 100, form: '10-K', fy: 2026, fp: 'FY', filed: '2026-07-30', accn: 'k26', frame: 'CY2026Q2I' },
    { end: '2026-06-30', val: 100, form: '10-Q', fy: 2027, fp: 'Q1', filed: '2026-10-28', accn: 'q27' },
    { end: '2026-09-30', val: 105, form: '10-Q', fy: 2027, fp: 'Q1', filed: '2026-10-28', accn: 'q27' },
    { end: '2025-06-30', val: 90, form: '10-K', fy: 2025, fp: 'FY', filed: '2025-07-30', accn: 'k25' },
    { end: '2025-06-30', val: 91, form: '10-K', fy: 2026, fp: 'FY', filed: '2026-07-30', accn: 'k26' },
  ] } })]]));
  const r = await call(citeAccounting, 'filings', { company: 'MSFT', concept: 'OperatingLeaseLiability' });
  assert.deepEqual(r.values.map((v) => [v.period_end, v.period]), [['2026-09-30', 'FY2027 Q1 end'], ['2026-06-30', 'FY2026 year end'], ['2025-06-30', 'FY2025 year end']]);
  const june = r.values[1];
  assert.equal(june.also_reported_in, 1);
  assert.equal(june.calendar_frame, 'CY2026Q2I');
  const restated = r.values[2];
  assert.equal(restated.value, 91);
  assert.equal(restated.restated, true);
  assert.equal(restated.first_reported_value, 90);
});

test('IRS rulemaking: a phrase query asks the API for the whole phrase first, then the words', async () => {
  const terms = [];
  setTransport(withRoutes([[/federalregister\.gov\/api\/v1\/documents\.json/, (url) => {
    const t = new URL(url).searchParams.get('conditions[term]');
    terms.push(t);
    return json({ results: t.startsWith('"') ? [] : [
      { title: 'Additional First Year Depreciation Deduction', type: 'Rule', document_number: '2019-18476', html_url: 'https://www.federalregister.gov/d/2019-18476', publication_date: '2019-09-24', abstract: 'Final regulations on the additional first year depreciation deduction under section 168(k).' },
    ] });
  }]]));
  const r = await call(citeTax, 'research', { question: 'additional first-year depreciation', source: 'irs_rulemaking' });
  assert.deepEqual(terms, ['"additional first year depreciation"', 'additional first-year depreciation']);
  assert.deepEqual(r.map((p) => p.citation), ['FR Doc. 2019-18476']);
});

test('IRS rulemaking: "168(k)" names section 168 and is searched as a quoted section', async () => {
  let term = null;
  setTransport(withRoutes([[/federalregister\.gov\/api\/v1\/documents\.json/, (url) => {
    term = new URL(url).searchParams.get('conditions[term]');
    return json({ results: [
      { title: 'Car Loan Interest Deduction', type: 'Rule', document_number: 'c1', html_url: 'https://www.federalregister.gov/d/c1', publication_date: '2026-10-01', abstract: 'Rules for the deduction of passenger vehicle loan interest.' },
      { title: 'Additional First Year Depreciation Deduction', type: 'Rule', document_number: '2019-18476', html_url: 'https://www.federalregister.gov/d/2019-18476', publication_date: '2019-09-24', abstract: 'Final regulations on the additional first year (bonus) depreciation deduction under section 168(k).' },
    ] });
  }]]));
  const r = await call(citeTax, 'research', { question: 'bonus depreciation 168(k)', source: 'irs_rulemaking' });
  assert.equal(term, 'bonus depreciation "section 168(k)"');
  assert.deepEqual(r.map((p) => p.citation), ['FR Doc. 2019-18476']);
});
