// Dated saved copies of public sources (PCAOB standards, the U.S. Code,
// eCFR sections, IRS pages), made by the nightly job in scripts/snapshot.mjs.
//
// Layout under the store's folder:
//   <source>/<key>/index.json        { versions: [{ date, hash, file }], last_checked }
//   <source>/<key>/<YYYY-MM-DD>.json { source, key, citation, title, url, retrieved_at, hash, text, meta }
//   manifest.json                    { runs: [{ date, sources: {...} }] }
// A new dated file is written only when the text changed, so each version
// says from which date it was the text the job saw.
//
// Never stored: FASB, AICPA or any other licensed text.

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const DEFAULT_DIR = fileURLToPath(new URL('../../data/snapshots/', import.meta.url));
export const SOURCES = ['pcaob', 'usc', 'ecfr', 'irs'];
const NOT_STORED = /fasb|aicpa|asc\.fasb|aicpa-cima/i;

export function storeDir() {
  return process.env.PRACTICEPEDIA_SNAPSHOT_DIR || DEFAULT_DIR;
}

/** A key safe as a folder name: "AS2401", "t26-s179", "t2-200.518". */
export function safeKey(key) {
  return String(key).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120);
}

export const hashText = (text) => createHash('sha256').update(String(text)).digest('hex');

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

function keyDir(source, key, dir = storeDir()) {
  return join(dir, source, safeKey(key));
}

/** The index of saved versions for one document, or null. */
export function versions(source, key, dir) {
  return readJson(join(keyDir(source, key, dir), 'index.json'));
}

/**
 * The saved version in force on a date (the newest one dated on or before
 * it), or the newest one when no date is given. null when none.
 */
export function load(source, key, { asOf, dir } = {}) {
  if (!SOURCES.includes(source)) return null;
  const idx = versions(source, key, dir);
  if (!idx?.versions?.length) return null;
  const list = [...idx.versions].sort((a, b) => a.date.localeCompare(b.date));
  const pick = asOf ? list.filter((v) => v.date <= asOf).pop() : list[list.length - 1];
  if (!pick) return null;
  const rec = readJson(join(keyDir(source, key, dir), pick.file));
  if (!rec || typeof rec.text !== 'string') return null;
  const next = list[list.indexOf(pick) + 1];
  return { ...rec, version_date: pick.date, superseded_on: next?.date || null, last_checked: idx.last_checked || pick.date };
}

/**
 * Save one document. Writes a new dated version only when the text changed;
 * otherwise records that it was checked. Returns 'new' | 'changed' | 'same'.
 */
export function save(source, key, record, { date = new Date().toISOString().slice(0, 10), dir } = {}) {
  if (!SOURCES.includes(source)) throw new Error(`Unknown snapshot source ${source}`);
  if (NOT_STORED.test(record.url || '') || NOT_STORED.test(record.source_name || '')) throw new Error('Licensed sources are never stored.');
  if (typeof record.text !== 'string' || record.text.length < 50) throw new Error(`No text to save for ${source} ${key}`);
  const kd = keyDir(source, key, dir);
  mkdirSync(kd, { recursive: true });
  const idxFile = join(kd, 'index.json');
  const idx = readJson(idxFile) || { source, key, versions: [] };
  const hash = hashText(record.text);
  const last = idx.versions[idx.versions.length - 1];
  idx.last_checked = date;
  if (last && last.hash === hash) {
    writeFileSync(idxFile, JSON.stringify(idx, null, 1));
    return 'same';
  }
  const file = `${date}.json`;
  const rec = { source, key, ...record, retrieved_at: record.retrieved_at || new Date().toISOString(), hash };
  writeFileSync(join(kd, file), JSON.stringify(rec, null, 1));
  idx.versions = idx.versions.filter((v) => v.date !== date).concat({ date, hash, file });
  writeFileSync(idxFile, JSON.stringify(idx, null, 1));
  return last ? 'changed' : 'new';
}

/** Record one job run (counts per source, failures). Keeps the last 60. */
export function recordRun(run, { dir = storeDir() } = {}) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'manifest.json');
  const m = readJson(file) || { runs: [] };
  m.runs = [...m.runs, run].slice(-60);
  writeFileSync(file, JSON.stringify(m, null, 1));
}

/** What the store holds: per source, how many documents and the last run. */
export function summary({ dir = storeDir() } = {}) {
  if (!existsSync(dir)) return { documents: {}, last_run: null };
  const documents = {};
  for (const s of SOURCES) {
    const p = join(dir, s);
    documents[s] = existsSync(p) ? readdirSync(p).length : 0;
  }
  const m = readJson(join(dir, 'manifest.json'));
  const last = m?.runs?.[m.runs.length - 1] || null;
  return { documents, last_run: last ? { date: last.date, sources: last.sources } : null };
}

/** How a passage describes a saved copy. */
export function savedAsOf(rec) {
  const through = rec.meta?.current_through ? `, current through ${rec.meta.current_through}` : '';
  return `Saved copy${through}: text as of ${rec.version_date}, last checked ${rec.last_checked}${rec.superseded_on ? `; replaced by a newer version on ${rec.superseded_on}` : ''}`;
}
