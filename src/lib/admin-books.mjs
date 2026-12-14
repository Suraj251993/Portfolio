// Book Management at /admin/books: a page beside the content manager, using
// the same GitHub sign-in. Decap CMS can't host custom pages, so this page is
// separate, and a "Book Management" link is added to the content manager's
// top bar by book-management-link.js. Changes save straight to the books
// service: no commit, no build.

import { esc } from './html.mjs';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

export function adminBooksPage(site) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="robots" content="noindex, nofollow">
<title>Book Management | ${esc(site.name)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
@font-face{font-family:"Newsreader";src:url("/fonts/newsreader-roman.woff2") format("woff2");font-weight:300 700;font-style:normal;font-display:swap}
@font-face{font-family:"Schibsted Grotesk";src:url("/fonts/schibsted-grotesk.woff2") format("woff2");font-weight:400 700;font-style:normal;font-display:swap}
@font-face{font-family:"JetBrains Mono";src:url("/fonts/jetbrains-mono.woff2") format("woff2");font-weight:400 600;font-style:normal;font-display:swap}
</style>
<link rel="stylesheet" href="/assets/css/site.css">
</head>
<body class="bm-page">
<header class="bm-bar">
  <div class="wrap bm-bar__inner">
    <a class="wordmark" href="/">${esc(site.name)}</a>
    <nav class="bm-bar__nav" aria-label="Admin">
      <a href="/admin/">Content manager</a>
      <a href="/admin/books/" aria-current="page">Book Management</a>
      <a href="/books" target="_blank" rel="noopener">View Books page ↗</a>
    </nav>
  </div>
</header>
<main id="main" class="band band--paper bm">
  <div class="wrap">
    <p class="kicker-mono">// Admin</p>
    <h1 class="h-page bm__title">Book Management</h1>

    <div class="bm-signin" data-bm-signin hidden>
      <p class="lead">Sign in to the content manager first, then come back to this page.</p>
      <div class="actions mt-2"><a class="btn" href="/admin/">Open the content manager</a></div>
    </div>

    <div data-bm-app hidden>
      <div class="bm-toolbar">
        <p class="small muted bm-who" data-bm-who></p>
        <button class="btn" type="button" data-bm-add>Add a new book</button>
      </div>
      <p class="form__status bm-status" role="status" aria-live="polite" data-bm-status></p>

      <form class="form bm-form" data-bm-form hidden novalidate>
        <h2 class="h-item" data-bm-form-title>Add a new book</h2>
        <div class="form__row">
          <div class="field"><label for="bm-title">Book title</label><input id="bm-title" name="title" required maxlength="200" autocomplete="off"><p class="field__error" data-error="title"></p></div>
          <div class="field"><label for="bm-subtitle">Subtitle <span class="opt">(optional)</span></label><input id="bm-subtitle" name="subtitle" maxlength="300" autocomplete="off"><p class="field__error" data-error="subtitle"></p></div>
        </div>
        <div class="form__row">
          <div class="field"><label for="bm-author">Author name</label><input id="bm-author" name="author" maxlength="120" value="Suraj Prakash" autocomplete="off"><p class="field__error" data-error="author"></p></div>
          <div class="field"><label for="bm-order">Display order</label><input id="bm-order" name="order" type="number" min="1" step="1" inputmode="numeric"><p class="small muted">1 shows first. Leave empty to add at the end.</p><p class="field__error" data-error="order"></p></div>
        </div>
        <div class="field bm-cover-field">
          <label for="bm-cover">Book cover</label>
          <div class="bm-cover">
            <img class="bm-cover__preview" alt="" data-bm-preview hidden>
            <div>
              <input id="bm-cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp">
              <p class="small muted">The original cover as a JPEG, PNG or WebP, under 4 MB. It is shown exactly as uploaded, never cropped. Choosing a new file replaces the current cover when you save.</p>
            </div>
          </div>
          <p class="field__error" data-error="cover"></p>
        </div>
        <div class="field"><label for="bm-description">Short description</label><textarea id="bm-description" name="description" rows="10" maxlength="10000"></textarea><p class="small muted">Leave a blank line between paragraphs. The first paragraph shows on the Books page and the rest opens with “Read more”. Lines starting with • become a list.</p><p class="field__error" data-error="description"></p></div>
        <div class="field"><label for="bm-url">Purchase URL</label><input id="bm-url" name="purchaseUrl" type="url" inputmode="url" placeholder="https://www.amazon.com/dp/…" maxlength="2000" autocomplete="off"><p class="small muted" data-bm-url-check></p><p class="field__error" data-error="purchaseUrl"></p></div>
        <fieldset class="field bm-status-field">
          <legend>Publication status</legend>
          <label class="bm-radio"><input type="radio" name="status" value="draft" checked> Draft <span class="opt">(only visible here)</span></label>
          <label class="bm-radio"><input type="radio" name="status" value="published"> Published <span class="opt">(on the Books page)</span></label>
          <p class="field__error" data-error="status"></p>
        </fieldset>
        <div class="form__foot">
          <div class="actions">
            <button class="btn" type="submit" data-bm-save>Save book</button>
            <button class="btn btn--ghost" type="button" data-bm-cancel>Cancel</button>
          </div>
        </div>
      </form>

      <div class="bm-list-wrap">
        <table class="bm-table" data-bm-table>
          <caption class="visually-hidden">All books, in display order</caption>
          <thead><tr><th scope="col">Order</th><th scope="col">Cover</th><th scope="col">Title</th><th scope="col">Status</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
          <tbody data-bm-rows></tbody>
        </table>
        <p class="muted" data-bm-empty hidden>No books yet. Use “Add a new book”.</p>
      </div>

      <section class="bm-email" aria-labelledby="bm-email-title">
        <h2 class="h-item" id="bm-email-title">Email check</h2>
        <p class="small muted">Checks the email settings for subscriptions and notifications, and sends a test email.</p>
        <p class="bm-email__status" data-bm-email-status>Checking…</p>
        <form class="bm-email__form" data-bm-email-form novalidate>
          <label class="visually-hidden" for="bm-test-to">Send a test email to</label>
          <input id="bm-test-to" name="to" type="email" placeholder="you@example.com" autocomplete="email">
          <button class="btn btn--ghost" type="submit">Send test email</button>
        </form>
        <p class="form__status" role="status" aria-live="polite" data-bm-email-result></p>
      </section>
    </div>
  </div>
</main>
<script src="/admin/books/books-admin.js" defer></script>
</body>
</html>
`;
}

// Adds "Book Management" to the content manager's top bar, next to its own
// links. If Decap's layout ever changes and the bar can't be found, a small
// fixed link is shown instead, so the page is always reachable.
export function adminLinkScript() {
  return `(() => {
  'use strict';
  const HREF = '/admin/books/';
  const place = () => {
    if (document.querySelector('[data-book-management="nav"]')) return true;
    const anchor = document.querySelector('a[href="#/collections"], a[href$="#/collections"]');
    if (!anchor || !anchor.parentElement) return false;
    const link = anchor.cloneNode(false);
    link.removeAttribute('aria-current');
    link.className = anchor.className.split(' ').filter((c) => !/active/i.test(c)).join(' ');
    link.href = HREF;
    link.textContent = 'Book Management';
    link.setAttribute('data-book-management', 'nav');
    anchor.after(link);
    const pill = document.querySelector('[data-book-management="fallback"]');
    if (pill) pill.remove();
    return true;
  };
  const fallback = () => {
    if (document.querySelector('[data-book-management]')) return;
    const a = document.createElement('a');
    a.href = HREF;
    a.textContent = 'Book Management';
    a.setAttribute('data-book-management', 'fallback');
    a.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:9999;padding:10px 16px;border-radius:999px;background:#1d1916;color:#fff;font:600 13px/1.2 system-ui,sans-serif;text-decoration:none;box-shadow:0 2px 8px rgba(0,0,0,.25)';
    document.body.appendChild(a);
  };
  const obs = new MutationObserver(() => { place(); });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(() => { if (!place()) fallback(); }, 6000);
})();
`;
}
