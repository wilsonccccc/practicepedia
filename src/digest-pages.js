// HTML for the digest, the subscribe page, and the privacy note.

import { CANONICAL_ORIGIN } from './domains/country.js';
import { escapeHtml } from './blog.js';
import { DIGEST_TAGS, filterItems } from './digest.js';
import { prettyDate } from './site.js';
import { designPage, signupFields } from './design-pages.js';

const TAG_LABEL = { audit: 'Audit', tax: 'Tax', accounting: 'Accounting', ai: 'AI' };

function tagsHtml(tags, { links = false } = {}) {
  return `<p class="tags">${tags.map((tag) => {
    const label = TAG_LABEL[tag] || tag;
    return links
      ? `<a class="tag" href="/digest?tag=${tag}">${label}</a>`
      : `<span class="tag">${label}</span>`;
  }).join('')}</p>`;
}

function itemHtml({ issue, item }) {
  return `<article class="entry">
  <p class="esrc"><a href="${escapeHtml(item.url)}">${escapeHtml(item.source)}</a> · ${escapeHtml(item.author)} · <time datetime="${item.published}">${prettyDate(item.published)}</time></p>
  <h2><a href="${escapeHtml(item.url)}">${escapeHtml(item.title)}</a></h2>
  ${tagsHtml(item.tags, { links: true })}
  <p>${escapeHtml(item.summary)}</p>
</article>`;
}

function filters(active) {
  const all = `<a class="tag${active ? '' : ' on'}" href="/digest">All</a>`;
  const rest = DIGEST_TAGS.map((tag) => `<a class="tag${active === tag ? ' on' : ''}" href="/digest?tag=${tag}">${TAG_LABEL[tag]}</a>`).join('');
  return `<nav class="filters" aria-label="Filter the digest">${all}${rest}</nav>`;
}

export function renderDigest({ issues, tag }) {
  const { rows } = filterItems(issues, tag);
  const description = 'A short, credited list of outside writing for US audit, tax, and accounting.';
  const canonical = tag ? `${CANONICAL_ORIGIN}/digest?tag=${tag}` : `${CANONICAL_ORIGIN}/digest`;
  const body = rows.length
    ? rows.map(itemHtml).join('\n')
    : `<p>Nothing in the issues so far is tagged ${escapeHtml(TAG_LABEL[tag] || 'that')}.</p>`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'PracticePedia Digest',
    url: `${CANONICAL_ORIGIN}/digest`,
    description,
  };
  const main = `<header class="hero lhero band"><div class="wrap">
 <p class="crumbs"><a href="/">PracticePedia</a> / <a href="/digest">Digest</a></p>
 <h1>What we read, so you can skip the rest.</h1>
 <p class="lede">Outside writing for US audit, tax, and accounting. We credit the author, link the original, and write the summary ourselves.</p>
 <div class="tools-row">${filters(tag)}</div>
</div></header>
<main class="band"><div class="wrap">
${body}
<p class="note"><a href="/digest/rss.xml">RSS</a>. Issue files live in <code>content/digest/</code>.</p>
<section class="ask-cta lib-signup"><div><h2>The digest, by email</h2><p class="lede">One issue when we publish one. We email a confirmation link first.</p>
<form method="post" action="/api/subscribe">${signupFields('dig')}</form></div></section>
</div></main>`;
  return designPage({
    title: tag ? `${TAG_LABEL[tag]} · PracticePedia Digest` : 'Digest · PracticePedia',
    description,
    canonical,
    here: 'library',
    extraHead: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    main,
  });
}

export function renderIssue(issue) {
  const description = issue.intro;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'PublicationIssue',
    issueNumber: issue.number,
    name: issue.title,
    datePublished: issue.published,
    url: issue.url,
    description: issue.intro,
    isPartOf: { '@type': 'CollectionPage', name: 'PracticePedia library', url: `${CANONICAL_ORIGIN}/library` },
    publisher: { '@type': 'Organization', name: 'PracticePedia', url: CANONICAL_ORIGIN },
    creator: { '@type': 'Person', name: 'Naga Kethavath', sameAs: 'https://www.linkedin.com/in/ca-k-nagaraju' },
  };
  const main = `<main class="band"><div class="wrap">
<p class="crumbs"><a href="/">PracticePedia</a> / <a href="/library">Library</a> / Issue ${issue.number}</p>
<p class="esrc"><time datetime="${issue.published}">${prettyDate(issue.published)}</time> · PracticePedia team</p>
<h1>${escapeHtml(issue.title)}</h1>
<p class="lede">${escapeHtml(issue.intro)}</p>
<div class="entries">
${issue.items.map((item) => itemHtml({ item })).join('\n')}
</div>
</div></main>`;
  return designPage({
    title: `Issue ${issue.number}: ${issue.title} · PracticePedia`,
    description,
    canonical: issue.url,
    ogType: 'article',
    here: 'library',
    extraHead: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    main,
  });
}

const STATUS = {
  sent: 'Check your email and open the confirmation link. We do not add you until you do.',
  invalid: 'That email address does not look usable, or the box was not checked.',
  unavailable: 'The digest list is not open yet. The page and the issues are still here.',
  limited: 'Too many tries from this network. Wait an hour and try again.',
  confirmed: 'You are on the list. The next issue comes to the address you confirmed.',
  unsubscribed: 'You are unsubscribed. We will not email that address the digest.',
  'bad-token': 'That link is not valid.',
  expired: 'That link has expired. Subscribe again and we will send a new one.',
  failed: 'We could not finish that. Try again later.',
};

export function renderSubscribe({ status } = {}) {
  const note = STATUS[status] ? `<p><strong>${escapeHtml(STATUS[status])}</strong></p>` : '';
  const main = `<main class="band"><div class="wrap page-card">
<h1>Get the next issue.</h1>
<p class="lede">A short email when we publish. No account, no product pitches, and we do not add you until you open the confirmation link.</p>
${note}
<form class="lib-signup" method="post" action="/api/subscribe">${signupFields('sub')}</form>
</div></main>`;
  return designPage({
    title: 'Subscribe · PracticePedia',
    description: 'Get the PracticePedia digest by email. We send a confirmation link first.',
    canonical: `${CANONICAL_ORIGIN}/subscribe`,
    main,
  });
}

export function renderPrivacy() {
  const main = `<main class="band"><div class="wrap prose page-card"><h1>Privacy</h1>
<p>PracticePedia runs two different things. The research server answers questions and does not ask for an account. The digest is an optional email list.</p>
<h2>The research server</h2>
<p>Requests are not stored as an account. Logs are the method, the path, the status, and the time. They do not include the body of a question or an email address.</p>
<h2>The digest</h2>
<p>If you subscribe, we ask for an email address and a checkbox. We email a confirmation link. We add the address to our list, kept at Resend, only after you open that link. The list is used to send the digest. We do not sell it and we do not use it to advertise anyone else's product.</p>
<p>The confirmation link and the unsubscribe link carry a signed token, not a password. The token expires. Request logs still omit the email address. You can unsubscribe from any confirmation email, or from the link in a later issue. Unsubscribing marks the address so we stop mailing it.</p>
<p>If the list is not configured on this server, the form says so and we store nothing.</p>
<p><a href="/subscribe">Subscribe</a> · <a href="/library">Library</a></p>
</div></main>`;
  return designPage({
    title: 'Privacy · PracticePedia',
    description: 'What PracticePedia stores for the digest list, and what the research server does not.',
    canonical: `${CANONICAL_ORIGIN}/privacy`,
    main,
  });
}

export function renderUnsubscribe({ status, token }) {
  const note = STATUS[status] ? `<p><strong>${escapeHtml(STATUS[status])}</strong></p>` : '';
  const form = token && status !== 'unsubscribed'
    ? `<form method="post" action="/api/unsubscribe"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Unsubscribe</button></form>`
    : '';
  const main = `<main class="band"><div class="wrap page-card"><h1>Unsubscribe</h1>
${note}
<p>This removes the address on this link from the digest. It does not affect the research server, which has no account.</p>
${form}
</div></main>`;
  return designPage({
    title: 'Unsubscribe · PracticePedia',
    description: 'Stop the PracticePedia digest.',
    robots: 'noindex',
    main,
  });
}
