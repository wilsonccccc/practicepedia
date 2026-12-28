// The one shape every source returns, so an agent can always tell how much
// weight a passage carries and whether it may quote it.

export const AUTHORITY = {
  'statute': { rank: 1, label: 'Statute (primary law)' },
  'regulation': { rank: 2, label: 'Regulation (primary law)' },
  'standard': { rank: 2, label: 'Authoritative standard' },
  'official-guidance': { rank: 3, label: 'Official agency guidance' },
  'case-law': { rank: 4, label: 'Court decision' },
  'rulemaking': { rank: 4, label: 'Rulemaking document (proposed or final rule preamble)' },
  'filing': { rank: 5, label: 'Public company filing (practice example, not authority)' },
  'citation-only': { rank: 6, label: 'Citation only: the text is licensed and not served here' },
};

export const LICENSE = {
  'public-domain': 'Government work, free to quote. Credit the source; do not present it as the official version.',
  'reuse-with-conditions': 'Free to quote if unmodified, attributed and with the publisher notice kept.',
  'citation-only': 'Copyrighted and licensed. Only the citation and a link are given; read the text at the publisher.',
  'link-only': 'The publisher restricts commercial redistribution. Only a link and title are given.',
};

/**
 * @param {object} p
 * @returns {object} normalized passage
 */
/** Drop the stray space some sources leave before punctuation ("accounts ."). */
export function tidy(s) {
  if (typeof s !== 'string') return s;
  return s.replace(/[ \t\u00a0]+([,;:)]|\.(?!\d))/g, '$1').replace(/\([ \t\u00a0]+/g, '(');
}

export function passage(p) {
  const auth = AUTHORITY[p.authority] || AUTHORITY['official-guidance'];
  const license = p.license || 'public-domain';
  const quoteAllowed = license === 'public-domain' || license === 'reuse-with-conditions';
  return {
    citation: p.citation,
    title: tidy(p.title) || null,
    source: p.source,
    authority: p.authority,
    authority_rank: auth.rank,
    authority_label: auth.label,
    url: p.url,
    excerpt: quoteAllowed ? tidy(p.excerpt) || null : null,
    effective: p.effective || null,
    as_of: p.as_of || null,
    jurisdiction: p.jurisdiction || null,
    license,
    license_note: LICENSE[license],
    quote_allowed: quoteAllowed,
    attribution: p.attribution || null,
    match: p.match || 'search', // 'explicit' | 'topic' | 'search'
    score: p.score ?? 0,
    retrieved_at: new Date().toISOString(),
  };
}

const MATCH_WEIGHT = { explicit: 0, topic: 1, search: 2 };

export function rankPassages(list) {
  const seen = new Set();
  return list
    .filter((p) => {
      const key = `${p.url || ''}|${p.citation}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort(
      (a, b) =>
        MATCH_WEIGHT[a.match] - MATCH_WEIGHT[b.match] ||
        a.authority_rank - b.authority_rank ||
        (b.score || 0) - (a.score || 0)
    );
}
