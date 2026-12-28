// PCAOB auditing standards from pcaobus.org. Under the PCAOB's terms the
// Board will not assert copyright claims over use of its public materials,
// including standards, if they are not modified, notices are kept and the
// PCAOB is credited. So passages are verbatim and always attributed.
//
// pcaobus.org sometimes refuses requests from cloud servers (HTTP 403). Then
// the text comes from the nightly job's saved copy (core/snapshots.js), and
// with no saved copy the standard is still returned by number, title and
// link, with text_status saying the text could not be read. With as_of, the
// saved version in force on that date is used first.

import { get, SourceError } from '../core/http.js';
import { htmlToText, bestExcerpts, clip } from '../core/text.js';
import { passage } from '../core/passage.js';
import { PCAOB_AS, PCAOB_RETIRED } from '../domains/audit-register.js';
import { load, savedAsOf } from '../core/snapshots.js';

const ATTR = 'Source: PCAOB, pcaobus.org. Reproduced without modification; the PCAOB does not endorse this service.';

export function standardUrl(num) {
  return `https://pcaobus.org/oversight/standards/auditing-standards/details/AS${String(num).replace(/\D/g, '')}`;
}

/** True when the number is a PCAOB auditing standard (current or superseded) in the index. */
export function knownStandard(num) {
  const n = Number(String(num).replace(/\D/g, ''));
  return Boolean(PCAOB_AS[n] || PCAOB_RETIRED[n]);
}

/** The saved copy of AS ####, newest or in force on asOf: { title, url, text, version_date, ... }. */
export function snapshot(num, asOf) {
  return load('pcaob', `AS${String(num).replace(/\D/g, '')}`, { asOf });
}

const paraMark = (paragraph) => (String(paragraph).startsWith('.') ? String(paragraph) : `.${String(paragraph).padStart(2, '0')}`);

/** Where paragraph .05 starts in a standard's text, or -1. */
export function findParagraph(text, paragraph) {
  const p = paraMark(paragraph);
  const at = text.search(new RegExp(`(^|\\n)\\s*${p.replace('.', '\\.')}(?![0-9A-Za-z])`));
  return at < 0 ? -1 : at + (text[at] === '\n' ? 1 : 0);
}

/** Fetch AS #### and return the paragraphs that best match, or a given paragraph (".05"). */
export async function standard(num, { queryTerms = [], paragraph, asOf } = {}) {
  const n = String(num).replace(/\D/g, '');
  let url = standardUrl(n);
  const known = PCAOB_AS[Number(n)] || PCAOB_RETIRED[Number(n)];
  let title = known?.title || null;
  let text = null;
  let textStatus;
  let asOf2 = null;
  const fromSaved = (saved) => {
    text = saved.text;
    title = saved.title || title;
    url = saved.url || url;
    asOf2 = savedAsOf(saved);
    textStatus = 'saved_copy';
  };
  const dated = asOf ? snapshot(n, asOf) : null;
  if (dated) fromSaved(dated);
  else {
    try {
      const r = await get(url);
      const h1 = r.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      if (h1) title = htmlToText(h1[1]);
      text = htmlToText((r.body.match(/<main\b[\s\S]*?<\/main>/i) || [r.body])[0]);
      textStatus = 'live';
    } catch (err) {
      if (err instanceof SourceError && err.status === 404 && !known) throw err;
      const saved = snapshot(n);
      if (saved) fromSaved(saved);
      else if (known) textStatus = `unavailable: pcaobus.org did not answer this server (${err.message}). Read the standard at the link.`;
      else throw err;
    }
    if (asOf) textStatus += `; no saved copy dated on or before ${asOf}`;
  }

  let excerpt = null;
  const citation = `PCAOB AS ${n}${paragraph ? paraMark(paragraph) : ''}`;
  if (text) {
    if (paragraph) {
      const idx = findParagraph(text, paragraph);
      if (idx >= 0) excerpt = clip(text.slice(idx).trim(), 1500);
    }
    if (!excerpt) excerpt = (queryTerms.length ? bestExcerpts(text, queryTerms, { n: 2 }) : [clip(text, 2000)]).join('\n…\n');
  }
  return {
    ...passage({
      citation,
      title: title || `AS ${n}`,
      source: 'PCAOB Auditing Standards',
      authority: 'standard',
      url,
      excerpt,
      as_of: asOf2,
      jurisdiction: 'US (audits of SEC issuers and broker-dealers)',
      license: 'reuse-with-conditions',
      attribution: ATTR,
      match: 'explicit',
    }),
    text_status: textStatus,
    ...(PCAOB_RETIRED[Number(n)] ? { superseded: PCAOB_RETIRED[Number(n)].note } : {}),
    ...(paragraph && text ? { paragraph_found: findParagraph(text, paragraph) >= 0 } : {}),
    full_text: text ? (text.length > 60000 ? text.slice(0, 60000) + ' … [truncated]' : text) : null,
  };
}
