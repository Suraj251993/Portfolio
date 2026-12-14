// Subscribers, with double opt-in. A subscriber is stored as "pending" and is
// sent a confirmation link; only "confirmed" subscribers get notifications.
// Each record is keyed by a hash of the address, so one address can only be
// stored once. Each subscriber has a random token used in their confirm and
// unsubscribe links.

import { readJSON, updateJSON, sha256, token, now } from './util.mjs';
import { sendEmail, confirmationEmail } from './email.mjs';
import { takeQuota, returnQuota } from './quota.mjs';

const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export function normaliseEmail(value) {
  const v = String(value ?? '').trim();
  if (!v || v.length > 254 || !EMAIL.test(v)) return null;
  const at = v.lastIndexOf('@');
  return `${v.slice(0, at)}@${v.slice(at + 1).toLowerCase()}`;
}

export const subKey = (email) => `sub/${sha256(email.toLowerCase())}`;
const tokenKey = (t) => `token/${sha256(t)}`;

const RESEND_CONFIRM_AFTER = 10 * 60 * 1000; // a repeat request re-sends the link at most every 10 minutes
const PER_IP_PER_HOUR = 5;

// Basic abuse limit: a few sign-ups per address per hour.
export async function allowAttempt(store, ip) {
  if (!ip) return true;
  const hour = new Date().toISOString().slice(0, 13);
  let allowed = true;
  await updateJSON(store, `rate/${hour}/${sha256(`ip:${ip}`).slice(0, 24)}`, { n: 0 }, (r) => {
    allowed = r.n < PER_IP_PER_HOUR;
    return { n: r.n + 1 };
  });
  return allowed;
}

// Returns a status the visitor can be told about. To avoid revealing who is
// subscribed, every valid address gets the same answer ("check your inbox").
export async function subscribe(stores, { email, ip, confirmBase }) {
  const address = normaliseEmail(email);
  if (!address) return { ok: false, code: 'invalid', error: 'Please enter a valid email address.' };
  const key = subKey(address);
  let sendTo = null;
  let record;
  await updateJSON(stores.subscribers, key, null, (cur) => {
    const t = now();
    sendTo = null;
    if (cur?.status === 'confirmed') { record = cur; return cur; }
    if (cur?.status === 'pending' && cur.confirmSentAt && Date.now() - Date.parse(cur.confirmSentAt) < RESEND_CONFIRM_AFTER) { record = cur; return cur; }
    record = {
      email: address,
      status: 'pending',
      token: cur?.token || token(24),
      createdAt: cur?.createdAt || t,
      requestedAt: t,
      confirmSentAt: t,
      ipHash: ip ? sha256(`ip:${ip}`).slice(0, 24) : '',
      unsubscribedAt: cur?.unsubscribedAt || null,
    };
    sendTo = record;
    return record;
  });
  if (!sendTo) return { ok: true, code: record.status === 'confirmed' ? 'already' : 'pending' };
  await stores.subscribers.setJSON(tokenKey(sendTo.token), { key });
  if (!(await takeQuota(stores.notifications, { purpose: 'confirmation' }))) {
    return { ok: false, code: 'busy', error: 'Too many sign-ups today. Please try again tomorrow.' };
  }
  const confirmUrl = `${confirmBase}/api/subscribe/confirm?token=${encodeURIComponent(sendTo.token)}`;
  const msg = confirmationEmail({ confirmUrl, site: confirmBase.replace(/^https?:\/\//, '') });
  const sent = await sendEmail({ to: sendTo.email, ...msg, idempotencyKey: `confirm-${sha256(sendTo.token + sendTo.confirmSentAt).slice(0, 32)}` });
  if (!sent.ok) {
    await returnQuota(stores.notifications);
    return { ok: false, code: 'send-failed', error: 'The confirmation email could not be sent. Please try again later.' };
  }
  return { ok: true, code: 'sent' };
}

async function byToken(stores, t) {
  if (!t || typeof t !== 'string' || t.length < 20 || t.length > 100) return null;
  const { data } = await readJSON(stores.subscribers, tokenKey(t), null);
  if (!data?.key) return null;
  const { data: sub } = await readJSON(stores.subscribers, data.key, null);
  return sub && sub.token === t ? { key: data.key, sub } : null;
}

export async function confirm(stores, t) {
  const found = await byToken(stores, t);
  if (!found) return { ok: false };
  if (found.sub.status === 'unsubscribed') return { ok: false, code: 'unsubscribed' };
  await updateJSON(stores.subscribers, found.key, null, (cur) => (cur.status === 'confirmed' ? cur : { ...cur, status: 'confirmed', confirmedAt: now() }));
  return { ok: true };
}

export async function unsubscribe(stores, t) {
  const found = await byToken(stores, t);
  if (!found) return { ok: false };
  await updateJSON(stores.subscribers, found.key, null, (cur) => (cur.status === 'unsubscribed' ? cur : { ...cur, status: 'unsubscribed', unsubscribedAt: now() }));
  return { ok: true };
}

export async function confirmedSubscribers(stores) {
  const { blobs } = await stores.subscribers.list({ prefix: 'sub/' });
  const out = [];
  for (const b of blobs) {
    const { data } = await readJSON(stores.subscribers, b.key, null);
    if (data?.status === 'confirmed') out.push({ key: b.key, id: b.key.slice(4), email: data.email, token: data.token, confirmedAt: data.confirmedAt });
  }
  return out;
}
