// Per-request context for the remote (HTTP) server. A caller may bring their
// own Jev key in a request header; it lives only in this request's async
// context and is never logged, stored or returned. The context also carries
// the caller's address and the limits on the server's own Jev key.

import { AsyncLocalStorage } from 'node:async_hooks';

const store = new AsyncLocalStorage();

/** Run fn with this request's context ({ jevKey, clientIp, jevBudget }). */
export function withRequestContext(ctx, fn) {
  return store.run(Object.freeze({ ...ctx }), fn);
}

/** The Jev key the current request brought, if any. */
export function requestJevKey() {
  return store.getStore()?.jevKey || null;
}

/**
 * May this request use the server's own Jev key? Outside the remote server
 * (stdio, where the key is the user's own) there is no limit.
 * Returns { ok, reason }.
 */
export function takeServerJevCall() {
  const ctx = store.getStore();
  if (!ctx?.jevBudget) return { ok: true, reason: null };
  return ctx.jevBudget.take(ctx.clientIp || 'unknown');
}
