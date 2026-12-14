// Sends due notifications (up to 15 minutes). Started by deploy-succeeded, by
// Book Management and by the daily notify-daily run, with a private key.

import { stores, siteUrl } from './lib/env.mjs';
import { deliver } from './lib/notify.mjs';
import { notifyKey } from './lib/trigger.mjs';

export default async (req, context) => {
  const s = stores(context);
  const key = await notifyKey(s.notifications);
  if (req.headers.get('x-notify-key') !== key) return new Response('forbidden', { status: 403 });
  const summary = await deliver(s, { unsubscribeBase: siteUrl(req, context), deadline: Date.now() + 13 * 60 * 1000 });
  console.log('notifications:', JSON.stringify(summary));
  return new Response('ok');
};
