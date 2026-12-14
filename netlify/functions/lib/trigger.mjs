// Starts the background sender (notify-background), which may run for up to
// 15 minutes. It is protected by a random key created on first use and kept
// in the notifications store, so only these functions can start it.

import { token } from './util.mjs';
import { readJSON } from './util.mjs';
import { siteUrl } from './env.mjs';

export async function notifyKey(store) {
  const { data } = await readJSON(store, 'meta/trigger-key', null);
  if (data?.key) return data.key;
  await store.setJSON('meta/trigger-key', { key: token(32) }, { onlyIfNew: true });
  return (await readJSON(store, 'meta/trigger-key', null)).data.key;
}

export async function triggerDelivery(req, context, s) {
  const key = await notifyKey(s.notifications);
  const base = siteUrl(req, context) || new URL(req.url).origin;
  try {
    await fetch(`${base}/.netlify/functions/notify-background`, { method: 'POST', headers: { 'x-notify-key': key } });
  } catch (err) {
    console.error('Could not start notify-background; the daily run will send instead.', err.message);
  }
}
