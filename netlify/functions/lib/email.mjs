// Sending email through Resend (https://resend.com), over its HTTP API.
//
// Settings (Netlify → Project configuration → Environment variables):
//   RESEND_API_KEY   the API key from Resend. Without it nothing is sent:
//                    messages are written to the function log and kept in a
//                    test outbox, which is how local testing works.
//   EMAIL_FROM       optional sender. Default: "Suraj Prakash <updates@surajpmportfolio.com>".
//                    The domain must be verified in Resend.
//   EMAIL_REPLY_TO   optional reply-to address.

import { env, deployContext } from './env.mjs';

let transport = null;
export const setTransport = (t) => { transport = t; }; // tests
export const outbox = []; // what was "sent" when no API key is set

export async function sendEmail({ to, subject, html, text, headers = {}, idempotencyKey }) {
  if (transport) return transport({ to, subject, html, text, headers, idempotencyKey });
  const key = env('RESEND_API_KEY');
  const from = env('EMAIL_FROM', 'Suraj Prakash <updates@surajpmportfolio.com>');
  if (!key && deployContext() !== 'dev') {
    console.error(`[email] not sent to ${to}: RESEND_API_KEY is not available to this ${deployContext()} deploy. Check the variable's scopes (Functions) and deploy contexts in Netlify, then redeploy.`);
    return { ok: false, retry: true, error: 'RESEND_API_KEY is not set for this deploy' };
  }
  if (!key) {
    outbox.push({ to, subject, text, headers, idempotencyKey, at: new Date().toISOString() });
    if (outbox.length > 50) outbox.shift();
    console.log(`[email: not sent, no RESEND_API_KEY] to=${to} subject="${subject}"\n${text}`);
    return { ok: true, id: `test-${Date.now()}`, test: true };
  }
  const body = { from, to: [to], subject, html, text, headers };
  const replyTo = env('EMAIL_REPLY_TO');
  if (replyTo) body.reply_to = replyTo;
  let res;
  try {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey.slice(0, 256) } : {}) },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.error(`[email] could not reach Resend: ${err.message}`);
    return { ok: false, retry: true, error: `network: ${err.message}` };
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return { ok: true, id: data.id };
  console.error(`[email] Resend refused the email to ${to} (HTTP ${res.status}): ${data?.name || ''} ${data?.message || ''}`);
  // 429 = rate or daily limit, 5xx = their problem: try again later.
  return { ok: false, retry: res.status === 429 || res.status >= 500, status: res.status, error: data?.message || `HTTP ${res.status}` };
}

// ---------- Templates ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// One plain, light layout for every message: readable on a phone, no images,
// no tracking pixels, in the site's colours.
function layout({ preheader, bodyHtml, footerHtml }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(preheader)}</title></head>
<body style="margin:0;padding:0;background:#f4f2ee;color:#1d1916;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2ee;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fbfaf8;border:1px solid #ddd6cd;border-radius:6px;">
<tr><td style="padding:28px 28px 8px;font:600 13px/1.4 Arial,Helvetica,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#a4471f;">Suraj Prakash</td></tr>
<tr><td style="padding:8px 28px 28px;font:16px/1.6 Georgia,'Times New Roman',serif;color:#1d1916;">${bodyHtml}</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;"><tr><td style="padding:16px 28px;font:12px/1.5 Arial,Helvetica,sans-serif;color:#635b54;">${footerHtml}</td></tr></table>
</td></tr></table>
</body></html>`;
}

const button = (href, label) => `<p style="margin:24px 0;"><a href="${esc(href)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#1d1916;color:#ffffff;text-decoration:none;font:600 14px/1.2 Arial,Helvetica,sans-serif;letter-spacing:.04em;">${esc(label)}</a></p>`;

export function confirmationEmail({ confirmUrl, site }) {
  const subject = 'Please confirm your subscription | Suraj Prakash';
  const text = `Hello,

Please confirm that you'd like to receive an email when I publish new articles, research and other work on ${site}.

Confirm your subscription: ${confirmUrl}

If you didn't ask for this, ignore this email and you won't hear from me again.

Suraj Prakash`;
  const html = layout({
    preheader: 'Confirm your subscription to updates from Suraj Prakash',
    bodyHtml: `<p style="margin:0 0 16px;">Hello,</p>
<p style="margin:0 0 16px;">Please confirm that you’d like to receive an email when I publish new articles, research and other work on my website.</p>
${button(confirmUrl, 'Confirm subscription')}
<p style="margin:0 0 16px;font-size:14px;color:#635b54;">Or paste this link into your browser:<br><a href="${esc(confirmUrl)}" style="color:#a84a37;word-break:break-all;">${esc(confirmUrl)}</a></p>
<p style="margin:0;">Suraj Prakash</p>`,
    footerHtml: 'You received this because this address was entered on my website. If that wasn’t you, ignore this email and nothing more will be sent.',
  });
  return { subject, text, html };
}

const SUBJECTS = {
  research: 'New Research Published | Suraj Prakash',
  article: 'New Article Published | Suraj Prakash',
  linkedin: 'New LinkedIn Post | Suraj Prakash',
  book: 'New Book Published | Suraj Prakash',
};
const NOUNS = { research: 'a new research update', article: 'a new article', linkedin: 'a new LinkedIn post', book: 'a new book' };
const READ = { research: 'Read the full research', article: 'Read the full article', linkedin: 'Read the post', book: 'See the book' };

export function notificationEmail({ item, unsubscribeUrl }) {
  const kind = SUBJECTS[item.kind] ? item.kind : 'article';
  const subject = SUBJECTS[kind];
  const where = kind === 'linkedin' ? 'on LinkedIn' : 'on my portfolio website';
  const summary = String(item.summary || '').trim();
  const text = `Hello,

I've published ${NOUNS[kind]} ${where}.

${item.title}

${summary ? `${summary}\n\n` : ''}${READ[kind]}: ${item.url}

Thank you for following my work.

Suraj Prakash

---
Unsubscribe: ${unsubscribeUrl}`;
  const html = layout({
    preheader: item.title,
    bodyHtml: `<p style="margin:0 0 16px;">Hello,</p>
<p style="margin:0 0 16px;">I’ve published ${esc(NOUNS[kind])} ${esc(where)}.</p>
<h1 style="margin:0 0 12px;font:600 24px/1.25 Georgia,'Times New Roman',serif;color:#1d1916;">${esc(item.title)}</h1>
${summary ? `<p style="margin:0 0 8px;">${esc(summary)}</p>` : ''}
${button(item.url, READ[kind])}
<p style="margin:0 0 4px;">Thank you for following my work.</p>
<p style="margin:0;">Suraj Prakash</p>`,
    footerHtml: `You’re receiving this because you subscribed to updates from Suraj Prakash. <a href="${esc(unsubscribeUrl)}" style="color:#635b54;">Unsubscribe</a> with one click.`,
  });
  return { subject, text, html };
}

// For the email check in Book Management: is a key set, and what does Resend
// say about the sending domain? (A key limited to sending can't list domains;
// that is reported as such, not as an error.)
export async function emailStatus() {
  const key = env('RESEND_API_KEY');
  const from = env('EMAIL_FROM', 'Suraj Prakash <updates@surajpmportfolio.com>');
  const out = { context: deployContext(), keySet: Boolean(key), from, domains: null, note: '' };
  if (!key) { out.note = 'RESEND_API_KEY is not available to the functions of this deploy.'; return out; }
  try {
    const res = await fetch('https://api.resend.com/domains', { headers: { Authorization: `Bearer ${key}` } });
    const data = await res.json().catch(() => ({}));
    if (res.ok) out.domains = (data.data || []).map((d) => ({ name: d.name, status: d.status }));
    else out.note = `Resend answered HTTP ${res.status}: ${data?.message || data?.name || ''}`.trim();
  } catch (err) { out.note = `Could not reach Resend: ${err.message}`; }
  return out;
}
