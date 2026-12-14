/* Book Management (/admin/books). Uses the content manager's GitHub sign-in;
   every change is checked again on the server (netlify/functions/admin-books.mjs). */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const API = '/api/admin/books';
  const MAX_BYTES = 4 * 1024 * 1024;

  const signin = $('[data-bm-signin]');
  const app = $('[data-bm-app]');
  const status = $('[data-bm-status]');
  const form = $('[data-bm-form]');
  const rows = $('[data-bm-rows]');
  const table = $('[data-bm-table]');
  const empty = $('[data-bm-empty]');
  const preview = $('[data-bm-preview]');
  const urlCheck = $('[data-bm-url-check]');

  let token = '';
  try { token = (JSON.parse(localStorage.getItem('decap-cms-user') || 'null') || {}).token || ''; } catch { token = ''; }
  if (!token) { signin.hidden = false; return; }

  let books = [];
  let editing = null; // book id, or null when adding
  const thumbs = new Map(); // cover key -> object URL

  const say = (msg, tone = 'ok') => { status.dataset.tone = tone; status.textContent = msg; };
  const clearSay = () => { status.textContent = ''; delete status.dataset.tone; };

  async function api(path, opts = {}) {
    const res = await fetch(path, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { app.hidden = true; signin.hidden = false; $('.lead', signin).textContent = data.error || 'Your sign-in has expired. Open the content manager, sign in again, then come back.'; }
    if (!res.ok || data.ok === false) throw Object.assign(new Error(data.error || `The request failed (${res.status}).`), { fields: data.fields });
    return data;
  }

  async function thumb(b) {
    if (!b.cover) return '';
    if (thumbs.has(b.cover.key)) return thumbs.get(b.cover.key);
    try {
      const res = await fetch(b.coverUrl, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return '';
      const url = URL.createObjectURL(await res.blob());
      thumbs.set(b.cover.key, url);
      return url;
    } catch { return ''; }
  }

  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((k) => k && n.append(k));
    return n;
  };

  function render() {
    rows.replaceChildren();
    empty.hidden = books.length > 0;
    table.hidden = books.length === 0;
    books.forEach((b, i) => {
      const img = el('img', { class: 'bm-thumb', alt: '', width: 48, height: 72 });
      thumb(b).then((u) => { if (u) img.src = u; });
      const published = b.status === 'published';
      rows.append(el('tr', {},
        el('td', { class: 'bm-order' },
          el('span', { class: 'tnum', text: String(b.order) }),
          el('span', { class: 'bm-move' },
            el('button', { type: 'button', class: 'bm-icon', 'aria-label': `Move ${b.title} up`, disabled: i === 0, onclick: () => move(i, -1), text: '↑' }),
            el('button', { type: 'button', class: 'bm-icon', 'aria-label': `Move ${b.title} down`, disabled: i === books.length - 1, onclick: () => move(i, 1), text: '↓' }))),
        el('td', {}, b.cover ? img : el('span', { class: 'small muted', text: 'No cover' })),
        el('td', {}, el('strong', { text: b.title }), b.subtitle ? el('div', { class: 'small muted', text: b.subtitle }) : null,
          b.purchaseUrl ? null : el('div', { class: 'small bm-warn', text: 'No purchase link' })),
        el('td', {}, el('span', { class: `bm-pill ${published ? 'bm-pill--on' : ''}`, text: published ? 'Published' : 'Draft' })),
        el('td', { class: 'bm-actions' },
          el('button', { type: 'button', class: 'btn btn--small btn--ghost', onclick: () => openForm(b), text: 'Edit' }),
          el('button', { type: 'button', class: 'btn btn--small btn--ghost', onclick: () => setStatus(b, published ? 'draft' : 'published'), text: published ? 'Unpublish' : 'Publish' }),
          el('button', { type: 'button', class: 'btn btn--small btn--ghost bm-danger', onclick: () => remove(b), text: 'Delete' }))));
    });
  }

  async function load() {
    const data = await api(API);
    books = data.books;
    $('[data-bm-who]').textContent = data.user ? `Signed in as ${data.user}. Changes appear on the Books page within about 30 seconds.` : 'Changes appear on the Books page within about 30 seconds.';
    render();
  }

  // ---------- Form ----------

  const setErrors = (fields = {}) => {
    form.querySelectorAll('[data-error]').forEach((p) => { p.textContent = fields[p.dataset.error] || ''; });
    form.querySelectorAll('input, textarea').forEach((i) => i.removeAttribute('aria-invalid'));
    Object.keys(fields).forEach((k) => { const i = form.elements[k]; if (i && i.setAttribute) i.setAttribute('aria-invalid', 'true'); });
    const first = Object.keys(fields)[0];
    if (first && form.elements[first]?.focus) form.elements[first].focus();
  };

  function checkUrl() {
    const v = form.elements.purchaseUrl.value.trim();
    if (!v) { urlCheck.textContent = ''; return; }
    try {
      const u = new URL(v);
      if (u.protocol !== 'https:') throw new Error();
      urlCheck.textContent = `Opens ${u.hostname} in a new tab. `;
      urlCheck.append(el('a', { href: u.toString(), target: '_blank', rel: 'noopener noreferrer', text: 'Test this link ↗' }));
    } catch {
      urlCheck.textContent = 'This doesn’t look like a complete https:// address yet.';
    }
  }

  async function openForm(b = null) {
    editing = b ? b.id : null;
    clearSay();
    setErrors();
    form.reset();
    $('[data-bm-form-title]').textContent = b ? `Edit “${b.title}”` : 'Add a new book';
    form.elements.title.value = b?.title || '';
    form.elements.subtitle.value = b?.subtitle || '';
    form.elements.author.value = b?.author || 'Suraj Prakash';
    form.elements.description.value = b?.description || '';
    form.elements.purchaseUrl.value = b?.purchaseUrl || '';
    form.elements.order.value = b ? b.order : '';
    form.querySelector(`input[name="status"][value="${b?.status === 'published' ? 'published' : 'draft'}"]`).checked = true;
    preview.hidden = true;
    if (b?.cover) { const u = await thumb(b); if (u) { preview.src = u; preview.hidden = false; } }
    checkUrl();
    form.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    form.elements.title.focus({ preventScroll: true });
  }

  form.elements.cover.addEventListener('change', () => {
    const f = form.elements.cover.files[0];
    setErrors();
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setErrors({ cover: 'Choose a JPEG, PNG or WebP image.' }); form.elements.cover.value = ''; return; }
    if (f.size > MAX_BYTES) { setErrors({ cover: `This image is ${(f.size / 1048576).toFixed(1)} MB. Use one under 4 MB.` }); form.elements.cover.value = ''; return; }
    preview.src = URL.createObjectURL(f);
    preview.hidden = false;
  });
  form.elements.purchaseUrl.addEventListener('input', checkUrl);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setErrors();
    const fd = new FormData(form);
    if (!form.elements.cover.files[0]) fd.delete('cover');
    const save = $('[data-bm-save]');
    save.disabled = true;
    say('Saving…', 'draft');
    try {
      const data = await api(editing ? `${API}/${editing}` : API, { method: editing ? 'PUT' : 'POST', body: fd });
      form.hidden = true;
      await load();
      say(`Saved “${data.book.title}”${data.book.status === 'published' ? '. It is on the Books page.' : ' as a draft. It is not on the Books page.'}`);
    } catch (err) {
      setErrors(err.fields);
      say(err.message, 'error');
    } finally {
      save.disabled = false;
    }
  });

  $('[data-bm-cancel]').addEventListener('click', () => { form.hidden = true; clearSay(); });
  $('[data-bm-add]').addEventListener('click', () => openForm(null));

  // ---------- Row actions ----------

  async function setStatus(b, next) {
    say('Saving…', 'draft');
    try {
      await api(`${API}/${b.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: next }) });
      await load();
      say(next === 'published' ? `“${b.title}” is published.` : `“${b.title}” is now a draft and is off the Books page.`);
    } catch (err) {
      say(err.fields ? `${err.message} ${Object.values(err.fields).join(' ')}` : err.message, 'error');
    }
  }

  async function remove(b) {
    // A native confirmation, so a book can't be deleted by one stray click.
    if (!window.confirm(`Delete “${b.title}”?\n\nThe book and its cover are removed for good. This can’t be undone.`)) return;
    say('Deleting…', 'draft');
    try {
      await api(`${API}/${b.id}`, { method: 'DELETE' });
      await load();
      say(`Deleted “${b.title}”.`);
    } catch (err) { say(err.message, 'error'); }
  }

  async function move(i, dir) {
    const ids = books.map((b) => b.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try {
      const data = await api(`${API}/reorder`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) });
      books = data.books;
      render();
      say('Order saved.');
    } catch (err) { say(err.message, 'error'); }
  }

  // ---------- Email check ----------

  const emailStatus = $('[data-bm-email-status]');
  const emailResult = $('[data-bm-email-result]');
  async function checkEmail() {
    try {
      const d = await api(`${API}/email-check`);
      const parts = [];
      parts.push(d.keySet ? 'Resend API key: set.' : 'Resend API key: NOT available to this deploy.');
      parts.push(`Sender: ${d.from}.`);
      if (d.domains) parts.push(d.domains.length ? `Resend domains: ${d.domains.map((x) => `${x.name} (${x.status})`).join(', ')}.` : 'Resend has no domains on this account.');
      if (d.note) parts.push(d.note);
      parts.push(`Deploy: ${d.context}.`);
      emailStatus.textContent = parts.join(' ');
    } catch (err) { emailStatus.textContent = err.message; }
  }
  $('[data-bm-email-form]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const to = e.target.elements.to.value.trim();
    emailResult.dataset.tone = 'draft';
    emailResult.textContent = 'Sending…';
    try {
      const res = await fetch(`${API}/email-check`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ to }) });
      const d = await res.json().catch(() => ({}));
      if (!d.sent) throw new Error(d.error ? `Not sent. ${d.error}${d.status ? ` (Resend HTTP ${d.status})` : ''}` : 'Not sent.');
      emailResult.dataset.tone = 'ok';
      emailResult.textContent = d.test ? 'Test mode: no API key, so the email was only written to the log.' : `Sent (Resend id ${d.id}). Check the inbox and the spam folder.`;
    } catch (err) {
      emailResult.dataset.tone = 'error';
      emailResult.textContent = err.message;
    }
  });

  app.hidden = false;
  load().catch((err) => say(err.message, 'error'));
  checkEmail();
})();
