/* The Books page: loads the latest published books from the books service,
   so changes made in Book Management show without rebuilding the site. The
   page already contains a copy from the last build; this replaces it. */
(() => {
  'use strict';
  const root = document.querySelector('[data-books]');
  if (!root || !window.fetch) return;
  const list = root.querySelector('[data-books-list]');
  const status = root.querySelector('[data-books-status]');

  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v);
    kids.flat().forEach((k) => k !== null && k !== undefined && n.append(k));
    return n;
  };
  const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.toString() : ''; } catch { return ''; } };
  const isAmazon = (u) => { try { return /(^|\.)amazon\./i.test(new URL(u).hostname); } catch { return false; } };
  const ext = () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4');
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.6'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    svg.append(p);
    return svg;
  };

  // Same rules as src/lib/books.mjs: blank line = new paragraph, "•" lines = a list.
  const blocks = (text) => String(text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const out = [];
    let ul = null;
    p.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => {
      if (/^[•·*-]\s+/.test(l)) {
        if (!ul) { ul = el('ul'); out.push(ul); }
        ul.append(el('li', {}, l.replace(/^[•·*-]\s+/, '')));
      } else { ul = null; out.push(el('p', {}, l)); }
    });
    return out;
  });

  const card = (b, i) => {
    const [first, ...rest] = blocks(b.description);
    const buy = safeUrl(b.purchaseUrl);
    const img = b.cover && b.cover.url ? el('img', { src: b.cover.url, width: b.cover.width, height: b.cover.height, alt: `Cover of ${b.title} by ${b.author}`, decoding: 'async', loading: i > 0 ? 'lazy' : null }) : null;
    let more = null;
    if (rest.length) {
      more = el('details', { class: 'bk__more' },
        el('summary', {}, el('span', { class: 'bk__more-open' }, 'Read more'), el('span', { class: 'bk__more-close' }, 'Show less')),
        el('div', { class: 'prose bk__desc' }, rest.flat()));
    }
    const action = buy
      ? el('a', { class: 'btn', href: buy, target: '_blank', rel: 'noopener noreferrer' }, isAmazon(buy) ? 'Buy on Amazon' : 'Buy the book', ext(), el('span', { class: 'visually-hidden' }, ' (opens in a new tab)'))
      : el('span', { class: 'bk__soon' }, 'Purchase link coming soon');
    return el('li', { class: 'bk', id: b.slug },
      el('figure', { class: 'bk__cover' }, img),
      el('div', { class: 'bk__text' },
        el('h2', { class: 'bk__title' }, b.title),
        b.subtitle ? el('p', { class: 'bk__subtitle' }, b.subtitle) : null,
        el('p', { class: 'bk__author' }, b.author),
        el('div', { class: 'prose bk__desc' }, first || []),
        more,
        el('div', { class: 'actions bk__buy' }, action)));
  };

  fetch('/api/books', { headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((data) => {
      const books = Array.isArray(data.books) ? data.books : [];
      const open = new Set([...list.querySelectorAll('details[open]')].map((d) => d.closest('.bk')?.id));
      list.replaceChildren(...books.map(card));
      open.forEach((id) => { const d = id && document.getElementById(id)?.querySelector('details'); if (d) d.open = true; });
      status.hidden = books.length > 0;
      if (!books.length) status.textContent = 'New books are on their way. Check back soon.';
      if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    })
    .catch(() => {
      // Keep the copy from the build. Only say something if there's nothing to show.
      if (!list.children.length) { status.hidden = false; status.textContent = 'The books couldn’t be loaded just now. Please try again in a moment.'; }
    });
})();
