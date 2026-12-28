// IRS.gov: publications, form instructions and IRB guidance (Rev. Procs,
// Rev. Ruls, Notices). irs.gov has no search API, so this module builds the
// canonical address for a known document and reads its HTML. IRS content is
// a US government work ("not subject to copyright"); the Treasury seal and any
// third-party material are excluded.

import { get } from '../core/http.js';
import { htmlToText, bestExcerpts, clip } from '../core/text.js';
import { passage } from '../core/passage.js';
import { load, savedAsOf } from '../core/snapshots.js';

const ATTR = 'IRS.gov. Publications and instructions are IRS guidance, not law; they do not bind the IRS or courts.';

export const GUIDANCE_PREFIX = { 'rev. proc.': 'rp', 'rev. rul.': 'rr', notice: 'n', announcement: 'a' };

/** "Rev. Proc. 2024-40" -> https://www.irs.gov/pub/irs-drop/rp-24-40.pdf */
export function guidanceUrl(kind, year, num) {
  const prefix = GUIDANCE_PREFIX[kind.toLowerCase()];
  if (!prefix) return null;
  return `https://www.irs.gov/pub/irs-drop/${prefix}-${String(year).slice(-2)}-${String(num).padStart(2, '0')}.pdf`;
}

// Publications irs.gov posts only as a PDF (no HTML page to read).
export const PDF_ONLY_PUBS = new Set(['1779']);
// Forms whose instructions live on another form's page.
const INSTRUCTIONS_PAGE = { '1099nec': 'i1099mec', '1099misc': 'i1099mec', '1040': 'i1040gi', '1040sr': 'i1040gi' };

/** "15-A" -> https://www.irs.gov/publications/p15a; PDF-only ones -> the PDF. */
export function publicationUrl(num) {
  const n = String(num).toLowerCase().replace(/[^a-z0-9]/g, '');
  return PDF_ONLY_PUBS.has(n) ? `https://www.irs.gov/pub/irs-pdf/p${n}.pdf` : `https://www.irs.gov/publications/p${n}`;
}
export function instructionsUrl(form) {
  const f = String(form).toLowerCase().replace(/[^a-z0-9]/g, '');
  return `https://www.irs.gov/instructions/${INSTRUCTIONS_PAGE[f] || `i${f}`}`;
}
export function formAboutUrl(form) {
  return `https://www.irs.gov/forms-pubs/about-form-${String(form).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
}

function pagePassage({ url, citation, title, text, h1, queryTerms, asOf, extra = {} }) {
  const revised = (text.match(/(Revised|Rev\.)\s*:?\s*([A-Z][a-z]+ \d{4}|\d{2}\/\d{4})/) || [])[2] || null;
  return {
    ...passage({
      citation,
      title: h1 || title,
      source: 'IRS.gov',
      authority: 'official-guidance',
      url,
      excerpt: (queryTerms.length ? bestExcerpts(text, queryTerms, { n: 2 }) : [clip(text, 2000)]).join('\n…\n'),
      as_of: asOf || revised,
      jurisdiction: 'US federal',
      license: 'public-domain',
      attribution: ATTR,
    }),
    ...extra,
  };
}

/**
 * Read an IRS page live. With asOf, a saved copy dated on or before that day
 * comes first; when the live page fails, the newest saved copy is used.
 */
async function readPage(url, citation, title, queryTerms, { key, asOf } = {}) {
  const fromSaved = (rec, why) =>
    pagePassage({ url: rec.url || url, citation, title, text: rec.text, h1: rec.title, queryTerms, asOf: savedAsOf(rec), extra: { text_status: 'saved_copy', ...(why ? { live_status: why } : {}) } });
  if (asOf && key) {
    const rec = load('irs', key, { asOf });
    if (rec) return fromSaved(rec);
  }
  try {
    const r = await get(url);
    const h1 = r.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const out = pagePassage({ url, citation, title, text: htmlToText(r.body), h1: h1 ? htmlToText(h1[1]) : null, queryTerms });
    return asOf ? { ...out, text_status: `live; no saved copy dated on or before ${asOf}` } : out;
  } catch (err) {
    const rec = key && err.status !== 404 ? load('irs', key) : null;
    if (rec) return fromSaved(rec, `irs.gov did not answer (${err.status || err.message})`);
    throw err;
  }
}

export async function publication(num, queryTerms = [], { asOf } = {}) {
  const url = publicationUrl(num);
  if (url.endsWith('.pdf')) {
    await get(url, { headers: { Accept: 'application/pdf' } });
    return pagePassage({ url, citation: `IRS Publication ${num}`, title: `Publication ${num}`, text: '', h1: null, queryTerms: [], extra: { text_status: 'pdf_only: irs.gov posts this publication only as a PDF, which this server links but does not read.' } });
  }
  return readPage(url, `IRS Publication ${num}`, `Publication ${num}`, queryTerms, { key: `p${String(num).toLowerCase().replace(/[^a-z0-9]/g, '')}`, asOf });
}

export function instructions(form, queryTerms = [], { asOf } = {}) {
  return readPage(instructionsUrl(form), `Instructions for Form ${form}`, `Instructions for Form ${form}`, queryTerms, { key: `i${String(form).toLowerCase().replace(/[^a-z0-9]/g, '')}`, asOf });
}

/** IRB guidance PDFs: confirm the document exists and return its link (no PDF parsing). */
export async function guidance(kind, year, num) {
  const url = guidanceUrl(kind, year, num);
  if (!url) throw new Error(`Unknown guidance type: ${kind}`);
  await get(url, { headers: { Accept: 'application/pdf' } });
  const label = kind.replace(/\b\w/g, (c) => c.toUpperCase());
  return passage({
    citation: `${label} ${year}-${num}`,
    title: `${label} ${year}-${num} (PDF on irs.gov)`,
    source: 'IRS.gov (Internal Revenue Bulletin guidance)',
    authority: 'official-guidance',
    url,
    excerpt: null,
    jurisdiction: 'US federal',
    license: 'public-domain',
    attribution: 'Check later guidance: a Rev. Proc. or Notice can be modified or superseded.',
    match: 'explicit',
  });
}
