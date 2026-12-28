// PracticePedia: Audit (US audit) tests: framework detection, effective dates,
// thresholds, new citation types and the Federal Audit Clearinghouse tools.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { extractCitations } from '../src/core/cite.js';
import { citeAudit } from '../src/servers.js';
import { detectFrameworks, countryFromEnv, PRODUCT_NAME } from '../src/domains/audit.js';
import { standardStatus, singleAuditThresholds } from '../src/core/audit-research.js';

beforeEach(() => {
  setTransport(transport);
  calls.length = 0;
  delete process.env.TYPESAFE_API_KEY;
  delete process.env.FAC_API_KEY;
  delete process.env.PRACTICEPEDIA_COUNTRY;
});

async function connect(factory = citeAudit) {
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

test('country is a setting: US by default, other countries refused for now', () => {
  assert.equal(PRODUCT_NAME, 'PracticePedia');
  assert.equal(countryFromEnv(), 'US');
  process.env.PRACTICEPEDIA_COUNTRY = 'ca';
  assert.throws(() => countryFromEnv(), /supports these countries: US/);
  assert.throws(() => citeAudit(), /supports these countries/);
});

test('framework detection from an engagement description', () => {
  let f = detectFrameworks('Nasdaq-listed issuer, integrated audit under SOX 404');
  assert.deepEqual(f.frameworks, ['pcaob']);
  f = detectFrameworks('Nonprofit that spent $1.2 million of federal awards');
  assert.ok(['single_audit', 'gagas', 'aicpa_gaas'].every((x) => f.frameworks.includes(x)));
  assert.match(f.reasons.gagas, /Single Audit/);
  f = detectFrameworks('Audit of a privately held manufacturer for its bank covenant');
  assert.deepEqual(f.frameworks, ['aicpa_gaas']);
  f = detectFrameworks('How should we test journal entries?');
  assert.equal(f.determined, false);
});

test('new US citation types are read', () => {
  const c = (q) => extractCitations(q, { domain: 'audit' });
  assert.deepEqual(c('Is QC 1000 in effect?')[0], { type: 'pcaob_other', key: 'QC 1000' });
  assert.deepEqual(c('PCAOB Rule 3526 communication')[0], { type: 'pcaob_other', key: 'Rule 3526' });
  assert.deepEqual(c('GAGAS 3.21 threats')[0], { type: 'gagas', chapter: 3, paragraph: '3.21' });
  assert.deepEqual(c('SAS No. 145 risk assessment')[0], { type: 'sas', num: 145 });
});

test('effective dates: period beginning vs ending decides', () => {
  const as2310 = standardStatus({ type: 'pcaob', num: '2310' }, { period_begin: '2024-07-01', period_end: '2025-06-30' });
  assert.equal(as2310.changes[0].for_this_period, 'applies');
  const qc = standardStatus({ type: 'pcaob_other', key: 'QC 1000' }, { period_begin: '2026-01-01', period_end: '2026-12-14' });
  assert.equal(qc.changes[0].for_this_period, 'not yet effective for this period');
  const sas146 = standardStatus({ type: 'sas', num: 146 }, { period_begin: '2025-01-01', period_end: '2025-12-31' });
  assert.equal(sas146.changes[0].for_this_period, 'not yet effective for this period');
  const sas149 = standardStatus({ type: 'auc', num: '600' }, { period_begin: '2026-01-01', period_end: '2026-12-31' });
  assert.equal(sas149.changes.find((x) => /SAS 149/.test(x.text)).for_this_period, 'applies');
  const gagas = standardStatus({ type: 'gagas', chapter: 1 }, { period_begin: '2025-07-01' });
  assert.equal(gagas.changes[0].for_this_period, 'not yet effective for this period');
});

test('Single Audit threshold follows the fiscal year start', () => {
  assert.equal(singleAuditThresholds('2024-07-01').single_audit_threshold, 750000);
  assert.equal(singleAuditThresholds('2024-10-01').single_audit_threshold, 1000000);
  assert.equal(singleAuditThresholds('2025-01-01').minimum_type_a_threshold, 1000000);
});

test('PracticePedia: Audit lists its tools, its country and US-only sources', async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  assert.deepEqual(names, ['research', 'get_source', 'verify_citation', 'status', 'framework', 'single_audits']);
  const s = await call(client, 'verify_citation', {});
  assert.equal(s.server, 'PracticePedia: Audit');
  assert.equal(s.country, 'US');
  assert.ok(!s.sources.some((x) => /IAASB|ISA|Canad/.test(x.name)), 'no non-US sources');
});

test('research marks the framework and keeps PCAOB changes on the passage', async () => {
  const client = await connect();
  const r = await call(client, 'research', { question: 'For a public company audit, what does AS 2310 require for confirming receivables?' });
  assert.equal(r.interpretation.country, 'US');
  assert.deepEqual(r.interpretation.frameworks.frameworks, ['pcaob']);
  const pc = r.passages.find((p) => p.citation.startsWith('PCAOB AS 2310'));
  assert.ok(pc.changes.some((c) => c.effective === '2025-06-15'));
  const auc = r.references.find((x) => x.citation === 'AU-C 505');
  assert.equal(auc.role, 'comparison');
  assert.equal(auc.excerpt, null);
});

test('research on a federal award question brings Single Audit sources', async () => {
  const client = await connect();
  const r = await call(client, 'research', { question: 'Our nonprofit spent federal awards; which major program rules apply in the single audit?' });
  assert.ok(r.interpretation.frameworks.frameworks.includes('single_audit'));
  assert.ok(r.passages.some((p) => p.citation.startsWith('2 CFR § 200.')));
  assert.ok(r.references.some((x) => /Compliance Supplement/.test(x.citation)));
  assert.ok(r.references.some((x) => x.citation === 'AU-C 935'));
});

test('ISA questions get a US-only note and the AU-C counterpart', async () => {
  const client = await connect();
  const r = await call(client, 'research', { question: 'What does ISA 570 say about going concern?' });
  assert.match(r.interpretation.note, /US standards only/);
  const isa = r.references.find((x) => x.citation === 'ISA 570');
  assert.match(isa.attribution, /AU-C 570/);
  assert.equal(isa.excerpt, null);
});

test('verify_citation handles QC, GAGAS and SAS citations', async () => {
  const client = await connect();
  assert.equal((await call(client, 'verify_citation', { citation: 'QC 1000' })).valid, true);
  assert.equal((await call(client, 'verify_citation', { citation: 'GAGAS 3.21' })).valid, true);
  assert.equal((await call(client, 'verify_citation', { citation: 'Yellow Book chapter 12' })).valid, false);
  assert.equal((await call(client, 'verify_citation', { citation: 'SAS 145' })).valid, true);
  assert.equal((await call(client, 'verify_citation', { citation: 'SAS 131' })).valid, null);
  assert.equal((await call(client, 'verify_citation', { citation: 'AU-C 935' })).valid, true);
  const tax = await call(client, 'verify_citation', { citation: 'IRC 179' });
  assert.equal(tax.valid, false, 'tax citations are out of scope for PracticePedia: Audit');
});

test('framework, status, thresholds and PCAOB search', async () => {
  const client = await connect();
  const d = await call(client, 'framework', { description: 'County school district that spent $1.2M in federal grants' });
  assert.ok(d.frameworks.some((f) => f.id === 'single_audit'));
  assert.equal(d.federal_expenditure.amount_read, 1200000);
  const s = await call(client, 'status', { citation: 'QC 1000', period_begin: '2026-01-01', period_end: '2026-12-31' });
  assert.equal(s.changes[0].for_this_period, 'takes effect during this period (on 2026-12-15)', 'QC 1000 starts Dec 15, inside a calendar-2026 period');
  const s27 = await call(client, 'status', { citation: 'QC 1000', period_begin: '2027-01-01', period_end: '2027-12-31' });
  assert.equal(s27.changes[0].for_this_period, 'applies');
  const s25 = await call(client, 'status', { citation: 'QC 1000', period_begin: '2025-01-01', period_end: '2025-12-31' });
  assert.equal(s25.changes[0].for_this_period, 'not yet effective for this period');
  const t = await call(client, 'framework', { fiscal_year_begin: '2025-07-01' });
  assert.equal(t.single_audit_threshold, 1000000);
  assert.equal(t.current_text.citation, '2 CFR § 200.501');
  const p = await call(client, 'research', { question: 'confirmation', source: 'pcaob' });
  assert.ok(p.results.some((x) => x.citation === 'AS 2310'));
  const x = await call(client, 'framework', { topic_or_standard: 'QC 1000' });
  assert.ok(x.topics[0].pcaob_other.some((o) => o.citation === 'PCAOB QC 1000'));
  const i = await call(client, 'framework', { topic_or_standard: 'independence' });
  assert.ok(i.topics[0].sec.some((o) => o.citation === '17 CFR § 210.2-01'));
});

test('Federal Audit Clearinghouse tools need the customer\'s own key', async () => {
  const client = await connect();
  const off = await call(client, 'single_audits', { name: 'placeholder county' });
  assert.equal(off._isError, true);
  assert.match(off.error, /FAC_API_KEY/);
  process.env.FAC_API_KEY = 'test-fac-key';
  const s = await call(client, 'single_audits', { name: 'placeholder county', audit_year: 2025 });
  assert.equal(s.count, 1);
  assert.equal(s.audits[0].report_id, '2025-06-GSAFAC-0000123456');
  const req = calls.find((c) => c.url.includes('api.fac.gov/general'));
  assert.equal(req.headers['X-Api-Key'], 'test-fac-key');
  assert.equal(new URL(req.url).searchParams.get('auditee_name'), 'ilike.*placeholder county*');
  const f = await call(client, 'single_audits', { report_id: '2025-06-GSAFAC-0000123456', findings: true });
  assert.equal(f.findings[0].material_weakness, 'Y');
  assert.match(f.findings[0].text, /procurement/);
  assert.equal(f.federal_awards[0].assistance_listing, '84.010');
});
