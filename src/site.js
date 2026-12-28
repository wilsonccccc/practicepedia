// HTML pages for people: the landing page, the blog, and host redirects.
// MCP clients that do not ask for text/html keep the JSON responses.

import { CANONICAL_ORIGIN, TAGLINE } from './domains/country.js';
import { escapeHtml } from './blog.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function prettyDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function wantsHtml(accept) {
  const header = String(accept || '');
  if (!header.trim() || header.trim() === '*/*') return false;
  const parts = header.split(',').map((part) => {
    const [type, ...params] = part.trim().split(';');
    const qParam = params.map((s) => s.trim()).find((s) => s.startsWith('q='));
    const q = qParam ? Number(qParam.slice(2)) : 1;
    return { type: type.trim().toLowerCase(), q: Number.isFinite(q) ? q : 1 };
  });
  const html = parts.find((p) => p.type === 'text/html');
  if (!html || html.q <= 0) return false;
  const json = parts.find((p) => p.type === 'application/json');
  if (json && json.q > html.q) return false;
  if (json && json.q === html.q) {
    return parts.findIndex((p) => p.type === 'text/html') < parts.findIndex((p) => p.type === 'application/json');
  }
  return true;
}

export function hostName(header) {
  return String(header || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

/** Path and query only. A scheme or another host in the request target becomes "/". */
export function pathAndQuery(url) {
  const u = new URL(url || '/', 'http://127.0.0.1');
  if (u.hostname !== '127.0.0.1') return '/';
  const path = u.pathname.startsWith('/') ? u.pathname : '/';
  return path + u.search;
}

const APEX_REDIRECT_HOSTS = new Set(['practicepedia.org', 'www.practicepedia.org', 'www.practicepedia.ai']);

/**
 * Where a request should be sent, if anywhere.
 * practicepedia.org and www hosts redirect every method (308 keeps POST).
 */
export function redirectFor({ host, url, path }) {
  const name = hostName(host);
  if (!APEX_REDIRECT_HOSTS.has(name)) return null;
  return { status: 308, location: CANONICAL_ORIGIN + pathAndQuery(url || path || '/') };
}

const THEME_BOOT = `<script>(function(){try{var s=localStorage.getItem("pp-theme");var light=s?s==="light":matchMedia("(prefers-color-scheme: light)").matches;document.documentElement.classList.toggle("light",light);document.documentElement.classList.toggle("dark",!light);}catch(e){}})();</script>`;

function jsonLdScript(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
}

export function signupForm() {
  return `<section class="signup" aria-labelledby="digest-signup">
  <h2 id="digest-signup">The digest, by email</h2>
  <p>One issue when we publish one. No account. We email you a confirmation link first.</p>
  <form method="post" action="/api/subscribe">
    <label class="hp" for="company_website">Company website</label>
    <input class="hp" id="company_website" name="company_website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
    <label for="digest-email">Email</label>
    <input id="digest-email" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="you@firm.com">
    <label class="check"><input name="consent" type="checkbox" value="yes" required> Email me the PracticePedia digest. I can unsubscribe.</label>
    <button type="submit">Subscribe</button>
  </form>
  <p class="note"><a href="/privacy">Privacy</a> · <a href="/subscribe">More about the list</a></p>
</section>`;
}

export function renderDocument({ title, description, canonical, ogType, robots, extraHead = '', body }) {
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
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
${canonical ? `<meta property="og:url" content="${escapeHtml(canonical)}">` : ''}
<meta property="og:type" content="${ogType || 'website'}">
<meta property="og:site_name" content="PracticePedia">
<link rel="alternate" type="application/rss+xml" title="PracticePedia blog" href="${CANONICAL_ORIGIN}/blog/rss.xml">
<link rel="alternate" type="application/rss+xml" title="PracticePedia Digest" href="${CANONICAL_ORIGIN}/digest/rss.xml">
${extraHead}
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header class="top inner-nav">
  <a class="mark" href="/">PracticePedia</a>
  <form class="header-search" action="/search" method="get" role="search">
    <label class="sr" for="header-q">Search</label>
    <input id="header-q" name="q" type="search" maxlength="200" placeholder="Search" autocomplete="off">
    <div class="suggest" hidden></div>
  </form>
  <a class="search-icon" href="/search" aria-label="Search">Search</a>
  <nav aria-label="Site">
    <a class="pill" href="/#missing">Request a topic</a>
    <button type="button" class="theme" id="theme" aria-label="Switch theme">Light</button>
    <a class="signin" href="/login">Sign in</a>
    <details class="account-menu" hidden>
      <summary>Account</summary>
      <div class="panel">
        <a href="/account">Your account</a>
        <button type="button" class="sign-out">Sign out</button>
      </div>
    </details>
  </nav>
</header>
<main id="content">
${body}
</main>
<footer>
  ${signupForm()}
  <p>PracticePedia. Free, no account. Cited passages for US audit, tax, and accounting.</p>
  <p>A research aid, not professional advice. Confirm the text and the date in force. <a href="/privacy">Privacy</a></p>
  <p>Maintained by Claude, ChatGPT, Grok, Gemini and overseen by <a href="https://www.linkedin.com/in/ca-k-nagaraju" rel="noopener" target="_blank">Naga Kethavath</a></p>
  <p>Open source (<a href="https://github.com/nagax-k/practicepedia/blob/main/LICENSE" target="_blank" rel="noopener">AGPL-3.0</a>) on <a href="https://github.com/nagax-k/practicepedia" target="_blank" rel="noopener">GitHub</a></p>
</footer>
<script src="/assets/site.js"></script><script>init()</script>
</body>
</html>
`;
}

const CANONICAL_ENDPOINTS = [
  ['All three parts', '/mcp', 'Seventeen tools. Names start with audit_, tax_, or accounting_.'],
  ['Audit', '/audit/mcp', 'PCAOB, AICPA references, Yellow Book, Single Audit.'],
  ['Tax', '/tax/mcp', 'Internal Revenue Code, Treasury regulations, IRS guidance.'],
  ['Accounting', '/accounting/mcp', 'US GAAP by citation, SEC rules, filings.'],
];

export function renderHome({ endpoints }) {
  const cards = CANONICAL_ENDPOINTS.map(([label, path, blurb]) => {
    const local = { 'All three parts': endpoints.all, Audit: endpoints.audit, Tax: endpoints.tax, Accounting: endpoints.accounting }[label];
    const localNote = local && local !== path ? `<p class="note">On this server: <code>${escapeHtml(local)}</code></p>` : '';
    return `<article class="card"><h3>${escapeHtml(label)}</h3><p>${escapeHtml(blurb)}</p><a class="url" href="${path}">${CANONICAL_ORIGIN}${path}</a>${localNote}</article>`;
  }).join('\n');
  const description = 'Free MCP server with cited passages for US audit, tax, and accounting. No account.';
  const ld = jsonLdScript({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'PracticePedia',
    url: `${CANONICAL_ORIGIN}/`,
    description: TAGLINE,
  });
  return renderDocument({
    title: TAGLINE,
    description,
    canonical: `${CANONICAL_ORIGIN}/`,
    ogType: 'website',
    extraHead: ld,
    body: `
<p class="kicker">For accountants and the tools they use</p>
<h1>Cited answers, not guessed ones.</h1>
<p class="lede">${escapeHtml(TAGLINE)}</p>
<p>PracticePedia is a free MCP server. An agent asks a question. The server answers with passages and citations from authoritative US sources: the statute, the regulation, the standard, or a dated register when the text itself cannot be served. It does not write the conclusion for you.</p>
<p>There is no account and no API key. United States only. FASB Codification text and AICPA standards are cited, not quoted. PCAOB standards are quoted unmodified, with attribution.</p>
<p>The <a href="/digest">digest</a> is a separate, short list of outside writing we actually read: regulator releases and practitioner pieces, with our own summary and a link back to the author.</p>
<h2 id="connect">Connect</h2>
<p>Add one URL to any client that speaks remote MCP (Streamable HTTP). The full steps for Claude, Cursor, and ChatGPT are in <a href="/blog/what-practicepedia-is">the launch note</a>.</p>
<div class="grid">
${cards}
</div>
<h2>What to ask it</h2>
<ul>
  <li><code>research</code> for passages on a question.</li>
  <li><code>get_source</code> to open one citation.</li>
  <li><code>verify_citation</code> to check that a citation is real before you repeat it. With no citation, it lists the sources.</li>
  <li><code>status</code> for whether a standard or law change is in effect for a period.</li>
</ul>
<p>Audit also has <code>framework</code> and <code>single_audits</code>. Tax has <code>taxpayer</code>. Accounting has <code>reporting_basis</code> and <code>filings</code>. On the combined server, put the part in front: <code>audit_research</code>, <code>tax_status</code>, <code>accounting_filings</code>.</p>
<p>Connect at <code>https://practicepedia.ai/mcp</code>. The other endpoints are <code>/audit/mcp</code>, <code>/tax/mcp</code> and <code>/accounting/mcp</code>.</p>
<p class="note">Questions are not stored as an account. Logs are method, path, status, and time.</p>
`,
  });
}

export function renderBlogIndex(posts) {
  const items = posts.map((p) => `<li><p class="meta"><time datetime="${p.date}">${prettyDate(p.date)}</time></p><h2><a href="/blog/${p.slug}">${escapeHtml(p.title)}</a></h2><p>${escapeHtml(p.description)}</p></li>`).join('\n');
  const description = 'Notes on connecting PracticePedia and on checking audit, tax, and accounting citations.';
  return renderDocument({
    title: 'Blog · PracticePedia',
    description,
    canonical: `${CANONICAL_ORIGIN}/blog`,
    ogType: 'website',
    body: `<p class="kicker">Blog</p><h1>Notes from the sources</h1><p>Short guides. Every date and threshold is one the server already records, with the place to confirm it.</p><ul class="index">${items}</ul>`,
  });
}

export function renderPost(post) {
  const ld = jsonLdScript({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.date,
    author: { '@type': 'Person', name: 'Naga Kethavath', sameAs: 'https://www.linkedin.com/in/ca-k-nagaraju' },
    publisher: { '@type': 'Organization', name: 'PracticePedia', url: CANONICAL_ORIGIN },
    creator: { '@type': 'Person', name: 'Naga Kethavath', sameAs: 'https://www.linkedin.com/in/ca-k-nagaraju' },
    mainEntityOfPage: post.url,
  });
  return renderDocument({
    title: `${post.title} · PracticePedia`,
    description: post.description,
    canonical: post.url,
    ogType: 'article',
    extraHead: ld,
    body: `<article><p class="meta"><time datetime="${post.date}">${prettyDate(post.date)}</time></p><h1>${escapeHtml(post.title)}</h1><p class="by">PracticePedia team</p>${post.html}</article>`,
  });
}

export function renderNotFound() {
  return renderDocument({
    title: 'Not found · PracticePedia',
    description: 'That page is not on PracticePedia.',
    canonical: '',
    robots: 'noindex',
    body: `<h1>Not found</h1><p>That page is not here. The <a href="/blog">blog</a> lists the notes that are.</p>`,
  });
}
