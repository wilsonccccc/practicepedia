// PracticePedia: Audit planner and reference builders (US edition).

import { passage } from './passage.js';
import * as ecfr from '../sources/ecfr.js';
import * as pcaob from '../sources/pcaob.js';
import * as govinfo from '../sources/govinfo.js';
import {
  PCAOB_AS, PCAOB_RETIRED, PCAOB_OTHER, PCAOB_INDEX_URL, AU_C, AICPA_SAS_URL, SAS_EFFECTIVE,
  YELLOW_BOOK, GREEN_BOOK, UG_SUBPART_F, UG_2024, COMPLIANCE_SUPPLEMENT_URL,
} from '../domains/audit-register.js';
import { detectFrameworks } from '../domains/audit.js';

const USC_NAMES = { '15|78j-1': 'Securities Exchange Act of 1934 § 10A (audit requirements)' };

const AUDIT_TYPES = new Set(['pcaob', 'pcaob_other', 'cfr', 'auc', 'isa', 'gagas', 'sas']);
export const auditCitations = (cites) => cites.filter((c) => AUDIT_TYPES.has(c.type) && (c.type !== 'cfr' || [2, 17].includes(c.title)));

export function sasFor(aucNum) {
  return SAS_EFFECTIVE.filter((s) => s.auc.includes(Number(aucNum)));
}

export function aucRef(num, match = 'explicit') {
  const sas = sasFor(num);
  return passage({
    citation: `AU-C ${num}`,
    title: AU_C[num] || null,
    source: 'AICPA Statements on Auditing Standards (clarified)',
    authority: 'citation-only',
    url: AICPA_SAS_URL,
    jurisdiction: 'US: audits of nonissuers under GAAS (also incorporated by GAGAS)',
    license: 'citation-only',
    attribution: '© AICPA. Text not served: AICPA terms object to use in AI systems without a licence.' +
      (sas.length ? ` Recent change: ${sas.map((s) => `SAS ${s.sas} (${s.subject}), ${s.effective}`).join('; ')}.` : ''),
    match,
  });
}

export function sasRef(num) {
  const s = SAS_EFFECTIVE.find((x) => x.sas === Number(num));
  return passage({
    citation: `SAS No. ${num}`,
    title: s ? `${s.subject} (amends AU-C ${s.auc.join(', ')})` : null,
    source: 'AICPA Statements on Auditing Standards',
    authority: 'citation-only',
    url: AICPA_SAS_URL,
    effective: s?.effective || null,
    jurisdiction: 'US nonissuer audits (GAAS)',
    license: 'citation-only',
    attribution: `© AICPA; citation only.${s ? ` Effective date as reported at ${s.source_url}; confirm with the AICPA.` : ' Not in PracticePedia\'s SAS list.'}`,
    match: 'explicit',
  });
}

export function pcaobOtherRef(key) {
  const r = PCAOB_OTHER[key];
  return passage({
    citation: `PCAOB ${key}`,
    title: r?.title || null,
    source: 'PCAOB standards and rules',
    authority: 'standard',
    url: r?.notes?.[0]?.source_url || PCAOB_INDEX_URL,
    effective: r?.notes?.[0]?.text || null,
    jurisdiction: 'US: registered public accounting firms auditing issuers and broker-dealers',
    license: 'reuse-with-conditions',
    attribution: 'Source: PCAOB, pcaobus.org. Open the PCAOB page for the text.',
    match: 'explicit',
  });
}

export function gagasRef(chapter, paragraph, match = 'explicit') {
  return passage({
    citation: paragraph ? `GAGAS ${paragraph} (2024 revision)` : `GAGAS chapter ${chapter} (2024 revision)`,
    title: YELLOW_BOOK.chapters[chapter] || null,
    source: 'GAO Government Auditing Standards (Yellow Book)',
    authority: 'standard',
    url: YELLOW_BOOK.pdf,
    effective: YELLOW_BOOK.effective,
    jurisdiction: 'US government audits and audits of federal award recipients',
    license: 'public-domain',
    attribution: 'GAO work, not subject to copyright. ' + (paragraph ? 'Paragraph text not extracted yet: read it in the PDF.' : 'Chapter reference.'),
    match,
  });
}

export function greenBookRef(match = 'topic') {
  return passage({
    citation: GREEN_BOOK.citation,
    title: `Five components: ${GREEN_BOOK.components.join(', ')}`,
    source: 'GAO Green Book',
    authority: 'standard',
    url: GREEN_BOOK.url,
    effective: GREEN_BOOK.effective,
    jurisdiction: 'US federal entities; referenced by 2 CFR 200.303 for award recipients',
    license: 'public-domain',
    attribution: GREEN_BOOK.note,
    match,
  });
}

export function complianceSupplementRef() {
  return passage({
    citation: 'OMB Compliance Supplement (2 CFR 200, Appendix XI)',
    title: 'Program-specific compliance requirements and audit procedures',
    source: 'Office of Management and Budget',
    authority: 'official-guidance',
    url: COMPLIANCE_SUPPLEMENT_URL,
    license: 'public-domain',
    attribution: 'Federal work. Use the edition that covers the audit period.',
    match: 'topic',
  });
}

export function pcaobNotes(num) {
  return PCAOB_AS[Number(num)]?.notes || [];
}

/** Effective-date status for one standard, against an optional period. */
export function standardStatus(c, { period_begin, period_end } = {}) {
  const judge = (date, basis) => {
    if (!date || !basis) return null;
    const ref = /beginning/.test(basis) ? period_begin : /ending/.test(basis) ? period_end : period_end || period_begin;
    if (!ref) return null;
    // A rule that takes effect on a date (not by period) and falls inside the
    // period does not cover the whole period: it takes effect during it.
    if (basis === 'on' && period_begin && period_end && period_begin < date && date <= period_end) {
      return `takes effect during this period (on ${date})`;
    }
    if (basis === 'on' && period_end && period_end < date) return 'not yet effective for this period';
    if (basis === 'on' && period_begin) return period_begin >= date ? 'applies' : 'not yet effective for this period';
    return ref >= date ? 'applies' : 'not yet effective for this period';
  };
  if (c.type === 'pcaob') {
    const r = PCAOB_AS[Number(c.num)];
    const gone = PCAOB_RETIRED[Number(c.num)];
    if (!r && gone) return { citation: `AS ${c.num}`, title: gone.title, framework: 'PCAOB', known: true, superseded: gone.note, url: pcaob.standardUrl(c.num), changes: [] };
    if (!r) return { citation: `AS ${c.num}`, known: false, note: 'Not a PCAOB auditing standard in PracticePedia\'s index.' };
    return {
      citation: `AS ${c.num}`, title: r.title, framework: 'PCAOB', url: pcaob.standardUrl(c.num),
      changes: (r.notes || []).map((n) => ({ ...n, for_this_period: judge(n.effective, n.basis) })),
      note: r.notes?.length ? null : 'No recent change recorded by PracticePedia. The PCAOB page lists amendment dates.',
    };
  }
  if (c.type === 'pcaob_other') {
    const r = PCAOB_OTHER[c.key];
    return { citation: `PCAOB ${c.key}`, title: r?.title || null, known: Boolean(r), framework: 'PCAOB', changes: (r?.notes || []).map((n) => ({ ...n, for_this_period: judge(n.effective, n.basis) })) };
  }
  if (c.type === 'auc' || c.type === 'sas') {
    const list = c.type === 'sas' ? SAS_EFFECTIVE.filter((s) => s.sas === Number(c.num)) : sasFor(c.num);
    return {
      citation: c.type === 'sas' ? `SAS No. ${c.num}` : `AU-C ${c.num}`,
      title: c.type === 'auc' ? AU_C[c.num] || null : list[0]?.subject || null,
      framework: 'AICPA GAAS',
      changes: list.map((s) => ({ text: `SAS ${s.sas} (${s.subject}): ${s.effective}`, source_url: s.source_url, effective: s.date, basis: s.basis, for_this_period: judge(s.date, s.basis) })),
    };
  }
  if (c.type === 'gagas') {
    return { citation: `GAGAS (2024 revision)`, framework: 'GAGAS', changes: [{ text: YELLOW_BOOK.effective, source_url: YELLOW_BOOK.url, effective: YELLOW_BOOK.effective_date, basis: 'period_beginning', for_this_period: judge(YELLOW_BOOK.effective_date, 'period_beginning') }] };
  }
  if (c.type === 'cfr' && c.title === 2) {
    return { citation: `2 CFR § ${c.section}`, title: UG_SUBPART_F[c.section] || null, framework: 'Uniform Guidance', changes: [{ text: `2024 revision: ${UG_2024.single_audit_change}`, source_url: UG_2024.source_url, effective: '2024-10-01', basis: 'period_beginning', for_this_period: judge('2024-10-01', 'period_beginning') }] };
  }
  return { citation: JSON.stringify(c), known: false, note: 'No effective-date record for this citation.' };
}

/** Single Audit thresholds for a fiscal year that begins on the given date. */
export function singleAuditThresholds(fiscal_year_begin) {
  const revised = fiscal_year_begin >= UG_2024.awards_effective;
  return {
    fiscal_year_begin,
    rules: revised ? '2024 revision of 2 CFR 200' : 'pre-2024 Uniform Guidance (2014 text, as amended)',
    single_audit_threshold: revised ? 1000000 : 750000,
    minimum_type_a_threshold: revised ? 1000000 : 750000,
    explanation: `A non-federal entity that expends ${revised ? '$1,000,000' : '$750,000'} or more in federal awards in the fiscal year must have a Single Audit or, where allowed, a program-specific audit (2 CFR 200.501).`,
    changes_2024: UG_2024.thresholds,
    effective_rule: UG_2024.single_audit_change,
    source_url: UG_2024.source_url,
    check: 'Quote 2 CFR 200.501 and 200.518 with get_source to confirm the current text.',
  };
}

export function planAudit(cls, domain, q) {
  const jobs = [];
  const refs = [];
  const fw = detectFrameworks(cls.question || q);
  const topics = cls.topics.map((id) => domain.topics.find((t) => t.id === id)).filter(Boolean);
  const t = cls.terms;
  const issuer = fw.frameworks.includes('pcaob');
  const nonissuer = fw.frameworks.some((f) => f !== 'pcaob');
  const role = (f) => (!fw.determined ? 'framework not stated' : fw.frameworks.includes(f) ? 'primary' : 'comparison');

  for (const topic of topics) {
    for (const n of topic.pcaob.slice(0, issuer || !fw.determined ? 2 : 1)) {
      jobs.push([`PCAOB AS ${n}`, () => pcaob.standard(n, { queryTerms: t }).then((p) => [{ ...p, match: 'topic', full_text: undefined, framework: 'pcaob', role: role('pcaob'), changes: pcaobNotes(n) }])]);
    }
    for (const s of topic.ug.slice(0, 2)) jobs.push([`2 CFR § ${s}`, () => ecfr.section(2, s, { queryTerms: t }).then((p) => [{ ...p, match: 'topic', full_text: undefined, framework: 'single_audit', role: role('single_audit') }])]);
    // Statutes on the auditor of a public company (Exchange Act § 10A, 15 U.S.C. § 78j-1):
    // public text that answers even when pcaobus.org refuses this server.
    if (issuer || !fw.determined) {
      for (const [title, sec, phrases = []] of topic.usc || []) {
        jobs.push([`${title} U.S.C. § ${sec}`, () => govinfo.uscSection(title, sec, { queryTerms: t, phrases }).then((p) => [{ ...p, match: 'topic', full_text: undefined, framework: 'pcaob', role: role('pcaob'), ...(USC_NAMES[`${title}|${sec}`] ? { also_known_as: USC_NAMES[`${title}|${sec}`] } : {}) }])]);
      }
    }
    for (const s of topic.sx || []) jobs.push([`17 CFR § ${s}`, () => ecfr.section(17, s, { queryTerms: t }).then((p) => [{ ...p, match: 'topic', full_text: undefined, framework: 'pcaob', role: role('pcaob') }])]);
    for (const n of topic.auc) refs.push({ ...aucRef(n, 'topic'), framework: 'aicpa_gaas', role: role('aicpa_gaas') });
    for (const ch of topic.yb) refs.push({ ...gagasRef(ch, null, 'topic'), framework: 'gagas', role: role('gagas') });
    for (const k of topic.other || []) refs.push({ ...pcaobOtherRef(k), match: 'topic', framework: 'pcaob', role: role('pcaob') });
    if (topic.id === 'icfr' && nonissuer) refs.push(greenBookRef());
  }
  if (topics.some((x) => x.id === 'single_audit') || fw.frameworks.includes('single_audit')) {
    jobs.push(['eCFR search (2 CFR 200)', () => ecfr.search(q, { title: 2, part: 200, perPage: 4 })]);
    refs.push(complianceSupplementRef());
  }
  return { jobs, refs, frameworks: fw };
}
