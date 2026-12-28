// eCFR (Electronic Code of Federal Regulations), ecfr.gov developer API.
// Used for 26 CFR (Treasury regs), 2 CFR 200 (Uniform Guidance) and
// 17 CFR 210 (SEC Regulation S-X). Public domain; eCFR is an unofficial
// editorial compilation, so every passage says so.

import { getJson, get } from '../core/http.js';
import { htmlToText, bestExcerpts, clip, terms, termCoverage } from '../core/text.js';
import { passage } from '../core/passage.js';
import { load, savedAsOf } from '../core/snapshots.js';

const BASE = 'https://www.ecfr.gov';
const NOTE = 'eCFR is an unofficial editorial compilation of the CFR, updated daily. Cite the CFR section; confirm in the official CFR or Federal Register when it matters.';

const AUTH_BY_TITLE = { 2: 'regulation', 17: 'regulation', 26: 'regulation' };
const NAME_BY_TITLE = { 2: 'Uniform Guidance (2 CFR)', 17: 'SEC rules (17 CFR)', 26: 'Treasury Regulations (26 CFR)' };

export function sectionUrl(title, section) {
  return `${BASE}/current/title-${title}/section-${section}`;
}

export async function search(query, { title, part, perPage = 5 } = {}) {
  // Ask for extra rows: eCFR returns one row per version of a section, and
  // only the current version of each section is kept.
  const params = new URLSearchParams({ query, per_page: String(Math.min(perPage * 3, 50)), order: 'relevance' });
  if (title) params.set('hierarchy[title]', String(title));
  if (part) params.set('hierarchy[part]', String(part));
  const data = await getJson(`${BASE}/api/search/v1/results?${params}`);
  const rows = (data.results || []).filter((r) => !r.removed && !r.reserved && r.hierarchy?.section);
  const best = new Map(); // "title|section" -> row (current version first, else the latest)
  for (const r of rows) {
    const key = `${r.hierarchy.title}|${r.hierarchy.section}`;
    const prev = best.get(key);
    const newer = !prev || (prev.ends_on && !r.ends_on) || (Boolean(prev.ends_on) === Boolean(r.ends_on) && (r.starts_on || '') > (prev.starts_on || ''));
    if (newer) best.set(key, prev ? { ...r, _rank: prev._rank } : { ...r, _rank: best.size });
  }
  const qTerms = terms(query);
  const rowsOut = [...best.values()]
    .sort((a, b) => a._rank - b._rank)
    .map((r) => {
      const t = Number(r.hierarchy.title);
      const sec = r.hierarchy.section;
      const heading = htmlToText(r.headings?.section || r.hierarchy_headings?.section || '') || null;
      const excerpt = clip(htmlToText(r.full_text_excerpt || ''), 700);
      return passage({
        citation: `${t} CFR § ${sec}`,
        title: heading,
        source: NAME_BY_TITLE[t] || `eCFR title ${t}`,
        authority: AUTH_BY_TITLE[t] || 'regulation',
        url: sectionUrl(t, sec),
        excerpt,
        effective: r.starts_on || null,
        jurisdiction: 'US federal',
        license: 'public-domain',
        attribution: NOTE,
        // eCFR's own score has no fixed scale; this is the share of the
        // query's content words found in the heading and excerpt (0 to 1).
        score: Math.round(termCoverage(`${heading || ''} ${excerpt}`, qTerms) * 100) / 100,
      });
    });
  // Highest score first; eCFR's own order breaks ties.
  return rowsOut
    .map((p, i) => [p, i])
    .sort((a, b) => b[0].score - a[0].score || a[1] - b[1])
    .slice(0, perPage)
    .map(([p]) => p);
}

let titlesCache = null;
async function latestDate(title) {
  if (!titlesCache || Date.now() - titlesCache.at > 6 * 3600 * 1000) {
    const data = await getJson(`${BASE}/api/versioner/v1/titles.json`);
    titlesCache = { at: Date.now(), titles: data.titles || [] };
  }
  const t = titlesCache.titles.find((x) => Number(x.number) === Number(title));
  return t?.up_to_date_as_of || t?.latest_issue_date;
}

/** Full text of one section, as of the latest eCFR date. */
export async function section(title, sec, { queryTerms = [], asOf } = {}) {
  const key = `t${title}-${sec}`;
  let heading = null;
  let text;
  let asOfLabel;
  let saved = asOf ? load('ecfr', key, { asOf }) : null;
  if (!saved) {
    try {
      const date = await latestDate(title);
      if (!date) throw new Error(`eCFR has no current date for title ${title}`);
      const r = await get(`${BASE}/api/versioner/v1/full/${date}/title-${title}.xml?section=${encodeURIComponent(sec)}`);
      const headMatch = r.body.match(/<HEAD>([\s\S]*?)<\/HEAD>/);
      heading = headMatch ? htmlToText(headMatch[1]) : null;
      text = htmlToText(r.body);
      asOfLabel = date;
    } catch (err) {
      // A missing section stays missing; anything else falls back to the saved copy.
      if (err.status === 404) throw err;
      saved = load('ecfr', key);
      if (!saved) throw err;
    }
  }
  if (saved) {
    heading = saved.title;
    text = saved.text;
    asOfLabel = savedAsOf(saved);
  }
  const excerpts = queryTerms.length ? bestExcerpts(text, queryTerms, { n: 2 }) : [clip(text, 2500)];
  return {
    ...passage({
      citation: `${title} CFR § ${sec}`,
      title: heading,
      source: NAME_BY_TITLE[title] || `eCFR title ${title}`,
      authority: AUTH_BY_TITLE[title] || 'regulation',
      url: sectionUrl(title, sec),
      excerpt: excerpts.join('\n…\n'),
      as_of: asOfLabel,
      jurisdiction: 'US federal',
      license: 'public-domain',
      attribution: NOTE,
      match: 'explicit',
    }),
    full_text: text.length > 60000 ? text.slice(0, 60000) + ' … [truncated]' : text,
  };
}
