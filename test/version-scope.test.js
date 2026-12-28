// Version and build commit, out-of-scope answers, tips § 224 and
// Federal Register phrase matching (Dec 5, 2026, third pass).

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { citeTax, citeAccounting, citeAudit, citeAll } from '../src/servers.js';
import { VERSION } from '../src/core/server.js';
import { queryPhrases, namedSections } from '../src/sources/fedreg.js';
import pkg from '../package.json' with { type: 'json' };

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

async function connect(factory) {
  const server = factory();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

async function call(factory, name, args) {
  const client = await connect(factory);
  const r = await client.callTool({ name, arguments: args });
  const data = JSON.parse(r.content[0].text);
  return Array.isArray(data) ? data : { error: r.isError, ...data };
}

test('version 0.9.6 is reported by every part, the combined server and package.json', async () => {
  assert.equal(VERSION, '0.9.6');
  assert.equal(pkg.version, VERSION);
  assert.equal(pkg.name, 'practicepedia');
  assert.equal(pkg.license, 'AGPL-3.0-only');
  assert.match(typeof pkg.repository === 'string' ? pkg.repository : pkg.repository.url, /^https:\/\/github\.com\/nagax-k\/practicepedia(\.git)?$/);
  for (const f of [citeTax, citeAudit, citeAccounting]) {
    const client = await connect(f);
    const info = client.getServerVersion();
    assert.equal(info.version, '0.9.6');
    assert.match(info.name, /^practicepedia-/);
    assert.match(info.title, /^PracticePedia: /);
    assert.equal(info.websiteUrl, 'https://practicepedia.ai');
    assert.match(client.getInstructions(), /PracticePedia: cited answers/);
    assert.doesNotMatch(client.getInstructions(), /parentOrganization/);
    const r = await client.callTool({ name: 'verify_citation', arguments: {} });
    const data = JSON.parse(r.content[0].text);
    assert.equal(data.version, '0.9.6');
    assert.ok('commit' in data);
  }
  const all = await connect(citeAll);
    assert.equal(all.getServerVersion().version, '0.9.6');
  assert.equal(all.getServerVersion().name, 'practicepedia');
  assert.equal(all.getServerVersion().title, 'PracticePedia');
  assert.match(all.getInstructions(), /audit_, tax_, or accounting_/);
});

test('IFRS question: marked out of scope and no passages or references', async () => {
  const r = await call(citeAccounting, 'research', { question: 'How does a lessee account for a short-term lease under IFRS 16?' });
  assert.match(r.out_of_scope, /IFRS is not covered/);
  assert.deepEqual(r.passages, []);
  assert.deepEqual(r.references, []);
});

test('an off-topic question gets a clear out-of-scope message, not an empty answer', async () => {
  const r = await call(citeAudit, 'research', { question: 'What is the best pizza topping for a party?' });
  assert.match(r.out_of_scope, /does not look like a question PracticePedia: Audit covers/);
  assert.deepEqual(r.passages, []);
});

test('tips law change names IRC § 224, and verify_citation knows § 224 when the Code edition lacks it', async () => {
  const r = await call(citeTax, 'status', { topic_or_section: 'tips' });
  const tips = (r.changes || r.law_changes || []).find((c) => c.id === 'no_tax_on_tips');
  assert.ok(tips, JSON.stringify(r).slice(0, 300));
  assert.deepEqual(tips.irc, ['IRC § 224']);
  setTransport(withRoutes([[/govinfo\.gov|uscode\.house\.gov/, () => ({ status: 404, body: 'not found' })]]));
  const v = await call(citeTax, 'verify_citation', { citation: 'IRC § 224' });
  assert.equal(v.valid, true);
  assert.match(v.check, /Pub\. L\. 119-21/);
});

test('Federal Register: a QBI query keeps only results on § 199A or the phrase', async () => {
  assert.deepEqual(namedSections('qualified business income deduction 199A'), ['199A']);
  assert.ok(queryPhrases('qualified business income deduction').includes('business income'));
  setTransport(withRoutes([[/federalregister\.gov\/api\/v1\/documents\.json/, () => json({ results: [
    { title: 'Deduction for Qualified Tips', type: 'Proposed Rule', document_number: '2026-1', html_url: 'https://www.federalregister.gov/d/2026-1', publication_date: '2026-09-01', abstract: 'Rules for the deduction for qualified tips under section 224.' },
    { title: 'Deduction for Interest on Qualified Passenger Vehicle Loans', type: 'Rule', document_number: '2026-2', html_url: 'https://www.federalregister.gov/d/2026-2', publication_date: '2026-10-01', abstract: 'Rules for the deduction for qualified passenger vehicle loan interest.' },
    { title: 'Qualified Business Income Deduction', type: 'Rule', document_number: '2026-3', html_url: 'https://www.federalregister.gov/d/2026-3', publication_date: '2026-11-01', abstract: 'Amendments to the regulations under section 199A on the qualified business income deduction.' },
  ] })]]));
  const r = await call(citeTax, 'research', { question: 'qualified business income deduction 199A', source: 'irs_rulemaking' });
  assert.deepEqual(r.map((p) => p.citation), ['FR Doc. 2026-3']);
  const r2 = await call(citeTax, 'research', { question: 'qualified business income deduction', source: 'irs_rulemaking' });
  assert.deepEqual(r2.map((p) => p.citation), ['FR Doc. 2026-3']);
});
