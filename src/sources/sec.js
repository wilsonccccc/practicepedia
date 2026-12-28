// SEC: EDGAR full-text search (how other companies disclose a topic) and
// XBRL company facts (reported numbers). Public data; SEC asks for at most
// 10 requests a second and a User-Agent that names the company and a contact.

import { SOURCE_USER_AGENT } from '../domains/country.js';
import { getJson, get } from '../core/http.js';
import { htmlToText, clip } from '../core/text.js';
import { passage } from '../core/passage.js';

const HDRS = () => ({ 'User-Agent': process.env.SOURCE_MCP_USER_AGENT || SOURCE_USER_AGENT });

/** Default look-back for full-text search when no dates are given. */
export const DEFAULT_LOOKBACK_YEARS = 2;

const isoDay = (d) => d.toISOString().slice(0, 10);

/**
 * The date window for a search: the caller's dates, or the last
 * DEFAULT_LOOKBACK_YEARS years up to today, so recent practice comes first.
 */
export function searchWindow({ startdt, enddt } = {}, today = new Date()) {
  const end = enddt || isoDay(today);
  if (startdt) return { startdt, enddt: end };
  const from = new Date(Date.parse(end + 'T00:00:00Z'));
  from.setUTCFullYear(from.getUTCFullYear() - DEFAULT_LOOKBACK_YEARS);
  return { startdt: isoDay(from), enddt: end };
}

export async function fullTextSearch(query, { forms = ['10-K'], perPage = 5, startdt, enddt, today } = {}) {
  const params = new URLSearchParams({ q: `"${query.replace(/"/g, '')}"`, forms: forms.join(',') });
  const win = searchWindow({ startdt, enddt }, today);
  params.set('dateRange', 'custom');
  params.set('startdt', win.startdt);
  params.set('enddt', win.enddt);
  const data = await getJson(`https://efts.sec.gov/LATEST/search-index?${params}`, { headers: HDRS() });
  // Newest filings first (the index ranks by relevance; every hit has the exact phrase).
  const hits = [...(data.hits?.hits || [])].sort((a, b) =>
    String(b._source?.file_date || '').localeCompare(String(a._source?.file_date || '')));
  const top = hits.slice(0, perPage);
  // The search index returns no text, so the passage around the phrase is
  // read from the first few filings themselves (best effort, short wait).
  // Spaced out a little: SEC asks for no more than 10 requests a second.
  const texts = await Promise.allSettled(top.map((h, i) => (i < EXCERPT_DOCS ? pause(i * 150).then(() => filingExcerpt(docUrl(h), query)) : Promise.resolve(null))));
  return top.map((h, i) => {
    const s = h._source || {};
    const file = String(h._id || '').split(':')[1];
    const url = docUrl(h);
    const ex = texts[i].status === 'fulfilled' ? texts[i].value : null;
    const p = passage({
      citation: `${(s.display_names || [])[0] || 'Filer'}, Form ${s.form}, filed ${s.file_date}`,
      title: s.file_description || `${s.form} exhibit ${file || ''}`.trim(),
      source: 'SEC EDGAR full-text search',
      authority: 'filing',
      url,
      excerpt: ex,
      as_of: s.period_ending ? `Period ending ${s.period_ending}` : null,
      jurisdiction: 'US (SEC registrants)',
      license: 'public-domain',
      attribution: 'A public filing shows practice, not what GAAP requires.',
      score: 1, // every hit contains the exact phrase
    });
    return ex ? p : { ...p, excerpt_note: i < EXCERPT_DOCS ? 'The filing could not be read just now; open the link and search for the phrase.' : 'Excerpts are read for the first few filings only; open the link and search for the phrase.' };
  });
}

const EXCERPT_DOCS = 10;
const pause = (ms) => (ms && !process.env.NODE_TEST_CONTEXT ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

function docUrl(h) {
  const s = h._source || {};
  const [adsh, file] = String(h._id || '').split(':');
  const cik = String((s.ciks || [])[0] || '').replace(/^0+/, '');
  return cik && adsh && file
    ? `https://www.sec.gov/Archives/edgar/data/${cik}/${adsh.replace(/-/g, '')}/${file}`
    : `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}`;
}

/** The phrase as a pattern that allows any spacing, hyphen or dash between its words. */
export function phraseRegex(phrase) {
  const words = String(phrase).replace(/"/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(words.join('[^A-Za-z0-9]+'), 'i');
}

/** The text around the first use of the phrase in a filing, or null. */
export async function filingExcerpt(url, phrase, { size = 600 } = {}) {
  if (!/\/Archives\/edgar\/data\//.test(url)) return null;
  const r = await get(url, { headers: HDRS(), timeoutMs: 8000 });
  const text = htmlToText(r.body).replace(/\s+/g, ' ');
  const at = text.search(phraseRegex(phrase));
  if (at < 0) return null;
  const dot = text.lastIndexOf('. ', Math.max(0, at - size / 2));
  const from = dot < 0 ? 0 : dot + 2;
  return clip(text.slice(from, from + size).trim(), size);
}

let tickers = null;
export async function cikFor(tickerOrCik) {
  if (/^\d+$/.test(tickerOrCik)) return tickerOrCik.padStart(10, '0');
  if (!tickers) tickers = await getJson('https://www.sec.gov/files/company_tickers.json', { headers: HDRS() });
  const hit = Object.values(tickers).find((t) => t.ticker.toLowerCase() === tickerOrCik.toLowerCase());
  if (!hit) throw new Error(`No SEC registrant with ticker ${tickerOrCik}`);
  return String(hit.cik_str).padStart(10, '0');
}

/** The company's fiscal year end as MM-DD, read from its annual (FY) facts. */
export function fiscalYearEnd(rows) {
  const count = new Map();
  for (const r of rows) {
    if (r.fp !== 'FY' || !/^10-K/.test(r.form || '') || !r.end) continue;
    if (r.start && (Date.parse(r.end) - Date.parse(r.start)) / 864e5 < 350) continue;
    const md = r.end.slice(5);
    count.set(md, (count.get(md) || 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '12-31';
}

/**
 * A fact's own period in the company's fiscal calendar ("FY2026 year end",
 * "FY2027 Q1"), not the filing it was taken from: a 10-Q repeats the last
 * year-end balance, and SEC's fy and fp fields describe that 10-Q.
 */
export function periodLabel(start, end, fyEnd = '12-31') {
  const [y, m] = end.split('-').map(Number);
  const md = end.slice(5);
  const fy = md <= fyEnd ? y : y + 1;
  const endMonth = Number(fyEnd.slice(0, 2));
  const monthsIn = ((m - endMonth + 11) % 12) + 1; // 1 to 12 months into the fiscal year
  const q = Math.ceil(monthsIn / 3);
  if (!start) return q === 4 && monthsIn === 12 ? `FY${fy} year end` : `FY${fy} Q${q} end`;
  const months = Math.round((Date.parse(end) - Date.parse(start)) / (864e5 * 30.44));
  if (months >= 11) return `FY${fy}`;
  if (months <= 4) return `FY${fy} Q${q}`;
  return `FY${fy} ${months} months to Q${q}`;
}

/**
 * Reported values for one us-gaap concept, most recent period first. Each
 * period appears once (the latest filing's value); earlier filings that
 * reported it are counted, and a changed value is flagged as restated.
 */
export async function companyConcept(tickerOrCik, concept, { taxonomy = 'us-gaap', limit = 8 } = {}) {
  const cik = await cikFor(tickerOrCik);
  const data = await getJson(`https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/${taxonomy}/${concept}.json`, { headers: HDRS() });
  const rows = Object.entries(data.units || {}).flatMap(([unit, vals]) => vals.map((v) => ({ unit, ...v })));
  const fyEnd = fiscalYearEnd(rows);
  const byPeriod = new Map();
  for (const r of rows) {
    const key = `${r.unit}|${r.start || ''}|${r.end}`;
    const g = byPeriod.get(key) || [];
    g.push(r);
    byPeriod.set(key, g);
  }
  const facts = [...byPeriod.values()].map((g) => {
    g.sort((a, b) => String(a.filed).localeCompare(String(b.filed)));
    const first = g[0];
    const latest = g[g.length - 1];
    const restated = g.some((r) => r.val !== latest.val);
    return {
      value: latest.val,
      unit: latest.unit,
      period: periodLabel(latest.start, latest.end, fyEnd),
      period_start: latest.start || null,
      period_end: latest.end,
      ...(g.find((r) => r.frame) ? { calendar_frame: g.find((r) => r.frame).frame } : {}),
      reported_in: { form: latest.form, filed: latest.filed, accession: latest.accn, filing_fiscal_year: latest.fy, filing_fiscal_period: latest.fp },
      ...(g.length > 1 ? { also_reported_in: g.length - 1, first_filed: first.filed } : {}),
      ...(restated ? { restated: true, first_reported_value: first.val } : {}),
    };
  });
  facts.sort((a, b) => b.period_end.localeCompare(a.period_end) || String(b.period_start || '').localeCompare(String(a.period_start || '')) || a.unit.localeCompare(b.unit));
  return {
    company: data.entityName,
    cik,
    concept: `${taxonomy}:${concept}`,
    label: data.label,
    description: data.description,
    fiscal_year_end: fyEnd,
    values: facts.slice(0, limit),
    note: 'One row per period. period is the fact\'s own place in the company\'s fiscal calendar; reported_in is the filing it was last reported in.',
    source_url: `https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/${taxonomy}/${concept}.json`,
  };
}
