// Runs after every successful deploy (Netlify calls it by its name).
// Only production deploys are considered: deploy previews and branch deploys
// never send email. It reads the list of what is live from the deploy itself,
// records anything new, and starts the sender. See lib/notify.mjs.

import { stores, siteUrl } from './lib/env.mjs';
import { recordPublications } from './lib/notify.mjs';
import { triggerDelivery } from './lib/trigger.mjs';

export default async (req, context) => {
  let body = {};
  try { body = await req.json(); } catch { /* empty */ }
  const deploy = body.payload || body.deploy || body;
  const ctx = deploy?.context || '';
  if (ctx !== 'production') {
    console.log(`notifications: skipped (${ctx || 'unknown'} deploy)`);
    return new Response('skipped');
  }
  const prodContext = { ...context, deploy: { ...(context?.deploy || {}), context: 'production' } };
  const s = stores(prodContext);
  const base = (deploy.ssl_url || deploy.url || siteUrl(req, prodContext) || '').replace(/\/+$/, '');
  const deployUrl = (deploy.deploy_ssl_url || base).replace(/\/+$/, '');
  try {
    const res = await fetch(`${deployUrl}/notify-manifest.json`, { headers: { 'Cache-Control': 'no-cache' } });
    if (!res.ok) throw new Error(`manifest HTTP ${res.status}`);
    const manifest = await res.json();
    const { first, opened } = await recordPublications(s.notifications, manifest.items, { source: `deploy ${deploy.id || ''}`.trim() });
    console.log(first ? `notifications: switched on, ${manifest.items.length} existing items recorded without sending` : `notifications: ${opened.length} new item(s)`);
    if (opened.length) await triggerDelivery(req, prodContext, s);
    return new Response('ok');
  } catch (err) {
    console.error('notifications: could not check this deploy', err);
    return new Response('error', { status: 500 });
  }
};
