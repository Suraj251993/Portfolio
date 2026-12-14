// Where the functions are running, and the storage for that place.
//
// Production uses its own stores. Deploy previews, branch deploys and local
// development (`netlify dev`) each get separate stores with a prefix, so
// testing a preview never touches the live books or the real subscriber list,
// and never emails real subscribers.

import { getStore } from '@netlify/blobs';

export const STORE_NAMES = ['books', 'book-covers', 'subscribers', 'notifications'];

export function deployContext(context) {
  return context?.deploy?.context || globalThis.Netlify?.context?.deploy?.context || process.env.CONTEXT || 'dev';
}

export const isProduction = (context) => deployContext(context) === 'production';

export function storeName(name, context) {
  const ctx = deployContext(context);
  return ctx === 'production' ? name : `${ctx === 'dev' ? 'dev' : 'preview'}-${name}`;
}

// Tests pass their own in-memory stores through setStores().
let override = null;
export const setStores = (stores) => { override = stores; };

export function stores(context) {
  if (override) return override;
  const open = (name) => getStore({ name: storeName(name, context), consistency: 'strong' });
  return {
    books: open('books'),
    covers: open('book-covers'),
    subscribers: open('subscribers'),
    notifications: open('notifications'),
  };
}

export const env = (name, fallback = '') => {
  const v = globalThis.Netlify?.env?.get?.(name) ?? process.env[name];
  return v === undefined || v === null || v === '' ? fallback : String(v);
};

// The site's public address, for links in emails.
export function siteUrl(req, context) {
  const configured = env('SITE_URL');
  if (configured) return configured.replace(/\/+$/, '');
  if (isProduction(context) && context?.site?.url) return String(context.site.url).replace(/\/+$/, '');
  try { return new URL(req.url).origin; } catch { return ''; }
}
