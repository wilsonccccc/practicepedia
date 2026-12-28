// The research pipeline every server shares:
// classify -> plan -> fetch in parallel -> rank -> package with citations.

import { classify } from './classify.js';
import { passage, rankPassages } from './passage.js';
import { termCoverage } from './text.js';
import * as ecfr from '../sources/ecfr.js';
import * as govinfo from '../sources/govinfo.js';
import * as fedreg from '../sources/fedreg.js';
import * as irs from '../sources/irs.js';
import * as courts from '../sources/courtlistener.js';
import * as canada from '../sources/canada.js';
import * as sec from '../sources/sec.js';
import * as pcaob from '../sources/pcaob.js';
import { AU_C } from '../domains/audit.js';
import {
  planAudit as planAuditUS, auditCitations, aucRef as aucRefUS, sasRef, pcaobOtherRef, gagasRef, pcaobNotes,
} from './audit-research.js';
import { ASC, ASC_LINK, SAB, SAB_LINK, accountingCitations, detectReportingBasis } from '../domains/accounting.js';
import { STATE_NOTE, taxCitations, detectTaxpayer } from '../domains/tax.js';
import { changesFor, presentChange, ACT } from '../domains/tax-register.js';
import { asusForTopic, asuStatus, findAsu, sourceBlock, ASU_SOURCES } from '../domains/accounting-register.js';
import { FOREIGN_HINT } from '../domains/country.js';

export const LINKS = {
  aicpa: 'https://www.aicpa-cima.com/resources/download/aicpa-statements-on-auditing-standards-currently-effective',
  iaasb: 'https://www.iaasb.org/publications/2025-handbook-international-quality-management-auditing-review-other-assurance-and-related-services',
};

/** Each country-specific part opens only its own citation types. */
export const SCOPES = { audit: auditCitations, tax: taxCitations, accounting: accountingCitations };

// ---------- citation-only references (licensed texts) ----------

export function ascRef(c) {
  const topic = Number(c.topic);
  const parts = [c.topic, c.subtopic, c.section, c.paragraph].filter(Boolean).join('-');
  return passage({
    citation: `FASB ASC ${parts}`,
    title: ASC[topic] ? `Topic ${topic}: ${ASC[topic]}` : `Topic ${topic}`,
    source: 'FASB Accounting Standards Codification',
    authority: 'citation-only',
    url: ASC_LINK,
    jurisdiction: 'US GAAP',
    license: 'citation-only',
    attribution: `Read ${parts} free at asc.fasb.org (free account). The Codification is © Financial Accounting Foundation.`,
    match: c.match || 'explicit',
  });
}

export function aucRef(num, match = 'explicit') {
  return aucRefUS(num, match);
}

/** PracticePedia: Audit is US only: an ISA citation is answered with its AU-C counterpart. */
export function isaRef(num, match = 'explicit') {
  const base = aucRefUS(num, match);
  return {
    ...base,
    citation: `ISA ${num}`,
    title: AU_C[num] ? `US counterpart: AU-C ${num}, ${AU_C[num]}` : null,
    jurisdiction: 'International (not covered: PracticePedia: Audit is US only)',
    attribution: 'PracticePedia: Audit covers US standards only. ISA text is © IFAC and not served. ' + (AU_C[num] ? `For a US nonissuer audit see AU-C ${num}.` : 'No AU-C counterpart in PracticePedia\'s list.'),
  };
}

function sabRef(num) {
  const s = SAB[num];
  return passage({
    citation: s ? `SAB No. ${num} (codified at SAB ${s.topic})` : `SAB No. ${num}`,
    title: s?.title || null,
    source: 'SEC Staff Accounting Bulletins',
    authority: 'official-guidance',
    url: SAB_LINK,
    jurisdiction: 'US (SEC registrants)',
    license: 'public-domain',
    attribution: 'SEC staff views, not Commission rules. Check whether a later SAB modified or rescinded it.',
    match: 'explicit',
  });
}

/** An ASU is cited, never quoted: the text is © Financial Accounting Foundation. */
export function asuRef(c, match = 'explicit') {
  const a = findAsu(c.year, c.num);
  return passage({
    citation: `ASU ${c.year}-${String(c.num).padStart(2, '0')}`,
    title: a ? a.title : null,
    source: 'FASB Accounting Standards Updates',
    authority: 'citation-only',
    url: ASU_SOURCES.confirm_at.url,
    jurisdiction: 'US GAAP',
    license: 'citation-only',
    attribution: 'Read the ASU free at fasb.org. ASU text is © Financial Accounting Foundation.' + (a ? ' Effective dates: see standard_updates (from a secondary source; confirm in the ASU).' : ''),
    match,
  });
}

// ---------- resolving one explicit citation to live text ----------

export async function resolveCitation(c, queryTerms = [], { asOf } = {}) {
  switch (c.type) {
    case 'irc': return govinfo.uscSection(26, c.section, { queryTerms, asOf, subsection: c.subsection?.match(/\(([^)]+)\)/)?.[1] }).then((p) => withLawChanges(p, c.section));
    case 'cfr': return ecfr.section(c.title, c.section, { queryTerms, asOf });
    case 'irs_guidance': return irs.guidance(c.kind, c.year, c.num);
    case 'irs_pub': return irs.publication(c.num, queryTerms, { asOf });
    case 'irs_form': return irs.instructions(c.form, queryTerms, { asOf });
    case 'ca_act': return canada.section(c.act, c.section, { queryTerms, subsection: c.subsection });
    case 'pcaob': return pcaob.standard(c.num, { queryTerms, paragraph: c.paragraph, asOf }).then((p) => ({ ...p, changes: pcaobNotes(c.num) }));
    case 'pcaob_other': return pcaobOtherRef(c.key);
    case 'gagas': return gagasRef(c.chapter, c.paragraph);
    case 'sas': return sasRef(c.num);
    case 'auc': return aucRef(c.num);
    case 'isa': return isaRef(c.num);
    case 'asc': return ascRef(c);
    case 'asu': return asuRef(c);
    case 'sab': return sabRef(c.num);
    default: throw new Error(`Cannot open citation type ${c.type}`);
  }
}

// ---------- planning ----------

// When the question cites an IRC section, a topic-only section passes only
// if its excerpt is on point: it holds at least half of the question's
// distinctive terms (generic words like "tax", "section" and years don't
// count). Naming the cited section alone is not enough. Without a citation
// every topic passage is kept.
/**
 * An IRC section from the annual edition may predate the 2025 changes, so
 * it carries the recorded changes for that section and says to use them.
 */
export function withLawChanges(p, sec) {
  const changes = changesFor({ irc: sec });
  if (!changes.length) return p;
  const out = { ...p, law_changes: changes.map((c) => presentChange(c, null)) };
  if (p.text_source === 'govinfo_annual') {
    out.edition_warning = `${p.edition_warning || 'This text may predate recent amendments.'} ${changes.length === 1 ? 'A later change to this section is' : `${changes.length} later changes to this section are`} listed in law_changes; where the amounts or rules differ, use law_changes and confirm in the current statute.`;
  }
  return out;
}

export const TOPIC_MIN_RELEVANCE = 0.5;
export function keepTopicPassage(p, cited) {
  if (!cited || !cited.size) return true;
  return typeof p?.relevance === 'number' && p.relevance >= TOPIC_MIN_RELEVANCE;
}

function planTax(cls, domain, q) {
  const jobs = [];
  const refs = [];
  const topics = cls.topics.map((id) => domain.topics.find((t) => t.id === id)).filter(Boolean);
  const t = cls.terms;
  if (cls.jurisdiction === 'us_state' || topics.some((x) => x.state)) {
    refs.push(passage({ ...STATE_NOTE, source: 'Pointer', authority: 'official-guidance', license: 'link-only', attribution: STATE_NOTE.note, match: 'topic' }));
  }
  const cited = new Set(cls.citations.filter((c) => c.type === 'irc').map((c) => c.section));
  for (const topic of topics) {
    // A question that cites a section gets that section's text; other topic
    // sections only bring in unrelated parts (their dated changes still show).
    const irc = cited.size ? [] : topic.irc.slice(0, 2);
    for (const s of irc) jobs.push([`IRC § ${s}`, () => govinfo.uscSection(26, s, { queryTerms: t, phrases: [...cited].map((c) => `section ${c}`) }).then((p) => (keepTopicPassage(p, cited) ? [{ ...withLawChanges(p, s), match: 'topic', full_text: undefined }] : []))]);
    if (topic.regs[0]) jobs.push([`26 CFR § ${topic.regs[0]}`, () => ecfr.section(26, topic.regs[0], { queryTerms: t }).then((p) => [{ ...p, match: 'topic', full_text: undefined }])]);
    if (topic.pubs[0]) jobs.push([`Pub. ${topic.pubs[0]}`, () => irs.publication(topic.pubs[0], t).then((p) => [{ ...p, match: 'topic' }])]);
    else if (topic.forms[0]) jobs.push([`Instructions ${topic.forms[0]}`, () => irs.instructions(topic.forms[0], t).then((p) => [{ ...p, match: 'topic' }])]);
  }
  if (!(cls.jurisdiction === 'us_state' && !topics.length)) {
    jobs.push(['eCFR search (26 CFR)', () => ecfr.search(q, { title: 26, perPage: 4 })]);
    jobs.push(['Federal Register (IRS)', () => fedreg.search(q, { agency: 'irs', perPage: 3 })]);
  }
  if (courts.enabled()) jobs.push(['Court decisions', () => courts.search(q, { courts: ['tax', 'uscfc', 'cafc'], perPage: 3 })]);

  // Dated law changes for the topics and any IRC section cited, checked
  // against the tax year when the question names one.
  const who = detectTaxpayer(cls.question || '');
  const period = who.tax_year ? { tax_year: who.tax_year } : null;
  const seen = new Set();
  const changes = [];
  for (const topic of topics) for (const c of changesFor({ topic: topic.id })) if (!seen.has(c.id)) { seen.add(c.id); changes.push(c); }
  for (const s of cited) for (const c of changesFor({ irc: s })) if (!seen.has(c.id)) { seen.add(c.id); changes.push(c); }
  const shown = changes.map((c) => presentChange(c, period));
  // A change that takes away or limits a deduction the question is about is
  // said up front, not only listed.
  const warnings = shown.filter((c) => c.warning && c.for_period?.status !== 'does_not_apply').map((c) => c.warning);
  const extra = {
    ...(warnings.length ? { warnings } : {}),
    law_changes: shown,
    ...(changes.length ? { law_changes_note: `Recent changes, mainly ${ACT.citation} (enacted ${ACT.enacted}), and earlier changes now taking effect, with later guidance. Each lists its sources and whether they are primary or secondary.${period ? '' : ' Name the tax year to see whether each applies.'}` } : {}),
  };
  return { jobs, refs, extra };
}

function planAccounting(cls, domain, q) {
  const jobs = [];
  const refs = [];
  const topics = cls.topics.map((id) => domain.topics.find((t) => t.id === id)).filter(Boolean);
  const t = cls.terms;
  for (const topic of topics) {
    for (const n of topic.asc) refs.push(ascRef({ topic: String(n), match: 'topic' }));
    for (const n of topic.sab || []) refs.push({ ...sabRef(n), match: 'topic' });
    for (const s of topic.sx.slice(0, 1)) jobs.push([`17 CFR § ${s}`, () => ecfr.section(17, s, { queryTerms: t }).then((p) => [{ ...p, match: 'topic', full_text: undefined }])]);
  }
  jobs.push(['eCFR search (Reg S-X)', () => ecfr.search(q, { title: 17, part: 210, perPage: 3 })]);
  const phrase = edgarPhrase(topics, cls.question || q);
  if (phrase) jobs.push([`EDGAR disclosures: ${phrase}`, () => sec.fullTextSearch(phrase, { forms: ['10-K'], perPage: 3 })]);

  // Recent ASUs touching the topics or cited by number, with their status
  // when the question says who reports and for which fiscal year.
  const basis = detectReportingBasis(cls.question || '');
  const entity_type = basis.basis === 'public_business_entity' ? 'pbe' : ['private_company', 'not_for_profit'].includes(basis.basis) ? 'other' : null;
  const fiscal_year_begin = basis.fiscal_year ? `${basis.fiscal_year}-01-01` : null;
  const ascNums = [...topics.flatMap((x) => x.asc), ...cls.citations.filter((c) => c.type === 'asc').map((c) => Number(c.topic))];
  const asus = new Map(asusForTopic(ascNums, cls.question || q).map((a) => [a.asu, a]));
  for (const c of cls.citations.filter((x) => x.type === 'asu')) { const a = findAsu(c.year, c.num); if (a) asus.set(a.asu, a); }
  const updates = [...asus.values()].map((a) => ({ ...asuStatus(a, { entity_type, fiscal_year_begin }), asc_topics: a.asc, ...(a.note ? { note: a.note } : {}) }));
  const extra = updates.length
    ? { standard_updates: updates, standard_updates_source: sourceBlock(), ...(entity_type ? {} : { standard_updates_note: 'Say whether the entity is a public business entity or not, and the fiscal year, to see which ASUs are required.' }) }
    : {};
  if (['government', 'ifrs'].includes(basis.basis)) {
    extra.out_of_scope = basis.basis === 'government'
      ? 'US state and local governments report under GASB standards, which PracticePedia: Accounting does not cover.'
      : 'IFRS is not covered: PracticePedia: Accounting covers US GAAP and SEC rules only.';
  }
  return { jobs, refs, extra };
}

/**
 * The phrase to search filings for: a topic phrase the question itself uses
 * ("cloud computing arrangement"), else the topic's usual disclosure phrase.
 */
export function edgarPhrase(topics, question) {
  const lower = String(question).toLowerCase();
  for (const t of topics) {
    const used = (t.keywords || []).filter((k) => /\s/.test(k) && !/\d/.test(k) && lower.includes(k)).sort((a, b) => b.length - a.length)[0];
    if (used) return used;
  }
  return topics[0]?.edgar || topics[0]?.label?.split(/[,(]/)[0]?.trim() || null;
}

/**
 * Scores from 0 to 1 that order passages the way they are ranked: a source
 * the question cites scores highest (0.9 to 1); otherwise the share of the
 * question's key terms in the title and excerpt, nudged by authority so
 * equal matches do not tie.
 */
export function scorePassage(p, qTerms) {
  const cov = termCoverage(`${p.title || ''} ${p.excerpt || ''}`, qTerms);
  const own = typeof p.score === 'number' && p.score > 0 && p.score <= 1 ? p.score : 0;
  const base = Math.max(cov, p.authority === 'filing' ? 0 : own);
  const authority = (7 - (p.authority_rank || 6)) / 6; // 1 for statute ... 0.17 for citation-only
  const s = p.match === 'explicit' ? 0.9 + 0.1 * base : 0.85 * base + 0.1 * authority;
  return Math.round(s * 1000) / 1000;
}

/** Least share of key terms a searched (not cited, not topic) result must hold. */
export const SEARCH_MIN_COVERAGE = 0.5;
/** A filing is a practice example only if its excerpt is on the question's subject. */
export const FILING_MIN_COVERAGE = 0.25;

/**
 * Search results and filings pass only if their own text is on point; a
 * question that cites a section also needs that section in the text.
 */
export function keepFound(p, cls) {
  if (p.match === 'explicit' || p.match === 'topic') return true;
  const text = `${p.title || ''} ${p.excerpt || ''}`;
  if (p.authority === 'filing') return Boolean(p.excerpt) && termCoverage(p.excerpt, cls.terms) >= FILING_MIN_COVERAGE;
  const cited = cls.citations.filter((c) => c.type === 'irc').map((c) => c.section);
  if (cited.length && !cited.some((sec) => new RegExp(`(?<![0-9A-Za-z])${sec.replace(/[()]/g, '\\$&')}(?![0-9A-Za-z])`, 'i').test(text))) return false;
  return termCoverage(text, cls.terms) >= SEARCH_MIN_COVERAGE;
}

/** What each part says when a question is not one it covers. */
export function offTopicMessage(domain) {
  const what = {
    tax: 'US federal tax (Internal Revenue Code, Treasury regulations, IRS guidance and tax cases)',
    audit: 'US auditing standards (PCAOB, AICPA, Yellow Book and the Uniform Guidance for single audits)',
    accounting: 'US GAAP (the FASB Codification and ASUs) and SEC reporting rules',
  }[domain.id] || `${domain.country || 'US'} ${domain.coverage || 'standards'}`;
  return `This does not look like a question ${domain.name} covers. It answers questions on ${what}. Rephrase with the standard, section or topic you mean.`;
}

const PLANNERS = { tax: planTax, audit: planAuditUS, accounting: planAccounting };

// ---------- the pipeline ----------

/** Search engines want key terms, not a whole sentence. */
export function searchQuery(cls) {
  return cls.terms.filter((t) => !/^[\d.()\-§]+$/.test(t) && !/^(client|company|corporation|business|deduct|require|requires|section|under|rule)$/.test(t)).slice(0, 6).join(' ');
}

export async function research(domain, { question, jurisdiction, max_results = 8 }) {
  const cls = await classify(question, domain);
  cls.question = question;
  if (jurisdiction) cls.jurisdiction = jurisdiction;
  let countryNote = null;
  let countryScope = null;
  if (domain.country) {
    // Every PracticePedia part answers for its own country only.
    const asked = cls.jurisdiction;
    const before = cls.citations;
    if (asked === 'canada' || asked === 'international' || FOREIGN_HINT.test(question)) {
      countryNote = `${domain.name} covers ${domain.country} ${domain.coverage || 'standards'} only. Sources for other countries are not included${domain.id === 'audit' ? '; US counterparts are shown where they exist' : ''}.`;
    }
    cls.jurisdiction = (domain.keepJurisdictions || []).includes(asked) ? asked : domain.defaultJurisdiction || domain.country;
    cls.citations = (SCOPES[domain.id] || ((x) => x))(before);
    const dropped = before.filter((c) => !cls.citations.includes(c));
    if (countryNote || dropped.length || asked !== cls.jurisdiction) {
      countryScope = { asked_jurisdiction: asked, answered_for: cls.jurisdiction, ...(dropped.length ? { citations_not_covered: dropped } : {}) };
    }
  }
  const q = searchQuery(cls) || question;

  const jobs = [];
  for (const c of cls.citations.slice(0, 4)) {
    jobs.push([`explicit ${c.type}`, () => resolveCitation(c, cls.terms).then((p) => [{ ...p, full_text: undefined }])]);
  }
  const plan = PLANNERS[domain.id](cls, domain, q);
  jobs.push(...plan.jobs.slice(0, 8));

  const settled = await Promise.allSettled(jobs.map(([, fn]) => fn()));
  const found = [];
  const gaps = [];
  settled.forEach((s, i) => {
    if (s.status === 'fulfilled') found.push(...s.value.filter(Boolean));
    else gaps.push(`${jobs[i][0]}: ${s.reason?.message || 'failed'}`);
  });
  const kept = found.filter((p) => keepFound(p, cls));
  const dropped = found.length - kept.length;
  found.length = 0;
  found.push(...kept);
  for (const p of found) {
    delete p.full_text;
    p.score = scorePassage(p, cls.terms);
  }
  for (const r of plan.refs) r.score = scorePassage(r, cls.terms);

  // Passages carry quotable text; anything found without text (licensed
  // standards, PDFs not parsed yet) is a reference with its link. Public
  // filings are practice examples with a link and stay with the passages.
  const isPassage = (p) => p.excerpt || p.authority === 'filing' || (!domain.country && p.authority !== 'citation-only');
  let quotable = rankPassages(found.filter(isPassage)).slice(0, max_results);
  let references = rankPassages(plan.refs.concat(found.filter((p) => !isPassage(p))));

  // A question the part does not cover gets a plain message and no sources,
  // so nothing off-topic reads as an answer.
  const extra = { ...(plan.extra || {}) };
  const noAnchor = !cls.topics.length && !cls.citations.length;
  const lowScope = cls.in_scope === false || (typeof cls.in_scope === 'number' && cls.in_scope < 0.5);
  if (!extra.out_of_scope && noAnchor && (lowScope || !quotable.length)) {
    extra.out_of_scope = offTopicMessage(domain);
  }
  if (extra.out_of_scope) {
    quotable = [];
    references = [];
  }

  return {
    question,
    interpretation: {
      domain: domain.name,
      topics: cls.topics.map((id) => domain.topics.find((t) => t.id === id)?.label || id),
      jurisdiction: cls.jurisdiction,
      explicit_citations: cls.citations,
      classifier: cls.method,
      in_scope: cls.in_scope,
      note: [cls.note, countryNote].filter(Boolean).join(' ') || null,
      ...(domain.country ? { country: domain.country } : {}),
      ...(countryScope ? { country_scope: countryScope } : {}),
      ...(plan.frameworks ? { frameworks: plan.frameworks } : {}),
    },
    ...extra,
    passages: quotable,
    references,
    gaps,
    ...(dropped ? { filtered_out: `${dropped} search result${dropped === 1 ? ' was' : 's were'} left out because ${dropped === 1 ? 'its' : 'their'} text did not hold the question's key terms.` } : {}),
    how_to_use:
      (plan.frameworks ? 'Use the framework marked primary; comparison items are for reference. ' : '') +
      'Answer from passages in authority order (statute or standard, then regulation, then official guidance, then cases). Quote only passages with quote_allowed true and cite each claim with its citation and url. For references with quote_allowed false, cite the number and send the reader to the url; do not reproduce or paraphrase text you have not seen. If passages do not settle the question, say so.',
    disclaimer: domain.disclaimer || 'Research aid, not tax, audit or accounting advice. Confirm the version in force for the period in question.',
  };
}
