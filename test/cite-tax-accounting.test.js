// PracticePedia: Tax and PracticePedia: Accounting (US) tests: the
// country setting, dated law changes and yearly amounts, ASU effective dates,
// the new tools, and US-only scoping.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { extractCitations } from '../src/core/cite.js';
import { citeTax, citeAccounting } from '../src/servers.js';
import { LAW_CHANGES, YEAR_AMOUNTS, evaluateChange } from '../src/domains/tax-register.js';
import { ASUS, asuStatus, findAsu } from '../src/domains/accounting-register.js';
import { tax } from '../src/domains/tax.js';
import { accounting } from '../src/domains/accounting.js';

beforeEach(() => {
  setTransport(transport);
  calls.length = 0;
  delete process.env.TYPESAFE_API_KEY;
  delete process.env.COURTLISTENER_TOKEN;
  delete process.env.PRACTICEPEDIA_COUNTRY;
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
const change = (id) => LAW_CHANGES.find((c) => c.id === id);

test('Tax and Accounting share the country setting and the naming of Audit', () => {
  assert.equal(tax.name, 'PracticePedia: Tax');
  assert.equal(tax.serverName, 'practicepedia-tax');
  assert.equal(accounting.name, 'PracticePedia: Accounting');
  assert.equal(accounting.serverName, 'practicepedia-accounting');
  process.env.PRACTICEPEDIA_COUNTRY = 'CA';
  assert.throws(() => citeTax(), /PracticePedia: Tax supports these countries: US/);
  assert.throws(() => citeAccounting(), /PracticePedia: Accounting supports these countries: US/);
});

test('law changes: effective dates are checked against the tax year', () => {
  const st = (id, y, b) => evaluateChange(change(id), b ? { tax_year_begin: b } : { tax_year: y }).status;
  assert.equal(st('bonus_depreciation', 2024), 'does_not_apply');
  assert.equal(st('bonus_depreciation', 2025), 'partly', 'only property acquired after January 19, 2025');
  assert.equal(st('bonus_depreciation', 2026), 'applies');
  assert.equal(st('section_179', 2024), 'does_not_apply');
  assert.equal(st('section_179', 2025), 'applies');
  assert.equal(st('section_174a', null, '2025-07-01'), 'applies', 'fiscal year beginning after 2024');
  assert.equal(st('section_174a', null, '2024-07-01'), 'does_not_apply');
  assert.equal(st('no_tax_on_tips', 2028), 'applies');
  assert.equal(st('no_tax_on_tips', 2029), 'does_not_apply');
  assert.equal(st('clean_vehicle_credits_end', 2025), 'partly');
  assert.equal(st('clean_vehicle_credits_end', 2026), 'does_not_apply');
  assert.equal(st('information_reporting_threshold', 2025), 'does_not_apply');
  assert.equal(st('information_reporting_threshold', 2026), 'applies');
  assert.equal(st('form_1099k_threshold', 2022), 'applies', 'retroactive');
  assert.equal(st('salt_cap', 2030), 'does_not_apply');
});

test('every register entry names a source and says when it is secondary', () => {
  for (const c of LAW_CHANGES) {
    assert.ok(c.sources.length && c.sources.every((s) => s.url.startsWith('https://')), c.id);
    if (c.sources.some((s) => !s.primary)) assert.ok(c.secondary_note, `${c.id} needs a secondary_note`);
  }
  for (const [year, items] of Object.entries(YEAR_AMOUNTS)) {
    for (const [k, a] of Object.entries(items)) assert.ok(a.cite && a.source.url.startsWith('https://'), `${year} ${k}`);
  }
  for (const a of ASUS) assert.match(a.asu, /^20\d\d-\d\d$/);
});

test('PracticePedia: Tax tools: status and taxpayer', async () => {
  const client = await connect(citeTax);
  let r = await call(client, 'status', { topic_or_section: 'bonus depreciation', tax_year: 2025 });
  const bonus = r.changes.find((c) => c.id === 'bonus_depreciation');
  assert.equal(bonus.for_period.status, 'partly');
  assert.deepEqual(bonus.guidance, ['Notice 2026-11']);
  assert.equal(bonus.source_quality, 'primary');
  assert.equal(r.law.citation, 'Pub. L. 119-21, 139 Stat. 72');

  r = await call(client, 'status', { topic_or_section: 'IRC 179' });
  const s179 = r.changes.find((c) => c.id === 'section_179');
  assert.match(s179.source_quality, /mixed/);
  assert.ok(s179.sources.some((s) => s.kind === 'secondary'));

  r = await call(client, 'taxpayer', { tax_year: 2026, item: 'standard deduction' });
  assert.deepEqual(r.amounts.map((a) => a.value), [16100, 32200, 24150]);
  assert.ok(r.amounts.every((a) => a.kind === 'primary' && /Rev\. Proc\. 2025-32/.test(a.cite)));
  r = await call(client, 'taxpayer', { tax_year: 2026, item: 'salt' });
  assert.equal(r.amounts[0].kind, 'secondary');
  r = await call(client, 'taxpayer', { tax_year: 2019 });
  assert.equal(r._isError, true);

  r = await call(client, 'taxpayer', { description: 'S corp with two owners, tax year 2026' });
  assert.equal(r.entity, 's_corporation');
  assert.match(r.return_form, /1120-S/);
  assert.ok(r.law_changes_to_check.some((c) => c.id === 'section_199a'));
  assert.ok(r.law_changes_to_check.every((c) => c.for_period.status !== 'does_not_apply'));
  r = await call(client, 'taxpayer', { description: 'Ontario corporation filing a T2 with CRA' });
  assert.match(r.out_of_scope, /US federal tax only/);
});

test('PracticePedia: Tax research adds dated law changes for the year asked', async () => {
  const client = await connect(citeTax);
  const r = await call(client, 'research', { question: 'Can my client take bonus depreciation on equipment bought in 2026?' });
  assert.equal(r.interpretation.domain, 'PracticePedia: Tax');
  const bonus = r.law_changes.find((c) => c.id === 'bonus_depreciation');
  assert.equal(bonus.for_period.status, 'applies');
  assert.ok(r.passages.length && r.passages.every((p) => p.quote_allowed));
  assert.ok(!calls.some((c) => c.url.includes('justice.gc.ca')));
  const v = await call(client, 'verify_citation', { citation: 'Notice 2026-11' });
  assert.equal(v.valid, true);
  assert.equal((await call(client, 'verify_citation', { citation: 'AS 2310' })).valid, false, 'audit citations belong to the Audit part');
});

test('ASU citations are read and checked', async () => {
  assert.deepEqual(extractCitations('Is ASU 2024-03 required?')[0], { type: 'asu', year: 2024, num: 3 });
  assert.deepEqual(extractCitations('ASU No. 2023-09 income taxes')[0], { type: 'asu', year: 2023, num: 9 });
  const client = await connect(citeAccounting);
  assert.equal((await call(client, 'verify_citation', { citation: 'ASU 2024-03' })).valid, true);
  assert.equal((await call(client, 'verify_citation', { citation: 'ASU 2099-01' })).valid, false);
  const old = await call(client, 'verify_citation', { citation: 'ASU 2019-12' });
  assert.equal(old.valid, null, 'older ASU: may be real, not in the list');
  const g = await call(client, 'get_source', { citation: 'ASU 2024-03' });
  assert.equal(g.quote_allowed, false);
  assert.equal(g.excerpt, null);
  assert.match(g.url, /fasb\.org/);
});

test('ASU effective dates by entity type and fiscal year', () => {
  const st = (asu, entity_type, fiscal_year_begin) => asuStatus(findAsu(...asu.split('-')), { entity_type, fiscal_year_begin }).status;
  assert.equal(st('2024-03', 'pbe', '2026-01-01'), 'not_yet_required');
  assert.equal(st('2024-03', 'pbe', '2027-01-01'), 'required_first_year');
  assert.equal(st('2024-03', 'pbe', '2028-01-01'), 'required');
  assert.equal(st('2024-03', 'other', '2027-01-01'), 'not_applicable');
  assert.equal(st('2023-09', 'pbe', '2026-01-01'), 'required');
  assert.equal(st('2023-09', 'other', '2026-01-01'), 'required_first_year');
  assert.equal(st('2023-09', 'other', '2025-07-01'), 'not_yet_required', 'fiscal year must begin after December 15, 2025');
  assert.equal(st('2023-06', 'pbe', '2026-01-01'), 'contingent');
});

test('PracticePedia: Accounting tools: status and reporting_basis', async () => {
  const client = await connect(citeAccounting);
  let r = await call(client, 'status', { asu_or_topic: 'ASU 2024-03', entity_type: 'pbe', fiscal_year_begin: '2027-01-01' });
  assert.equal(r.updates[0].status, 'required_first_year');
  assert.match(r.source_quality, /secondary/);
  assert.match(r.confirm_at.url, /fasb\.org/);
  assert.equal(r.updates[0].reference.quote_allowed, false);

  r = await call(client, 'status', { asu_or_topic: 'ASC 740' });
  assert.ok(r.updates.some((u) => u.asu === 'ASU 2023-09'));

  r = await call(client, 'status', { entity_type: 'other', fiscal_year_begin: '2026-01-01' });
  const first = r.required_first_time.map((x) => x.asu);
  for (const a of ['ASU 2023-09', 'ASU 2024-01', 'ASU 2025-05']) assert.ok(first.includes(a), a);
  assert.ok(r.not_yet_required.some((x) => x.asu === 'ASU 2025-10'));
  assert.ok(r.other.some((x) => x.asu === 'ASU 2024-03' && x.status === 'not_applicable'));

  r = await call(client, 'reporting_basis', { description: 'Nasdaq-listed bank, FY2027' });
  assert.equal(r.entity_type, 'pbe');
  assert.ok(r.first_required_this_year.some((x) => x.asu === 'ASU 2024-03'));
  r = await call(client, 'reporting_basis', { description: 'county school district' });
  assert.equal(r.out_of_scope, true);
  assert.match(r.framework, /GASB/);
});

test('PracticePedia: Accounting research: ASU status, ASC never quoted, IFRS out of scope', async () => {
  const client = await connect(citeAccounting);
  let r = await call(client, 'research', { question: 'Is ASU 2024-03 expense disaggregation required for a Nasdaq-listed company in fiscal year 2027?' });
  assert.equal(r.interpretation.domain, 'PracticePedia: Accounting');
  const u = r.standard_updates.find((x) => x.asu === 'ASU 2024-03');
  assert.equal(u.status, 'required_first_year');
  const ref = r.references.find((x) => x.citation === 'ASU 2024-03');
  assert.ok(ref && ref.excerpt === null && ref.quote_allowed === false);
  assert.ok(!r.passages.some((p) => /FASB/.test(p.source)), 'no FASB text in passages');

  r = await call(client, 'research', { question: 'Under IFRS 16, how are leases measured by a UK company?' });
  assert.match(r.interpretation.note, /covers US GAAP and SEC sources only/);
  assert.match(r.out_of_scope, /IFRS is not covered/);

  const s = await call(client, 'verify_citation', {});
  assert.equal(s.country, 'US');
  assert.ok(s.sources.some((x) => /secondary/.test(x.kind)));
});
