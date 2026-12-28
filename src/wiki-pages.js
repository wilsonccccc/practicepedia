// Encyclopedia pages: home, article, search, sign-in, and account.

import { CANONICAL_ORIGIN } from './domains/country.js';
import { VERSION } from './core/server.js';
import { escapeHtml } from './blog.js';
import { designPage } from './design-pages.js';
import { catalog, excerpt, rankByViews, relatedArticles, searchArticles, article } from './wiki.js';
import { supabaseConfig, supabaseReady } from './accounts.js';

function ago(iso) {
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 0) return '';
  const min = Math.round(ms / 60000);
  if (min < 60) return `${Math.max(1, min)}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 48) return `${hr}h ago`;
  return `${Math.round(hr / 24)}d ago`;
}

function jsonLd() {
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: 'PracticePedia', url: `${CANONICAL_ORIGIN}/`, email: 'hello@practicepedia.ai', logo: `${CANONICAL_ORIGIN}/assets/og.png`, creator: { '@type': 'Person', name: 'Naga Kethavath', sameAs: 'https://www.linkedin.com/in/ca-k-nagaraju' } },
      { '@type': 'WebSite', name: 'PracticePedia', url: `${CANONICAL_ORIGIN}/`, publisher: { '@type': 'Organization', name: 'PracticePedia', url: `${CANONICAL_ORIGIN}/` } },
      { '@type': 'SoftwareApplication', name: 'PracticePedia', applicationCategory: 'DeveloperApplication', operatingSystem: 'Any (remote MCP server)', softwareVersion: VERSION, description: 'PracticePedia is a free MCP server. It returns verbatim US tax, audit and accounting text, each passage with its citation, authority rank, effective date and licence.', url: `${CANONICAL_ORIGIN}/mcp`, publisher: { '@type': 'Organization', name: 'PracticePedia', url: `${CANONICAL_ORIGIN}/` }, creator: { '@type': 'Person', name: 'Naga Kethavath', sameAs: 'https://www.linkedin.com/in/ca-k-nagaraju' }, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    ],
  };
  return `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}

const FEATURED_SLUGS = ['usc-t26-s179', 'usc-t26-s1031', 'ecfr-t26-1.1031-a--1', 'pcaob-as2201', 'pcaob-as1105'];
const TOPIC_CHIPS = [
  ['Section 179', 'usc-t26-s179'],
  ['1031 exchange', 'usc-t26-s1031'],
  ['AS 2201', 'pcaob-as2201'],
  ['1031 regulation', 'ecfr-t26-1.1031-a--1'],
];

function book(row, views) {
  const n = views.get(row.slug) || 0;
  const reads = n > 0 ? `${n} read${n === 1 ? '' : 's'}` : 'No reads yet';
  return `<button type="button" class="book" data-slug="${escapeHtml(row.slug)}" data-title="${escapeHtml(row.title)}" data-cite="${escapeHtml(row.citation)}" data-excerpt="${escapeHtml(excerpt(row.text, 180))}" data-reads="${escapeHtml(reads)}">
    <span class="spine">${escapeHtml(row.title)}</span>
    <span class="cover"><b>${escapeHtml(row.title)}</b><small>${escapeHtml(row.citation)}</small><em>${escapeHtml(reads)}</em></span>
  </button>`;
}

function coverHtml(row) {
  return `<a class="hero-book" id="hero-book" href="/wiki/${escapeHtml(row.slug)}" aria-label="${escapeHtml(row.title)}">
    <span class="hero-book-cover"><b>${escapeHtml(row.title)}</b><small>${escapeHtml(row.citation)}</small></span>
  </a>`;
}

export async function renderWikiHome({ edits = [], views = new Map() } = {}) {
  const rows = catalog();
  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  const featuredRows = FEATURED_SLUGS.map((slug) => bySlug.get(slug)).filter(Boolean);
  const featured = featuredRows[0] || rankByViews(rows, views)[0] || null;
  const ranked = rankByViews(rows, views).slice(0, 32);
  const latest = edits[0] || null;
  const approvedCount = edits.length;
  const chips = TOPIC_CHIPS.filter(([, slug]) => bySlug.has(slug))
    .map(([label, slug]) => `<a class="topic-chip" href="/wiki/${escapeHtml(slug)}">${escapeHtml(label)}</a>`).join('');
  const list = featuredRows.map((row, i) => `<button type="button" class="feat-row${i === 0 ? ' on' : ''}" data-slug="${escapeHtml(row.slug)}" data-title="${escapeHtml(row.title)}" data-cite="${escapeHtml(row.citation)}" data-excerpt="${escapeHtml(excerpt(row.text, 220))}">
      <span class="feat-n">${String(i + 1).padStart(2, '0')}</span>
      <span class="feat-title">${escapeHtml(row.title)}</span>
      <span class="feat-go" aria-hidden="true">›</span>
    </button>`).join('');
  const featuredHtml = featured ? `<article class="feature" id="feature-panel">
    <p class="kicker">Featured</p>
    <h2><a id="feature-title" href="/wiki/${escapeHtml(featured.slug)}">${escapeHtml(featured.title)}</a></h2>
    <p id="feature-excerpt">${escapeHtml(excerpt(featured.text, 220))}</p>
    <p><a id="feature-read" href="/wiki/${escapeHtml(featured.slug)}">Read the article ›</a></p>
    <div class="feat-list" id="feat-list">${list}</div>
  </article>` : `<article class="feature"><p class="kicker">Featured</p><h2>No saved source is loaded</h2><p>The snapshot store has no documents on this server yet.</p></article>`;

  const tickerLeft = latest
    ? `<span>• <a href="/wiki/${escapeHtml(latest.article_slug)}">${escapeHtml(latest.article_slug)}</a> · edited ${escapeHtml(ago(latest.reviewed_at || latest.created_at) || 'recently')}</span>`
    : `<span>• No approved edits yet</span>`;
  const tickerRight = `<span>${approvedCount} approved edit${approvedCount === 1 ? '' : 's'}${featured ? ` · <a href="/wiki/${escapeHtml(featured.slug)}">Watch live ›</a>` : ''}</span>`;

  const shelf = `<div class="shelf-bar"><div><h2>Most read</h2><p class="lede">Saved sources, ordered by reads of these articles.</p></div>
        <div class="shelf-nav"><button type="button" class="shelf-prev" aria-label="Previous books">‹</button><button type="button" class="shelf-next" aria-label="Next books">›</button></div></div>
       ${ranked.length ? `<div class="shelf" id="shelf" tabindex="0">${ranked.map((row) => book(row, views)).join('')}</div>` : `<p class="empty">No saved sources are loaded on this server.</p>`}`;

  const main = `<main class="ency">
  <section class="hero-gp wrap">
    <div class="hero-copy">
      <h1>PracticePedia <span class="badge">v${escapeHtml(VERSION)}</span></h1>
      <p class="hero-tag">Cited answers for US audit, tax, and accounting.</p>
      <form class="search gp-search" action="/search" method="get" role="search">
        <span class="mag" aria-hidden="true"></span>
        <label class="sr" for="q">Search the saved sources</label>
        <input id="q" name="q" type="search" maxlength="200" placeholder="Search IRC, PCAOB, eCFR, IRS" autocomplete="off" required>
        <div class="suggest" id="home-suggest" hidden></div>
        <button class="go" type="submit" aria-label="Search">Search</button>
      </form>
      <p class="trend-label">Topics</p>
      <div class="topic-chips">${chips}</div>
    </div>
    <div class="hero-cover">${featured ? coverHtml(featured) : ''}</div>
    <div class="hero-feature">${featuredHtml}</div>
  </section>
  <div class="ticker wrap">${tickerLeft}${tickerRight}</div>
  <section class="wrap block most-read">${shelf}</section>
  <section class="wrap block" id="missing">
    <h2>Something missing?</h2>
    <p class="lede">Name a topic. A signed-in reader can ask for an article. The request is checked against the sources before anything is published.</p>
    <form class="request" id="topic-request">
      <label class="sr" for="topic">Topic</label>
      <input id="topic" name="topic" maxlength="200" placeholder="A section, publication, or standard" required>
      <button class="btn" type="submit">Request</button>
    </form>
    <p class="hint" id="request-note"></p>
  </section>
</main>`;

  return designPage({
    title: 'PracticePedia: cited answers for US audit, tax, and accounting',
    description: 'Search saved US tax, audit, and accounting sources. Each article keeps its citation and a link to the publisher.',
    canonical: `${CANONICAL_ORIGIN}/`,
    extraHead: jsonLd(),
    main,
    here: 'home',
    wikiScript: true,
  });
}

function headingId(line, used) {
  const base = line.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section';
  let id = base;
  let n = 2;
  while (used.has(id)) id = `${base}-${n++}`;
  used.add(id);
  return id;
}

function linkCitations(html, currentSlug) {
  const rows = catalog().filter((item) => item.slug !== currentSlug && item.citation && item.citation.length >= 6)
    .sort((a, b) => b.citation.length - a.citation.length);
  let out = html;
  for (const item of rows) {
    const cite = escapeHtml(item.citation);
    if (!out.includes(cite)) continue;
    out = out.split(cite).join(`<a href="/wiki/${escapeHtml(item.slug)}">${cite}</a>`);
  }
  return out;
}

function isHeading(line) {
  const t = line.trim();
  if (t.length < 3 || t.length > 90) return false;
  if (/^§/.test(t)) return true;
  if (/^\([a-z0-9]+\)\s+\S/.test(t) && !/[.]$/.test(t)) return true;
  return false;
}

function headingLevel(line) {
  const t = line.trim();
  if (/^\([A-Z]\)/.test(t)) return 3;
  if (/^\(\d+\)/.test(t)) return 2;
  if (/^\([a-z]\)/.test(t)) return 1;
  return 0;
}

export function renderArticle(row, { edits = [], views = 0 } = {}) {
  const used = new Set();
  const toc = [];
  const paras = String(row.text || '').split(/\n+/).map((line) => {
    if (!isHeading(line)) return `<p>${linkCitations(escapeHtml(line), row.slug)}</p>`;
    const id = headingId(line, used);
    const level = headingLevel(line);
    toc.push({ id, label: line.trim(), level });
    const tag = level >= 2 ? 'h3' : 'h2';
    return `<${tag} id="${escapeHtml(id)}">${escapeHtml(line)}</${tag}>`;
  }).join('\n');
  const tocLinks = toc.slice(0, 24).map((item) => `<a class="toc-l${item.level}" href="#${escapeHtml(item.id)}">${escapeHtml(item.label)}</a>`).join('');
  const tocHtml = toc.length
    ? `<nav class="toc" aria-label="Contents"><b>Contents</b>${tocLinks}</nav><details class="toc-mobile"><summary>Contents</summary>${tocLinks}</details>`
    : '';
  const related = relatedArticles(row);
  const relatedHtml = related.length
    ? `<h2>See also</h2><ul class="see-also">${related.map((item) => `<li><a href="/wiki/${escapeHtml(item.slug)}">${escapeHtml(item.title)}</a></li>`).join('')}</ul>`
    : '';
  const editHtml = edits.length
    ? `<h2>Approved edits</h2><ul>${edits.map((e) => `<li>${escapeHtml(e.body)}</li>`).join('')}</ul>`
    : `<p class="hint">No approved edits on this article.</p>`;
  const main = `<main class="article">${tocHtml}<article class="wiki">
    <div class="title-row">
      <h1>${escapeHtml(row.title)}</h1>
      <div class="title-tools">
        <button type="button" class="icon-btn" id="copy-link" aria-label="Copy link">Copy link</button>
        <a class="icon-btn" href="${escapeHtml(row.url)}" aria-label="History">History</a>
        <button type="button" class="btn ghost" id="save-article" data-slug="${escapeHtml(row.slug)}">Save</button>
      </div>
    </div>
    <p class="meta checked"><span class="meta-icon" aria-hidden="true"></span> Checked against ${escapeHtml(row.source_name)} · ${escapeHtml(row.citation)} · saved ${escapeHtml(ago(row.version_date) || row.version_date || '')}${row.last_checked ? ` · last checked ${escapeHtml(row.last_checked)}` : ''}${views ? ` · ${views} read${views === 1 ? '' : 's'}` : ''}</p>
    <div class="law">${paras}</div>
    ${relatedHtml}
    ${editHtml}
    <h2>Propose an edit</h2>
    <form id="edit-form" data-slug="${escapeHtml(row.slug)}">
      <label for="edit-body">What should change, and which source supports it?</label>
      <textarea id="edit-body" name="body" minlength="20" maxlength="4000" required></textarea>
      <button class="btn" type="submit">Submit for review</button>
    </form>
    <p class="hint" id="edit-note">Sign in to propose an edit. It stays pending until PracticePedia approves it.</p>
  </article></main>`;
  return designPage({
    title: `${row.title} · PracticePedia`,
    description: excerpt(row.text, 160),
    canonical: `${CANONICAL_ORIGIN}/wiki/${row.slug}`,
    ogType: 'article',
    main,
    here: 'article',
    wikiScript: true,
  });
}

export function renderSearch(query) {
  const hits = searchArticles(query);
  const list = hits.length
    ? `<ol class="hits">${hits.map((h) => `<li><a href="/wiki/${escapeHtml(h.slug)}">${escapeHtml(h.title)}</a><p>${escapeHtml(h.citation)}</p><p>${escapeHtml(h.snippet)}</p></li>`).join('')}</ol>`
    : `<p class="empty">${query ? 'No saved source matches that search.' : 'Type at least two characters.'}</p>`;
  const main = `<main class="page-shell">
    <h1>Search</h1>
    <form class="search" action="/search" method="get" role="search">
      <label class="sr" for="q">Search</label>
      <input id="q" name="q" type="search" value="${escapeHtml(query || '')}" maxlength="200" autocomplete="off">
      <div class="suggest" hidden></div>
      <button class="btn" type="submit">Search</button>
    </form>
    ${list}
  </main>`;
  return designPage({
    title: query ? `Search: ${query} · PracticePedia` : 'Search · PracticePedia',
    description: 'Search the saved PracticePedia sources.',
    canonical: `${CANONICAL_ORIGIN}/search`,
    robots: 'noindex,follow',
    main,
    wikiScript: true,
  });
}

export function renderMissingArticle(slug) {
  const title = String(slug || '').replace(/-/g, ' ');
  const main = `<main class="page-shell missing">
    <p class="kicker">Not yet written</p>
    <h1>${escapeHtml(title)}</h1>
    <p>PracticePedia does not have an article with this title yet. Search the saved sources, or request the topic.</p>
    <p class="missing-actions"><a class="signin" href="/search?q=${encodeURIComponent(title)}">Search for “${escapeHtml(title)}”</a> <a class="pill" href="/#missing">Request a topic</a></p>
    <p><a href="/">Home</a></p>
  </main>`;
  return designPage({
    title: `${title} · PracticePedia`,
    description: 'That article is not on PracticePedia yet.',
    robots: 'noindex',
    main,
    wikiScript: true,
  });
}

export function renderLogin(next = '') {
  const safeNext = /^\/[A-Za-z0-9/_.?=&%#-]*$/.test(next) ? next : '';
  const cfg = supabaseConfig();
  const ready = supabaseReady(cfg);
  const google = cfg.google ? `<button type="button" class="btn ghost" id="google-login">Continue with Google</button>` : '';
  const main = `<main class="page-shell">
    <h1>Sign in</h1>
    <p>We email you a link. No password. Reading stays open without an account.</p>
    ${ready ? `<form id="login-form">
      <label for="login-email">Email</label>
      <input id="login-email" name="email" type="email" required maxlength="254" autocomplete="email">
      <button class="btn" type="submit">Email me a link</button>
    </form>${google}<p class="hint" id="login-note"></p>` : `<p>Sign-in is not configured on this server.</p>`}
  </main>`;
  return designPage({
    title: 'Sign in · PracticePedia',
    description: 'Sign in to PracticePedia with an email link.',
    canonical: `${CANONICAL_ORIGIN}/login`,
    robots: 'noindex,follow',
    extraHead: `${ready ? `<script>window.PP_AUTH=${JSON.stringify({ url: cfg.url, key: cfg.key, google: cfg.google }).replace(/</g, '\\u003c')}</script>` : ''}${safeNext ? `<script>window.PP_NEXT=${JSON.stringify(safeNext)}</script>` : ''}`,
    main,
    wikiScript: true,
  });
}

export function renderAccount() {
  const cfg = supabaseConfig();
  const main = `<main class="page-shell">
    <h1>Your account</h1>
    <p id="account-note">Sign in to see saved articles, edit proposals, and topic requests.</p>
    <div id="account-body"></div>
    <button type="button" class="btn ghost" id="sign-out" hidden>Sign out</button>
  </main>`;
  return designPage({
    title: 'Account · PracticePedia',
    description: 'Your PracticePedia saved articles and proposals.',
    robots: 'noindex,follow',
    extraHead: supabaseReady(cfg) ? `<script>window.PP_AUTH=${JSON.stringify({ url: cfg.url, key: cfg.key, google: cfg.google }).replace(/</g, '\\u003c')}</script>` : '',
    main,
    wikiScript: true,
  });
}

export function wikiSitemapEntries() {
  return catalog().map((row) => ({ loc: `${CANONICAL_ORIGIN}/wiki/${row.slug}`, lastmod: row.version_date }));
}
