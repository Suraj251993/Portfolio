// GET /api/subscribe/confirm?token=…  (the link in the confirmation email)
import { stores } from './lib/env.mjs';
import { redirect } from './lib/http.mjs';
import { confirm } from './lib/subscribers.mjs';

export default async (req, context) => {
  const t = new URL(req.url).searchParams.get('token') || '';
  try {
    const res = await confirm(stores(context), t);
    return redirect(res.ok ? '/subscribed' : '/subscription-problem');
  } catch (err) {
    console.error('confirm', err);
    return redirect('/subscription-problem');
  }
};

export const config = { path: '/api/subscribe/confirm' };
