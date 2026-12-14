// POST /api/unsubscribe?token=…  or  { token }
// Used by the /unsubscribe page's button and by email apps' one-click
// unsubscribe (List-Unsubscribe-Post), which posts to the link in the header.
// A plain GET only shows the page, so link scanners can't unsubscribe anyone.
import { stores } from './lib/env.mjs';
import { json, fail, redirect } from './lib/http.mjs';
import { unsubscribe } from './lib/subscribers.mjs';

export default async (req, context) => {
  const url = new URL(req.url);
  if (req.method === 'GET') return redirect(`/unsubscribe?token=${encodeURIComponent(url.searchParams.get('token') || '')}`);
  if (req.method !== 'POST') return fail(405, 'Method not allowed');
  let t = url.searchParams.get('token') || '';
  if (!t && (req.headers.get('content-type') || '').includes('application/json')) {
    t = String((await req.json().catch(() => ({})))?.token || '');
  }
  try {
    const res = await unsubscribe(stores(context), t);
    if (!res.ok) return fail(404, 'This unsubscribe link isn’t valid. It may have been copied incompletely.');
    return json({ ok: true, message: 'You’re unsubscribed. You won’t receive any more emails.' });
  } catch (err) {
    console.error('unsubscribe', err);
    return fail(500, 'Something went wrong. Please try again later.');
  }
};

export const config = { path: '/api/unsubscribe' };
