// Per-page context: knows where the page lives so every link and asset path
// can be written relative to it. Relative URLs keep the site portable: it works
// at a domain root, in a sub-folder, from a local preview server and inside a
// claude.ai artifact.
//
// mode "prod":      clean links ("about", "papers/x"), served as about.html etc.
//                   by Netlify, Vercel, Cloudflare Pages and GitHub Pages.
// mode "artifact":  explicit ".html" links, Google Fonts, no form backend.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Stylesheets and scripts are cached by browsers (netlify.toml: /assets/*), so
// a returning visitor could keep an old site.css for up to an hour after a
// deploy while getting the new pages. A short hash of each file's content is
// added to its URL (site.css?v=1a2b3c4d), so a changed file is fetched fresh.
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const versions = new Map();
const version = (p) => {
  if (!versions.has(p)) {
    let v = '';
    try { v = createHash('sha256').update(readFileSync(join(SRC, p))).digest('hex').slice(0, 8); } catch { /* not a source asset */ }
    versions.set(p, v);
  }
  return versions.get(p);
};

export function makeCtx({ mode, outPath, site, siteUrl, data, rootRelative = false }) {
  const depth = outPath.split('/').length - 1;
  const rel = rootRelative ? '/' : depth ? '../'.repeat(depth) : '';

  const href = (target = '') => {
    const [path, hash] = String(target).split('#');
    let url;
    if (path === '' || path === 'index') {
      url = mode === 'artifact' ? `${rel}index.html` : rel || './';
    } else {
      url = `${rel}${path}${mode === 'artifact' ? '.html' : ''}`;
    }
    return hash ? `${url}#${hash}` : url;
  };

  const asset = (p) => {
    const v = mode === 'prod' && /^assets\/(css|js)\/[^?#]+\.(css|js)$/.test(p) ? version(p) : '';
    return `${rel}${p}${v ? `?v=${v}` : ''}`;
  };

  const base = siteUrl ? siteUrl.replace(/\/+$/, '') : '';
  const absolute = (target = '') => (base ? `${base}/${target}` : '');

  return { mode, outPath, rel, href, asset, absolute, site, siteUrl: base, data };
}
