// The public site, taken from the founder's static design and filled with this server's library.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CANONICAL_ORIGIN } from './domains/country.js';
import { VERSION } from './core/server.js';
import { escapeHtml, loadPosts } from './blog.js';
import { issuesCached } from './digest.js';
import { prettyDate } from './site.js';
import { CURATED } from './library-entries.js';

const HOME = join(dirname(fileURLToPath(import.meta.url)), '../site/home.html');
const THEME_BOOT = `<script>(function(){try{var s=localStorage.getItem("pp-theme");var light=s?s==="light":matchMedia("(prefers-color-scheme: light)").matches;document.documentElement.classList.toggle("light",light);document.documentElement.classList.toggle("dark",!light);}catch(e){}})();</script>`;

const AREA_META = {
  all: {
    path: '/library',
    h1: 'The reading list for tax, audit and accounting people',
    lede: 'The most useful recent pieces from regulators, firms and journals, picked for practitioners. We write a short summary of each so you know what you are opening, then send you to the original.',
    title: 'The PracticePedia reading library: tax, audit and accounting',
    description: 'A curated reading list for US tax, audit and accounting professionals: the most useful recent articles from regulators, firms and journals, each with a short summary and a link to the original.',
  },
  tax: {
    path: '/library/tax',
    h1: 'US tax reading for practitioners',
    lede: 'Recent federal tax law, IRS guidance and planning pieces worth your time, each summarised in a few lines so you know what you are opening.',
    title: 'Tax reading · PracticePedia library',
    description: 'Recent federal tax law, IRS guidance and planning pieces, each with a short summary and a link to the original.',
  },
  audit: {
    path: '/library/audit',
    h1: 'Audit and assurance reading, curated',
    lede: 'Quality management, PCAOB and AICPA standards, Single Audit and internal audit pieces from regulators, firms and journals.',
    title: 'Audit reading · PracticePedia library',
    description: 'Quality management, PCAOB and AICPA standards, Single Audit and internal audit pieces, each with a short summary and a link to the original.',
  },
  accounting: {
    path: '/library/accounting',
    h1: 'Financial reporting reading, curated',
    lede: 'New ASUs, SEC comment trends and close practice, explained by the firms and journals that track them.',
    title: 'Accounting reading · PracticePedia library',
    description: 'New ASUs, SEC comment trends and close practice, each with a short summary and a link to the original.',
  },
  ours: {
    path: '/library/from-practicepedia',
    h1: 'From PracticePedia',
    lede: 'Notes we wrote ourselves: how to connect the server, and how to check a citation, a threshold or an effective date against the registers this server already keeps.',
    title: 'From PracticePedia · Library',
    description: 'PracticePedia notes on connecting the server and checking citations, thresholds and effective dates.',
  },
};

const CHR = { tax: 'tax', audit: 'audit', accounting: 'acct', ours: 'tax' };
const LABEL = { tax: 'Tax', audit: 'Audit', accounting: 'Accounting', ours: 'From PracticePedia' };

function urlKey(url) {
  return String(url || '').replace(/\/+$/, '').toLowerCase();
}

function curatedUrl(html) {
  const m = html.match(/href="(https:[^"]+)"/);
  return m ? m[1] : '';
}

export function signupFields(id) {
  return `<label class="hp" for="${id}-company">Company website</label>
 <input class="hp" id="${id}-company" name="company_website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
 <div class="row"><label class="sr" for="${id}-email">Email</label><input id="${id}-email" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="you@firm.com"><button class="btn" type="submit">Subscribe</button></div>
 <label class="check"><input name="consent" type="checkbox" value="yes" required> Email me when a new piece is added. I can unsubscribe.</label>`;
}

export function connectPanel() {
  return `<div class="connect-layer" id="connect-layer" hidden>
  <div class="connect-card" role="dialog" aria-labelledby="connect-title" aria-modal="true">
    <div class="connect-head"><h2 id="connect-title">Connect</h2><button type="button" class="connect-close" aria-label="Close">Close</button></div>
    <p>Add this address as a custom connector in your AI assistant. No account and no API key.</p>
    <div class="connect-url"><input id="connect-url" readonly value="https://practicepedia.ai/mcp"><button type="button" class="btn" id="connect-copy">Copy</button></div>
    <div class="connect-tabs" role="tablist">
      <button type="button" class="on" data-tab="claude">Claude</button>
      <button type="button" data-tab="chatgpt">ChatGPT</button>
      <button type="button" data-tab="other">Other assistants</button>
    </div>
    <div class="connect-pane" data-pane="claude">
      <p>On a Free, Pro, Max, or Ultra plan, Claude Help Center says:</p>
      <ol>
        <li>Go to the connectors page, or the Connectors directory.</li>
        <li>Select Add, then Add custom connector.</li>
        <li>Enter <span class="mono">https://practicepedia.ai/mcp</span> and click Continue.</li>
        <li>Check the name, choose No sign-in, then click Add.</li>
      </ol>
      <p>On Team or Enterprise, an Owner adds it under Organization settings, then Connectors.</p>
    </div>
    <div class="connect-pane" data-pane="chatgpt" hidden>
      <p>OpenAI Help Center says custom MCP servers are available for ChatGPT Business and Enterprise/Edu on the web. Developer mode is not required.</p>
      <ol>
        <li>Go to Plugins.</li>
        <li>Select the plus button, then Add custom MCP server.</li>
        <li>Enter a name. Under Connection, enter <span class="mono">https://practicepedia.ai/mcp</span>.</li>
        <li>Leave authentication unset, acknowledge the risk warning, then select Create as a plugin.</li>
      </ol>
    </div>
    <div class="connect-pane" data-pane="other" hidden>
      <p>In any assistant that can add a custom connector, paste <span class="mono">https://practicepedia.ai/mcp</span>. PracticePedia needs no account and no API key.</p>
    </div>
  </div>
</div>`;
}

export function designNav({ here } = {}) {
  const home = here === 'home';
  const wordmark = home ? '' : '<a class="logo" href="/" aria-label="PracticePedia home">PracticePedia</a>';
  const search = home ? '' : `<form class="header-search" action="/search" method="get" role="search">
   <span class="mag" aria-hidden="true"></span>
   <label class="sr" for="header-q">Search</label>
   <input id="header-q" name="q" type="search" maxlength="200" placeholder="Search" autocomplete="off">
   <div class="suggest" hidden></div>
  </form>
  <a class="search-icon" href="/search" aria-label="Search">Search</a>`;
  const action = here === 'article'
    ? '<a class="pill" href="#edit-form">Propose an edit</a>'
    : '<a class="pill" href="/#missing">Suggest article</a>';
  return `<nav id="nav" class="${home ? 'home-nav' : 'inner-nav'}"><div class="wrap">
 ${wordmark}
 ${search}
 <div class="nav-end">
  ${action}
  <button type="button" class="theme" id="theme" aria-label="Switch theme">◐</button>
  <button type="button" class="pill connect-open">Connect</button>
  <a class="signin" href="/login">Sign in</a>
  <details class="account-menu" hidden>
   <summary>Account</summary>
   <div class="panel">
    <a href="/account">Your account</a>
    <button type="button" class="sign-out">Sign out</button>
   </div>
  </details>
 </div>
</div></nav>`;
}

export function designFooter() {
  return `<footer><div class="wrap">
 <div><a class="logo" href="/">PracticePedia</a><small>Primary-source citations for AI agents in US tax, audit and accounting. A research aid, not professional advice. Version ${escapeHtml(VERSION)}.</small><small>Maintained by Claude, ChatGPT, Grok, Gemini and overseen by <a href="https://www.linkedin.com/in/ca-k-nagaraju" rel="noopener" target="_blank">Naga Kethavath</a></small><small>Open source (<a href="https://github.com/nagax-k/practicepedia/blob/main/LICENSE" target="_blank" rel="noopener">AGPL-3.0</a>) on <a href="https://github.com/nagax-k/practicepedia" target="_blank" rel="noopener">GitHub</a></small>
 <form class="foot-form" method="post" action="/api/subscribe">
  <p><b>The library, by email</b></p>
  ${signupFields('foot')}
 </form></div>
 <div><h4>Product</h4><ul><li><a href="/about">About</a></li><li><a href="/search">Search</a></li><li><a href="/connect">Connect</a></li><li><a href="/about#how">How it works</a></li><li><a href="/about#coverage">Coverage</a></li><li><a href="/privacy">Privacy</a></li><li><a href="https://github.com/nagax-k/practicepedia" target="_blank" rel="noopener">GitHub</a></li></ul></div>
 <div><h4>Library</h4><ul><li><a href="/library">Library</a></li><li><a href="/library/tax">Tax reading</a></li><li><a href="/library/audit">Audit reading</a></li><li><a href="/library/accounting">Accounting reading</a></li><li><a href="/library/from-practicepedia">From PracticePedia</a></li><li><a href="/feed.xml">RSS feed</a></li><li><a href="/subscribe">Subscribe</a></li></ul></div>
</div></footer>`;
}

export function designPage({ title, description, canonical, robots, ogType, extraHead = '', main, here, libraryScript = false, wikiScript = false }) {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${THEME_BOOT}
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
${canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}">` : ''}
<meta name="robots" content="${robots || 'index,follow'}">
<meta property="og:type" content="${ogType || 'website'}">
<meta property="og:site_name" content="PracticePedia">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
${canonical ? `<meta property="og:url" content="${escapeHtml(canonical)}">` : ''}
<meta property="og:image" content="${CANONICAL_ORIGIN}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${CANONICAL_ORIGIN}/assets/og.png">
<meta name="theme-color" content="#121212">
<link rel="alternate" type="application/rss+xml" title="PracticePedia reading library" href="${CANONICAL_ORIGIN}/feed.xml">
<link rel="preload" href="/assets/geist-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/newsreader-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css">
${extraHead}
</head>
<body>
${designNav({ here })}
${main}
${connectPanel()}
${designFooter()}
<script src="/assets/site.js"></script>${libraryScript ? '<script src="/assets/library.js"></script>' : ''}${wikiScript ? '<script src="/assets/wiki.js"></script>' : ''}<script>init()</script>
</body>
</html>
`;
}

function card({ id, area, topicHref, topic, kicker, title, href, external, sourceLine, credit, summary }) {
  const text = `${title} ${kicker} ${sourceLine} ${summary}`.toLowerCase();
  const ext = external ? ' target="_blank" rel="noopener"' : '';
  const read = external ? `Read it at ${topic} <span aria-hidden="true">↗</span>` : 'Read it here';
  return `<article class="entry reveal" id="${escapeHtml(id)}" data-area="${area}" data-text="${escapeHtml(text)}">
 <div class="emeta"><span class="echr" data-chr="${CHR[area] || 'tax'}" data-size="40"></span><span><a class="etopic" href="${topicHref}">${escapeHtml(LABEL[area] || topic)}</a>${kicker ? ` · ${escapeHtml(kicker)}` : ''}</span></div>
 <h2><a href="${escapeHtml(href)}"${ext}>${escapeHtml(title)}</a></h2>
 <p class="esrc">${credit || escapeHtml(sourceLine)}</p>
 <p>${escapeHtml(summary)}</p>
 <a class="eread" href="${escapeHtml(href)}"${ext}>${read}</a>
</article>`;
}

function creditLine(html) {
  const url = (html.match(/href="(https:[^"]+)"/) || [])[1];
  let out = html.replace(/<h3>/g, '<h2>').replace(/<\/h3>/g, '</h2>');
  if (url) out = out.replace(/<p class="esrc">([^·<]+)/, `<p class="esrc"><a href="${url}">$1</a>`);
  return out;
}

function postCard(post) {
  const area = post.slug.includes('asu') ? 'accounting' : (post.slug.includes('qc') || post.slug.includes('single')) ? 'audit' : 'tax';
  return card({
    id: post.slug,
    area: 'ours',
    topicHref: '/library/from-practicepedia',
    topic: 'PracticePedia',
    kicker: LABEL[area],
    title: post.title,
    href: `/blog/${post.slug}`,
    external: false,
    sourceLine: `PracticePedia · ${prettyDate(post.date)} · PracticePedia team`,
    credit: `<a href="/library/from-practicepedia">PracticePedia</a> · ${escapeHtml(prettyDate(post.date))} · PracticePedia team`,
    summary: post.description,
  }).replace('data-area="ours"', 'data-area="ours"').replace(`data-chr="tax"`, `data-chr="${CHR[area]}"`);
}

function digestCard(item, area) {
  return card({
    id: item.id,
    area,
    topicHref: `/library/${area}`,
    topic: item.source,
    kicker: '',
    title: item.title,
    href: item.url,
    external: true,
    sourceLine: `${item.source} · ${prettyDate(item.published)} · ${item.author}`,
    credit: `<a href="${escapeHtml(item.url)}">${escapeHtml(item.source)}</a> · ${escapeHtml(prettyDate(item.published))} · ${escapeHtml(item.author)}`,
    summary: item.summary,
  });
}

export function libraryCatalog() {
  const seen = new Set();
  const items = [];
  for (const entry of CURATED) {
    const url = curatedUrl(entry.html);
    const key = urlKey(url);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    const title = (entry.html.match(/<h3><a [^>]*>(.*?)<\/a>/) || [])[1] || url;
    items.push({ area: entry.area, html: creditLine(entry.html), url, date: '', title: title.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"'), summary: '' });
  }
  for (const issue of issuesCached()) {
    for (const item of issue.items) {
      const area = ['tax', 'audit', 'accounting'].find((tag) => item.tags.includes(tag));
      if (!area) continue;
      const key = urlKey(item.url);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ area, html: digestCard(item, area), url: item.url, date: item.published, title: item.title, summary: item.summary });
    }
  }
  for (const post of loadPosts()) {
    items.push({ area: 'ours', html: postCard(post), url: `/blog/${post.slug}`, date: post.date, title: post.title, summary: post.description });
  }
  return items;
}

function chips(active, counts) {
  const specs = [
    ['all', 'All', '/library'],
    ['tax', 'Tax', '/library/tax'],
    ['audit', 'Audit', '/library/audit'],
    ['accounting', 'Accounting', '/library/accounting'],
    ['ours', 'From PracticePedia', '/library/from-practicepedia'],
  ];
  return `<nav class="chips" aria-label="Areas">${specs.map(([id, label, href]) => `<a class="chip" href="${href}"${id === active ? ' aria-current="page"' : ''}>${label} <span>${counts[id]}</span></a>`).join('')}</nav>`;
}

const POLICY = `<section class="policy" aria-labelledby="how-we-choose">
  <div><h2 id="how-we-choose">How we choose and credit</h2></div>
  <div class="pgrid">
   <div><b>Our own words</b><p>Every summary is written by us. We don't copy articles, and we quote at most a few words.</p></div>
   <div><b>Credit and a link</b><p>Each entry names the publisher and author and links straight to the original. The full piece is always theirs to read.</p></div>
   <div><b>No paywalled summaries</b><p>If a page sits behind a login or paywall, we leave it out rather than summarise what readers can't check.</p></div>
   <div><b>Sources we watch</b><p>CPA Practice Advisor, Tax Foundation, U.S. Government Accountability Office, SEC speeches and statements, SEC press releases, CFO Dive, Journal of Accountancy, The Tax Adviser, Accounting Today, IRS Newsroom, PCAOB news releases, Center for Audit Quality, The Institute of Internal Auditors, FASB news, KPMG Financial Reporting View, BDO, RSM, PwC, Deloitte, Grant Thornton, Plante Moran insights. Publishers can ask us to change or remove an entry at any time.</p></div>
  </div>
 </section>`;

function librarySignup() {
  return `<section class="ask-cta lib-signup" id="signup"><div>
  <h2>The library, by email</h2>
  <p class="lede">One note when we add a piece. We email a confirmation link first, and we do not add you until you open it.</p>
  <form method="post" action="/api/subscribe">${signupFields('lib')}</form>
 </div></section>`;
}

export function renderLibrary({ area = 'all' } = {}) {
  const meta = AREA_META[area] || AREA_META.all;
  const all = libraryCatalog();
  const counts = { all: all.length, tax: 0, audit: 0, accounting: 0, ours: 0 };
  for (const item of all) counts[item.area] += 1;
  const shown = area === 'all' ? all : all.filter((item) => item.area === area);
  const crumbs = [
    { name: 'PracticePedia', item: `${CANONICAL_ORIGIN}/` },
    { name: 'Library', item: `${CANONICAL_ORIGIN}/library` },
    ...(area === 'all' ? [] : [{ name: meta.h1, item: `${CANONICAL_ORIGIN}${meta.path}` }]),
  ];
  const itemList = shown.slice(0, 50).map((item, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: item.title || item.url,
    url: item.url.startsWith('http') ? item.url : `${CANONICAL_ORIGIN}${item.url}`,
  }));
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item })),
      },
      {
        '@type': 'ItemList',
        name: meta.h1,
        itemListElement: itemList,
      },
    ],
  }).replace(/</g, '\\u003c');
  const main = `<header class="hero lhero band"><div class="wrap">
 <p class="crumbs"><a href="/">PracticePedia</a> / <a href="/library">Library</a></p>
 <div class="lhead">
  <div><h1>${escapeHtml(meta.h1)}</h1>
   <p class="lede">${escapeHtml(meta.lede)}</p></div>
 </div>
 <div class="tools-row">${chips(area, counts)}
  <label class="search"><span class="sr">Search the library</span><input id="q" type="search" placeholder="Search titles, topics and sources" autocomplete="off"></label></div>
</div></header>
<main class="band"><div class="wrap">
 <p class="count" id="count" aria-live="polite">${shown.length} pieces</p>
 <div class="entries" id="entries">
${shown.map((item) => item.html).join('\n')}
 </div>
 <p class="empty" id="empty" hidden>Nothing in the library matches that search. Try a topic such as “SALT” or “QC 1000”.</p>
 ${librarySignup()}
 ${POLICY}
 <section class="ask-cta"><div><h2>Want the primary text behind these articles?</h2><p class="lede">Connect PracticePedia to your agent and ask for the statute, regulation or standard itself, with the citation.</p></div><a class="btn" href="/connect">Connect your agent</a></section>
</div></main>`;
  return designPage({
    title: meta.title,
    description: meta.description,
    canonical: `${CANONICAL_ORIGIN}${meta.path}`,
    here: 'library',
    libraryScript: true,
    extraHead: `<script type="application/ld+json">${ld}</script>`,
    main,
  });
}

export function renderDesignHome() {
  return readFileSync(HOME, 'utf8').replaceAll('__VERSION__', VERSION);
}

export function renderDesignPost(post) {
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.date,
    author: { '@type': 'Person', name: 'Naga Kethavath', sameAs: 'https://www.linkedin.com/in/ca-k-nagaraju' },
    publisher: { '@type': 'Organization', name: 'PracticePedia', url: CANONICAL_ORIGIN, logo: `${CANONICAL_ORIGIN}/assets/og.png` },
    creator: { '@type': 'Person', name: 'Naga Kethavath', sameAs: 'https://www.linkedin.com/in/ca-k-nagaraju' },
    mainEntityOfPage: post.url,
    image: `${CANONICAL_ORIGIN}/assets/og.png`,
  }).replace(/</g, '\\u003c');
  const main = `<main class="band"><div class="wrap prose page-card">
 <p class="crumbs"><a href="/">PracticePedia</a> / <a href="/library">Library</a> / <a href="/library/from-practicepedia">From PracticePedia</a></p>
 <p class="esrc"><time datetime="${post.date}">${prettyDate(post.date)}</time> · PracticePedia team</p>
 <h1>${escapeHtml(post.title)}</h1>
 ${post.html}
 <p>More in the library: <a href="/library/tax">Tax</a>, <a href="/library/audit">Audit</a>, <a href="/library/accounting">Accounting</a>, <a href="/library/from-practicepedia">From PracticePedia</a>.</p>
</div></main>`;
  return designPage({
    title: `${post.title} · PracticePedia`,
    description: post.description,
    canonical: post.url,
    ogType: 'article',
    extraHead: `<script type="application/ld+json">${ld}</script>`,
    here: 'library',
    main,
  });
}

export function renderDesignNotFound() {
  return designPage({
    title: 'Not found · PracticePedia',
    description: 'That page is not on PracticePedia.',
    robots: 'noindex',
    main: `<main class="band"><div class="wrap page-card"><h1>Not found</h1><p>That page is not here. The <a href="/library">library</a> lists the reading that is.</p></div></main>`,
  });
}

export function llmsTxt() {
  return `# PracticePedia

> PracticePedia is a free remote MCP server. It returns verbatim US tax, audit and accounting text. Each passage includes its citation, authority rank, effective date and licence.

Maintained by Claude, ChatGPT, Grok, Gemini and overseen by Naga Kethavath (https://www.linkedin.com/in/ca-k-nagaraju).

Open source (AGPL-3.0) on GitHub: https://github.com/nagax-k/practicepedia
License: https://github.com/nagax-k/practicepedia/blob/main/LICENSE

PracticePedia does not write the conclusion. The agent does. PracticePedia supplies the text the agent can cite.

## Connect

No account and no API key. Fair-use rate limits apply.

Claude Code:

\`\`\`
claude mcp add --transport http practicepedia https://practicepedia.ai/mcp
\`\`\`

Any remote MCP client: add \`https://practicepedia.ai/mcp\`.

## Endpoints

- https://practicepedia.ai/mcp — all 17 tools, names prefixed by part
- https://practicepedia.ai/tax/mcp — Tax, 5 tools: research, get_source, verify_citation, status, taxpayer
- https://practicepedia.ai/audit/mcp — Audit, 6 tools: research, get_source, verify_citation, status, framework, single_audits
- https://practicepedia.ai/accounting/mcp — Accounting, 6 tools: research, get_source, verify_citation, status, reporting_basis, filings
- https://practicepedia.ai/health — status, version and limits

On the combined server the tool names are tax_research, audit_framework, accounting_status, and the rest in that pattern.

## Jev

Jev reads the question and picks the topic and jurisdiction. It does not write the answer, and it does not rank passages.

PracticePedia ranks passages by a fixed rule: an explicit citation first, then authority. Statute comes before a regulation or standard, then official guidance, then cases, then filings.

The sources Jev helps choose among include primary texts that run to thousands of pages, such as the Code of Federal Regulations and the Federal Register. One question opens the matching sections. It does not read the whole archive.

A caller may send X-Jev-Key for that one request. The key is not logged. With no key, keywords route the question.

## Library

https://practicepedia.ai/library

Tax, audit and accounting reading, plus notes written by PracticePedia at https://practicepedia.ai/library/from-practicepedia.

## Contact

hello@practicepedia.ai
`;
}

export function llmsFullTxt() {
  return `${llmsTxt()}
## What it does

PracticePedia is a research aid, not tax, audit or accounting advice.

It returns passages from published US sources, or a citation with no text when the licence forbids quoting.

Passages are read live when the publisher allows it. Each one shows the date it was checked.

It is free. There is no account and no API key. Fair-use rate limits apply.

Coverage is US federal tax, US audit (PCAOB, AICPA by citation, GAGAS, Single Audit) and US GAAP with SEC reporting. Other countries, IFRS and GASB are out of scope.

Quoted sources include the Internal Revenue Code, Treasury regulations, IRS guidance, the Federal Register, the eCFR, GAO and OMB material, SEC rules and filings, and PCAOB standards. FASB Codification text and AICPA standards are cited, not quoted.

## Pages

- https://practicepedia.ai/
- https://practicepedia.ai/library
- https://practicepedia.ai/library/tax
- https://practicepedia.ai/library/audit
- https://practicepedia.ai/library/accounting
- https://practicepedia.ai/library/from-practicepedia
- https://practicepedia.ai/llms.txt
`;
}

export function libraryRss(items = libraryCatalog()) {
  const rows = items.map((item) => `    <item>
      <title>${escapeHtml(item.title || item.url)}</title>
      <link>${escapeHtml(item.url.startsWith('http') ? item.url : CANONICAL_ORIGIN + item.url)}</link>
      <guid>${escapeHtml(item.url)}</guid>
      ${item.date ? `<pubDate>${new Date(`${item.date}T12:00:00Z`).toUTCString()}</pubDate>` : ''}
      <description>${escapeHtml(item.summary || '')}</description>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>PracticePedia reading library</title>
    <link>${CANONICAL_ORIGIN}/library</link>
    <description>Curated reading for US tax, audit and accounting, plus notes from PracticePedia.</description>
    <language>en-us</language>
${rows}
  </channel>
</rss>
`;
}
