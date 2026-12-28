// PracticePedia: Audit, the first part of the PracticePedia line: cited
// audit sources for AI agents. Country-specific by design;
// only the United States is built so far. Each country entry lists its
// frameworks and sources, so another country can be added as a new entry
// without touching the core.

import { PCAOB_AS, AU_C, YELLOW_BOOK } from './audit-register.js';
import { PRODUCT_NAME, countryFor, SUPPORTED_COUNTRIES } from './country.js';

export { AU_C, YELLOW_BOOK };
/** AS number -> title, for older callers. */
export const PCAOB = Object.fromEntries(Object.entries(PCAOB_AS).map(([n, v]) => [n, v.title]));

export { PRODUCT_NAME };
/** PracticePedia is one product line; Audit is its first part. */
export const PART = 'Audit';

export const COUNTRIES = {
  US: {
    name: 'United States',
    frameworks: {
      pcaob: { label: 'PCAOB standards (audits of SEC issuers and broker-dealers)', standards: 'PCAOB AS, QC, EI and independence rules; SEC Regulation S-X Rules 2-01 and 2-02' },
      aicpa_gaas: { label: 'AICPA GAAS (audits of private companies and nonprofits)', standards: 'AU-C sections (citation only)' },
      gagas: { label: 'GAO Government Auditing Standards (Yellow Book)', standards: 'GAGAS 2024 revision, which incorporates AICPA GAAS for financial audits' },
      single_audit: { label: 'Single Audit under the Uniform Guidance', standards: '2 CFR 200 Subpart F, GAGAS, AU-C 935, OMB Compliance Supplement' },
    },
  },
};

export function countryFromEnv() {
  const c = countryFor(PART);
  if (!COUNTRIES[c]) throw new Error(`${PRODUCT_NAME}: ${PART} supports these countries: ${SUPPORTED_COUNTRIES.join(', ')}. Got "${c}".`);
  return c;
}

const RX = {
  pcaob: /\b(issuer|public compan|publicly traded|listed compan|sec registrant|registrant|10-k|10-q|form 20-f|broker-dealer|pcaob|sox|sarbanes|integrated audit|critical audit matter|\bcam\b)/i,
  single: /\b(single audit|uniform guidance|federal award|federal grant|major program|sefa|schedule of expenditures of federal awards|compliance supplement|2 cfr 200|subrecipient|questioned cost|federal audit clearinghouse|data collection form)/i,
  gagas: /\b(gagas|yellow book|government auditing standards|governmental|government entit|municipal|city of|county|school district|state agency|public utility district|performance audit)/i,
  aicpa: /\b(private compan|privately held|nonissuer|non-issuer|nonprofit|non-profit|not-for-profit|charity|foundation|family-owned|small business|gaas|au-c|aicpa|bank covenant|lender)/i,
};

/** Which US audit frameworks a question or engagement description points to. */
export function detectFrameworks(text) {
  const out = [];
  const reasons = {};
  const hit = (k, rx) => {
    const m = text.match(rx);
    if (m) { out.push(k); reasons[k] = `mentions "${m[0].trim()}"`; }
  };
  hit('single_audit', RX.single);
  hit('pcaob', RX.pcaob);
  hit('gagas', RX.gagas);
  hit('aicpa_gaas', RX.aicpa);
  if (out.includes('single_audit')) {
    for (const k of ['gagas', 'aicpa_gaas']) if (!out.includes(k)) { out.push(k); reasons[k] = 'a Single Audit is performed under GAGAS, which incorporates AICPA GAAS'; }
  } else if (out.includes('gagas') && !out.includes('aicpa_gaas')) {
    out.push('aicpa_gaas'); reasons.aicpa_gaas = 'GAGAS financial audits incorporate AICPA GAAS';
  }
  return { frameworks: out, reasons, determined: out.length > 0 };
}

export const audit = {
  id: 'audit',
  name: `${PRODUCT_NAME}: ${PART}`,
  serverName: 'practicepedia-audit',
  instructions: 'PracticePedia: cited answers for US audit, tax, and accounting. This server is the Audit part: PCAOB standards, AICPA references, GAO, and the Uniform Guidance. United States only. It returns passages and citations. Research aid, not audit advice.',
  titlePrefix: `${PRODUCT_NAME} ${PART}`,
  label: 'US audit and assurance',
  country: 'US',
  scopeHint: ' Say who the audit is for (public company, private company, nonprofit, government, federal award recipient) so the right framework is used.',
  examples: '"AS 2310.05", "AU-C 540", "QC 1000", "SAS 145", "GAGAS 3.21", "2 CFR 200.501", "Rule 3526"',
  disclaimer: 'Research aid, not audit advice or a substitute for professional judgment. Confirm the standard and version in force for the period being audited.',
  topics: [
    { id: 'risk_assessment', label: 'Risk assessment and understanding the entity', keywords: ['risk assessment', 'risk of material misstatement', 'rmm', 'understanding the entity', 'significant risk', 'inherent risk', 'control risk', 'sas 145'], pcaob: [2110, 2301, 1101], auc: [315, 330], yb: [6], ug: [] },
    { id: 'materiality', label: 'Materiality and evaluating misstatements', keywords: ['materiality', 'performance materiality', 'trivial', 'misstatement', 'uncorrected'], pcaob: [2105, 2810], auc: [320, 450], yb: [6], ug: ['200.518'] },
    { id: 'fraud', label: 'Fraud and journal entry testing', keywords: ['fraud', 'journal entry testing', 'management override', 'revenue recognition presumption', 'brainstorm'], pcaob: [2401], auc: [240], yb: [6], ug: [], usc: [[15, '78j-1', ['illegal acts', 'reasonable assurance of detecting']]] },
    { id: 'laws_regs', label: 'Laws, regulations and illegal acts', keywords: ['illegal act', 'noncompliance with laws', 'laws and regulations', 'noclar'], pcaob: [2405], auc: [250], yb: [6], ug: [], usc: [[15, '78j-1', ['illegal acts', 'reasonable assurance of detecting']]] },
    { id: 'estimates', label: 'Accounting estimates, fair value and specialists', keywords: ['estimate', 'fair value', 'impairment', 'allowance', 'valuation', 'specialist', 'pricing service'], pcaob: [2501, 1210], auc: [540, 620], yb: [], ug: [] },
    { id: 'going_concern', label: 'Going concern', keywords: ['going concern', 'substantial doubt', 'ability to continue'], pcaob: [2415], auc: [570], yb: [], ug: [] },
    { id: 'icfr', label: 'Internal control over financial reporting', keywords: ['internal control', 'icfr', 'material weakness', 'significant deficiency', 'control deficiency', 'sox', '404', 'green book', 'coso'], pcaob: [2201, 1305], auc: [265], yb: [6], ug: ['200.303', '200.516'] },
    { id: 'confirmations', label: 'External confirmations', keywords: ['confirmation', 'confirm', 'bank confirmation', 'receivable confirmation'], pcaob: [2310], auc: [505], yb: [], ug: [] },
    { id: 'sampling_analytics', label: 'Sampling and analytical procedures', keywords: ['sampling', 'sample size', 'analytical procedure', 'substantive analytic', 'expectation'], pcaob: [2315, 2305], auc: [530, 520], yb: [], ug: [] },
    { id: 'evidence_tech', label: 'Audit evidence and technology-assisted analysis', keywords: ['audit evidence', 'technology-assisted', 'data analytics', 'information produced by the entity', 'ipe', 'electronic information'], pcaob: [1105], auc: [500], yb: [6], ug: [] },
    { id: 'specific_items', label: 'Inventory, litigation and investments', keywords: ['inventory', 'inventories', 'observation', 'litigation', "lawyer's letter", 'legal letter', 'derivative', 'investment in securities'], pcaob: [2510, 2505, 2503], auc: [501], yb: [], ug: [] },
    { id: 'related_parties', label: 'Related parties', keywords: ['related part'], pcaob: [2410], auc: [550], yb: [], ug: [] },
    { id: 'service_orgs', label: 'Service organizations and SOC reports', keywords: ['service organization', 'soc 1', 'soc report', 'outsourced', 'third-party processor'], pcaob: [2601], auc: [402], yb: [], ug: [] },
    { id: 'internal_audit', label: 'Using internal audit and initial audits', keywords: ['internal audit', 'internal auditor', 'predecessor', 'successor', 'initial audit', 'opening balance', 'first-year audit'], pcaob: [2605, 2610], auc: [610, 510, 210], yb: [], ug: [] },
    { id: 'subsequent_events', label: 'Subsequent events and representations', keywords: ['subsequent event', 'representation letter', 'management representation', 'written representation'], pcaob: [2801, 2805], auc: [560, 580], yb: [], ug: [] },
    { id: 'reporting', label: "Auditor's report and opinions", keywords: ["auditor's report", 'audit report', 'opinion', 'qualified', 'adverse', 'disclaimer', 'emphasis of matter', 'critical audit matter', 'key audit matter', 'dating'], pcaob: [3101, 3105, 3110], auc: [700, 701, 705, 706], yb: [6], ug: ['200.515'] },
    { id: 'other_info', label: 'Supplementary and other information', keywords: ['supplementary information', 'supplemental information', 'other information', 'rsi', 'md&a'], pcaob: [2701, 2705, 2710], auc: [720, 725, 730], yb: [], ug: [] },
    { id: 'documentation', label: 'Audit documentation', keywords: ['documentation', 'workpaper', 'work paper', 'archiv', 'assembly'], pcaob: [1215], auc: [230], yb: [6], ug: ['200.517'] },
    { id: 'governance_comms', label: 'Communications with the audit committee or those charged with governance', keywords: ['audit committee', 'those charged with governance', 'communicat'], pcaob: [1301], auc: [260, 265], yb: [6], ug: [] },
    { id: 'quality', label: 'Quality management, quality control and engagement quality review', keywords: ['quality control', 'quality management', 'qc 1000', 'sqms', 'engagement quality review', 'eqr', 'monitoring'], pcaob: [1220], auc: [220], yb: [5], ug: [], other: ['QC 1000'] },
    { id: 'group_audits', label: 'Group audits and other auditors', keywords: ['group audit', 'component auditor', 'other auditor', 'lead auditor', 'multi-location', 'sas 149', 'referred-to auditor'], pcaob: [1201, 1206, 2101], auc: [600], yb: [], ug: [] },
    { id: 'independence', label: 'Independence and ethics', keywords: ['independence', 'nonaudit service', 'non-audit service', 'ethics', 'threat', 'safeguard', 'contingent fee', 'pre-approval', 'tax service'], pcaob: [], auc: [], yb: [3], ug: [], other: ['Rule 3520', 'Rule 3526', 'EI 1000'], sx: ['210.2-01'] },
    { id: 'single_audit', label: 'Single Audit and federal awards (Uniform Guidance)', keywords: ['single audit', 'uniform guidance', 'federal award', 'major program', 'sefa', 'compliance supplement', '2 cfr', 'type a', 'type b', 'questioned cost', 'subrecipient', 'grant', 'low-risk auditee', 'clearinghouse'], pcaob: [], auc: [935], yb: [6], ug: ['200.501', '200.518', '200.514', '200.516'] },
    { id: 'performance_audit', label: 'Government performance audits', keywords: ['performance audit', 'audit objective', 'finding element', 'criteria condition cause effect'], pcaob: [], auc: [], yb: [8, 9], ug: [] },
    { id: 'interim_reviews', label: 'Interim reviews and filings', keywords: ['interim review', '10-q review', 'review of interim', 'comfort letter', 'registration statement', 's-1', 'consent'], pcaob: [4105, 4101, 6101], auc: [], yb: [], ug: [] },
  ],
  citationTypes: ['pcaob', 'pcaob_other', 'cfr', 'auc', 'sas', 'gagas', 'isa'],
};
