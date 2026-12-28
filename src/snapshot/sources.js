// What the nightly job saves, and from where. Each source opens only the
// addresses listed here, through the job's polite network (net.js), and
// prefers the publisher's official bulk download where one exists:
//
//   pcaob  PCAOB auditing standards, one page per standard (no bulk file);
//          when a standard's page moved, the standards index finds the new one
//   usc    Title 26 from the OLRC's bulk USLM XML at the current release point
//   ecfr   cited CFR sections from GPO's eCFR bulk XML on govinfo.gov
//          (ecfr.gov's robots.txt asks agents not to fetch its full-text API,
//          so the job never uses it; live answers still read ecfr.gov)
//   irs    IRS publications and instructions pages the tax part cites
//
// Every failure names the address that failed.
//
// EDGAR, the Federal Register and XBRL stay live; FASB and AICPA text is
// never saved.

import { htmlToText } from '../core/text.js';
import { save } from '../core/snapshots.js';
import { PCAOB_AS, UG_SUBPART_F } from '../domains/audit-register.js';
import { audit } from '../domains/audit.js';
import { accounting } from '../domains/accounting.js';
import { tax } from '../domains/tax.js';
import { LAW_CHANGES } from '../domains/tax-register.js';
import { standardUrl } from '../sources/pcaob.js';
import { olrcUrl } from '../sources/govinfo.js';
import { publicationUrl, instructionsUrl } from '../sources/irs.js';
import { readZipEntry } from './zip.js';
import { sections, releasePoint } from './uslm.js';

// The OLRC's site runs in a "temporary format": its download page is now
// /download.html at the root. The older addresses and the currency page
// (which names the release point) are tried after it.
export const OLRC_DOWNLOAD_PAGES = [
  'https://uscode.house.gov/download.html',
  'https://uscode.house.gov/download/download.html',
  'https://uscode.house.gov/download/download.shtml',
  'https://uscode.house.gov/currency.html',
];
const ECFR = 'https://www.ecfr.gov';
export const ecfrBulkUrl = (title) => `https://www.govinfo.gov/bulkdata/ECFR/title-${title}/ECFR-title${title}.xml`;
const PCAOB_INDEX = 'https://pcaobus.org/oversight/standards/auditing-standards';
// Pages PCAOB moved to a named address (found by web search, Dec 2026). The
// standards index is read too, so this list only has to cover what it misses.
const PCAOB_PAGE_HINTS = {
  1310: ['https://pcaobus.org/oversight/standards/auditing-standards/details/as-1310--notification-of-termination-of-the-auditor-issuer-relationship-(effective-on-12-15-2025)'],
  2101: ['https://pcaobus.org/oversight/standards/auditing-standards/details/as-2101-audit-planning-2022'],
};

/** IRC sections the tax part cites (topics and the law-change register). */
export function uscSections() {
  const fromEnv = (process.env.PRACTICEPEDIA_USC_SECTIONS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (fromEnv.includes('all')) return null;
  return [...new Set([...tax.topics.flatMap((t) => t.irc || []), ...LAW_CHANGES.flatMap((c) => c.irc), ...fromEnv])].sort();
}

/** CFR sections the three parts cite: [title, section]. */
export function cfrSections() {
  const list = [
    ...Object.keys(UG_SUBPART_F).map((s) => [2, s]),
    ...audit.topics.flatMap((t) => (t.ug || []).map((s) => [2, s])),
    ...audit.topics.flatMap((t) => (t.sx || []).map((s) => [17, s])),
    ...accounting.topics.flatMap((t) => (t.sx || []).map((s) => [17, s])),
    ...tax.topics.flatMap((t) => (t.regs || []).map((s) => [26, s])),
  ];
  const seen = new Set();
  return list.filter(([t, s]) => !seen.has(`${t}|${s}`) && seen.add(`${t}|${s}`));
}

const irsKey = (prefix, id) => `${prefix}${String(id).toLowerCase().replace(/[^a-z0-9]/g, '')}`;

/** IRS pages the tax part cites (PDF-only publications are linked live, not saved). */
export function irsPages() {
  const seen = new Set();
  return [
    ...tax.topics.flatMap((t) => (t.pubs || []).map((p) => ({ key: irsKey('p', p), url: publicationUrl(p), citation: `IRS Publication ${p}` }))),
    ...tax.topics.flatMap((t) => (t.forms || []).map((f) => ({ key: irsKey('i', f), url: instructionsUrl(f), citation: `Instructions for Form ${f}` }))),
  ].filter((p) => !p.url.endsWith('.pdf') && !seen.has(p.key) && seen.add(p.key));
}

/** Links on the PCAOB standards index to standard AS n, other than /details/AS####. */
export function pcaobLinksFor(html, n, base = PCAOB_INDEX) {
  const out = [];
  for (const m of String(html).matchAll(/href\s*=\s*["']([^"']*\/auditing-standards\/details\/[^"']+)["']/gi)) {
    const href = m[1].replace(/&amp;/g, '&');
    const seg = decodeURIComponent(href.split('/').pop().split(/[?#]/)[0]);
    if (new RegExp(`^as-?${n}(?!\\d)`, 'i').test(seg) && !/^AS\d{4}$/i.test(seg)) out.push(new URL(href, base).href);
  }
  return [...new Set(out)];
}

/** Order moved-page candidates: the version in force first, later versions last. */
export function rankPcaobPages(urls) {
  const future = (u) => (/effective-on/i.test(decodeURIComponent(u)) ? 1 : 0);
  return [...urls].sort((a, b) => future(a) - future(b));
}

/** CFR sections in one eCFR bulk XML file: Map("1.263(a)-1" -> DIV8 xml). */
export function ecfrSections(xml, wanted) {
  const want = new Set(wanted.map(normSec));
  const found = new Map();
  for (const m of String(xml).matchAll(/<DIV8\b([^>]*)>([\s\S]*?)<\/DIV8>/g)) {
    const n = (m[1].match(/\bN="([^"]+)"/) || [])[1];
    const key = n && normSec(n);
    if (key && want.has(key) && m[2].length > (found.get(key)?.length || 0)) found.set(key, m[2]);
  }
  return found;
}
const normSec = (s) => String(s).replace(/&#167;|§/g, '').replace(/\s+/g, '').toLowerCase();

const mainText = (html) => htmlToText((html.match(/<main\b[\s\S]*?<\/main>/i) || [html])[0]);
const h1 = (html) => {
  const m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  return m ? htmlToText(m[1]) : null;
};

function tally() {
  return { new: 0, changed: 0, same: 0, failed: [] };
}

/** Save one document; a failure to save is listed and the run goes on. */
function keep(t, label, fn) {
  try {
    t[fn()]++;
  } catch (err) {
    t.failed.push(`${label}: ${err.message}`);
  }
}

/** Title 26 XML zip addresses on an OLRC download page, linked or built from its release point. */
export function olrcZipLinks(html, page) {
  const out = [];
  for (const m of String(html).matchAll(/href\s*=\s*["']([^"'\s]*?xml_usc26[^"'\s;?#]*\.zip)/gi)) {
    const u = new URL(m[1].replace(/&amp;/g, '&'), page);
    // Release files live under /download/releasepoints/ whichever page links them.
    if (u.host === 'uscode.house.gov' && u.pathname.startsWith('/releasepoints/')) u.pathname = `/download${u.pathname}`;
    out.push(u.href);
  }
  const rp = String(html).match(/Public Law\s+(\d{2,3})-(\d+)/);
  if (rp) out.push(`https://uscode.house.gov/download/releasepoints/us/pl/${rp[1]}/${rp[2]}/xml_usc26@${rp[1]}-${rp[2]}.zip`);
  return [...new Set(out)];
}

export const ADAPTERS = {
  async pcaob(net, opts) {
    const t = tally();
    let index = null;
    const indexHtml = async () => {
      if (index === null) {
        try {
          index = await net.text(PCAOB_INDEX);
        } catch (err) {
          index = '';
          t.failed.push(`PCAOB standards index: ${err.message}`);
        }
      }
      return index;
    };
    const saveFrom = (n, url, html) => {
      const text = mainText(html);
      if (text.length < 500) throw Object.assign(new Error(`page had almost no text at ${url}`), { url });
      t[save('pcaob', `AS${n}`, { citation: `PCAOB AS ${n}`, title: h1(html) || PCAOB_AS[n].title, url, text, source_name: 'PCAOB' }, opts)]++;
    };
    // pcaobus.org sometimes answers 403 to a visitor it has not seen for a
    // while, then serves the same pages a minute later. So a 403 gets a
    // pause and one more try; the job gives up only after five 403s in a
    // row. It never changes its agent name or works around the refusal.
    let refusedInARow = 0;
    const pause = (k) => new Promise((r) => setTimeout(r, (opts.retryMs ?? 30000) * k));
    for (const n of Object.keys(PCAOB_AS)) {
      const url = standardUrl(n);
      try {
        let html;
        try {
          html = await net.text(url);
        } catch (err) {
          if (err.status !== 403) throw err;
          await pause(Math.min(refusedInARow + 1, 4));
          html = await net.text(url);
        }
        refusedInARow = 0;
        saveFrom(n, url, html);
      } catch (err) {
        if (err.status !== 404) {
          t.failed.push(`AS ${n}: ${err.message}`);
          if (err.status === 403 && ++refusedInARow >= 5) {
            t.failed.push(`pcaobus.org refused five pages in a row, each after a pause; stopped. ${t.new + t.changed + t.same} pages were saved before that.`);
            break;
          }
          continue;
        }
        refusedInARow = 0;
        // The page moved: try known new addresses, then links on the standards index.
        const tried = [`HTTP 404 for ${url}`];
        const candidates = rankPcaobPages([...(PCAOB_PAGE_HINTS[n] || []), ...pcaobLinksFor(await indexHtml(), n)]);
        let ok = false;
        for (const c of [...new Set(candidates)]) {
          try {
            saveFrom(n, c, await net.text(c));
            ok = true;
            break;
          } catch (e) {
            tried.push(e.message);
          }
        }
        if (!ok) t.failed.push(`AS ${n}: ${tried.join('; ')}${candidates.length ? '' : '; no other page for it on the standards index'}`);
      }
    }
    return t;
  },

  async usc(net, opts) {
    const t = tally();
    const zips = [];
    for (const page of OLRC_DOWNLOAD_PAGES) {
      let html;
      try {
        html = await net.text(page);
      } catch (err) {
        t.failed.push(`OLRC download page: ${err.message}`);
        continue;
      }
      zips.push(...olrcZipLinks(html, page));
      if (zips.length) break;
      t.failed.push(`OLRC download page ${page} linked no Title 26 XML file`);
    }
    let xmlBuf = null;
    let zipUrl = null;
    for (const z of [...new Set(zips)]) {
      try {
        xmlBuf = readZipEntry(await net.bytes(z), /usc26\.xml$/i);
        if (!xmlBuf) throw new Error(`the zip at ${z} had no usc26.xml`);
        zipUrl = z;
        break;
      } catch (err) {
        t.failed.push(`Title 26 zip: ${err.message}`);
      }
    }
    if (!xmlBuf) return t;
    const xml = xmlBuf.toString('utf8');
    const through = releasePoint(xml, zipUrl);
    const wanted = uscSections();
    const found = sections(xml, { title: 26, wanted });
    for (const s of found) {
      keep(t, `IRC § ${s.num}`, () => save('usc', `t26-s${s.num}`, { citation: `IRC § ${s.num} (26 U.S.C. § ${s.num})`, title: s.heading, url: olrcUrl(26, s.num), text: s.text, source_name: 'OLRC', meta: { current_through: through, release_file: zipUrl } }, opts));
    }
    if (wanted) for (const w of wanted) if (!found.some((s) => s.num === w)) t.failed.push(`IRC § ${w}: not in ${zipUrl}`);
    // Earlier failures were only the way to the file; once it is read they are not failures.
    if (found.length) t.failed = t.failed.filter((f) => f.startsWith('IRC §') || !/^(OLRC|Title 26 zip)/.test(f));
    return t;
  },

  async ecfr(net, opts) {
    const t = tally();
    const byTitle = new Map();
    for (const [title, sec] of cfrSections()) byTitle.set(title, [...(byTitle.get(title) || []), sec]);
    for (const [title, secs] of byTitle) {
      const url = ecfrBulkUrl(title);
      let file;
      try {
        file = await net.textWithDate(url, 'application/xml');
      } catch (err) {
        t.failed.push(`${title} CFR (${secs.length} sections): ${err.message}`);
        continue;
      }
      const found = ecfrSections(file.text, secs);
      file.text = null;
      for (const sec of secs) {
        const div = found.get(normSec(sec));
        if (!div) {
          t.failed.push(`${title} CFR § ${sec}: not in ${url}`);
          continue;
        }
        const head = div.match(/<HEAD>([\s\S]*?)<\/HEAD>/);
        const headText = head ? htmlToText(head[1]) : null;
        const text = htmlToText(div);
        if (!text.replace(headText || '', '').trim()) {
          t.failed.push(`${title} CFR § ${sec}: the section in ${url} has no text${/reserved/i.test(headText || '') ? ' (reserved)' : ''}`);
          continue;
        }
        keep(t, `${title} CFR § ${sec}`, () => save('ecfr', `t${title}-${sec}`, { citation: `${title} CFR § ${sec}`, title: headText, url: `${ECFR}/current/title-${title}/section-${sec}`, text, source_name: 'eCFR (GPO bulk data)', meta: { ecfr_date: file.lastModified, bulk_file: url } }, opts));
      }
    }
    return t;
  },

  async irs(net, opts) {
    const t = tally();
    for (const p of irsPages()) {
      try {
        const html = await net.text(p.url);
        keep(t, p.citation, () => save('irs', p.key, { citation: p.citation, title: h1(html) || p.citation, url: p.url, text: mainText(html), source_name: 'IRS' }, opts));
      } catch (err) {
        t.failed.push(`${p.citation}: ${err.message}`);
      }
    }
    return t;
  },
};
