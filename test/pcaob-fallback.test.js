// pcaobus.org refuses some cloud servers (HTTP 403). The Audit part must
// still check AS numbers, name the standard and, with a saved copy, quote it.

import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { setTransport, sourceStatus } from '../src/core/http.js';
import { transport } from './mock-net.js';
import { citeAudit } from '../src/servers.js';
import { findParagraph } from '../src/sources/pcaob.js';
import { save } from '../src/core/snapshots.js';

const dir = mkdtempSync(join(tmpdir(), 'pcaob-'));
const SAVED = 'AS 2401: Consideration of Fraud in a Financial Statement Audit\n.01 This standard establishes requirements and provides direction relevant to fulfilling the auditor\'s responsibility for fraud. ' + 'Placeholder text. '.repeat(20) + '\n.05 The auditor has a responsibility to plan and perform the audit to obtain reasonable assurance about whether the financial statements are free of material misstatement, whether caused by error or fraud.';
save('pcaob', 'AS2401', { citation: 'PCAOB AS 2401', title: 'AS 2401: Consideration of Fraud in a Financial Statement Audit', url: 'https://pcaobus.org/x', text: SAVED }, { date: '2026-12-05', dir });

const refusing = (url, init) => (/pcaobus\.org/.test(url) ? { url, status: 403, body: 'Forbidden' } : transport(url, init));

beforeEach(() => {
  setTransport(refusing);
  process.env.PRACTICEPEDIA_SNAPSHOT_DIR = dir;
});
after(() => delete process.env.PRACTICEPEDIA_SNAPSHOT_DIR);

async function call(name, args) {
  const server = citeAudit();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name, arguments: args });
  return { error: r.isError, ...JSON.parse(r.content[0].text) };
}

test('verify_citation checks AS numbers against the local index when pcaobus.org refuses', async () => {
  const fake = await call('verify_citation', { citation: 'AS 2999' });
  assert.equal(fake.valid, false);
  const real = await call('verify_citation', { citation: 'AS 2310.05' });
  assert.equal(real.valid, true);
  assert.equal(real.paragraph_checked, false, 'no saved copy of AS 2310, so the paragraph is not checked');
  assert.match(real.title, /Confirmation/i);
  const saved = await call('verify_citation', { citation: 'AS 2401.05' });
  assert.equal(saved.valid, true);
  assert.equal(saved.paragraph_checked, true);
  const badPara = await call('verify_citation', { citation: 'AS 2401.99' });
  assert.equal(badPara.valid, false, 'a paragraph missing from the saved text is not real');
  const retired = await call('verify_citation', { citation: 'AS 1205' });
  assert.equal(retired.valid, true);
  assert.match(retired.superseded, /AS 1206/);
});

test('get_source returns the standard by name and link, or from the saved copy, not an error', async () => {
  const none = await call('get_source', { citation: 'AS 2310.05' });
  assert.ok(!none.error);
  assert.equal(none.excerpt, null);
  assert.match(none.text_status, /unavailable: pcaobus\.org did not answer/);
  assert.equal(none.url, 'https://pcaobus.org/oversight/standards/auditing-standards/details/AS2310');
  const saved = await call('get_source', { citation: 'AS 2401.05' });
  assert.ok(!saved.error);
  assert.equal(saved.text_status, 'saved_copy');
  assert.match(saved.as_of, /2026-12-05/);
  assert.match(saved.excerpt, /^\.05 The auditor has a responsibility/);
  assert.equal(saved.paragraph_found, true);
});

test('fraud research for a listed company returns PCAOB passages while pcaobus.org refuses', async () => {
  const r = await call('research', { question: 'What are the auditor\'s fraud responsibilities for a listed company on Nasdaq?' });
  const as2401 = r.passages.find((p) => p.citation === 'PCAOB AS 2401');
  assert.ok(as2401, `passages: ${r.passages.map((p) => p.citation).join(', ')}`);
  assert.match(as2401.excerpt, /fraud/);
  assert.ok(as2401.score > 0, 'passages carry a relevance score');
});

test('/health shows which sources refused the server', async () => {
  await call('get_source', { citation: 'AS 1101' });
  const s = sourceStatus();
  assert.equal(s['pcaobus.org'].ok, false);
  assert.equal(s['pcaobus.org'].status, 403);
});

test('findParagraph finds a paragraph mark only at the start of a line', () => {
  assert.ok(findParagraph('x\n.05 text', '.05') > 0);
  assert.equal(findParagraph('see paragraph.05 of AS', '.05'), -1);
  assert.equal(findParagraph('.050 text', '.05'), -1);
});
