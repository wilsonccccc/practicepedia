// Runs the snapshot sources one after another and records the run.

import { ADAPTERS } from './sources.js';
import { recordRun, storeDir } from '../core/snapshots.js';

export async function runSnapshot({ net, only, date = new Date().toISOString().slice(0, 10), log = () => {}, retryMs } = {}) {
  const names = (only || Object.keys(ADAPTERS)).filter((n) => ADAPTERS[n]);
  const run = { date, started_at: new Date().toISOString(), user_agent: net.ua, sources: {} };
  for (const name of names) {
    try {
      const t = await ADAPTERS[name](net, { date, retryMs });
      run.sources[name] = { new: t.new, changed: t.changed, same: t.same, failed: t.failed.slice(0, 100), failed_count: t.failed.length };
    } catch (err) {
      run.sources[name] = { new: 0, changed: 0, same: 0, failed: [err.message], failed_count: 1 };
    }
    const s = run.sources[name];
    log(`${name}: ${s.new} new, ${s.changed} changed, ${s.same} unchanged, ${s.failed_count} failed`);
    for (const f of s.failed) log(`  failed: ${f}`);
    if (s.failed_count > s.failed.length) log(`  ...and ${s.failed_count - s.failed.length} more`);
  }
  run.finished_at = new Date().toISOString();
  recordRun(run);
  log(`Saved to ${storeDir()}`);
  return run;
}
