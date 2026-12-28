// The servers: shared tools from core/server.js plus each part's own.
// PracticePedia is one product line with three parts, each listable as its
// own MCP server: Audit, Tax and Accounting. All three are US only for now
// and read the same country setting, PRACTICEPEDIA_COUNTRY.

import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { buildServer, VERSION, combine } from './core/server.js';
import { tax, PART as TAX_PART, detectTaxpayer } from './domains/tax.js';
import { LAW_CHANGES, YEAR_AMOUNTS, ACT, CHECKED_ON as TAX_CHECKED_ON, changesFor, presentChange, amountsFor } from './domains/tax-register.js';
import { CANONICAL_ORIGIN, PRODUCT_NAME, TAGLINE, countryFor } from './domains/country.js';
import { audit, PCAOB, COUNTRIES, countryFromEnv, detectFrameworks } from './domains/audit.js';
import { PCAOB_AS, PCAOB_OTHER, PCAOB_INDEX_URL, UG_SUBPART_F, CHECKED_ON } from './domains/audit-register.js';
import { aucRef, gagasRef, pcaobOtherRef, greenBookRef, pcaobNotes, standardStatus, singleAuditThresholds, auditCitations } from './core/audit-research.js';
import { extractCitations } from './core/cite.js';
import * as fac from './sources/fac.js';
import { accounting, ASC, PART as ACCOUNTING_PART, detectReportingBasis } from './domains/accounting.js';
import { ASUS, ENTITY_TYPES, asuStatus, asusForTopic, findAsu, sourceBlock } from './domains/accounting-register.js';
import { ascRef, asuRef } from './core/research.js';
import * as ecfr from './sources/ecfr.js';
import * as fedreg from './sources/fedreg.js';
import * as courts from './sources/courtlistener.js';
import * as sec from './sources/sec.js';

/** Subject words -> ASC topics, for subjects the topic titles do not name. */
const ASC_SUBJECTS = {
  warrant: [815, 480], // 815-40: contracts in an entity's own equity; 480: liabilities vs equity
  convertible: [470, 815],
  'embedded derivative': [815],
  'own equity': [815],
  'stock comp': [718],
  'share-based': [718],
  'cloud computing': [350],
  'internal-use software': [350],
  'crypto': [350],
};
import { standardUrl } from './sources/pcaob.js';

const wrap = (fail, fn) => async (args) => {
  try {
    return await fn(args);
  } catch (err) {
    return fail(err.message, { url: err.url });
  }
};

const YEAR = z.number().int().min(2018).max(2035);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * PracticePedia: Tax, the second part of the PracticePedia line: cited US
 * federal tax sources for AI agents, with a dated register of the 2025 law
 * changes and yearly IRS amounts. Listable as its own MCP server.
 */
export function citeTax(opts = {}) {
  const country = countryFor(TAX_PART);
  const T = tax.titlePrefix;
  return buildServer(tax, (server, ok, fail) => {
    const determine_taxpayer = wrap(fail, async ({ description }) => {
      const d = detectTaxpayer(description);
      const period = d.tax_year ? { tax_year: d.tax_year } : null;
      const topicsByEntity = {
        individual: ['individual_deductions', 'clean_energy', 'charitable_nonprofit'],
        sole_proprietor: ['depreciation', 'qbi', 'individual_deductions', 'worker_classification'],
        partnership: ['depreciation', 'qbi', 'interest_limitation', 'research_credit'],
        s_corporation: ['depreciation', 'qbi', 'interest_limitation', 'research_credit'],
        c_corporation: ['depreciation', 'interest_limitation', 'research_credit', 'charitable_nonprofit'],
        exempt_organization: ['charitable_nonprofit', 'worker_classification'],
        trust_or_estate: ['capital_gains'],
      };
      const ids = topicsByEntity[d.entity] || [];
      const changes = ids.flatMap((t) => changesFor({ topic: t }))
        .filter((c) => c.id !== 'corporate_charitable_floor' || d.entity === 'c_corporation')
        .map((c) => presentChange(c, period));
      return ok({
        country,
        determined: Boolean(d.entity),
        entity: d.entity,
        return_form: d.return_form,
        tax_year: d.tax_year,
        law_changes_to_check: period ? changes.filter((c) => c.for_period.status !== 'does_not_apply') : changes,
        ...(d.foreign ? { out_of_scope: `${tax.name} covers US federal tax only. Canadian and other countries' tax law is not included.` } : {}),
        ...(d.state ? { state_note: 'State taxes are a pointer only in this version.' } : {}),
        next: d.entity
          ? 'Pass the description into research with the question; give the tax year so dated changes are checked.'
          : 'Not clear from the description. Ask what kind of entity it is (or whether it is an individual) and which tax year.',
        note: 'Pointers from the wording of the description, not a determination. Entity classification itself (for example an LLC that elected S status) needs the facts.',
      });
    });

    const law_status = wrap(fail, async ({ topic_or_section, tax_year, tax_year_begin }) => {
      const s = topic_or_section.toLowerCase().trim();
      const sec = (s.replace(/^(irc|section|sec\.?|§)\s*/, '').match(/^\d{1,4}[a-z]?(?:-\d)?/) || [])[0];
      const hits = LAW_CHANGES.filter((c) =>
        c.id === s || c.topic === s || (sec && c.irc.some((x) => x.toLowerCase() === sec)) ||
        c.title.toLowerCase().includes(s) || c.id.replace(/_/g, ' ').includes(s) || s.split(/\s+/).filter((w) => w.length > 2).every((w) => `${c.title} ${c.rule}`.toLowerCase().includes(w)));
      if (!hits.length) return ok({ country, law: ACT, changes: [], checked_on: TAX_CHECKED_ON,
        note: 'No recorded law change matched. The register covers recent changes only; use research for the current text of the law.',
        recorded_changes: LAW_CHANGES.map((c) => c.title) });
      const period = tax_year || tax_year_begin ? { tax_year, tax_year_begin } : null;
      return ok({ country, law: ACT, changes: hits.map((c) => presentChange(c, period)), checked_on: TAX_CHECKED_ON,
        note: 'Summaries, not the text of the law. Read the cited IRC section with get_source and confirm secondary items in the statute or IRS guidance.' });
    });

    const tax_year_amounts = wrap(fail, async ({ tax_year, item }) => {
      const rows = amountsFor(tax_year, item);
      if (!rows) return fail(`No amounts recorded for ${tax_year}.`, { years: Object.keys(YEAR_AMOUNTS) });
      if (!rows.length) return fail('No amount matched that item.', { items: Object.keys(YEAR_AMOUNTS[tax_year]) });
      return ok({ country, tax_year, amounts: rows, checked_on: TAX_CHECKED_ON,
        note: 'Amounts marked secondary come from a firm summary or a computation; confirm them in the cited Rev. Proc. or statute.' });
    });

    const search_treasury_regs = wrap(fail, async ({ query, max_results }) => ok(await ecfr.search(query, { title: 26, perPage: max_results || 8 })));

    const search_irs_rulemaking = wrap(fail, async ({ query, max_results }) => ok(await fedreg.search(query, { agency: 'irs', types: ['RULE', 'PRORULE'], perPage: max_results || 6, matchPhrase: true })));

    const search_tax_cases = wrap(fail, async ({ query, max_results }) => {
      if (!courts.enabled()) return fail('Case search is off. Set COURTLISTENER_TOKEN (your own CourtListener account) to turn it on.');
      return ok(await courts.search(query, { courts: ['tax', 'uscfc', 'cafc'], perPage: max_results || 6 }));
    });

    server.registerTool('status', {
      title: `${T}: is a law change in effect for this tax year`,
      description: `For a topic, IRC section or change, list recent federal law changes (mainly ${ACT.citation}, enacted ${ACT.enacted}) with their effective dates, sources (primary or secondary) and, if you give the tax year, whether each applies. Rules keyed to acquisition, placed-in-service or payment dates can apply to part of a year.`,
      inputSchema: {
        topic_or_section: z.string().min(2).describe('E.g. "bonus depreciation", "179", "174A", "SALT", "1099", "tips", or a topic id such as "depreciation".'),
        tax_year: YEAR.optional().describe('Calendar tax year, e.g. 2026.'),
        tax_year_begin: DATE.optional().describe('First day of a fiscal tax year, YYYY-MM-DD (instead of tax_year).'),
      },
    }, law_status);

    server.registerTool('taxpayer', {
      title: `${T}: which taxpayer and return, and the amounts for a year`,
      description: 'Give description to learn which federal return applies and which recent law changes to check (call this first when the taxpayer type or year is not clear). Give tax_year for that year\'s dollar amounts (standard deduction, brackets, section 179, 448(c) gross receipts, 199A thresholds, estate and gift, fringe benefits, penalties, SALT cap, 1099 threshold), each with its citation; item narrows them. Give both for both.',
      inputSchema: {
        description: z.string().min(5).optional().describe('E.g. "S corp with two owners, tax year 2026", "freelance designer filing for 2025".'),
        tax_year: YEAR.optional().describe('Tax year for the dollar amounts, e.g. 2026.'),
        item: z.string().optional().describe('Narrow the amounts, e.g. "standard deduction", "179", "estate", "salt".'),
      },
    }, wrap(fail, async ({ description, tax_year, item }) => {
      if (!description && !tax_year) return fail('Give description (who the taxpayer is), tax_year (for the amounts), or both.');
      return combine([
        ['taxpayer', () => determine_taxpayer({ description }), Boolean(description)],
        ['amounts', () => tax_year_amounts({ tax_year, item }), Boolean(tax_year)],
      ]);
    }));

    return {
      sources: {
        treasury_regs: { describe: 'Treasury Regulations, 26 CFR, in the eCFR', run: ({ question, max_results }) => search_treasury_regs({ query: question, max_results }) },
        irs_rulemaking: { describe: 'IRS and Treasury final and proposed rules in the Federal Register', run: ({ question, max_results }) => search_irs_rulemaking({ query: question, max_results }) },
        tax_cases: { describe: 'Tax Court, Court of Federal Claims and Federal Circuit opinions; needs your own COURTLISTENER_TOKEN', run: ({ question, max_results }) => search_tax_cases({ query: question, max_results }) },
      },
    };
  }, opts);
}

/**
 * PracticePedia: Audit, the first part of the PracticePedia line: cited US
 * audit sources for AI agents. Listable as its own MCP server. The country comes from
 * PRACTICEPEDIA_COUNTRY (default and only option so far: US).
 */
export function citeAudit(opts = {}) {
  const country = countryFromEnv();
  const C = COUNTRIES[country];
  return buildServer(audit, (server, ok, fail) => {
    const determine_framework = wrap(fail, async ({ description }) => {
      const fw = detectFrameworks(description);
      const amount = description.replace(/,/g, '').match(/\$\s?(\d+(?:\.\d+)?)\s*(m|million|k|thousand)?\b/i);
      let federal = null;
      if (amount && fw.frameworks.includes('single_audit')) {
        const n = Number(amount[1]) * (/^m/i.test(amount[2] || '') ? 1e6 : /^(k|t)/i.test(amount[2] || '') ? 1e3 : 1);
        federal = { amount_read: n, note: `Compare with the Single Audit threshold for the fiscal year (framework with fiscal_year_begin): $1,000,000 for years beginning on or after October 1, 2024, $750,000 before.` };
      }
      return ok({
        country,
        determined: fw.determined,
        frameworks: fw.frameworks.map((f) => ({ id: f, ...C.frameworks[f], why: fw.reasons[f] })),
        ...(federal ? { federal_expenditure: federal } : {}),
        next: fw.determined
          ? 'Pass the same description into research with your question so the matching standards are marked primary.'
          : 'Not clear from the description. Ask whether the entity is an SEC issuer, a private company or nonprofit, a government, and whether it spends federal awards.',
        note: 'Pointers from the wording of the description, not a determination. Several frameworks can apply at once (for example a Single Audit uses GAGAS, AICPA GAAS and 2 CFR 200 Subpart F).',
      });
    });

    const crosswalk = wrap(fail, async ({ topic_or_standard }) => {
      const s = topic_or_standard.toLowerCase().trim();
      const num = (s.match(/\d{3,4}/) || [])[0];
      const hits = audit.topics.filter((t) =>
        t.id === s || t.label.toLowerCase().includes(s) || t.keywords.some((k) => s.includes(k)) ||
        (num && (t.pcaob.includes(Number(num)) || t.auc.includes(Number(num)) || (t.other || []).some((o) => o.includes(num))))
      );
      if (!hits.length) return fail('No matching topic.', { topics: audit.topics.map((t) => t.label) });
      return ok({
        country,
        topics: hits.map((t) => ({
          topic: t.label,
          pcaob: t.pcaob.map((n) => ({ citation: `AS ${n}`, title: PCAOB[n], url: standardUrl(n), quote_allowed: true, changes: pcaobNotes(n) })),
          pcaob_other: (t.other || []).map((k) => pcaobOtherRef(k)),
          sec: (t.sx || []).map((x) => ({ citation: `17 CFR § ${x}`, url: ecfr.sectionUrl(17, x), quote_allowed: true })),
          aicpa: t.auc.map((n) => aucRef(n, 'topic')),
          yellow_book: t.yb.map((ch) => gagasRef(ch, null, 'topic')),
          green_book: t.id === 'icfr' ? [greenBookRef()] : [],
          uniform_guidance: t.ug.map((x) => ({ citation: `2 CFR § ${x}`, title: UG_SUBPART_F[x] || null, url: ecfr.sectionUrl(2, x), quote_allowed: true })),
        })),
        note: 'US only. International (ISA) and Canadian (CAS) standards are not covered.',
      });
    });

    const standard_status = wrap(fail, async ({ citation, period_begin, period_end }) => {
      const text = /^\s*(gagas|yellow book)\s*$/i.test(citation) ? 'GAGAS 1' : citation;
      const c = auditCitations(extractCitations(text, { domain: 'audit' }))[0];
      if (!c) return fail('Could not read that citation.', { examples: ['AS 2310', 'QC 1000', 'AU-C 600', 'SAS 149', 'GAGAS', '2 CFR 200.501'] });
      return ok({ ...standardStatus(c, { period_begin, period_end }), period: { begin: period_begin || null, end: period_end || null }, checked_on: CHECKED_ON,
        note: 'Effective dates were read from the sources linked on each change. Confirm on the standard setter\'s page before relying on them.' });
    });

    const single_audit_thresholds = wrap(fail, async ({ fiscal_year_begin }) => {
      const t = singleAuditThresholds(fiscal_year_begin);
      let current_text = null;
      try {
        const p = await ecfr.section(2, '200.501', { queryTerms: ['expends', 'threshold', 'single audit'] });
        delete p.full_text;
        current_text = p;
      } catch (err) {
        current_text = { error: `Could not read 2 CFR 200.501 right now: ${err.message}`, url: ecfr.sectionUrl(2, '200.501') };
      }
      return ok({ ...t, current_text });
    });

    const search_pcaob_standards = wrap(fail, async ({ keyword }) => {
      const k = keyword.toLowerCase().trim();
      const words = k.split(/\s+/).filter(Boolean);
      const match = (id, title) => id.toLowerCase().includes(k) || words.every((w) => title.toLowerCase().includes(w));
      const hits = [
        ...Object.entries(PCAOB_AS).filter(([n, v]) => match(`AS ${n}`, v.title)).map(([n, v]) => ({ citation: `AS ${n}`, title: v.title, url: standardUrl(n), changes: v.notes || [] })),
        ...Object.entries(PCAOB_OTHER).filter(([key, v]) => match(key, v.title)).map(([key, v]) => ({ citation: `PCAOB ${key}`, title: v.title, url: v.notes?.[0]?.source_url || PCAOB_INDEX_URL, changes: v.notes || [] })),
      ];
      if (!hits.length) return fail('No PCAOB standard or rule matched.', { index: PCAOB_INDEX_URL });
      return ok({ count: hits.length, results: hits.slice(0, 25), index: PCAOB_INDEX_URL, note: 'Use get_source with an AS number to quote the standard\'s text.' });
    });

    const search_uniform_guidance = wrap(fail, async ({ query, max_results }) => ok(await ecfr.search(query, { title: 2, part: 200, perPage: max_results || 8 })));

    const search_single_audits = wrap(fail, async ({ name, uei, audit_year, report_id, max_results }) => {
      if (!fac.enabled()) return fail('Single Audit search is off. Set FAC_API_KEY to your own free api.data.gov key (see fac.gov/api) to turn it on.');
      return ok(await fac.searchAudits({ name, uei, audit_year, report_id, limit: max_results || 10 }));
    });

    const single_audit_findings = wrap(fail, async ({ report_id }) => {
      if (!fac.enabled()) return fail('Single Audit search is off. Set FAC_API_KEY to your own free api.data.gov key (see fac.gov/api) to turn it on.');
      return ok(await fac.reportDetail(report_id));
    });

    server.registerTool('status', {
      title: 'PracticePedia Audit: is a standard or change in effect for this period',
      description: 'For a US standard (AS, QC 1000, EI 1000, AU-C, SAS, GAGAS, 2 CFR 200), list recent changes with their effective dates and, if you give the audit period, whether each applies to it. Effective dates depend on whether a rule keys off the period beginning or ending, so give both when you can.',
      inputSchema: {
        citation: z.string().min(2).describe('E.g. "AS 2310", "QC 1000", "AU-C 600", "SAS 149", "GAGAS", "2 CFR 200.501".'),
        period_begin: DATE.optional().describe('First day of the period audited, YYYY-MM-DD.'),
        period_end: DATE.optional().describe('Last day of the period audited, YYYY-MM-DD.'),
      },
    }, standard_status);

    server.registerTool('framework', {
      title: 'PracticePedia Audit: which standards apply, how they match, Single Audit thresholds',
      description: 'Give description to learn which US frameworks apply (PCAOB, AICPA GAAS, GAGAS, Single Audit); call this first when the framework is not obvious. Give topic_or_standard to match standards across frameworks (PCAOB AS, QC 1000, ethics, AU-C by citation, Yellow Book, Green Book, SEC rules, Uniform Guidance). Give fiscal_year_begin for the Single Audit and Type A thresholds that year, with the current text of 2 CFR 200.501. Any combination works.',
      inputSchema: {
        description: z.string().min(5).optional().describe('E.g. "nonprofit that spent $1.2M of federal grants in FY2025", "Nasdaq-listed bank, integrated audit".'),
        topic_or_standard: z.string().min(2).optional().describe('E.g. "going concern", "AU-C 540", "AS 2401", "QC 1000", "single audit".'),
        fiscal_year_begin: DATE.optional().describe('First day of the auditee\'s fiscal year, YYYY-MM-DD, for the Single Audit thresholds.'),
      },
    }, wrap(fail, async ({ description, topic_or_standard, fiscal_year_begin }) => {
      if (!description && !topic_or_standard && !fiscal_year_begin) return fail('Give description, topic_or_standard or fiscal_year_begin (or several).');
      return combine([
        ['framework', () => determine_framework({ description }), Boolean(description)],
        ['crosswalk', () => crosswalk({ topic_or_standard }), Boolean(topic_or_standard)],
        ['single_audit_thresholds', () => single_audit_thresholds({ fiscal_year_begin }), Boolean(fiscal_year_begin)],
      ]);
    }));

    server.registerTool('single_audits', {
      title: 'PracticePedia Audit: filed Single Audits and their findings',
      description: 'Search the Federal Audit Clearinghouse for Single Audit reports by auditee name, UEI, audit year or report id. With report_id and findings true, list that report\'s audit findings (text, material weakness, questioned costs, repeat findings) and federal awards expended. Needs your own free api.data.gov key in FAC_API_KEY.',
      inputSchema: {
        name: z.string().min(2).optional().describe('Part of the auditee name.'),
        uei: z.string().length(12).optional().describe('12-character Unique Entity ID.'),
        audit_year: z.number().int().min(2016).max(2100).optional(),
        report_id: z.string().optional(),
        findings: z.boolean().optional().describe('With report_id: return that report\'s findings and awards.'),
        max_results: z.number().int().min(1).max(50).optional(),
      },
    }, wrap(fail, async ({ findings, ...q }) => {
      if (findings) {
        if (!q.report_id || q.report_id.length < 5) return fail('Give report_id with findings true (search first to find it).');
        return single_audit_findings({ report_id: q.report_id });
      }
      return search_single_audits(q);
    }));

    return {
      sources: {
        pcaob: { describe: 'PCAOB standards, QC 1000, EI 1000 and rules by number or title words', run: ({ question }) => search_pcaob_standards({ keyword: question }) },
        uniform_guidance: { describe: 'Uniform Guidance, 2 CFR part 200, in the eCFR', run: ({ question, max_results }) => search_uniform_guidance({ query: question, max_results }) },
      },
    };
  }, opts);
}


/**
 * PracticePedia: Accounting, the third part of the PracticePedia line: US
 * GAAP by citation (FASB text is licensed and never served), SEC Regulation
 * S-X and SABs, EDGAR practice and XBRL facts, plus a register of recent ASUs
 * and their effective dates. Listable as its own MCP server.
 */
export function citeAccounting(opts = {}) {
  const country = countryFor(ACCOUNTING_PART);
  const T = accounting.titlePrefix;
  const ENTITY = z.enum(['pbe', 'other']).describe('"pbe" for a public business entity, "other" for private companies and most not-for-profits.');
  return buildServer(accounting, (server, ok, fail) => {
    const determine_reporting_basis = wrap(fail, async ({ description }) => {
      const b = detectReportingBasis(description);
      const map = {
        public_business_entity: { framework: 'US GAAP (FASB ASC) plus SEC rules (Regulation S-X, SABs)', entity_type: 'pbe' },
        private_company: { framework: 'US GAAP (FASB ASC); Private Company Council alternatives may be elected', entity_type: 'other' },
        not_for_profit: { framework: 'US GAAP (FASB ASC, including Topic 958)', entity_type: 'other', note: b.conduit ? 'A not-for-profit that has issued conduit debt traded on an exchange often follows the public business entity dates. Check each ASU.' : 'Not-for-profits that have issued conduit debt traded on an exchange often follow public business entity dates.' },
        government: { framework: 'GASB standards (not covered by PracticePedia: Accounting)', entity_type: null, out_of_scope: true },
        ifrs: { framework: 'IFRS (not covered: PracticePedia: Accounting is US GAAP only)', entity_type: null, out_of_scope: true },
      };
      const m = b.basis ? map[b.basis] : null;
      const fy = b.fiscal_year ? `${b.fiscal_year}-01-01` : null;
      return ok({
        country,
        determined: Boolean(m),
        basis: b.basis,
        ...(m || {}),
        ...(m?.entity_type ? { entity_type_label: ENTITY_TYPES[m.entity_type] } : {}),
        fiscal_year: b.fiscal_year,
        ...(m?.entity_type && fy ? { first_required_this_year: ASUS.map((a) => asuStatus(a, { entity_type: m.entity_type, fiscal_year_begin: fy })).filter((x) => x.status === 'required_first_year') } : {}),
        next: m
          ? (m.out_of_scope ? 'Tell the user this part does not cover that framework.' : 'Pass the description into research with the question, or call status with entity_type and fiscal_year_begin for the ASUs that year.')
          : 'Not clear from the description. Ask whether the entity is an SEC filer or other public business entity, a private company, a not-for-profit or a government.',
        note: 'Pointers from the wording of the description, not a determination. The public business entity definition (ASC master glossary) has several tests.',
        ...sourceBlock(),
      });
    });

    const standard_status = wrap(fail, async ({ asu_or_topic, entity_type, fiscal_year_begin }) => {
      const s = asu_or_topic.trim();
      const asuM = s.match(/(20\d{2})-(\d{1,2})/);
      let hits = [];
      if (asuM) { const a = findAsu(asuM[1], asuM[2]); if (a) hits = [a]; }
      else {
        const num = (s.match(/\b(\d{3})\b/) || [])[1];
        const t = s.toLowerCase();
        const topics = accounting.topics.filter((x) => x.id === t || x.label.toLowerCase().includes(t) || x.keywords.some((k) => t.includes(k.trim())));
        hits = asusForTopic([...(num ? [Number(num)] : []), ...topics.flatMap((x) => x.asc)], num ? null : t);
      }
      if (!hits.length) {
        if (asuM) return ok({ asu: `ASU ${asuM[1]}-${asuM[2].padStart(2, '0')}`, status: 'not_in_register', note: 'Not in PracticePedia\'s list of recent ASUs (2023-05 and later). Check fasb.org.', ...sourceBlock() });
        return fail('No recorded ASU matched.', { asus: ASUS.map((a) => `ASU ${a.asu}: ${a.title}`) });
      }
      return ok({ country, ...(entity_type ? { entity_type: ENTITY_TYPES[entity_type] } : {}), fiscal_year_begin: fiscal_year_begin || null,
        updates: hits.map((a) => ({ ...asuStatus(a, { entity_type, fiscal_year_begin }), asc_topics: a.asc, reference: asuRef({ year: a.asu.slice(0, 4), num: a.asu.slice(5) }, 'topic'), ...(a.note ? { note: a.note } : {}) })),
        ...sourceBlock() });
    });

    const upcoming_asus = wrap(fail, async ({ entity_type, fiscal_year_begin }) => {
      const all = ASUS.map((a) => ({ ...asuStatus(a, { entity_type, fiscal_year_begin }), asc_topics: a.asc, ...(a.note ? { note: a.note } : {}) }));
      const by = (st) => all.filter((x) => st.includes(x.status));
      return ok({ country, entity_type: ENTITY_TYPES[entity_type], fiscal_year_begin,
        required_first_time: by(['required_first_year']),
        not_yet_required: by(['not_yet_required']),
        already_required: by(['required', 'in_effect']),
        other: by(['contingent', 'prospective', 'not_applicable']),
        ...sourceBlock() });
    });

    const asc_lookup = wrap(fail, async ({ subject }) => {
      const s = subject.toLowerCase();
      const num = (s.match(/\b\d{3}\b/) || [])[0];
      const fromTopics = accounting.topics.filter((t) => t.keywords.some((k) => s.includes(k.trim()) || k.includes(s)) || t.label.toLowerCase().includes(s));
      // Subjects whose main topic is not obvious from the topic titles.
      const extra = Object.entries(ASC_SUBJECTS).filter(([k]) => s.includes(k)).flatMap(([, v]) => v);
      const nums = new Set([...(num ? [Number(num)] : []), ...extra, ...fromTopics.flatMap((t) => t.asc)]);
      for (const [n, title] of Object.entries(ASC)) if (title.toLowerCase().includes(s)) nums.add(Number(n));
      if (!nums.size) return fail('No ASC topic matched.', { hint: 'Try a broader word, e.g. "revenue", "debt", "inventory".' });
      const order = [...new Set([...extra, ...[...nums].sort((a, b) => a - b)])];
      return ok(order.map((n) => ascRef({ topic: String(n), match: 'topic' })));
    });

    const search_sec_rules = wrap(fail, async ({ query, max_results }) => ok(await ecfr.search(query, { title: 17, part: 210, perPage: max_results || 8 })));

    const peer_disclosures = wrap(fail, async ({ phrase, forms, from_date, to_date, max_results }) =>
      ok(await sec.fullTextSearch(phrase, { forms: forms || ['10-K'], startdt: from_date, enddt: to_date, perPage: max_results || 8 })));

    const xbrl_facts = wrap(fail, async ({ company, concept, taxonomy }) => ok(await sec.companyConcept(company, concept, { taxonomy: taxonomy || 'us-gaap' })));

    server.registerTool('status', {
      title: `${T}: is an ASU required for this fiscal year`,
      description: 'Give asu_or_topic (an ASU number or ASC topic) for recent Accounting Standards Updates and their effective dates; with entity_type and fiscal_year_begin, whether each is required, required for the first time, or not yet required. Leave asu_or_topic out and give entity_type and fiscal_year_begin to list every recent ASU that becomes required that year, is already required or is still to come (useful for the SAB 74 disclosure and close checklists). Dates come from a secondary source and say so.',
      inputSchema: {
        asu_or_topic: z.string().min(2).optional().describe('E.g. "ASU 2024-03", "2023-09", "ASC 740", "842", "segments".'),
        entity_type: ENTITY.optional(),
        fiscal_year_begin: DATE.optional().describe('First day of the fiscal year, YYYY-MM-DD.'),
      },
    }, wrap(fail, async ({ asu_or_topic, entity_type, fiscal_year_begin }) => {
      if (asu_or_topic) return standard_status({ asu_or_topic, entity_type, fiscal_year_begin });
      if (entity_type && fiscal_year_begin) return upcoming_asus({ entity_type, fiscal_year_begin });
      return fail('Give asu_or_topic, or entity_type and fiscal_year_begin for the whole year.');
    }));

    server.registerTool('reporting_basis', {
      title: `${T}: which US reporting basis and ASU dates apply`,
      description: 'From a short description of the reporting entity, say whether US GAAP applies and which ASU effective-date column to use (public business entity or all other entities). Flags governments (GASB) and IFRS reporters as not covered. Call this first when the entity type is not clear.',
      inputSchema: { description: z.string().min(5).describe('E.g. "Nasdaq-listed bank, FY2027", "family-owned manufacturer, fiscal year 2026", "county school district".') },
    }, determine_reporting_basis);

    server.registerTool('filings', {
      title: `${T}: what public companies disclosed and reported`,
      description: 'Give phrase for an EDGAR full-text search of filings (default 10-K, last two years, newest first): practice, not what GAAP requires. Give company and concept for the values a company reported for one XBRL concept (e.g. us-gaap Revenues, OperatingLeaseLiability), newest first, from data.sec.gov.',
      inputSchema: {
        phrase: z.string().min(3).optional().describe('Exact phrase to find in filings.'),
        forms: z.array(z.string()).optional().describe('With phrase. Default ["10-K"].'),
        from_date: DATE.optional().describe('With phrase. Default: two years before to_date.'),
        to_date: DATE.optional().describe('With phrase. Default: today.'),
        company: z.string().min(1).optional().describe('Ticker (e.g. "MSFT") or CIK, with concept.'),
        concept: z.string().min(2).optional().describe('XBRL concept name, e.g. "OperatingLeaseLiability".'),
        taxonomy: z.string().optional().describe('With concept. Default "us-gaap".'),
        max_results: z.number().int().min(1).max(20).optional(),
      },
    }, wrap(fail, async ({ phrase, forms, from_date, to_date, company, concept, taxonomy, max_results }) => {
      const xbrl = Boolean(company && concept);
      if (!phrase && !xbrl) return fail('Give phrase for a filings search, or company and concept for XBRL values.');
      return combine([
        ['disclosures', () => peer_disclosures({ phrase, forms, from_date, to_date, max_results }), Boolean(phrase)],
        ['xbrl_facts', () => xbrl_facts({ company, concept, taxonomy }), xbrl],
      ]);
    }));

    return {
      sources: {
        sec_rules: { describe: 'SEC Regulation S-X, 17 CFR part 210, in the eCFR', run: ({ question, max_results }) => search_sec_rules({ query: question, max_results }) },
        asc_topics: { describe: 'which FASB ASC topics cover a subject or number (citations and links only)', run: ({ question }) => asc_lookup({ subject: question }) },
      },
    };
  }, opts);
}

/**
 * All three parts on one server, for the combined remote endpoint. Tool names
 * carry the part in front (audit_research, tax_status, accounting_status, ...)
 * because each part has its own research, get_source, verify_citation and
 * status.
 */
export function citeAll() {
  const server = new McpServer(
    { name: 'practicepedia', title: PRODUCT_NAME, version: VERSION, websiteUrl: CANONICAL_ORIGIN },
    { instructions: `${TAGLINE} Tool names on this server start with audit_, tax_, or accounting_. United States only. Research aid, not professional advice. No account and no key.` },
  );
  citeAudit({ server, prefix: 'audit_' });
  citeTax({ server, prefix: 'tax_' });
  citeAccounting({ server, prefix: 'accounting_' });
  return server;
}
