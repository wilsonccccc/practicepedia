// Curated digest issues. One JSON file per issue in content/digest.
// A later job can open a pull request that adds a file. This module only reads.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { CANONICAL_ORIGIN } from './domains/country.js';
import { escapeHtml } from './blog.js';

export const DIGEST_TAGS = ['audit', 'tax', 'accounting', 'ai'];

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const itemSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{3,80}$/),
  title: z.string().min(8).max(220),
  url: z.string().url().refine((u) => u.startsWith('https://'), 'link must be https'),
  source: z.string().min(2).max(120),
  author: z.string().min(2).max(160),
  published: date,
  tags: z.array(z.enum(DIGEST_TAGS)).min(1).max(4),
  summary: z.string().min(80).max(900),
}).strict();

export const issueSchema = z.object({
  number: z.number().int().positive(),
  title: z.string().min(4).max(160),
  published: date,
  intro: z.string().min(40).max(800),
  items: z.array(itemSchema).min(1).max(30),
}).strict();

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../content/digest');

function sentenceCount(text) {
  const cleaned = String(text)
    .replace(/\b(?:Rev|Proc|U\.S|Mr|Ms|Mrs|Dr|No|Inc|Jr|Sr|J)\./g, (m) => m.slice(0, -1))
    .replace(/"([^"]*)"/g, (quoted) => quoted.replace(/\./g, ''));
  return (cleaned.match(/[.!?](?:\s|$)/g) || []).length;
}

/** Extra rules that are awkward in JSON Schema: unique ids, summary length in sentences. */
export function issueProblems(issue) {
  const parsed = issueSchema.safeParse(issue);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join('.') || 'issue'}: ${i.message}`);
  const problems = [];
  const ids = new Set();
  for (const item of issue.items) {
    if (ids.has(item.id)) problems.push(`duplicate id ${item.id}`);
    ids.add(item.id);
    const n = sentenceCount(item.summary);
    if (n < 2 || n > 4) problems.push(`${item.id}: summary should be 2 to 4 sentences (found ${n})`);
  }
  return problems;
}

let cached = null;

export function loadIssues(dir = DIR) {
  const issues = readdirSync(dir).filter((name) => name.endsWith('.json')).sort().map((name) => {
    let raw;
    try {
      raw = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    } catch (err) {
      throw new Error(`${name}: ${err.message}`);
    }
    const problems = issueProblems(raw);
    if (problems.length) throw new Error(`${name}: ${problems.join('; ')}`);
    return {
      ...raw,
      url: `${CANONICAL_ORIGIN}/digest/${raw.number}`,
    };
  });
  issues.sort((a, b) => b.number - a.number);
  const numbers = issues.map((i) => i.number);
  if (new Set(numbers).size !== numbers.length) throw new Error('duplicate issue numbers');
  if (dir === DIR) cached = issues;
  return issues;
}

export function issuesCached() {
  if (!cached) cached = loadIssues();
  return cached;
}

export function filterItems(issues, tag) {
  const want = tag && DIGEST_TAGS.includes(tag) ? tag : null;
  const rows = [];
  for (const issue of issues) {
    for (const item of issue.items) {
      if (want && !item.tags.includes(want)) continue;
      rows.push({ issue, item });
    }
  }
  return { tag: want, rows };
}

export function digestRss(issues = issuesCached()) {
  const items = [];
  for (const issue of issues) {
    for (const item of issue.items) {
      items.push(`    <item>
      <title>${escapeHtml(item.title)}</title>
      <link>${escapeHtml(item.url)}</link>
      <guid>${escapeHtml(item.url)}</guid>
      <pubDate>${new Date(`${item.published}T12:00:00Z`).toUTCString()}</pubDate>
      <description>${escapeHtml(`${item.summary} Source: ${item.source}. Author: ${item.author}. Issue ${issue.number}: ${issue.url}`)}</description>
      <category>${escapeHtml(item.tags.join(', '))}</category>
    </item>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>PracticePedia Digest</title>
    <link>${CANONICAL_ORIGIN}/digest</link>
    <description>A short list of outside writing for US audit, tax, and accounting, with our own summary.</description>
    <language>en-us</language>
${items.join('\n')}
  </channel>
</rss>
`;
}
