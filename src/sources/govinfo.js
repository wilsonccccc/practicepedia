// United States Code via the GovInfo link service (US Government Publishing
// Office). Public domain. The link service serves the most recent annual
// edition, which can lag recent amendments: every passage says which edition.

import { get } from '../core/http.js';
import { load, savedAsOf } from '../core/snapshots.js';
import { termCoverage, htmlToText, bestExcerpts, clip } from '../core/text.js';
import { passage } from '../core/passage.js';

export function uscUrl(title, sec) {
  return `https://www.govinfo.gov/link/uscode/${title}/${encodeURIComponent(sec)}?link-type=html`;
}

export function olrcUrl(title, sec) {
  return `https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title${title}-section${encodeURIComponent(sec)}&num=0&edition=prelim`;
}

// Prefer the Law Revision Counsel's current ("prelim") text, which includes
// recent amendments; fall back to GPO's latest annual edition. OLRC pages
// can be slow, so it gets a longer wait and one more try before the
// fallback, and the reason it was skipped is kept (olrc_status).
/** The OLRC's search-style address for a section, tried when the granule link is not found. */
export function olrcSearchUrl(title, sec) {
  return `https://uscode.house.gov/view.xhtml?req=${encodeURIComponent(`(title:${title} section:${sec} edition:prelim)`)}`;
}

async function fetchOlrc(title, sec) {
  let lastErr = null;
  const tries = [[olrcUrl(title, sec), 20000], [olrcSearchUrl(title, sec), 20000]];
  for (const [u, timeoutMs] of tries) {
    try {
      const r = await get(u, { timeoutMs });
      const text = htmlToText(r.body);
      if (!new RegExp(`§\\s?${sec.replace(/[()]/g, '\\$&')}\\.`).test(text) && !text.includes(`${sec}.`)) {
        return { error: 'the OLRC page did not contain the section' };
      }
      return { r, text };
    } catch (err) {
      lastErr = err;
      // A 404 may be the address form, so the second form is tried. A
      // refusal or a timeout will not change on a second try (and a second
      // wait would slow every answer).
      if ((err.status && err.status < 500 && err.status !== 404) || /timeout/.test(err.message)) break;
    }
  }
  return { error: lastErr ? lastErr.message : 'no answer' };
}

async function fetchUsc(title, sec, { asOf } = {}) {
  const key = `t${title}-s${sec}`;
  const fromSaved = (saved, why) => ({
    text: saved.text,
    url: saved.url || olrcUrl(title, sec),
    as_of: savedAsOf(saved),
    body: '',
    text_source: 'olrc_saved_copy',
    ...(why ? { olrc_status: why } : {}),
  });
  if (asOf) {
    const dated = load('usc', key, { asOf });
    if (dated) return fromSaved(dated);
  }
  const o = await fetchOlrc(title, sec);
  if (!o.r) {
    // The nightly job's copy of the OLRC text comes before the annual edition.
    const saved = load('usc', key);
    if (saved) return fromSaved(saved, o.error);
  }
  if (o.r) {
    const through = (o.text.match(/(Current through|current through)\s+(Pub(?:lic Law|\. ?L\.)\s*[\d-]+[^\n]{0,40})/) || [])[2];
    return { text: o.text, url: olrcUrl(title, sec), as_of: through ? `Current through ${through.trim()}` : 'Current (preliminary) text, OLRC', body: o.r.body, text_source: 'olrc' };
  }
  const r = await get(uscUrl(title, sec));
  const text = htmlToText(r.body);
  const edition = (text.match(/(\d{4}) Edition/) || r.body.match(/USCODE-(\d{4})/) || [])[1] || null;
  return {
    text,
    url: r.url && r.url.startsWith('https://www.govinfo.gov/') ? r.url : uscUrl(title, sec),
    as_of: edition ? `${edition} edition of the U.S. Code (may not include later amendments)` : 'Latest annual edition of the U.S. Code',
    body: r.body,
    text_source: 'govinfo_annual',
    edition,
    olrc_status: o.error,
  };
}

// Where a U.S. Code section's own text ends: the source credit ("(Aug. 16,
// 1954, ch. 736, ..." or "(Added Pub. L. ...") or the first editorial heading.
// What follows is history: amendments, effective dates, transition rules.
const NOTES_START = new RegExp(
  [
    String.raw`\n\s*\((?:Aug\. 16, 1954|Added Pub\. L\.|Pub\. L\. \d|As amended|Feb\. 10, 1939)`,
    String.raw`\n\s*(?:Editorial Notes|Statutory Notes and Related Subsidiaries|Historical and Revision Notes|References in Text|Amendments|Codification|Prior Provisions|Effective Date(?: of \d{4} Amendment)?|Short Title(?: of \d{4} Amendment)?|Transfer of Functions)\s*(?:\n|$)`,
  ].join('|')
);

/** The section's operative text, without the source credit and notes after it. */
export function operativeText(text, sec) {
  const headAt = Math.max(0, text.search(new RegExp(`§\\s?${sec.replace(/[()]/g, '\\$&')}\\.`)));
  const rest = text.slice(headAt);
  const cut = rest.search(NOTES_START);
  const body = cut > 0 ? rest.slice(0, cut) : rest;
  return body.trim().length > 40 ? body.trim() : text;
}

export async function uscSection(title, sec, { queryTerms = [], subsection, phrases = [], asOf } = {}) {
  const { text, url, as_of, text_source, edition, olrc_status } = await fetchUsc(title, sec, { asOf });
  const head = text.match(new RegExp(`§\\s?${sec.replace(/[()]/g, '\\$&')}\\.\\s*([^\\n]{3,200})`));

  let excerpt;
  // Excerpts come from the section's own text, never from the amendment and
  // transition notes that follow it (those match years and words by chance).
  const operative = operativeText(text, sec);
  if (subsection) {
    const idx = operative.indexOf(`(${subsection})`);
    excerpt = idx >= 0 ? clip(operative.slice(idx), 1800) : null;
  }
  if (!excerpt) {
    excerpt = (queryTerms.length ? bestExcerpts(operative, queryTerms, { n: 2, phrases }) : [clip(operative, 2500)]).join('\n…\n');
  }
  const label = title === 26 ? `IRC § ${sec}` : `${title} U.S.C. § ${sec}`;
  return {
    ...passage({
      citation: title === 26 ? `${label} (${title} U.S.C. § ${sec})` : label,
      title: head ? head[1].trim() : null,
      source: 'United States Code',
      authority: 'statute',
      url,
      excerpt,
      as_of,
      jurisdiction: 'US federal',
      license: 'public-domain',
      attribution: `U.S. Code (Office of the Law Revision Counsel / GPO). Title ${title} is not positive law; the Statutes at Large control if they differ.`,
      match: 'explicit',
    }),
    relevance: Math.round(termCoverage(excerpt, queryTerms) * 100) / 100,
    text_source,
    ...(asOf && text_source !== 'olrc_saved_copy' ? { snapshot_note: `No saved copy dated on or before ${asOf}; this is the text available now.` } : {}),
    ...(text_source === 'govinfo_annual'
      ? {
          edition_warning: `This is the ${edition || 'latest'} annual edition of the U.S. Code, used because the current text (uscode.house.gov) could not be read (${olrc_status}). It may not show amendments made since that edition.`,
        }
      : {}),
    full_text: text.length > 60000 ? text.slice(0, 60000) + ' … [truncated]' : text,
  };
}
