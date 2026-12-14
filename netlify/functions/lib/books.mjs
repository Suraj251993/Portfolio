// Book records. All books live in one JSON document ("index") in the books
// store, so the order and every change are saved together, with a lock that
// stops two saves overwriting each other. Covers are separate files in the
// book-covers store; the database never holds image data.

import { readJSON, updateJSON, now, sha256, slugify, token } from './util.mjs';
import { validateCover } from './images.mjs';
import seed from '../../../content/books-seed/books.json' with { type: 'json' };

const INDEX = 'index';
export const DEFAULT_AUTHOR = 'Suraj Prakash';
const LIMITS = { title: 200, subtitle: 300, author: 120, description: 10000, purchaseUrl: 2000 };

// ---------- Validation ----------

export function checkPurchaseUrl(value) {
  const v = String(value ?? '').trim();
  if (!v) return { ok: true, url: '' };
  let u;
  try { u = new URL(v); } catch { return { ok: false, error: 'The purchase link is not a valid web address. Copy it from the browser’s address bar, starting with https://' }; }
  if (u.protocol !== 'https:') return { ok: false, error: 'The purchase link must start with https://' };
  if (u.username || u.password) return { ok: false, error: 'The purchase link must not contain a user name or password.' };
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || !host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':')) return { ok: false, error: 'The purchase link must point to a public website, such as amazon.com.' };
  if (v.length > LIMITS.purchaseUrl) return { ok: false, error: 'The purchase link is too long.' };
  return { ok: true, url: u.toString() };
}

const clean = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();

// Turns submitted fields into a book, or a list of problems by field.
export function validateFields(input, { requireCoverForPublish = true, hasCover = false } = {}) {
  const errors = {};
  const book = {
    title: clean(input.title).replace(/\s+/g, ' '),
    subtitle: clean(input.subtitle).replace(/\s+/g, ' '),
    author: clean(input.author).replace(/\s+/g, ' ') || DEFAULT_AUTHOR,
    description: clean(input.description).replace(/\n{3,}/g, '\n\n'),
    status: input.status === 'published' ? 'published' : 'draft',
  };
  if (input.status && !['draft', 'published'].includes(input.status)) errors.status = 'Choose Draft or Published.';
  if (!book.title) errors.title = 'Add the book’s title.';
  for (const k of ['title', 'subtitle', 'author', 'description']) {
    if (book[k].length > LIMITS[k]) errors[k] = `Keep this under ${LIMITS[k].toLocaleString('en-GB')} characters.`;
  }
  const link = checkPurchaseUrl(input.purchaseUrl);
  if (!link.ok) errors.purchaseUrl = link.error;
  book.purchaseUrl = link.ok ? link.url : '';
  const order = input.order === undefined || input.order === '' || input.order === null ? null : Number(input.order);
  if (order !== null && (!Number.isInteger(order) || order < 1 || order > 1000)) errors.order = 'Use a whole number from 1.';
  book.order = order;
  if (book.status === 'published') {
    if (!book.description) errors.description = 'Add a description before publishing.';
    if (!book.purchaseUrl) errors.purchaseUrl = 'Add the purchase link before publishing.';
    if (requireCoverForPublish && !hasCover) errors.cover = 'Add a cover before publishing.';
  }
  return { ok: Object.keys(errors).length === 0, book, errors };
}

// ---------- Reading ----------

const sortBooks = (list) => [...list].sort((a, b) => (a.order - b.order) || String(a.createdAt).localeCompare(String(b.createdAt)));
const renumber = (list) => sortBooks(list).map((b, i) => ({ ...b, order: i + 1 }));

export async function allBooks(stores) {
  const { data } = await readJSON(stores.books, INDEX, null);
  return data ? sortBooks(data.books || []) : null;
}

export const coverUrl = (b) => (b.cover ? `/api/books/cover/${encodeURIComponent(b.cover.key)}` : '');

// What visitors may see: published books only, without internal fields.
export function publicBook(b) {
  return {
    id: b.id,
    slug: b.slug,
    title: b.title,
    subtitle: b.subtitle || '',
    author: b.author || DEFAULT_AUTHOR,
    description: b.description || '',
    purchaseUrl: checkPurchaseUrl(b.purchaseUrl).ok ? b.purchaseUrl : '',
    order: b.order,
    cover: b.cover ? { url: coverUrl(b), width: b.cover.width, height: b.cover.height } : null,
  };
}

export async function publishedBooks(stores) {
  const list = (await allBooks(stores)) || [];
  return list.filter((b) => b.status === 'published').map(publicBook);
}

export async function isPublicCover(stores, key) {
  const list = (await allBooks(stores)) || [];
  return list.some((b) => b.status === 'published' && b.cover?.key === key);
}

// ---------- Changing ----------

async function saveCover(stores, id, bytes, info) {
  const key = `${id}-${sha256(Buffer.from(bytes)).slice(0, 12)}.${info.ext}`;
  await stores.covers.set(key, bytes, { metadata: { type: info.type, width: info.width, height: info.height } });
  return { key, type: info.type, width: info.width, height: info.height };
}

const uniqueSlug = (title, list, id) => {
  const base = slugify(title);
  let slug = base;
  for (let n = 2; list.some((b) => b.slug === slug && b.id !== id); n++) slug = `${base}-${n}`;
  return slug;
};

// Puts `book` at its requested place (1-based) and renumbers the rest.
const place = (list, book) => {
  const others = sortBooks(list.filter((b) => b.id !== book.id));
  const at = Math.min(Math.max((book.order ?? others.length + 1) - 1, 0), others.length);
  others.splice(at, 0, book);
  return others.map((b, i) => ({ ...b, order: i + 1 }));
};

export class BookError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; }
}

export async function createBook(stores, input, coverBytes, { by = '' } = {}) {
  let cover = null;
  let info = null;
  if (coverBytes?.byteLength) {
    info = validateCover(coverBytes);
    if (!info.ok) throw new BookError(400, info.error, { cover: info.error });
  }
  const v = validateFields(input, { hasCover: Boolean(info) });
  if (!v.ok) throw new BookError(400, 'Some fields need attention.', v.errors);
  const id = token(9);
  if (info) cover = await saveCover(stores, id, coverBytes, info);
  let created;
  await updateJSON(stores.books, INDEX, { books: [] }, (data) => {
    const t = now();
    created = { id, ...v.book, slug: uniqueSlug(v.book.title, data.books, id), cover, createdAt: t, updatedAt: t, updatedBy: by, publishedAt: v.book.status === 'published' ? t : null };
    data.books = place(data.books, created);
    created = data.books.find((b) => b.id === id);
    return data;
  });
  return created;
}

export async function updateBook(stores, id, input, coverBytes, { by = '' } = {}) {
  const existing = ((await allBooks(stores)) || []).find((b) => b.id === id);
  if (!existing) throw new BookError(404, 'That book no longer exists. Reload the page.');
  let info = null;
  if (coverBytes?.byteLength) {
    info = validateCover(coverBytes);
    if (!info.ok) throw new BookError(400, info.error, { cover: info.error });
  }
  const merged = { ...existing, ...Object.fromEntries(Object.entries(input).filter(([, val]) => val !== undefined)) };
  const v = validateFields(merged, { hasCover: Boolean(info || existing.cover) });
  if (!v.ok) throw new BookError(400, 'Some fields need attention.', v.errors);
  const cover = info ? await saveCover(stores, id, coverBytes, info) : existing.cover;
  let updated;
  let oldCover = null;
  await updateJSON(stores.books, INDEX, { books: [] }, (data) => {
    const cur = data.books.find((b) => b.id === id);
    if (!cur) throw new BookError(404, 'That book no longer exists. Reload the page.');
    oldCover = cur.cover && cover && cur.cover.key !== cover.key ? cur.cover.key : null;
    const t = now();
    updated = {
      ...cur, ...v.book,
      order: v.book.order ?? cur.order,
      cover,
      updatedAt: t,
      updatedBy: by,
      publishedAt: v.book.status === 'published' ? (cur.publishedAt || t) : cur.publishedAt || null,
    };
    data.books = place(data.books, updated);
    updated = data.books.find((b) => b.id === id);
    return data;
  });
  if (oldCover) await stores.covers.delete(oldCover).catch(() => {});
  return { book: updated, before: existing };
}

export async function deleteBook(stores, id) {
  let removed = null;
  await updateJSON(stores.books, INDEX, { books: [] }, (data) => {
    removed = data.books.find((b) => b.id === id) || null;
    if (!removed) throw new BookError(404, 'That book no longer exists. Reload the page.');
    data.books = renumber(data.books.filter((b) => b.id !== id));
    return data;
  });
  if (removed?.cover) await stores.covers.delete(removed.cover.key).catch(() => {});
  return removed;
}

export async function reorderBooks(stores, ids) {
  if (!Array.isArray(ids) || !ids.every((x) => typeof x === 'string')) throw new BookError(400, 'Send the books in their new order.');
  let result;
  await updateJSON(stores.books, INDEX, { books: [] }, (data) => {
    const pos = new Map(ids.map((x, i) => [x, i]));
    const known = data.books.filter((b) => pos.has(b.id)).sort((a, b) => pos.get(a.id) - pos.get(b.id));
    const rest = sortBooks(data.books.filter((b) => !pos.has(b.id)));
    data.books = [...known, ...rest].map((b, i) => ({ ...b, order: i + 1 }));
    result = data.books;
    return data;
  });
  return result;
}

// ---------- First run: the five books from the content brief ----------
//
// The first time the books store is used on a site (production, or a
// preview's own store), the records in content/books-seed/books.json and their
// original covers are added, once. A marker means this never runs again, even
// if every book is later deleted.

export async function ensureSeeded(stores, loadCover) {
  const marker = (await readJSON(stores.books, 'meta/seeded', null)).data;
  if (marker) {
    // A run that stopped half way (for example a timeout) is retried after two minutes.
    const stale = marker.state === 'running' && Date.now() - Date.parse(marker.at) > 120_000;
    if (!stale) return false;
    await stores.books.delete('meta/seeded');
  }
  const claim = await stores.books.setJSON('meta/seeded', { at: now(), state: 'running' }, { onlyIfNew: true });
  if (claim?.modified === false) return false;
  try {
    const records = [];
    for (const s of seed.books) {
      const bytes = await loadCover(s.cover);
      const info = validateCover(bytes);
      if (!info.ok) throw new Error(`Seed cover ${s.cover}: ${info.error}`);
      const id = token(9);
      const cover = await saveCover(stores, id, bytes, info);
      const t = now();
      records.push({
        id, slug: s.slug, title: s.title, subtitle: s.subtitle, author: s.author, description: s.description,
        purchaseUrl: s.purchaseUrl, status: s.status, order: s.order, cover,
        createdAt: t, updatedAt: t, updatedBy: 'initial import', publishedAt: s.status === 'published' ? t : null,
        // The initial catalogue is not announced to subscribers as "new".
        announcedAt: t,
      });
    }
    await updateJSON(stores.books, INDEX, { books: [] }, (data) => {
      const have = new Set(data.books.map((b) => b.slug));
      data.books = renumber([...data.books, ...records.filter((r) => !have.has(r.slug))]);
      return data;
    });
    await stores.books.setJSON('meta/seeded', { at: now(), state: 'done', count: records.length });
    return true;
  } catch (err) {
    await stores.books.delete('meta/seeded').catch(() => {});
    throw err;
  }
}

export const seedBooks = seed.books;
