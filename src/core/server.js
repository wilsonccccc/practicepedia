// Builds an MCP server for one domain from the shared core.

import { ircSubtitle } from '../domains/irc-sections.js';
import { ACT, changesFor } from '../domains/tax-register.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { research, resolveCitation, SCOPES, scorePassage } from './research.js';
import { extractCitations } from './cite.js';
import { SourceError } from './http.js';
import { AU_C, PCAOB } from '../domains/audit.js';
import { PCAOB_OTHER, SAS_EFFECTIVE, YELLOW_BOOK } from '../domains/audit-register.js';
import { ASC } from '../domains/accounting.js';
import { findAsu } from '../domains/accounting-register.js';
import { SOURCES } from './sources-catalog.js';
import * as pcaob from '../sources/pcaob.js';
import { PCAOB_RETIRED } from '../domains/audit-register.js';
import { CANONICAL_ORIGIN, TAGLINE } from '../domains/country.js';

export const VERSION = '0.9.5';
/** The git commit this build came from (Render sets RENDER_GIT_COMMIT), so anyone can tell which build is live. */
export const BUILD_COMMIT = (process.env.RENDER_GIT_COMMIT || process.env.CITE_BUILD_COMMIT || '').slice(0, 7) || null;

export function ok(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}
export function fail(message, extra = {}) {
  return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: message, ...extra }, null, 2) }] };
}

// Citations to licensed or unparsed texts are checked against PracticePedia's
// own lists instead of being opened. true = known, false = not real,
// null = cannot tell from the list.
const REGISTRY = {
  auc: (c) => Boolean(AU_C[Number(c.num)]),
  isa: (c) => Boolean(AU_C[Number(c.num)]),
  asc: (c) => Boolean(ASC[Number(c.topic)]),
  // A listed ASU is known. The list is complete from 2023-05 through last
  // year, so an unlisted number there is not real; this year's newest ASUs
  // and older ones may be real; a future year is not.
  asu: (c) => {
    if (findAsu(c.year, c.num)) return true;
    const year = new Date().getUTCFullYear();
    if (c.year > year || c.num < 1) return false;
    if (c.year < year && (c.year > 2023 || (c.year === 2023 && c.num >= 5))) return false;
    return null;
  },
  pcaob_other: (c) => Boolean(PCAOB_OTHER[c.key]) || (/^Rule 35\d\d$/.test(c.key) ? null : false),
  gagas: (c) => Boolean(YELLOW_BOOK.chapters[c.chapter]),
  sas: (c) => (SAS_EFFECTIVE.some((s) => s.sas === Number(c.num)) ? true : null),
};

const CHECK_NOTE = {
  gagas: 'Chapter number checked against the 2024 Yellow Book; paragraph numbers are not checked yet.',
  sas: 'Checked against PracticePedia\'s list of recent SASs (142 and later). An older SAS number may still be real: see the AICPA list.',
  pcaob_other: 'Checked against PracticePedia\'s list of PCAOB QC, EI and independence rules.',
  asu: 'Checked against PracticePedia\'s full list of ASUs from 2023-05 to the end of last year. An older ASU, or one issued this year after the list was updated, may still be real: see fasb.org.',
};

/** A country-specific part only opens its own citation types. */
const scope = (domain, cites) => (domain.country && SCOPES[domain.id] ? SCOPES[domain.id](cites) : cites);

/** Explain a citation this part does not open (another country, or another part). */
function notCovered(domain, all) {
  const foreign = all.some((c) => ['ca_act', 'isa'].includes(c.type));
  return foreign
    ? `${domain.name} covers ${domain.country} sources only; that citation is from another country.`
    : `${domain.name} does not open that kind of citation. Another PracticePedia part may (Audit, Tax or Accounting).`;
}

/**
 * A PCAOB AS number is checked against PracticePedia's index of the
 * standards, so the answer does not depend on pcaobus.org answering. A
 * paragraph is checked in the text when the text could be read.
 */
async function verifyPcaob(citation, c) {
  const n = Number(c.num);
  if (!pcaob.knownStandard(n)) {
    return {
      citation,
      parsed: c,
      valid: false,
      check: 'number checked against PracticePedia\'s index of PCAOB auditing standards',
      reason: `There is no PCAOB auditing standard AS ${n}.`,
      index: 'https://pcaobus.org/oversight/standards/auditing-standards',
    };
  }
  let p = null;
  try {
    p = await pcaob.standard(n, { paragraph: c.paragraph });
  } catch {
    p = null;
  }
  const out = {
    citation,
    parsed: c,
    valid: true,
    check: 'number checked against PracticePedia\'s index of PCAOB auditing standards',
    canonical_citation: `AS ${n}${c.paragraph ? (String(c.paragraph).startsWith('.') ? c.paragraph : `.${String(c.paragraph).padStart(2, '0')}`) : ''}`,
    title: p?.title || PCAOB[n] || null,
    url: pcaob.standardUrl(n),
    ...(PCAOB_RETIRED[n] ? { superseded: PCAOB_RETIRED[n].note } : {}),
  };
  if (c.paragraph) {
    if (p && typeof p.paragraph_found === 'boolean') {
      out.paragraph_checked = true;
      if (!p.paragraph_found) {
        out.valid = false;
        out.reason = `AS ${n} is real, but paragraph ${out.canonical_citation.slice(String(`AS ${n}`).length)} was not found in its text.`;
      }
    } else {
      out.paragraph_checked = false;
      out.note = 'Standard number checked; the paragraph was not, because pcaobus.org did not answer this server and no saved copy is loaded.';
    }
  }
  if (p?.text_status && p.text_status !== 'live') out.text_status = p.text_status;
  return out;
}

export async function verify(domain, citation) {
  const ctx = { canada: /\b(ITA|ETA|Income Tax Act|Excise Tax Act)\b/.test(citation), domain: domain.id };
  const all = extractCitations(citation, ctx);
  const parsed = scope(domain, all);
  if (!parsed.length) {
    // Another country's law is real but not covered (null); another part's citation is not one this server checks (false, as before).
    if (all.length) return { citation, valid: all.some((c) => ['ca_act', 'isa'].includes(c.type)) ? null : false, reason: notCovered(domain, all), supported_formats: domain.citationTypes };
    return { citation, valid: false, reason: 'Not recognised as a citation this server can check.', supported_formats: domain.citationTypes };
  }
  const c = parsed[0];
  if (c.type === 'pcaob') return verifyPcaob(citation, c);
  if (c.type === 'irc' && !ircSubtitle(c.section)) {
    return {
      citation,
      parsed: c,
      valid: false,
      check: 'number checked against the section ranges of the Internal Revenue Code\'s subtitles',
      reason: `There is no IRC § ${c.section}: no subtitle of the Code has a section with that number.`,
      index: 'https://uscode.house.gov/browse/prelim@title26&edition=prelim',
    };
  }
  if (REGISTRY[c.type]) {
    const known = REGISTRY[c.type](c);
    const p = await resolveCitation(c);
    const topicOnly = c.type === 'asc' && known && (c.subtopic || c.section || c.paragraph);
    return {
      citation,
      parsed: c,
      // An ASC topic is checked, but not its subtopic, section or paragraph.
      valid: topicOnly ? null : known,
      ...(c.type === 'asc' ? { valid_topic: known } : {}),
      check: topicOnly
        ? `Only the topic (ASC ${c.topic}) was checked against PracticePedia's list; the subtopic, section and paragraph were not, because the Codification text is licensed.`
        : CHECK_NOTE[c.type] || 'number checked against this server\'s list; the text itself is licensed and was not read',
      ...(c.type === 'isa' && domain.country ? { note: `${domain.name} is ${domain.country} only. ISA ${c.num} exists in IAASB's set; the US counterpart is AU-C ${c.num}.` } : {}),
      canonical_citation: p.citation,
      title: p.title,
      url: p.url,
      ...(topicOnly ? { warning: 'Only the topic number was checked. Confirm the subtopic, section and paragraph at asc.fasb.org.' } : {}),
    };
  }
  try {
    const p = await resolveCitation(c, []);
    return {
      citation,
      parsed: c,
      valid: true,
      check: 'opened at the source',
      canonical_citation: p.citation,
      title: p.title,
      url: p.url,
      as_of: p.as_of,
      ...(c.type === 'pcaob' && !PCAOB[Number(c.num)] ? { note: 'Standard exists at pcaobus.org but is not in this server\'s topic map.' } : {}),
    };
  } catch (err) {
    // A section a recent law added may not be in the Code edition the source
    // serves yet; PracticePedia's own law-change list still knows it.
    const added = c.type === 'irc' ? changesFor({ irc: c.section }).find((x) => x.act_section && x.irc.includes(String(c.section).toUpperCase())) : null;
    if (added) {
      return {
        citation,
        parsed: c,
        valid: true,
        check: `listed in PracticePedia's law-change register: added by ${ACT.citation} § ${added.act_section}`,
        title: added.title,
        note: `The US Code edition the source serves does not show § ${c.section} yet, so its text was not read.`,
        url: added.sources?.[0]?.url || null,
      };
    }
    if (err instanceof SourceError && err.status === 404) {
      return { citation, parsed: c, valid: false, reason: 'The source has no such section or document (404).', url: err.url };
    }
    return { citation, parsed: c, valid: null, reason: `Could not check right now: ${err.message}` };
  }
}

/** The JSON inside an ok() or fail() result. */
export function dataOf(result) {
  try {
    return JSON.parse(result.content[0].text);
  } catch {
    return null;
  }
}

/**
 * One call, several old tools: with one part asked for, return that tool's
 * result as it was; with several, one object keyed by part.
 */
export async function combine(parts) {
  const asked = parts.filter(([, , wanted]) => wanted);
  if (asked.length === 1) return asked[0][1]();
  const out = {};
  let errors = 0;
  for (const [key, run] of asked) {
    const r = await run();
    if (r.isError) errors += 1;
    out[key] = dataOf(r);
  }
  return errors === asked.length ? { isError: true, content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } : ok(out);
}

/**
 * Build one part's server. extraTools(server, ok, fail) adds the part's own
 * tools with server.registerTool and may return { sources } for research's
 * source filter: { name: { describe, run({ question, max_results }) } }.
 * @param {{server?: McpServer, prefix?: string}} [opts]
 */
export function buildServer(domain, extraTools, opts = {}) {
  // opts.server: add this part's tools to an existing server (the combined
  // endpoint), with opts.prefix in front of each tool name.
  const real = opts.server || new McpServer(
    { name: domain.serverName || 'practicepedia', title: domain.name, version: VERSION, websiteUrl: CANONICAL_ORIGIN },
    { instructions: domain.instructions || `${domain.name}. ${TAGLINE}` },
  );
  const pre = opts.prefix || '';
  // The part's own tools are listed after the shared ones.
  const queued = [];
  const partServer = { registerTool: (name, def, cb) => queued.push([name, def, cb]) };
  const extra = (extraTools && extraTools(partServer, ok, fail)) || {};
  const sources = extra.sources || {};
  const sourceNames = Object.keys(sources);
  const T = domain.titlePrefix || domain.name;
  const reg = (name, def, cb) => real.registerTool(pre + name, def, cb);

  const listSources = async () => ok({ server: domain.name, version: VERSION, commit: BUILD_COMMIT, ...(domain.country ? { country: domain.country } : {}), sources: SOURCES[domain.id], topics: domain.topics.map((t) => ({ id: t.id, label: t.label })) });
  const doResearch = async (args) => {
    try {
      return ok(await research(domain, args));
    } catch (err) {
      return fail(err.message);
    }
  };

  reg(
    'research',
    {
      title: `${T}: research a question`,
      description:
        `Answer a ${domain.label} question from authoritative sources. Returns ranked passages (verbatim, with citation, url, authority level, licence and as-of date) and citation-only references for licensed standards. ` +
        `Ask in plain language; include any citation you already have (e.g. ${domain.examples || '"IRC 179", "Treas. Reg. 1.274-12", "AS 2401", "ASC 842", "2 CFR 200.501", "ITA s. 18(12)"'}).` +
        (domain.country ? ` Covers ${domain.country} sources only.` : '') + (domain.scopeHint || '') +
        (sourceNames.length ? ` Leave source out to search everything; set it to search one place only: ${sourceNames.map((n) => `${n} (${sources[n].describe})`).join('; ')}.` : ''),
      inputSchema: {
        question: z.string().min(2).describe(sourceNames.length ? 'The question, in plain language (with a source set, the words or number to search for).' : 'The question, in plain language.'),
        jurisdiction: z.enum(['us_federal', 'us_state', 'canada', 'international']).optional().describe('Override the detected jurisdiction.'),
        max_results: z.number().int().min(1).max(20).optional().describe('Most passages or results to return (default 8).'),
        ...(sourceNames.length ? { source: z.enum(['all', ...sourceNames]).optional().describe('Search one place only. Default "all".') } : {}),
      },
    },
    async ({ question, jurisdiction, max_results, source }) => {
      if (source && source !== 'all') return sources[source].run({ question, max_results });
      if (question.trim().length < 5) return fail('Ask a fuller question (5 characters or more), or set source to search one place for a word or number.');
      return doResearch({ question, jurisdiction, max_results: max_results ? Math.min(max_results, 15) : undefined });
    }
  );

  reg(
    'get_source',
    {
      title: `${T}: open a cited source`,
      description:
        'Open one citation and return its text (where the licence allows) with the canonical link. Use after research to read a whole section, or when you already know the citation.',
      inputSchema: {
        citation: z.string().min(2).describe(`E.g. ${domain.examples || '"IRC 274(n)", "AS 2310.05", "ASC 606-10-25-1"'}.`),
        focus: z.string().optional().describe('Optional words to pick the most relevant part of a long section.'),
        full_text: z.boolean().optional().describe('Return the whole section text (can be long).'),
        as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional date (YYYY-MM-DD): return the saved copy of the text as it stood on that day, where one exists (PCAOB standards, U.S. Code, eCFR, IRS pages).'),
      },
    },
    async ({ citation, focus, full_text, as_of }) => {
      const ctx = { canada: /\b(ITA|ETA|Income Tax Act|Excise Tax Act)\b/.test(citation), domain: domain.id };
      const all = extractCitations(citation, ctx);
      const parsed = scope(domain, all);
      if (!parsed.length && all.length) return fail(notCovered(domain, all), { citation });
      if (!parsed.length) return fail('Could not read that citation.', { examples: domain.examples || ['IRC 179', '26 CFR 1.274-12', 'AS 2401', 'ASC 842', '2 CFR 200.501'] });
      try {
        const terms = focus ? focus.toLowerCase().split(/\W+/).filter((w) => w.length > 2) : [];
        const p = await resolveCitation(parsed[0], terms, { asOf: as_of });
        if (!full_text) delete p.full_text;
        // The source asked for by citation: an explicit match.
        p.match = 'explicit';
        p.score = scorePassage(p, terms);
        return ok(p);
      } catch (err) {
        return fail(err.message, { citation, url: err.url });
      }
    }
  );

  const verifyOne = async ({ citation }) => ok(await verify(domain, citation));
  reg(
    'verify_citation',
    {
      title: `${T}: check a citation is real, or list the sources`,
      description:
        'Check that a citation exists before relying on it (for example one written by a model). Opens public sources live; for licensed standards checks the number against a known list. Returns valid true/false/null with the canonical link. With no citation, lists the sources this server reads, how fresh they are, what may be quoted, and the server version.',
      inputSchema: { citation: z.string().min(2).optional().describe('The citation to check. Leave out to list the sources.') },
    },
    async ({ citation }) => (citation ? verifyOne({ citation }) : listSources())
  );

  for (const [name, def, cb] of queued) reg(name, def, cb);
  return real;
}
