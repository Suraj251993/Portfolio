// Resend's free plan sends up to 100 emails a day. Every send is counted here
// first, so notifications stop at the limit and carry on the next day instead
// of failing. EMAIL_DAILY_LIMIT changes the limit (for example on a paid plan).
// Notifications leave room for confirmation emails (EMAIL_CONFIRM_RESERVE).

import { env } from './env.mjs';
import { updateJSON } from './util.mjs';

const today = () => new Date().toISOString().slice(0, 10);
export const dailyLimit = () => Math.max(1, Number(env('EMAIL_DAILY_LIMIT', '100')) || 100);
const reserve = () => Math.max(0, Number(env('EMAIL_CONFIRM_RESERVE', '10')) || 0);

// Takes one send from today's allowance. Returns false when none is left.
export async function takeQuota(store, { purpose = 'notification' } = {}) {
  const cap = purpose === 'confirmation' ? dailyLimit() : Math.max(1, dailyLimit() - reserve());
  let granted = false;
  await updateJSON(store, `quota/${today()}`, { count: 0 }, (q) => {
    granted = q.count < cap;
    if (granted) q.count += 1;
    return q;
  });
  return granted;
}

// Gives a send back when it didn't happen (for example a network error).
export async function returnQuota(store) {
  await updateJSON(store, `quota/${today()}`, { count: 0 }, (q) => ({ count: Math.max(0, q.count - 1) })).catch(() => {});
}
