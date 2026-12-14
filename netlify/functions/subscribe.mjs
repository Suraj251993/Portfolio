// POST /api/subscribe  { email, website (must stay empty), elapsed (ms the form was open) }
import { stores, siteUrl } from './lib/env.mjs';
import { json, fail, sameOrigin, clientIp } from './lib/http.mjs';
import { subscribe, allowAttempt, normaliseEmail } from './lib/subscribers.mjs';

const OK = { ok: true, message: 'Almost done. Check your inbox and click the link to confirm your subscription.' };

export default async (req, context) => {
  if (req.method !== 'POST') return fail(405, 'Method not allowed');
  if (!sameOrigin(req)) return fail(403, 'Requests must come from the site itself.');
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 4096) return fail(413, 'Request too large.');
  let body;
  try { body = await req.json(); } catch { return fail(400, 'Please enter a valid email address.'); }

  // Spam protection: bots fill the hidden "website" field or submit instantly.
  // They get the normal answer, so they learn nothing, and nothing is stored.
  if (String(body?.website || '').trim() || Number(body?.elapsed || 0) < 2000) return json(OK);

  if (!normaliseEmail(body?.email)) return fail(400, 'Please enter a valid email address.');
  const s = stores(context);
  try {
    if (!(await allowAttempt(s.subscribers, clientIp(req, context)))) return fail(429, 'Too many attempts. Please try again in an hour.');
    const res = await subscribe(s, { email: body.email, ip: clientIp(req, context), confirmBase: siteUrl(req, context) });
    if (!res.ok) return fail(res.code === 'invalid' ? 400 : 503, res.error);
    if (res.code === 'already') return json({ ok: true, message: 'Thanks. If this address isn’t subscribed yet, a confirmation link is on its way.' });
    return json(OK);
  } catch (err) {
    console.error('subscribe', err);
    return fail(500, 'Something went wrong. Please try again later.');
  }
};

export const config = { path: '/api/subscribe' };
