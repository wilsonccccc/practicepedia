// Federal Register API (federalregister.gov). No key. Public domain.
// Used for IRS/Treasury, SEC and OMB rulemaking: final and proposed rules
// whose preambles explain how a rule is meant to apply.

import { getJson } from '../core/http.js';
import { htmlToText, clip, terms, termCoverage } from '../core/text.js';
import { passage } from '../core/passage.js';

const AGENCIES = {
  irs: ['internal-revenue-service', 'treasury-department'],
  sec: ['securities-and-exchange-commission'],
  omb: ['management-and-budget-office'],
  pcaob: ['securities-and-exchange-commission'], // PCAOB standards are approved by SEC orders
};

/** Section numbers named in a query ("section 174A", "§ 174A", "IRC 179"). */
export function namedSections(query) {
  const q = String(query);
  const named = [...q.matchAll(/(?:\bsection|\bsec\.|§+|\bIRC)\s*(\d{1,4}[A-Z]{0,2})\b/gi)].map((m) => m[1].toUpperCase());
  // A bare section number with a letter ("199A", "174A", "45X") is a section too.
  const bare = [...q.matchAll(/(?<![\w.-])(\d{1,4}[A-Z]{1,2})(?![\w-])/g)].map((m) => m[1].toUpperCase());
  // A section with a subsection ("168(k)") names section 168.
  const withSub = [...q.matchAll(/(?<![\w.-])(\d{1,4}[A-Z]{0,2})\([a-z0-9]{1,3}\)/gi)].map((m) => m[1].toUpperCase());
  return [...new Set([...named, ...bare, ...withSub])];
}

/**
 * Two-word phrases from the query ("qualified business", "business income"),
 * so a rule that shares only single words ("deduction") does not match.
 */
export function queryPhrases(query) {
  const words = terms(String(query).replace(/(?:\bsection|\bsec\.|§+|\bIRC)\s*\d{1,4}[A-Z]{0,2}\b/gi, ' ')).filter((w) => /[a-z]/.test(w));
  const out = [];
  for (let i = 0; i + 1 < words.length; i++) out.push(`${words[i]} ${words[i + 1]}`);
  return out;
}

/** "first-year" matches "First Year" and "first year": words are joined by any spaces or punctuation. */
const hasPhrase = (text, phrase) => new RegExp(phrase.split(/[^A-Za-z0-9]+/).filter(Boolean).join('[^A-Za-z0-9]+'), 'i').test(text);

/**
 * The search term for the API: a named section becomes a quoted phrase, so
 * "section 174A" does not match every rule that has "section" and "174".
 */
export function searchTerm(query) {
  let q = String(query).replace(/(?:(?:\bsection|\bsec\.|\bIRC)\s*|§+\s*)?(?<![\w.-])(\d{1,4}[A-Z]{0,2})(\([a-z0-9]{1,3}\))/gi, (m, n, sub) => `"section ${n.toUpperCase()}${sub.toLowerCase()}"`);
  for (const sec of namedSections(q)) {
    if (q.includes(`"section ${sec}`)) continue;
    const rx = new RegExp(`(?:\\bsection|\\bsec\\.|§+|\\bIRC)\\s*${sec}\\b`, 'i');
    q = rx.test(q) ? q.replace(rx, `"section ${sec}"`) : q.replace(new RegExp(`(?<![\\w.-])${sec}(?![\\w-])`, 'i'), `"section ${sec}"`);
  }
  return q;
}

const mentions = (text, sec) => new RegExp(`(?<![0-9A-Za-z])${sec}(?![0-9A-Za-z])`, 'i').test(text);

/**
 * A rule whose title is about other sections ("Guidance under section 951A")
 * and not the one asked about is left out, even if its text uses the section
 * in an example.
 */
export function aboutOtherSection(title, sections) {
  if (!sections.length) return false;
  const named = namedSections(title || '');
  return named.length > 0 && !sections.some((sec) => named.includes(sec));
}

/** Paperwork Reduction Act notices: they list forms and notices, they are not rulemaking. */
export const PAPERWORK = /information collection|paperwork reduction|comment request|submission for omb review|proposed collection/i;

/** Least share of the query's key terms a result's title and excerpt must hold. */
export const MIN_COVERAGE = 0.5;

/**
 * The text shown for a document: its abstract, or the search excerpt when the
 * abstract does not hold the query's terms (or the section it names).
 */
function shown(d, qTerms, sections) {
  const abs = htmlToText(d.abstract || '');
  const exc = htmlToText(d.excerpts || '');
  const fits = (t) => t && (!sections.length || sections.some((sec) => mentions(`${d.title} ${t}`, sec)));
  const score = (t) => termCoverage(`${d.title} ${t}`, qTerms);
  const pick = [abs, exc].filter(fits).sort((a, b) => score(b) - score(a))[0];
  return pick || '';
}

export async function search(query, { agency = 'irs', perPage = 4, types, matchPhrase = false } = {}) {
  const sections = namedSections(query);
  const qTerms = terms(query);
  const phrases = matchPhrase && !sections.length ? queryPhrases(query) : [];
  // Keep only documents whose own title and shown text hold the query's key
  // terms (and the section it names), so a rule that mentions the section in
  // passing does not pass for one about it.
  function pick(docs) {
    const out = [];
    for (const [i, d] of docs.entries()) {
      if (PAPERWORK.test(d.title || '')) continue;
      if (aboutOtherSection(d.title, sections)) continue;
      const text = shown(d, qTerms, sections);
      if (!text) continue;
      const coverage = termCoverage(`${d.title} ${text}`, qTerms);
      if (coverage < MIN_COVERAGE) continue;
      // With no section named, the text must hold one of the query's two-word phrases.
      if (phrases.length && !phrases.some((ph) => hasPhrase(`${d.title} ${text}`, ph))) continue;
      // How squarely the document is about the query: its title names the
      // section or a phrase from the query (1), its abstract does (0.8), or
      // only a search excerpt mentions it (0.5, and with matchPhrase it is left out).
      const head = d.title || '';
      const abs = htmlToText(d.abstract || '');
      const names = (t) => (sections.length ? sections.some((sec) => mentions(t, sec)) : queryPhrases(query).some((ph) => hasPhrase(t, ph)));
      const about = names(head) ? 1 : names(abs) ? 0.8 : 0.5;
      if (matchPhrase && about < 0.8) continue;
      out.push({ d, text, score: Math.round(about * coverage * 100) / 100, i });
    }
    return out;
  }
  const fetchDocs = async (term) => {
    const params = new URLSearchParams({ per_page: String(Math.min(perPage * (matchPhrase ? 5 : 3), matchPhrase ? 50 : 30)), order: 'relevance' });
    params.set('conditions[term]', term);
    for (const a of AGENCIES[agency] || []) params.append('conditions[agencies][]', a);
    for (const t of types || ['RULE', 'PRORULE', 'NOTICE']) params.append('conditions[type][]', t);
    for (const f of ['title', 'type', 'abstract', 'document_number', 'html_url', 'publication_date', 'excerpts', 'citation', 'effective_on'])
      params.append('fields[]', f);
    return (await getJson(`https://www.federalregister.gov/api/v1/documents.json?${params}`)).results || [];
  };
  // The API matches any word of an unquoted term, so a phrase search asks for
  // the whole phrase first ("additional first year depreciation") and only
  // falls back to the words when nothing on point comes back.
  const words = String(query).replace(/-/g, ' ').replace(/["“”]/g, '').trim();
  const tries = matchPhrase && !sections.length && /\s/.test(words) ? [`"${words}"`, searchTerm(query)] : [searchTerm(query)];
  let rows = [];
  for (const term of tries) {
    rows = pick(await fetchDocs(term));
    if (rows.length) break;
  }
  rows.sort((a, b) => b.score - a.score || a.i - b.i);
  return rows.slice(0, perPage).map(({ d, text, score }) =>
    passage({
      citation: d.citation ? `${d.citation} (FR Doc. ${d.document_number})` : `FR Doc. ${d.document_number}`,
      title: `${d.type}: ${d.title}`,
      source: 'Federal Register',
      authority: 'rulemaking',
      url: d.html_url,
      excerpt: clip(text, 700),
      effective: d.effective_on || null,
      as_of: d.publication_date,
      jurisdiction: 'US federal',
      license: 'public-domain',
      attribution: 'FederalRegister.gov. A proposed rule is not law; check the document type.',
      score,
    })
  );
}
