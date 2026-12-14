// Book Management (signed-in editors only; see lib/auth.mjs).
//   GET    /api/admin/books              all books, drafts included
//   GET    /api/admin/books/cover/:key   any cover, for the thumbnails
//   POST   /api/admin/books              add a book (multipart form: fields + "cover" file)
//   PUT    /api/admin/books/:id          change a book (a new "cover" file replaces the old one)
//   DELETE /api/admin/books/:id          delete a book and its cover
//   POST   /api/admin/books/reorder      { ids: [...] } new display order

import { stores, isProduction, siteUrl } from './lib/env.mjs';
import { json, fail, sameOrigin } from './lib/http.mjs';
import { requireAdmin } from './lib/auth.mjs';
import { allBooks, createBook, updateBook, deleteBook, reorderBooks, ensureSeeded, BookError, coverUrl } from './lib/books.mjs';
import { seedCoverLoader } from './lib/seed-loader.mjs';
import { recordOne } from './lib/notify.mjs';
import { emailStatus, sendEmail } from './lib/email.mjs';
import { normaliseEmail } from './lib/subscribers.mjs';
import { triggerDelivery } from './lib/trigger.mjs';

const FIELDS = ['title', 'subtitle', 'author', 'description', 'purchaseUrl', 'status', 'order'];

async function readForm(req) {
  const type = req.headers.get('content-type') || '';
  if (type.includes('application/json')) {
    const body = (await req.json()) || {};
    const fields = {};
    for (const k of FIELDS) if (body[k] !== undefined) fields[k] = body[k] === null ? '' : String(body[k]);
    return { fields, cover: null };
  }
  const form = await req.formData();
  const fields = {};
  for (const k of FIELDS) if (form.has(k)) fields[k] = String(form.get(k));
  const file = form.get('cover');
  const cover = file && typeof file === 'object' && file.size ? new Uint8Array(await file.arrayBuffer()) : null;
  return { fields, cover };
}

const adminView = (b) => ({ ...b, coverUrl: b.cover ? coverUrl(b).replace('/api/books/', '/api/admin/books/') : '' });

// A book published for the first time is announced to subscribers (live site only).
async function announceIfNew(req, context, s, book) {
  if (book.status !== 'published' || book.announcedAt || !isProduction(context)) return;
  const base = siteUrl(req, context);
  const { opened } = await recordOne(s.notifications, {
    id: `book:${book.id}`, kind: 'book', title: book.subtitle ? `${book.title}: ${book.subtitle}` : book.title,
    summary: (book.description || '').split(/\n\s*\n/)[0].slice(0, 400), url: `${base}/books#${book.slug}`,
  }, { source: 'book-management' });
  const { updateJSON } = await import('./lib/util.mjs');
  await updateJSON(s.books, 'index', { books: [] }, (data) => {
    const cur = data.books.find((b) => b.id === book.id);
    if (cur && !cur.announcedAt) cur.announcedAt = new Date().toISOString();
    return data;
  });
  if (opened.length) await triggerDelivery(req, context, s);
}

export default async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  if (req.method !== 'GET' && !sameOrigin(req)) return fail(403, 'Requests must come from the site itself.');
  const auth = await requireAdmin(req, context);
  if (!auth.ok) return fail(auth.status, auth.error);
  const s = stores(context);
  try {
    await ensureSeeded(s, seedCoverLoader(req));

    const coverMatch = path.match(/^\/api\/admin\/books\/cover\/([A-Za-z0-9_-]+\.(?:jpg|png|webp))$/);
    if (req.method === 'GET' && coverMatch) {
      const res = await s.covers.getWithMetadata(coverMatch[1], { type: 'arrayBuffer' });
      if (!res) return fail(404, 'Not found');
      return new Response(res.data, { headers: { 'Content-Type': res.metadata?.type || 'application/octet-stream', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
    }

    // Email check: settings, Resend's view of the domain, and a test send.
    if (path === '/api/admin/books/email-check' && req.method === 'GET') return json({ ok: true, ...(await emailStatus()) });
    if (path === '/api/admin/books/email-check' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const to = normaliseEmail(body.to);
      if (!to) return fail(400, 'Enter a valid email address for the test.');
      const r = await sendEmail({
        to, subject: 'Test email from your website', idempotencyKey: `test-${Date.now()}`,
        text: 'This is a test from Book Management. If you can read it, email from the website works.',
        html: '<p>This is a test from Book Management. If you can read it, email from the website works.</p>',
      });
      return json({ ok: r.ok, sent: r.ok, id: r.id || '', test: Boolean(r.test), error: r.error || '', status: r.status || 0 }, r.ok ? 200 : 502);
    }
    if (path === '/api/admin/books' && req.method === 'GET') {
      return json({ ok: true, user: auth.login, books: ((await allBooks(s)) || []).map(adminView) });
    }
    if (path === '/api/admin/books' && req.method === 'POST') {
      const { fields, cover } = await readForm(req);
      const book = await createBook(s, fields, cover, { by: auth.login });
      await announceIfNew(req, context, s, book);
      return json({ ok: true, book: adminView(book) }, 201);
    }
    if (path === '/api/admin/books/reorder' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const books = await reorderBooks(s, body.ids);
      return json({ ok: true, books: books.map(adminView) });
    }
    const idMatch = path.match(/^\/api\/admin\/books\/([A-Za-z0-9_-]{6,40})$/);
    if (idMatch && req.method === 'PUT') {
      const { fields, cover } = await readForm(req);
      const { book } = await updateBook(s, idMatch[1], fields, cover, { by: auth.login });
      await announceIfNew(req, context, s, book);
      return json({ ok: true, book: adminView(book) });
    }
    if (idMatch && req.method === 'DELETE') {
      await deleteBook(s, idMatch[1]);
      return json({ ok: true });
    }
    return fail(404, 'Not found');
  } catch (err) {
    if (err instanceof BookError || err.status) return fail(err.status || 400, err.message, err.fields ? { fields: err.fields } : {});
    console.error('admin-books', err);
    return fail(500, 'Something went wrong while saving. Nothing was changed. Please try again.');
  }
};

export const config = { path: ['/api/admin/books', '/api/admin/books/*'] };
