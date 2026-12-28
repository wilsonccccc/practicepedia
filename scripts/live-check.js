#!/usr/bin/env node
// Runs real questions against the live sources and prints what came back.
// Needs internet access. Set SOURCE_MCP_USER_AGENT to "Company contact@email"
// (SEC requires it). Optional: FAC_API_KEY, TYPESAFE_API_KEY (Jev), COURTLISTENER_TOKEN.
//   node scripts/live-check.js                 all three parts
//   node scripts/live-check.js --part audit    one part (audit, tax or accounting)
//   node scripts/live-check.js --plan          show the source addresses only, no network

import { setTransport } from '../src/core/http.js';
import { research } from '../src/core/research.js';
import { tax } from '../src/domains/tax.js';
import { audit } from '../src/domains/audit.js';
import { accounting } from '../src/domains/accounting.js';

export const AUDIT_QUESTIONS = [
  [audit, 'For a public company audit, what does AS 2310 require when confirming accounts receivable, and what is the AU-C equivalent?'],
  [audit, 'Our nonprofit spent $1.1 million of federal awards in the fiscal year that began July 1, 2025. Does it need a Single Audit under 2 CFR 200.501?'],
  [audit, 'What does AS 2401 require for testing journal entries for management override in an issuer audit?'],
  [audit, 'Is QC 1000 in effect yet, and what replaces the interim quality control standards?'],
  [audit, 'How does a county government auditor evaluate independence threats under GAGAS 3.21?'],
  [audit, 'When must the auditor evaluate substantial doubt about going concern for a privately held company?'],
];

export const TAX_QUESTIONS = [
  [tax, 'Can my client take section 179 and bonus depreciation on a used truck bought in 2026?'],
  [tax, 'Under Treas. Reg. 1.274-12, are meals provided at a company holiday party 100% deductible?'],
  [tax, 'For tax year 2026, when must a business file Form 1099-NEC for a contractor, and what is the threshold?'],
  [tax, 'Can a C corporation deduct domestic research expenses under section 174A in its 2025 tax year?'],
];

export const ACCOUNTING_QUESTIONS = [
  [accounting, 'How do we measure the right-of-use asset for an operating lease under ASC 842?'],
  [accounting, 'Is ASU 2024-03 expense disaggregation required for a Nasdaq-listed company in fiscal year 2027?'],
  [accounting, 'What income tax disclosures does ASU 2023-09 add for a private company in fiscal year 2026?'],
];

const PARTS = { audit: AUDIT_QUESTIONS, tax: TAX_QUESTIONS, accounting: ACCOUNTING_QUESTIONS };
const partArg = process.argv[process.argv.indexOf('--part') + 1];
export const QUESTIONS = process.argv.includes('--part') && PARTS[partArg] ? PARTS[partArg] : [...AUDIT_QUESTIONS, ...TAX_QUESTIONS, ...ACCOUNTING_QUESTIONS];

const planOnly = process.argv.includes('--plan');
if (planOnly) {
  setTransport(async (url) => {
    console.log('   GET', url);
    return { status: 503, url, body: '' };
  });
}

let failures = 0;
for (const [domain, q] of QUESTIONS) {
  console.log(`\n=== ${domain.name}: ${q}`);
  const t0 = Date.now();
  const r = await research(domain, { question: q });
  if (planOnly) continue;
  console.log(`   ${Date.now() - t0} ms, classifier: ${r.interpretation.classifier}, topics: ${r.interpretation.topics.join('; ')}, jurisdiction: ${r.interpretation.jurisdiction}` +
    (r.interpretation.frameworks ? `, frameworks: ${r.interpretation.frameworks.frameworks.join(', ') || 'not stated'}` : ''));
  for (const p of r.passages) {
    console.log(`   [${p.authority}] ${p.citation} ${p.as_of ? '(' + p.as_of + ')' : ''}\n      ${p.url}\n      ${(p.excerpt || '').replace(/\s+/g, ' ').slice(0, 220)}`);
  }
  for (const p of r.references) console.log(`   [ref:${p.license}] ${p.citation}: ${p.title || ''}`);
  for (const g of r.gaps) console.log(`   ! gap: ${g}`);
  if (!r.passages.length) failures++;
}
if (!planOnly) {
  console.log(`\n${QUESTIONS.length - failures}/${QUESTIONS.length} questions returned passages.`);
  process.exit(failures ? 1 : 0);
}
