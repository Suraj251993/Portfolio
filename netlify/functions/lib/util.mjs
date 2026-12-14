import { createHash, randomBytes } from 'node:crypto';

export const sha256 = (s) => createHash('sha256').update(String(s)).digest('hex');
export const token = (bytes = 24) => randomBytes(bytes).toString('base64url');
export const now = () => new Date().toISOString();

// Reads a JSON blob and its etag. Missing -> { data: fallback, etag: undefined }.
export async function readJSON(store, key, fallback = null) {
  const res = await store.getWithMetadata(key, { type: 'json' });
  if (!res) return { data: fallback, etag: undefined };
  return { data: res.data, etag: res.etag };
}

// Read-modify-write with optimistic locking, so two saves at the same moment
// can't overwrite each other. `change` returns the new value (or throws).
export async function updateJSON(store, key, fallback, change, tries = 6) {
  for (let i = 0; i < tries; i++) {
    const { data, etag } = await readJSON(store, key, fallback);
    const next = await change(structuredClone(data));
    const res = etag ? await store.setJSON(key, next, { onlyIfMatch: etag }) : await store.setJSON(key, next, { onlyIfNew: true });
    if (res?.modified !== false) return next;
    await new Promise((r) => setTimeout(r, 40 * (i + 1)));
  }
  throw Object.assign(new Error('Another change was being saved at the same time. Please try again.'), { status: 409 });
}

export const slugify = (s) => String(s || '')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'book';
