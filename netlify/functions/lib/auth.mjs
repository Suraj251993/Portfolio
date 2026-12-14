// Book Management uses the same sign-in as the content manager at /admin:
// GitHub, through Netlify. The browser sends the GitHub token the content
// manager already holds, and every change is checked here, on the server:
// GitHub must confirm the account can push to the site's repository. That is
// exactly who can already publish blog posts. No new accounts or passwords.

import { env, deployContext } from './env.mjs';
import { sha256 } from './util.mjs';
import site from '../../../content/site.json' with { type: 'json' };

export const adminRepo = () => env('ADMIN_REPO') || site?.cms?.repo || '';

const cache = new Map(); // token hash -> { ok, login, until }
const TTL = 5 * 60 * 1000;

let fetcher = (...a) => fetch(...a);
export const setFetcher = (f) => { fetcher = f; }; // tests

export async function requireAdmin(req, context) {
  const header = req.headers.get('authorization') || '';
  const m = header.match(/^Bearer\s+(\S{10,})$/i);
  if (!m) return { ok: false, status: 401, error: 'Sign in to the content manager first.' };
  const tok = m[1];

  // Local development only: a fixed token set in your own environment, so the
  // page can be tried without GitHub. Ignored on Netlify (previews and live).
  const devToken = env('ADMIN_DEV_TOKEN');
  if (devToken && deployContext(context) === 'dev' && tok === devToken) return { ok: true, login: 'local-dev' };

  const key = sha256(tok);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.ok ? { ok: true, login: hit.login } : { ok: false, status: 403, error: 'This GitHub account cannot edit the site.' };

  const repo = adminRepo();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { ok: false, status: 500, error: 'The site repository is not configured.' };
  let res;
  try {
    res = await fetcher(`https://api.github.com/repos/${repo}`, {
      headers: { Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-book-management' },
    });
  } catch {
    return { ok: false, status: 503, error: 'Could not reach GitHub to check your sign-in. Try again in a minute.' };
  }
  if (res.status === 401) return { ok: false, status: 401, error: 'Your sign-in has expired. Open /admin and sign in again.' };
  if (!res.ok) {
    cache.set(key, { ok: false, until: Date.now() + 60_000 });
    return { ok: false, status: 403, error: 'This GitHub account cannot edit the site.' };
  }
  const repoInfo = await res.json();
  const allowed = Boolean(repoInfo?.permissions?.push || repoInfo?.permissions?.admin || repoInfo?.permissions?.maintain);
  let login = '';
  if (allowed) {
    try {
      const u = await fetcher('https://api.github.com/user', { headers: { Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-book-management' } });
      if (u.ok) login = (await u.json()).login || '';
    } catch { /* the name is only for the record */ }
  }
  cache.set(key, { ok: allowed, login, until: Date.now() + TTL });
  return allowed ? { ok: true, login } : { ok: false, status: 403, error: 'This GitHub account cannot edit the site.' };
}

export const clearAuthCache = () => cache.clear();
