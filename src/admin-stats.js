// Private usage page. The numbers come from the in-process UsageStore.

import { escapeHtml } from './blog.js';
import { designPage } from './design-pages.js';

function list(items, empty) {
  if (!items.length) return `<p>${empty}</p>`;
  return `<ul>${items.map((item) => `<li>${escapeHtml(item.name)} <b>${item.count}</b></li>`).join('')}</ul>`;
}

function windowBlock(w) {
  return `<section>
 <h2>Last ${w.days} day${w.days === 1 ? '' : 's'}</h2>
 <p>${escapeHtml(w.from)} to ${escapeHtml(w.to)}</p>
 <ul>
  <li>Calls <b>${w.calls}</b></li>
  <li>Unique addresses <b>${w.unique_ips}</b> (salted hash, not the address)</li>
  <li>Errors <b>${w.errors}</b> (${Math.round(w.error_rate * 1000) / 10}%)</li>
  <li>Latency p50 <b>${w.p50_ms ?? '—'}</b> ms, p95 <b>${w.p95_ms ?? '—'}</b> ms</li>
  <li>Directory and health-check agents <b>${w.audience.bots}</b>, likely clients <b>${w.audience.clients}</b>, other <b>${w.audience.unknown}</b></li>
 </ul>
 <h3>Tools</h3>
 ${list(w.tools, 'No tool calls in this window.')}
 <h3>Clients</h3>
 ${list(w.clients, 'No initialize client name in this window.')}
</section>`;
}

export function renderAdminStats(summary) {
  const main = `<main class="band"><div class="wrap page-card">
 <h1>Usage</h1>
 <p class="lede">${escapeHtml(summary.note)}</p>
 ${windowBlock(summary.windows['1'])}
 ${windowBlock(summary.windows['7'])}
 ${windowBlock(summary.windows['30'])}
</div></main>`;
  return designPage({
    title: 'Usage · PracticePedia',
    description: 'Private usage totals for this PracticePedia process.',
    robots: 'noindex, nofollow',
    main,
  });
}
