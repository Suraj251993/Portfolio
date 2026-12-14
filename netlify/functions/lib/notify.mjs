// Notifications for new publications, with no duplicates.
//
// How it works
//   1. Every production build writes /notify-manifest.json: everything live on
//      the site that subscribers may be told about (published blog posts dated
//      today or earlier, visible LinkedIn posts, research papers), each with a
//      stable ID that doesn't change when the item is edited.
//   2. After each production deploy, recordPublications() compares that list
//      with the jobs already recorded. A job is created once per item, ever
//      (the write only succeeds if the job doesn't exist yet), so redeploys,
//      rebuilds and edits never create a second one. Drafts are never in the list.
//   3. The very first time, every item already on the site is recorded as
//      "skipped" without sending, so subscribers don't get the back catalogue.
//   4. deliver() sends each open job to subscribers confirmed before the item
//      was published. Each (job, subscriber) pair is claimed with a write that
//      only succeeds once before sending, and the provider gets an idempotency
//      key, so two runs at once, retries and timeouts can't send twice.
//      Failures are retried up to 3 times. A send whose outcome is unknown
//      (the run stopped mid-send) is retried only within 23 hours, while the
//      provider's idempotency key still guarantees no duplicate; after that it
//      is left alone rather than risk a second email.
//   5. When the day's email allowance runs out, the rest wait for the next run
//      (the daily scheduled function, or the next deploy).

import { readJSON, updateJSON, sha256, now } from './util.mjs';
import { sendEmail, notificationEmail } from './email.mjs';
import { takeQuota, returnQuota } from './quota.mjs';
import { confirmedSubscribers } from './subscribers.mjs';

const jobKey = (itemId) => `job/${sha256(itemId).slice(0, 32)}`;
const MAX_ATTEMPTS = 3;
const IDEMPOTENCY_WINDOW = 23 * 3600 * 1000;
const STALE_SENDING = 15 * 60 * 1000;

function cleanItem(raw) {
  const id = String(raw?.id || '').slice(0, 600);
  const title = String(raw?.title || '').trim().slice(0, 300);
  const url = String(raw?.url || '').trim();
  if (!id || !title || !/^https:\/\//.test(url)) return null;
  return { id, kind: ['research', 'article', 'linkedin', 'book'].includes(raw.kind) ? raw.kind : 'article', title, summary: String(raw.summary || '').trim().slice(0, 600), url };
}

// Records a list of items that are live. Returns the jobs it opened.
export async function recordPublications(store, items, { source = 'deploy' } = {}) {
  const list = (items || []).map(cleanItem).filter(Boolean);
  const { data: init } = await readJSON(store, 'meta/initialised', null);
  const first = !init;
  const opened = [];
  for (const item of list) {
    const res = await store.setJSON(jobKey(item.id), {
      item,
      status: first ? 'skipped' : 'open',
      reason: first ? 'already on the site when notifications were switched on' : undefined,
      createdAt: now(),
      source,
    }, { onlyIfNew: true });
    if (res?.modified !== false && !first) opened.push(item);
  }
  if (first) await store.setJSON('meta/initialised', { at: now(), items: list.length }, { onlyIfNew: true });
  return { first, opened };
}

// A single item published outside a deploy (a book from Book Management).
export async function recordOne(store, item, opts) {
  const { data: init } = await readJSON(store, 'meta/initialised', null);
  if (!init) await store.setJSON('meta/initialised', { at: now(), items: 0 }, { onlyIfNew: true });
  return recordPublications(store, [item], opts);
}

async function claim(store, key) {
  const { data, etag } = await readJSON(store, key, null);
  if (!data) {
    const res = await store.setJSON(key, { state: 'sending', at: now(), attempts: 1, firstAt: now() }, { onlyIfNew: true });
    return res?.modified === false ? null : { attempts: 1, firstAt: now() };
  }
  if (data.state === 'sent' || data.state === 'abandoned') return null;
  const age = Date.now() - Date.parse(data.at);
  if (data.state === 'sending' && age < STALE_SENDING) return null; // another run is on it
  const withinWindow = Date.now() - Date.parse(data.firstAt || data.at) < IDEMPOTENCY_WINDOW;
  if (data.state === 'sending' && !withinWindow) {
    await store.setJSON(key, { ...data, state: 'abandoned', reason: 'outcome unknown after the idempotency window' }, { onlyIfMatch: etag });
    return null;
  }
  if ((data.attempts || 0) >= MAX_ATTEMPTS) {
    if (data.state !== 'failed-final') await store.setJSON(key, { ...data, state: 'failed-final' }, { onlyIfMatch: etag });
    return null;
  }
  const res = await store.setJSON(key, { ...data, state: 'sending', at: now(), attempts: (data.attempts || 0) + 1 }, { onlyIfMatch: etag });
  return res?.modified === false ? null : { attempts: (data.attempts || 0) + 1, firstAt: data.firstAt || data.at };
}

// Sends what is due. `deadline` (ms timestamp) stops it in good time.
export async function deliver(stores, { unsubscribeBase, deadline = Date.now() + 10 * 60 * 1000 } = {}) {
  const store = stores.notifications;
  const { blobs } = await store.list({ prefix: 'job/' });
  const summary = { jobs: 0, sent: 0, failed: 0, skipped: 0, outOfQuota: false };
  let subs = null;
  for (const b of blobs) {
    const { data: job } = await readJSON(store, b.key, null);
    if (!job || job.status !== 'open') continue;
    summary.jobs++;
    subs ||= await confirmedSubscribers(stores);
    const jobId = b.key.slice(4);
    const eligible = subs.filter((s) => !s.confirmedAt || s.confirmedAt <= job.createdAt);
    let pending = 0;
    for (const s of eligible) {
      if (Date.now() > deadline) return { ...summary, stoppedEarly: true };
      const dkey = `delivery/${jobId}/${s.id}`;
      const c = await claim(store, dkey);
      if (!c) {
        const { data } = await readJSON(store, dkey, null);
        if (data && !['sent', 'abandoned', 'failed-final'].includes(data.state)) pending++;
        continue;
      }
      if (!(await takeQuota(store))) {
        // Hand the claim back untouched (no attempt used) and stop for today.
        await updateJSON(store, dkey, null, (d) => ({ ...d, state: 'waiting', attempts: Math.max(0, (d.attempts || 1) - 1), at: new Date(0).toISOString() }));
        summary.outOfQuota = true;
        return summary;
      }
      const unsubscribeUrl = `${unsubscribeBase}/unsubscribe?token=${encodeURIComponent(s.token)}`;
      const oneClick = `${unsubscribeBase}/api/unsubscribe?token=${encodeURIComponent(s.token)}`;
      const msg = notificationEmail({ item: job.item, unsubscribeUrl });
      const res = await sendEmail({
        to: s.email, ...msg,
        headers: { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        idempotencyKey: `n-${jobId}-${s.id}`.slice(0, 200),
      });
      if (res.ok) {
        await updateJSON(store, dkey, null, (d) => ({ ...d, state: 'sent', at: now(), messageId: res.id || '' }));
        summary.sent++;
      } else {
        if (res.retry) await returnQuota(store);
        await updateJSON(store, dkey, null, (d) => ({ ...d, state: res.retry ? 'failed' : 'failed-final', at: now(), error: String(res.error || '').slice(0, 300) }));
        summary.failed++;
        if (res.retry) pending++;
        if (res.status === 429) { summary.outOfQuota = true; return summary; }
      }
    }
    if (!pending) {
      await updateJSON(store, b.key, null, (j) => ({ ...j, status: 'done', doneAt: now() }));
    }
  }
  return summary;
}
