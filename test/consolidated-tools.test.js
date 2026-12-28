// Since 0.3.0: five or six tools per part. The 0.2.0 names are gone (0.4.0).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport } from '../src/core/http.js';
import { transport, calls } from './mock-net.js';
import { citeTax, citeAudit, citeAccounting, citeAll } from '../src/servers.js';

beforeEach(() => {
  setTransport(transport);
  calls.length = 0;
  delete process.env.TYPESAFE_API_KEY;
  delete process.env.JEV_API_KEY;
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

test('each part lists five or six tools, the combined server seventeen', async () => {
  const names = async (f) => (await (await connect(f)).listTools()).tools.map((t) => t.name);
  assert.deepEqual(await names(citeTax), ['research', 'get_source', 'verify_citation', 'status', 'taxpayer']);
  assert.deepEqual(await names(citeAudit), ['research', 'get_source', 'verify_citation', 'status', 'framework', 'single_audits']);
  assert.deepEqual(await names(citeAccounting), ['research', 'get_source', 'verify_citation', 'status', 'reporting_basis', 'filings']);
  assert.equal((await names(citeAll)).length, 17);
});

test('research takes a source filter, and the filter list is in its schema', async () => {
  const client = await connect(citeAudit);
  const { tools } = await client.listTools();
  const research = tools.find((t) => t.name === 'research');
  assert.deepEqual(research.inputSchema.properties.source.enum, ['all', 'pcaob', 'uniform_guidance']);
  const r = await call(client, 'research', { question: 'confirmation', source: 'pcaob' });
  assert.ok(r.results.some((x) => x.citation === 'AS 2310'));
});

test('research without a source still wants a real question', async () => {
  const client = await connect(citeTax);
  const r = await call(client, 'research', { question: '179' });
  assert.equal(r._isError, true);
  assert.match(r.error, /fuller question/);
});

test('accounting research can look up ASC topics', async () => {
  const client = await connect(citeAccounting);
  const r = await client.callTool({ name: 'research', arguments: { question: 'warrants', source: 'asc_topics' } });
  const list = JSON.parse(r.content[0].text);
  assert.ok(Array.isArray(list) && list.some((x) => /815/.test(x.citation)));
});

test('taxpayer: one part answers as before, both parts come back keyed', async () => {
  const client = await connect(citeTax);
  const one = await call(client, 'taxpayer', { tax_year: 2026, item: 'standard deduction' });
  assert.equal(one.tax_year, 2026);
  assert.deepEqual(one.amounts.map((a) => a.value), [16100, 32200, 24150]);
  const both = await call(client, 'taxpayer', { description: 'S corp with two owners, tax year 2026', tax_year: 2026, item: '179' });
  assert.equal(both.taxpayer.entity, 's_corporation');
  assert.ok(both.amounts.amounts.length >= 1);
  const none = await call(client, 'taxpayer', {});
  assert.equal(none._isError, true);
});

test('audit framework combines framework, crosswalk and thresholds', async () => {
  const client = await connect(citeAudit);
  const r = await call(client, 'framework', { description: 'nonprofit that spent $1.2M of federal grants in FY2025', topic_or_standard: 'going concern' });
  assert.ok(r.framework.frameworks.some((f) => f.id === 'single_audit'));
  assert.ok(r.crosswalk.topics.length >= 1);
  const x = await call(client, 'framework', { topic_or_standard: 'QC 1000' });
  assert.ok(x.topics[0].pcaob_other.some((o) => o.citation === 'PCAOB QC 1000'), 'one part comes back unkeyed');
});

test('accounting status covers one ASU and the whole year', async () => {
  const client = await connect(citeAccounting);
  const year = await call(client, 'status', { entity_type: 'other', fiscal_year_begin: '2026-01-01' });
  assert.ok(Array.isArray(year.required_first_time) && Array.isArray(year.not_yet_required));
  const one = await call(client, 'status', { asu_or_topic: 'ASU 2023-09', entity_type: 'pbe', fiscal_year_begin: '2025-01-01' });
  assert.equal(one.updates.length, 1);
  const none = await call(client, 'status', { entity_type: 'pbe' });
  assert.equal(none._isError, true);
});

test('verify_citation with no citation lists the sources and version', async () => {
  const client = await connect(citeTax);
  const r = await call(client, 'verify_citation', {});
  assert.equal(r.version, '0.9.5');
  assert.ok(r.sources.length >= 6);
});

test('the 0.2.0 names are gone, on each part and on the combined server', async () => {
  for (const [f, old] of [[citeTax, 'law_status'], [citeAudit, 'crosswalk'], [citeAccounting, 'list_sources'], [citeAll, 'tax_list_sources']]) {
    const client = await connect(f);
    const r = await client.callTool({ name: old, arguments: {} }).catch((err) => ({ isError: true, content: [{ text: err.message }] }));
    assert.equal(r.isError, true, old);
    assert.match(r.content[0].text, /not found/, old);
  }
  const client = await connect(citeAll);
  const filings = await call(client, 'accounting_filings', {});
  assert.equal(filings._isError, true);
});
