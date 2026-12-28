// Double opt-in for the digest list. Nothing is added to Resend until the
// person opens the confirmation link. Missing env vars are a calm refusal,
// not a crash.

import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { CANONICAL_ORIGIN } from './domains/country.js';

const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export function validEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (email.length < 6 || email.length > 254) return null;
  if (/[\s<>]/.test(email)) return null;
  return EMAIL.test(email) ? email : null;
}

export function subscribeConfig(env = process.env) {
  const apiKey = String(env.RESEND_API_KEY || '').trim();
  const audienceId = String(env.RESEND_AUDIENCE_ID || '').trim();
  const from = String(env.RESEND_FROM || 'PracticePedia <hello@practicepedia.ai>').trim();
  const secret = String(env.SUBSCRIBE_SECRET || apiKey).trim();
  return {
    configured: Boolean(apiKey && audienceId && secret),
    apiKey,
    audienceId,
    from,
    secret,
    origin: String(env.PUBLIC_ORIGIN || CANONICAL_ORIGIN).replace(/\/$/, ''),
  };
}

export function createSubscribeLimiter({ limit = 5, windowMs = 60 * 60 * 1000, now = () => Date.now() } = {}) {
  const hits = new Map();
  return {
    hit(key) {
      const t = now();
      const prev = (hits.get(key) || []).filter((at) => t - at < windowMs);
      if (prev.length >= limit) {
        hits.set(key, prev);
        const retryAfterSec = Math.max(1, Math.ceil((windowMs - (t - prev[0])) / 1000));
        return { ok: false, retryAfterSec };
      }
      prev.push(t);
      hits.set(key, prev);
      return { ok: true };
    },
  };
}

function b64url(value) {
  return Buffer.from(value).toString('base64url');
}

export function signToken(payload, secret) {
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function readToken(token, secret, { now = Date.now() } = {}) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig || String(token).split('.').length !== 2) return { ok: false, reason: 'bad-token' };
  const expected = createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: 'bad-token' };
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'bad-token' };
  }
  if (!payload || typeof payload.e !== 'string' || (payload.p !== 'confirm' && payload.p !== 'unsubscribe')) {
    return { ok: false, reason: 'bad-token' };
  }
  if (typeof payload.exp !== 'number' || payload.exp < now) return { ok: false, reason: 'expired' };
  return { ok: true, payload };
}

async function resend(cfg, path, { method = 'POST', body, idempotencyKey, fetchImpl }) {
  const headers = {
    Authorization: `Bearer ${cfg.apiKey}`,
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey.slice(0, 256);
  const res = await fetchImpl(`https://api.resend.com${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 409) return { data: json, duplicate: true };
  if (!res.ok) return { error: { status: res.status, message: json?.message || json?.error || 'resend' } };
  return { data: json };
}

function mail({ cfg, email, confirm, unsubscribe, fetchImpl }) {
  const text = [
    'Confirm your PracticePedia digest subscription.',
    '',
    confirm,
    '',
    'If you did not ask for this, ignore the email. To unsubscribe:',
    unsubscribe,
    '',
    'PracticePedia emails the digest only. The privacy note is at ' + cfg.origin + '/privacy',
  ].join('\n');
  const html = `<p>Confirm your PracticePedia digest subscription.</p>
<p><a href="${confirm}">Confirm this address</a></p>
<p>If you did not ask for this, ignore the email. <a href="${unsubscribe}">Unsubscribe</a>.</p>
<p>PracticePedia emails the digest only. <a href="${cfg.origin}/privacy">Privacy</a>.</p>`;
  const key = `digest-confirm/${createHash('sha256').update(confirm).digest('hex')}`;
  return resend(cfg, '/emails', {
    body: {
      from: cfg.from,
      to: [email],
      subject: 'Confirm your PracticePedia digest',
      text,
      html,
      headers: { 'List-Unsubscribe': `<${unsubscribe}>` },
    },
    idempotencyKey: key,
    fetchImpl,
  });
}

export async function requestSubscribe({ email, consent, honeypot, cfg, fetchImpl, now = Date.now() }) {
  if (honeypot) return { status: 200, body: { ok: true, message: 'Check your email to confirm.' } };
  const address = validEmail(email);
  if (!address) return { status: 400, body: { ok: false, error: 'invalid-email', message: 'That email address does not look usable.' } };
  if (consent !== 'yes' && consent !== true) {
    return { status: 400, body: { ok: false, error: 'consent', message: 'Check the box to get the digest.' } };
  }
  if (!cfg.configured) {
    return { status: 503, body: { ok: false, configured: false, message: 'The digest list is not open yet.' } };
  }
  const confirmToken = signToken({ e: address, p: 'confirm', exp: now + 48 * 60 * 60 * 1000 }, cfg.secret);
  const unsubToken = signToken({ e: address, p: 'unsubscribe', exp: now + 180 * 24 * 60 * 60 * 1000 }, cfg.secret);
  const confirm = `${cfg.origin}/api/subscribe/confirm?token=${encodeURIComponent(confirmToken)}`;
  const unsubscribe = `${cfg.origin}/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
  const sent = await mail({ cfg, email: address, confirm, unsubscribe, fetchImpl });
  if (sent.error) return { status: 502, body: { ok: false, error: 'send-failed', message: 'We could not send the confirmation email. Try again later.' } };
  return { status: 200, body: { ok: true, message: 'Check your email to confirm.' } };
}

export async function confirmSubscribe({ token, cfg, fetchImpl, now = Date.now() }) {
  if (!cfg.configured) return { status: 503, body: { ok: false, configured: false, message: 'The digest list is not open yet.' } };
  const read = readToken(token, cfg.secret, { now });
  if (!read.ok) return { status: 400, body: { ok: false, error: read.reason, message: read.reason === 'expired' ? 'That confirmation link has expired. Subscribe again.' : 'That confirmation link is not valid.' } };
  if (read.payload.p !== 'confirm') return { status: 400, body: { ok: false, error: 'bad-token', message: 'That link is not a confirmation.' } };
  const created = await resend(cfg, '/contacts', {
    body: { email: read.payload.e, unsubscribed: false, segments: [{ id: cfg.audienceId }] },
    idempotencyKey: `digest-contact/${createHash('sha256').update(read.payload.e).digest('hex')}`,
    fetchImpl,
  });
  if (created.error) return { status: 502, body: { ok: false, error: 'save-failed', message: 'We could not save the subscription. Try the link again later.' } };
  return { status: 200, body: { ok: true, message: 'You are on the list. The next issue will come to this address.' } };
}

export async function unsubscribeContact({ token, cfg, fetchImpl, now = Date.now() }) {
  if (!cfg.configured) return { status: 503, body: { ok: false, configured: false, message: 'The digest list is not open yet.' } };
  const read = readToken(token, cfg.secret, { now });
  if (!read.ok) return { status: 400, body: { ok: false, error: read.reason, message: read.reason === 'expired' ? 'That unsubscribe link has expired. Reply to any digest email and we will remove you.' : 'That unsubscribe link is not valid.' } };
  if (read.payload.p !== 'unsubscribe' && read.payload.p !== 'confirm') {
    return { status: 400, body: { ok: false, error: 'bad-token', message: 'That link is not an unsubscribe link.' } };
  }
  const updated = await resend(cfg, `/contacts/${encodeURIComponent(read.payload.e)}`, {
    method: 'PATCH',
    body: { unsubscribed: true },
    fetchImpl,
  });
  if (updated.error) return { status: 502, body: { ok: false, error: 'save-failed', message: 'We could not update the subscription. Try again later.' } };
  return { status: 200, body: { ok: true, message: 'You are unsubscribed. We will not email this address the digest.' } };
}
