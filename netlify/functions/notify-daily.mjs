// Once a day: carries on with notifications that waited for the next day's
// email allowance, and retries failed sends. Does nothing when nothing is due.

import { stores, isProduction } from './lib/env.mjs';
import { readJSON } from './lib/util.mjs';
import { triggerDelivery } from './lib/trigger.mjs';

export default async (req, context) => {
  if (!isProduction(context)) return new Response('skipped');
  const s = stores(context);
  const { blobs } = await s.notifications.list({ prefix: 'job/' });
  for (const b of blobs) {
    const { data } = await readJSON(s.notifications, b.key, null);
    if (data?.status === 'open') { await triggerDelivery(req, context, s); break; }
  }
  return new Response('ok');
};

export const config = { schedule: '30 1 * * *' }; // 09:30 in Kuala Lumpur
