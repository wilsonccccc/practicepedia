// Blog posts are markdown files in content/blog. One file is one post.
// The HTTP server renders them; nothing here is fetched from the network.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CANONICAL_ORIGIN, TAGLINE } from './domains/country.js';

const POSTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '../content/blog');

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function inline(raw) {
  let s = escapeHtml(raw);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[a-z0-9\-._~/?#=&%]*)\)/g, '<a href="$2">$1</a>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return s;
}

/** A small markdown subset: headings, lists, quotes, fences, paragraphs, links, code, bold. */
export function renderMarkdown(src) {
  const lines = String(src).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { i += 1; continue; }
    if (line.startsWith('```')) {
      const buf = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) { buf.push(lines[i]); i += 1; }
      if (i < lines.length) i += 1;
      out.push(`<pre><code>${escapeHtml(buf.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = line.match(/^(#{1,3}) (.+)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }
    if (line.startsWith('> ')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('> ')) { buf.push(lines[i].slice(2)); i += 1; }
      out.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`);
      continue;
    }
    if (line.startsWith('- ')) {
      const items = [];
      while (i < lines.length && lines[i].startsWith('- ')) { items.push(lines[i].slice(2)); i += 1; }
      out.push(`<ul>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`);
      continue;
    }
    if (/^\d+\. /.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) { items.push(lines[i].replace(/^\d+\. /, '')); i += 1; }
      out.push(`<ol>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ol>`);
      continue;
    }
    const buf = [];
    while (
      i < lines.length && lines[i].trim() !== '' && !lines[i].startsWith('```') && !/^#{1,3} /.test(lines[i])
      && !lines[i].startsWith('> ') && !lines[i].startsWith('- ') && !/^\d+\. /.test(lines[i])
    ) {
      buf.push(lines[i]);
      i += 1;
    }
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}

function parseFrontmatter(raw, file) {
  if (!raw.startsWith('---\n')) throw new Error(`${file}: missing frontmatter`);
  const end = raw.indexOf('\n---\n', 4);
  if (end < 0) throw new Error(`${file}: unclosed frontmatter`);
  const meta = {};
  for (const line of raw.slice(4, end).split('\n')) {
    if (!line.trim()) continue;
    const m = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!m) throw new Error(`${file}: bad frontmatter line`);
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    meta[m[1]] = v;
  }
  return { meta, body: raw.slice(end + 5).replace(/^\n/, '') };
}

let cached = null;

/** Posts in reading order. Cached for the life of the process. */
export function loadPosts(dir = POSTS_DIR) {
  if (cached && dir === POSTS_DIR) return cached;
  const posts = readdirSync(dir).filter((name) => name.endsWith('.md')).sort().map((name) => {
    const raw = readFileSync(join(dir, name), 'utf8');
    const { meta, body } = parseFrontmatter(raw, name);
    const slug = meta.slug || name.replace(/\.md$/, '');
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`${name}: slug must be lowercase words and hyphens`);
    for (const key of ['title', 'description', 'date']) {
      if (!meta[key]) throw new Error(`${name}: missing ${key}`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`${name}: date must be YYYY-MM-DD`);
    return {
      slug,
      title: meta.title,
      description: meta.description,
      date: meta.date,
      order: Number(meta.order || 0),
      body,
      html: renderMarkdown(body),
      url: `${CANONICAL_ORIGIN}/blog/${slug}`,
    };
  });
  posts.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
  if (dir === POSTS_DIR) cached = posts;
  return posts;
}

export function sitemapXml(posts = loadPosts(), extra = []) {
  const urls = [
    { loc: `${CANONICAL_ORIGIN}/`, lastmod: posts[0]?.date },
    ...posts.map((p) => ({ loc: p.url, lastmod: p.date })),
    ...extra,
  ];
  const body = urls.map((u) => `  <url><loc>${escapeHtml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function robotsTxt(basePath = '') {
  const paths = ['/mcp', '/audit/mcp', '/tax/mcp', '/accounting/mcp'];
  if (basePath) for (const p of [...paths]) paths.push(`${basePath}${p}`);
  const allow = ['User-agent: *', 'Allow: /', ...paths.map((p) => `Disallow: ${p}`), ''];
  for (const bot of ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended']) {
    allow.push(`User-agent: ${bot}`, 'Allow: /', '');
  }
  allow.push(`Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`, '');
  return allow.join('\n');
}

function rfc822(isoDate) {
  return new Date(`${isoDate}T12:00:00Z`).toUTCString();
}

export function rssXml(posts = loadPosts()) {
  const items = posts.map((p) => `    <item>
      <title>${escapeHtml(p.title)}</title>
      <link>${escapeHtml(p.url)}</link>
      <guid>${escapeHtml(p.url)}</guid>
      <pubDate>${rfc822(p.date)}</pubDate>
      <description>${escapeHtml(p.description)}</description>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>PracticePedia</title>
    <link>${CANONICAL_ORIGIN}/blog</link>
    <description>${escapeHtml(TAGLINE)}</description>
    <language>en-us</language>
${items}
  </channel>
</rss>
`;
}
