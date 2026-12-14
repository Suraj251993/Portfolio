// An in-memory stand-in for a Netlify Blobs store, with the same conditional
// writes (onlyIfNew / onlyIfMatch), for the function tests.
let n = 0;
export function memoryStore() {
  const m = new Map();
  const put = (key, data, metadata, cond = {}) => {
    const cur = m.get(key);
    if (cond.onlyIfNew && cur) return { modified: false };
    if (cond.onlyIfMatch && (!cur || cur.etag !== cond.onlyIfMatch)) return { modified: false };
    const etag = `"e${++n}"`;
    m.set(key, { data, metadata: metadata || {}, etag });
    return { modified: true, etag };
  };
  const out = (v, type) => {
    if (type === 'json') return JSON.parse(v);
    if (type === 'arrayBuffer') return v instanceof Uint8Array ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : v;
    return v;
  };
  return {
    _map: m,
    async get(key, opts = {}) { const v = m.get(key); return v ? out(v.data, opts.type) : null; },
    async getWithMetadata(key, opts = {}) { const v = m.get(key); return v ? { data: out(v.data, opts.type), etag: v.etag, metadata: v.metadata } : null; },
    async set(key, data, opts = {}) { return put(key, data, opts.metadata, opts); },
    async setJSON(key, data, opts = {}) { return put(key, JSON.stringify(data), opts.metadata, opts); },
    async delete(key) { m.delete(key); },
    async list({ prefix = '' } = {}) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).sort().map((key) => ({ key, etag: m.get(key).etag })) }; },
  };
}
export const memoryStores = () => ({ books: memoryStore(), covers: memoryStore(), subscribers: memoryStore(), notifications: memoryStore() });
