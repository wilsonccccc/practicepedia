// Snapshot documents as encyclopedia articles: catalog, search, and view counts.

import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SOURCES, load, storeDir } from './core/snapshots.js';

const SLUG = /^[a-z0-9][a-z0-9.-]{0,120}$/;

export function slugOf(source, key) {
  return `${source}-${key}`.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '');
}

export function validSlug(slug) {
  return SLUG.test(String(slug || ''));
}

function labelOf(source, key, rec) {
  if (rec?.citation) return rec.citation;
  if (source === 'pcaob') return key.replace(/^AS/, 'AS ');
  return key;
}

/** Every saved snapshot, newest version, with a stable slug. */
export function catalog({ dir = storeDir() } = {}) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const source of SOURCES) {
    const root = join(dir, source);
    if (!existsSync(root)) continue;
    for (const key of readdirSync(root)) {
      const rec = load(source, key, { dir });
      if (!rec) continue;
      const slug = slugOf(source, key);
      if (!validSlug(slug)) continue;
      out.push({
        slug,
        source,
        key,
        title: rec.title || labelOf(source, key, rec),
        citation: rec.citation || labelOf(source, key, rec),
        url: rec.url || '',
        text: rec.text,
        version_date: rec.version_date,
        last_checked: rec.last_checked,
        source_name: rec.source_name || source,
      });
    }
  }
  out.sort((a, b) => a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug));
  return out;
}

export function article(slug, opts) {
  return catalog(opts).find((row) => row.slug === slug) || null;
}

export function relatedArticles(row, { dir, limit = 6 } = {}) {
  if (!row) return [];
  return catalog({ dir }).filter((item) => item.source === row.source && item.slug !== row.slug).slice(0, limit);
}

export function excerpt(text, n = 280) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  if (flat.length <= n) return flat;
  return `${flat.slice(0, n).replace(/\s+\S*$/, '')}…`;
}

export function searchArticles(query, { dir, limit = 30 } = {}) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const hits = [];
  for (const row of catalog({ dir })) {
    const hay = `${row.title}\n${row.citation}\n${row.text}`.toLowerCase();
    const at = hay.indexOf(q);
    if (at < 0) continue;
    hits.push({ ...row, snippet: excerpt(row.text, 220) });
    if (hits.length >= limit) break;
  }
  return hits;
}

export function suggestArticles(query, { dir, limit = 6 } = {}) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const hits = [];
  for (const row of catalog({ dir })) {
    const title = row.title.toLowerCase();
    const cite = row.citation.toLowerCase();
    if (!title.includes(q) && !cite.includes(q) && !row.slug.includes(q)) continue;
    hits.push({ slug: row.slug, title: row.title, citation: row.citation });
    if (hits.length >= limit) break;
  }
  return hits;
}

export function rankByViews(rows, views) {
  return [...rows].sort((a, b) => (views.get(b.slug) || 0) - (views.get(a.slug) || 0) || a.title.localeCompare(b.title));
}
