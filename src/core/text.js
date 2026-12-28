// Text helpers: HTML to plain text, query terms, and picking the passages
// that best match a question.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', sect: '§', para: '¶', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };

export function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

export function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<(script|style|nav|header|footer|noscript)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|P|HD)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

const STOP = new Set(
  'a an and are as at be by can could do does for from had has have how i if in into is it its may me my of on or our should so than that the their them then there these they this to under was we were what when where which who why will with would you your about any also get got need want tell explain using use rules rule'.split(' ')
);

export function terms(question) {
  return [...new Set(
    question
      .toLowerCase()
      .replace(/[^a-z0-9§().\- ]/g, ' ')
      .split(/\s+/)
      .map((t) => t.replace(/^[().\-]+|[().\-]+$/g, ''))
      .filter((t) => t.length > 2 && !STOP.has(t))
  )];
}

// Words that turn up in nearly every tax or accounting text. They count for
// little when picking an excerpt and not at all for relevance, so a passage
// that only shares them with the question does not look on point.
const GENERIC = new Set(
  'section sections subsection paragraph tax taxes taxable taxpayer taxpayers year years income amount amounts property code irc corporation corporations individual individuals business client company entity general rule provided purposes respect term means including'.split(' ')
);

const isYear = (t) => /^(19|20)\d\d$/.test(t);
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Weight of a query term: generic words and years count for little. */
export function termWeight(t) {
  return GENERIC.has(t) || isYear(t) ? 0.2 : 1;
}

/** The question's distinctive terms: the ones that say what it is about. */
export function contentTerms(queryTerms) {
  return queryTerms.filter((t) => termWeight(t) === 1);
}

// A number matches as a whole number (179 is not 1798); a word matches at the
// start of a word (limit matches limitation, not delimit).
function termRegex(t) {
  return /^[0-9]/.test(t)
    ? new RegExp(`(?<![0-9a-z])${esc(t)}(?![0-9])`, 'g')
    : new RegExp(`(?<![0-9a-z])${esc(t)}`, 'g');
}

function countHits(lower, t) {
  return (lower.match(termRegex(t)) || []).length;
}

/**
 * Split text into overlapping windows and return the n windows that best
 * match the question, scoring distinctive terms above generic ones and any
 * phrase given (such as "section 179") above both. Keeps the source's own
 * words; never paraphrases.
 */
export function bestExcerpts(text, queryTerms, { n = 2, size = 900, phrases = [] } = {}) {
  if (!text) return [];
  if (text.length <= size) return [text];
  const paras = text.split(/\n{1,}/).map((p) => p.trim()).filter(Boolean);
  const windows = [];
  let buf = '';
  let start = 0;
  for (let i = 0; i < paras.length; i++) {
    if (!buf) start = i;
    buf += (buf ? '\n' : '') + paras[i];
    if (buf.length >= size) {
      windows.push({ text: buf.slice(0, size * 1.6), start });
      buf = '';
    }
  }
  if (buf) windows.push({ text: buf, start });
  const scored = windows.map((w, idx) => {
    const lower = w.text.toLowerCase();
    let score = 0;
    for (const t of queryTerms) {
      const hits = countHits(lower, t);
      if (hits) score += termWeight(t) * (1 + Math.log(hits));
    }
    for (const ph of phrases) {
      const hits = (lower.match(new RegExp(esc(ph.toLowerCase()).replace(/\\? /g, '\\s*'), 'g')) || []).length;
      if (hits) score += 3 * (1 + Math.log(hits));
    }
    return { ...w, idx, score };
  });
  // A window counts only if it matches a distinctive term or phrase.
  const top = scored
    .filter((w) => w.score >= 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .sort((a, b) => a.idx - b.idx)
    .map((w) => w.text.trim());
  return top.length ? top : [windows[0].text.trim()];
}

export function clip(s, max = 1200) {
  if (!s) return s;
  return s.length > max ? s.slice(0, max).replace(/\s+\S*$/, '') + ' …' : s;
}

/**
 * Relevance (0 to 1): the share of the question's distinctive terms found in
 * the text. Generic words and years are left out, since nearly every section
 * has them. With no distinctive terms, all terms count.
 */
export function termCoverage(text, queryTerms) {
  if (!text || !queryTerms.length) return 0;
  const lower = text.toLowerCase();
  const pool = contentTerms(queryTerms).length ? contentTerms(queryTerms) : queryTerms;
  return pool.filter((t) => countHits(lower, t) > 0).length / pool.length;
}
