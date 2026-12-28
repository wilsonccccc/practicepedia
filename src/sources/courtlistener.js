// Court decisions via CourtListener (Free Law Project). Optional: the
// customer brings their own token (COURTLISTENER_TOKEN). Opinions are public
// government edicts, but CourtListener's API terms require an agreement for
// use inside a paid product, so we never ship a shared key.

import { getJson } from '../core/http.js';
import { htmlToText, clip } from '../core/text.js';
import { passage } from '../core/passage.js';

export const enabled = () => Boolean(process.env.COURTLISTENER_TOKEN);

/** court: CourtListener court ids, e.g. "tax" (US Tax Court), "cafc", "uscfc" (Court of Federal Claims). */
export async function search(query, { courts = ['tax'], perPage = 4 } = {}) {
  if (!enabled()) return [];
  const params = new URLSearchParams({ q: query, type: 'o', order_by: 'score desc', court: courts.join(' ') });
  const data = await getJson(`https://www.courtlistener.com/api/rest/v4/search/?${params}`, {
    headers: { Authorization: `Token ${process.env.COURTLISTENER_TOKEN}` },
  });
  return (data.results || []).slice(0, perPage).map((r) => {
    const snippet = r.opinions?.[0]?.snippet || r.snippet || '';
    const cites = Array.isArray(r.citation) && r.citation.length ? `, ${r.citation[0]}` : '';
    return passage({
      citation: `${r.caseName}${cites} (${r.court_citation_string || r.court || ''} ${String(r.dateFiled || '').slice(0, 4)})`.trim(),
      title: r.caseName,
      source: 'CourtListener (Free Law Project)',
      authority: 'case-law',
      url: `https://www.courtlistener.com${r.absolute_url}`,
      excerpt: clip(htmlToText(snippet), 600),
      as_of: r.dateFiled || null,
      jurisdiction: 'US federal courts',
      license: 'public-domain',
      attribution: 'Court opinion via CourtListener. Check whether it was appealed or is a memorandum or summary opinion (no precedential value).',
    });
  });
}
