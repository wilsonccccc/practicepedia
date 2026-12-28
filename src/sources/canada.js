// Canadian federal statutes and regulations from the Justice Laws website.
// The Reproduction of Federal Law Order (SI/97-5) lets anyone reproduce them
// without charge or permission, provided the copy is accurate and is not
// presented as the official version.
// CRA guides and folios on canada.ca are different: commercial redistribution
// needs written permission, so they are returned as links only.

import { get } from '../core/http.js';
import { htmlToText, bestExcerpts, clip } from '../core/text.js';
import { passage } from '../core/passage.js';

export const ACTS = {
  ITA: { code: 'I-3.3', name: 'Income Tax Act', kind: 'acts' },
  ETA: { code: 'E-15', name: 'Excise Tax Act (GST/HST)', kind: 'acts' },
  ITR: { code: 'C.R.C.,_c._945', name: 'Income Tax Regulations', kind: 'regulations' },
};

const ATTR = 'Justice Laws Website (laws-lois.justice.gc.ca). Reproduced under the Reproduction of Federal Law Order; this is not an official version.';

export function sectionUrl(act, sec) {
  const a = ACTS[act];
  return `https://laws-lois.justice.gc.ca/eng/${a.kind}/${a.code}/section-${encodeURIComponent(sec)}.html`;
}

export async function section(act, sec, { queryTerms = [], subsection } = {}) {
  const a = ACTS[act];
  if (!a) throw new Error(`Unknown act ${act}; use one of ${Object.keys(ACTS).join(', ')}`);
  const url = sectionUrl(act, sec);
  const r = await get(url);
  const text = htmlToText(r.body);
  const current = (text.match(/current to (\d{4}-\d{2}-\d{2})/i) || [])[1] || null;
  const marginal = (r.body.match(/class="MarginalNote"[^>]*>([\s\S]*?)<\//) || [])[1];
  let body = text;
  const start = text.search(new RegExp(`\\n\\s*${sec}\\s*\\(1\\)|\\n\\s*${sec}\\s`));
  if (start > 0) body = text.slice(start);
  let excerpt;
  if (subsection) {
    const idx = body.indexOf(`${sec} ${subsection}`) >= 0 ? body.indexOf(`${sec} ${subsection}`) : body.indexOf(subsection);
    if (idx >= 0) excerpt = clip(body.slice(idx), 1800);
  }
  if (!excerpt) excerpt = (queryTerms.length ? bestExcerpts(body, queryTerms, { n: 2 }) : [clip(body, 2200)]).join('\n…\n');
  return {
    ...passage({
      citation: `${a.name}, s. ${sec}${subsection || ''}`,
      title: marginal ? htmlToText(marginal) : null,
      source: 'Justice Laws Website (Canada)',
      authority: act === 'ITR' ? 'regulation' : 'statute',
      url,
      excerpt,
      as_of: current ? `Current to ${current}` : null,
      jurisdiction: 'Canada (federal)',
      license: 'public-domain',
      attribution: ATTR,
      match: 'explicit',
    }),
    full_text: body.length > 60000 ? body.slice(0, 60000) + ' … [truncated]' : body,
  };
}

/** CRA publications: link and title only (commercial redistribution needs CRA permission). */
export function craLink(ref) {
  return passage({
    citation: ref.citation,
    title: ref.title,
    source: 'Canada Revenue Agency (canada.ca)',
    authority: 'official-guidance',
    url: ref.url,
    jurisdiction: 'Canada (federal)',
    license: 'link-only',
    match: 'topic',
  });
}
