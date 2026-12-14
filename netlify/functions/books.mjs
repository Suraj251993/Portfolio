// Public: the published books, and their covers.
//   GET /api/books                 -> { books: [...] } (published only, in display order)
//   GET /api/books/cover/:key      -> the cover image of a published book

import { stores } from './lib/env.mjs';
import { json, fail } from './lib/http.mjs';
import { publishedBooks, isPublicCover, ensureSeeded } from './lib/books.mjs';
import { seedCoverLoader } from './lib/seed-loader.mjs';

export default async (req, context) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Method not allowed');
  const s = stores(context);
  const url = new URL(req.url);
  const coverMatch = url.pathname.match(/^\/api\/books\/cover\/([A-Za-z0-9_-]+\.(?:jpg|png|webp))$/);
  try {
    await ensureSeeded(s, seedCoverLoader(req));
    if (coverMatch) {
      const key = decodeURIComponent(coverMatch[1]);
      if (!(await isPublicCover(s, key))) return fail(404, 'Not found');
      const res = await s.covers.getWithMetadata(key, { type: 'arrayBuffer' });
      if (!res) return fail(404, 'Not found');
      return new Response(req.method === 'HEAD' ? null : res.data, {
        headers: {
          'Content-Type': res.metadata?.type || 'application/octet-stream',
          // The key changes whenever a cover is replaced, so it can be cached for good.
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (url.pathname !== '/api/books') return fail(404, 'Not found');
    const books = await publishedBooks(s);
    return json({ ok: true, books }, 200, {
      // Browsers always ask again; Netlify's CDN may answer for 30 seconds, so
      // a change in Book Management shows on the site within about half a minute.
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
    });
  } catch (err) {
    console.error('books', err);
    return fail(500, 'The books could not be loaded.');
  }
};

export const config = { path: ['/api/books', '/api/books/cover/*'] };
