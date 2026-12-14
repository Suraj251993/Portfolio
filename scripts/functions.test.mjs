// Tests for the books, subscription and notification functions, run against
// an in-memory stand-in for Netlify Blobs. `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryStores } from './memory-store.mjs';
import { setStores } from '../netlify/functions/lib/env.mjs';
import { setTransport } from '../netlify/functions/lib/email.mjs';
import { setFetcher, clearAuthCache } from '../netlify/functions/lib/auth.mjs';
import { checkPurchaseUrl, validateFields, ensureSeeded, allBooks, publishedBooks, createBook, updateBook, deleteBook, reorderBooks, isPublicCover } from '../netlify/functions/lib/books.mjs';
import { inspectImage, validateCover } from '../netlify/functions/lib/images.mjs';
import { recordPublications, deliver } from '../netlify/functions/lib/notify.mjs';
import { normaliseEmail } from '../netlify/functions/lib/subscribers.mjs';
import booksHandler from '../netlify/functions/books.mjs';
import adminHandler from '../netlify/functions/admin-books.mjs';
import subscribeHandler from '../netlify/functions/subscribe.mjs';
import confirmHandler from '../netlify/functions/confirm.mjs';
import unsubscribeHandler from '../netlify/functions/unsubscribe.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const seed = JSON.parse(readFileSync(join(ROOT, 'content/books-seed/books.json'), 'utf8'));
const diskCover = async (f) => new Uint8Array(readFileSync(join(ROOT, 'content/books-seed/covers', f)));
const DEV = { deploy: { context: 'dev' } };
const ORIGIN = 'http://localhost:8888';

function mailbox() {
  const sent = [];
  const seenKeys = new Set();
  let failNext = 0;
  setTransport(async (m) => {
    if (failNext > 0) { failNext--; return { ok: false, retry: true, status: 503, error: 'temporary' }; }
    if (m.idempotencyKey && seenKeys.has(m.idempotencyKey)) return { ok: true, id: 'dup-suppressed' };
    if (m.idempotencyKey) seenKeys.add(m.idempotencyKey);
    sent.push(m);
    return { ok: true, id: `m${sent.length}` };
  });
  return { sent, failOnce: (n = 1) => { failNext = n; } };
}

async function seeded() {
  const s = memoryStores();
  setStores(s);
  await ensureSeeded(s, diskCover);
  return s;
}

// ---------- Books ----------

test('purchase links: https only, public hosts', () => {
  assert.equal(checkPurchaseUrl('https://www.amazon.com/dp/B0HPNN3F1D').ok, true);
  assert.equal(checkPurchaseUrl('').ok, true);
  for (const bad of ['http://www.amazon.com/dp/x', 'javascript:alert(1)', 'amazon.com/dp/x', 'https://localhost/x', 'https://127.0.0.1/x', 'https://user:pw@amazon.com/x']) {
    assert.equal(checkPurchaseUrl(bad).ok, false, bad);
  }
});

test('a published book needs a title, description, link and cover', () => {
  const v = validateFields({ status: 'published' }, { hasCover: false });
  assert.equal(v.ok, false);
  assert.deepEqual(Object.keys(v.errors).sort(), ['cover', 'description', 'purchaseUrl', 'title']);
  assert.equal(validateFields({ title: 'Draft only' }).ok, true);
  assert.equal(validateFields({ title: 'x' }).book.author, 'Suraj Prakash');
});

test('covers are checked by their bytes', async () => {
  for (const b of seed.books) {
    const info = inspectImage(await diskCover(b.cover));
    assert.ok(info && info.width > 500 && info.height > info.width, `${b.cover} ${JSON.stringify(info)}`);
  }
  assert.equal(validateCover(new TextEncoder().encode('<svg onload=alert(1)>')).ok, false);
  assert.equal(validateCover(new Uint8Array(5 * 1024 * 1024)).ok, false);
});

test('the five books are imported once, exactly as in the content brief', async () => {
  const s = await seeded();
  assert.equal(await ensureSeeded(s, diskCover), false, 'second run does nothing');
  const list = await allBooks(s);
  assert.equal(list.length, 5);
  const brief = readFileSync(join(ROOT, 'content/books-seed/books.json'), 'utf8');
  const expected = [
    ['The AdTech Power Play', 'https://www.amazon.com/dp/B0HPNN3F1D'],
    ['CALL YOUR MOM', 'https://www.amazon.com/dp/B0HQGQGRP3'],
    ['The Intelligence Layer: Edition 02', 'https://www.amazon.com/dp/B0HRB7MMZX'],
    ['The Book You Must Burn', 'https://www.amazon.com/dp/B0HV2RN8GY'],
    ['A Message from India', 'https://www.amazon.com/dp/B0HVXC9MWP'],
  ];
  list.forEach((b, i) => {
    assert.equal(b.title, expected[i][0]);
    assert.equal(b.purchaseUrl, expected[i][1]);
    assert.equal(b.order, i + 1);
    assert.equal(b.status, 'published');
    assert.equal(b.author, 'Suraj Prakash');
    assert.ok(brief.includes(JSON.stringify(b.description).slice(1, 80)));
  });
  // The stored cover is byte-for-byte the original.
  const orig = await diskCover(seed.books[0].cover);
  const stored = new Uint8Array(await s.covers.get(list[0].cover.key, { type: 'arrayBuffer' }));
  assert.deepEqual(Buffer.from(stored), Buffer.from(orig));
  // Deleting everything doesn't bring the seed back.
  for (const b of list) await deleteBook(s, b.id);
  assert.equal(await ensureSeeded(s, diskCover), false);
  assert.equal((await allBooks(s)).length, 0);
});

test('drafts stay private; publish, unpublish, order and delete update the public list', async () => {
  const s = await seeded();
  const cover = await diskCover(seed.books[1].cover);
  const draft = await createBook(s, { title: 'New book', description: 'About it.', purchaseUrl: 'https://www.amazon.com/dp/TEST', status: 'draft', order: '1' }, cover);
  assert.equal((await allBooks(s))[0].id, draft.id, 'display order 1 puts it first');
  assert.ok(!(await publishedBooks(s)).some((b) => b.id === draft.id));
  assert.equal(await isPublicCover(s, draft.cover.key), false, 'a draft cover is not public');

  await updateBook(s, draft.id, { status: 'published' });
  let pub = await publishedBooks(s);
  assert.equal(pub[0].id, draft.id);
  assert.equal(await isPublicCover(s, draft.cover.key), true);
  assert.equal(pub[0].createdAt, undefined, 'internal fields are not public');

  const ids = (await allBooks(s)).map((b) => b.id).reverse();
  await reorderBooks(s, ids);
  pub = await publishedBooks(s);
  assert.equal(pub.at(-1).id, draft.id);
  assert.deepEqual(pub.map((b) => b.order), [1, 2, 3, 4, 5, 6]);

  // Replacing the cover removes the old file.
  const oldKey = (await allBooks(s)).find((b) => b.id === draft.id).cover.key;
  await updateBook(s, draft.id, {}, await diskCover(seed.books[3].cover));
  assert.equal(await s.covers.get(oldKey), null);

  await updateBook(s, draft.id, { status: 'draft' });
  assert.ok(!(await publishedBooks(s)).some((b) => b.id === draft.id));
  await deleteBook(s, draft.id);
  assert.equal((await allBooks(s)).length, 5);
});

test('public API returns published books only, and only their covers', async () => {
  const s = await seeded();
  const list = await allBooks(s);
  await updateBook(s, list[0].id, { status: 'draft' });
  const res = await booksHandler(new Request(`${ORIGIN}/api/books`), DEV);
  const data = await res.json();
  assert.equal(data.books.length, 4);
  assert.ok(!data.books.some((b) => b.id === list[0].id || b.title === list[0].title));
  const hidden = await booksHandler(new Request(`${ORIGIN}/api/books/cover/${list[0].cover.key}`), DEV);
  assert.equal(hidden.status, 404);
  const shown = await booksHandler(new Request(`${ORIGIN}/api/books/cover/${list[1].cover.key}`), DEV);
  assert.equal(shown.status, 200);
  assert.equal(shown.headers.get('content-type'), 'image/jpeg');
});

// ---------- Book Management access ----------

test('Book Management refuses visitors without a sign-in or push access', async () => {
  await seeded();
  clearAuthCache();
  const req = (token, init = {}) => new Request(`${ORIGIN}/api/admin/books`, { ...init, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
  assert.equal((await adminHandler(req(), DEV)).status, 401);

  setFetcher(async (url) => (url.endsWith('/user') ? Response.json({ login: 'reader' }) : Response.json({ permissions: { pull: true, push: false } })));
  assert.equal((await adminHandler(req('gho_readonlytoken123'), DEV)).status, 403);
  const post = await adminHandler(req('gho_readonlytoken123', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"title":"x"}' }), DEV);
  assert.equal(post.status, 403, 'writes refused too');

  setFetcher(async () => new Response('{}', { status: 401 }));
  assert.equal((await adminHandler(req('gho_expiredtoken1234'), DEV)).status, 401);

  setFetcher(async (url) => (url.endsWith('/user') ? Response.json({ login: 'Suraj251993' }) : Response.json({ permissions: { push: true } })));
  const ok = await adminHandler(req('gho_editortoken12345'), DEV);
  assert.equal(ok.status, 200);
  const data = await ok.json();
  assert.equal(data.books.length, 5);
  assert.equal(data.user, 'Suraj251993');

  // A request from another website is refused even with a valid token.
  const cross = await adminHandler(req('gho_editortoken12345', { method: 'DELETE', headers: { Origin: 'https://evil.example' } }), DEV);
  assert.equal(cross.status, 403);
});

// ---------- Subscriptions ----------

const subscribeReq = (body, ip = '203.0.113.9') => new Request(`${ORIGIN}/api/subscribe`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) });

test('email addresses are validated', () => {
  assert.equal(normaliseEmail('Reader@Example.COM'), 'Reader@example.com');
  for (const bad of ['', 'no-at', 'a@b', 'a b@c.com', 'a@b..com', `${'x'.repeat(250)}@a.com`]) assert.equal(normaliseEmail(bad), null, bad);
});

test('double opt-in, duplicates, spam and unsubscribe', async () => {
  const s = memoryStores();
  setStores(s);
  const mail = mailbox();

  assert.equal((await subscribeHandler(subscribeReq({ email: 'not-an-email', elapsed: 5000 }), DEV)).status, 400);

  // Honeypot or instant submit: looks fine to the bot, nothing stored or sent.
  assert.equal((await subscribeHandler(subscribeReq({ email: 'bot@example.com', website: 'x', elapsed: 5000 }), DEV)).status, 200);
  assert.equal((await subscribeHandler(subscribeReq({ email: 'bot@example.com', elapsed: 100 }), DEV)).status, 200);
  assert.equal(mail.sent.length, 0);
  assert.equal((await s.subscribers.list({ prefix: 'sub/' })).blobs.length, 0);

  const r = await subscribeHandler(subscribeReq({ email: 'reader@example.com', elapsed: 5000 }), DEV);
  assert.equal(r.status, 200);
  assert.equal(mail.sent.length, 1);
  assert.match(mail.sent[0].subject, /confirm/i);
  const link = mail.sent[0].text.match(/https?:\/\/\S+confirm\?token=(\S+)/);
  assert.ok(link, 'confirmation link in the email');

  // Same address again straight away: same answer, no second email, one record.
  await subscribeHandler(subscribeReq({ email: 'READER@example.com', elapsed: 5000 }), DEV);
  assert.equal(mail.sent.length, 1);
  assert.equal((await s.subscribers.list({ prefix: 'sub/' })).blobs.length, 1);

  // Not confirmed yet: not on the list for notifications.
  await recordPublications(s.notifications, []);
  await recordPublications(s.notifications, [{ id: 'post:a', kind: 'article', title: 'A', url: 'https://example.com/blog/a' }]);
  await deliver(s, { unsubscribeBase: ORIGIN });
  assert.equal(mail.sent.length, 1, 'no notification before confirmation');

  const c = await confirmHandler(new Request(link[0]), DEV);
  assert.equal(c.headers.get('location'), '/subscribed');
  assert.equal((await confirmHandler(new Request(`${ORIGIN}/api/subscribe/confirm?token=wrongwrongwrongwrongwrong`), DEV)).headers.get('location'), '/subscription-problem');

  // Already confirmed: no new email.
  await subscribeHandler(subscribeReq({ email: 'reader@example.com', elapsed: 5000 }, '203.0.113.10'), DEV);
  assert.equal(mail.sent.length, 1);

  // Unsubscribe: opening the link (GET) only shows the page; POST unsubscribes.
  const tok = decodeURIComponent(link[1]);
  const g = await unsubscribeHandler(new Request(`${ORIGIN}/api/unsubscribe?token=${tok}`), DEV);
  assert.equal(g.status, 303);
  let rec = JSON.parse([...s.subscribers._map.entries()].find(([k]) => k.startsWith('sub/'))[1].data);
  assert.equal(rec.status, 'confirmed');
  const p = await unsubscribeHandler(new Request(`${ORIGIN}/api/unsubscribe?token=${tok}`, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), DEV);
  assert.equal(p.status, 200);
  rec = JSON.parse([...s.subscribers._map.entries()].find(([k]) => k.startsWith('sub/'))[1].data);
  assert.equal(rec.status, 'unsubscribed');
});

test('too many attempts from one address are limited', async () => {
  setStores(memoryStores());
  mailbox();
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await subscribeHandler(subscribeReq({ email: `p${i}@example.com`, elapsed: 5000 }, '198.51.100.7'), DEV)).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429, 429]);
});

// ---------- Notifications ----------

async function confirmedSub(s, email) {
  const { subKey } = await import('../netlify/functions/lib/subscribers.mjs');
  await s.subscribers.setJSON(subKey(email), { email, status: 'confirmed', token: `tok-${email}-xxxxxxxxxxxxxxxx`, confirmedAt: '2026-01-01T00:00:00.000Z' });
}

test('notifications: back catalogue skipped, one email per new item per subscriber, never repeated', async () => {
  const s = memoryStores();
  setStores(s);
  const mail = mailbox();
  await confirmedSub(s, 'a@example.com');
  await confirmedSub(s, 'b@example.com');
  const old = [{ id: 'post:old', kind: 'article', title: 'Old post', url: 'https://example.com/blog/old' }];

  const first = await recordPublications(s.notifications, old);
  assert.equal(first.first, true);
  await deliver(s, { unsubscribeBase: 'https://example.com' });
  assert.equal(mail.sent.length, 0, 'existing content is not announced');

  const fresh = { id: 'post:new', kind: 'research', title: 'New research', summary: 'What it found.', url: 'https://example.com/blog/new' };
  const second = await recordPublications(s.notifications, [...old, fresh]);
  assert.equal(second.opened.length, 1);
  await deliver(s, { unsubscribeBase: 'https://example.com' });
  assert.equal(mail.sent.length, 2);
  assert.equal(mail.sent[0].subject, 'New Research Published | Suraj Prakash');
  assert.match(mail.sent[0].text, /New research[\s\S]*What it found\.[\s\S]*https:\/\/example\.com\/blog\/new[\s\S]*Unsubscribe: https:\/\/example\.com\/unsubscribe\?token=/);
  assert.match(mail.sent[0].headers['List-Unsubscribe'], /api\/unsubscribe/);

  // Redeploys, rebuilds and edits (same IDs, changed titles): nothing new.
  await recordPublications(s.notifications, [...old, { ...fresh, title: 'New research (edited)' }]);
  await recordPublications(s.notifications, [...old, fresh]);
  await deliver(s, { unsubscribeBase: 'https://example.com' });
  await deliver(s, { unsubscribeBase: 'https://example.com' });
  assert.equal(mail.sent.length, 2);

  // Two senders at the same moment still send once each.
  await recordPublications(s.notifications, [{ id: 'post:third', kind: 'article', title: 'Third', url: 'https://example.com/blog/third' }]);
  await Promise.all([deliver(s, { unsubscribeBase: 'https://example.com' }), deliver(s, { unsubscribeBase: 'https://example.com' })]);
  assert.equal(mail.sent.filter((m) => m.subject.startsWith('New Article')).length, 2);
});

test('notifications: failures retry without duplicates, and the daily limit carries over', async () => {
  const s = memoryStores();
  setStores(s);
  const mail = mailbox();
  for (const e of ['a@example.com', 'b@example.com', 'c@example.com']) await confirmedSub(s, e);
  await recordPublications(s.notifications, []);
  await recordPublications(s.notifications, [{ id: 'post:x', kind: 'article', title: 'X', url: 'https://example.com/blog/x' }]);

  mail.failOnce(1);
  const r1 = await deliver(s, { unsubscribeBase: 'https://example.com' });
  assert.equal(r1.failed, 1);
  assert.equal(mail.sent.length, 2);
  // The failed one is retried once its claim is no longer fresh.
  for (const [k, v] of s.notifications._map) {
    if (k.startsWith('delivery/')) { const d = JSON.parse(v.data); if (d.state === 'failed') { d.at = '2020-01-01T00:00:00.000Z'; d.firstAt = new Date().toISOString(); v.data = JSON.stringify(d); } }
  }
  await deliver(s, { unsubscribeBase: 'https://example.com' });
  assert.equal(mail.sent.length, 3);
  assert.deepEqual(new Set(mail.sent.map((m) => m.to)).size, 3, 'each subscriber exactly once');
  const job = [...s.notifications._map.entries()].find(([k]) => k.startsWith('job/'));
  assert.equal(JSON.parse(job[1].data).status, 'done');

  // Daily limit of 2: two today, the third waits for the next run.
  const s2 = memoryStores();
  setStores(s2);
  const mail2 = mailbox();
  for (const e of ['a@example.com', 'b@example.com', 'c@example.com']) await confirmedSub(s2, e);
  process.env.EMAIL_DAILY_LIMIT = '2';
  process.env.EMAIL_CONFIRM_RESERVE = '0';
  await recordPublications(s2.notifications, []);
  await recordPublications(s2.notifications, [{ id: 'post:y', kind: 'article', title: 'Y', url: 'https://example.com/blog/y' }]);
  const r = await deliver(s2, { unsubscribeBase: 'https://example.com' });
  assert.equal(r.outOfQuota, true);
  assert.equal(mail2.sent.length, 2);
  // Next day: the counter is per date, so clear it to simulate tomorrow.
  for (const k of [...s2.notifications._map.keys()]) if (k.startsWith('quota/')) s2.notifications._map.delete(k);
  await deliver(s2, { unsubscribeBase: 'https://example.com' });
  assert.equal(mail2.sent.length, 3);
  assert.equal(new Set(mail2.sent.map((m) => m.to)).size, 3);
  delete process.env.EMAIL_DAILY_LIMIT;
  delete process.env.EMAIL_CONFIRM_RESERVE;
});

test('people who subscribe after something was published are not sent it later', async () => {
  const s = memoryStores();
  setStores(s);
  const mail = mailbox();
  await recordPublications(s.notifications, []);
  await recordPublications(s.notifications, [{ id: 'post:z', kind: 'article', title: 'Z', url: 'https://example.com/blog/z' }]);
  const { subKey } = await import('../netlify/functions/lib/subscribers.mjs');
  await s.subscribers.setJSON(subKey('late@example.com'), { email: 'late@example.com', status: 'confirmed', token: 'tok-late-xxxxxxxxxxxxxxxxxxxx', confirmedAt: '2999-01-01T00:00:00.000Z' });
  await deliver(s, { unsubscribeBase: 'https://example.com' });
  assert.equal(mail.sent.length, 0);
});

test('without an API key, a live or preview deploy reports the failure instead of pretending to send', async () => {
  setTransport(null);
  const { sendEmail } = await import('../netlify/functions/lib/email.mjs');
  const before = process.env.CONTEXT;
  process.env.CONTEXT = 'deploy-preview';
  delete process.env.RESEND_API_KEY;
  const r = await sendEmail({ to: 'a@example.com', subject: 's', text: 't', html: 'h' });
  assert.equal(r.ok, false);
  assert.match(r.error, /RESEND_API_KEY/);
  if (before === undefined) delete process.env.CONTEXT; else process.env.CONTEXT = before;
});
