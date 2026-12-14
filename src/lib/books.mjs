// Books for the public Books page. The books themselves are managed in
// Book Management (/admin/books) and stored by the site's functions, so they
// change without a build. The build only puts in a copy of the current list,
// so the page reads well without JavaScript and for search engines;
// assets/js/books.js then loads the latest list when the page opens.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { html, raw } from './html.mjs';
import { icon } from './components.mjs';

// A description is plain text: paragraphs separated by a blank line, and
// lines starting with "•" shown as a list.
export function descriptionBlocks(text) {
  return String(text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const lines = p.split('\n').map((l) => l.trim()).filter(Boolean);
    const out = [];
    let list = null;
    for (const l of lines) {
      if (/^[•·*-]\s+/.test(l)) {
        if (!list) { list = []; out.push({ list }); }
        list.push(l.replace(/^[•·*-]\s+/, ''));
      } else {
        list = null;
        out.push({ p: l });
      }
    }
    return out;
  });
}

const renderBlock = (block) => block.map((b) => (b.list ? html`<ul>${b.list.map((i) => html`<li>${i}</li>`)}</ul>` : html`<p>${b.p}</p>`));

export const safeBuyUrl = (u) => {
  try { const x = new URL(u); return x.protocol === 'https:' ? x.toString() : ''; } catch { return ''; }
};
export const buyLabel = (u) => (/(^|\.)amazon\./i.test((() => { try { return new URL(u).hostname; } catch { return ''; } })()) ? 'Buy on Amazon' : 'Buy the book');

export function bookCard(ctx, b, i) {
  const blocks = descriptionBlocks(b.description);
  const [first, ...rest] = blocks;
  const buy = safeBuyUrl(b.purchaseUrl);
  const coverSrc = b.cover?.url ? (b.cover.url.startsWith('/') ? ctx.asset(b.cover.url.slice(1)) : b.cover.url) : '';
  return html`<li class="bk" id="${b.slug}">
    <figure class="bk__cover">
      ${coverSrc ? html`<img src="${coverSrc}" width="${b.cover.width}" height="${b.cover.height}" alt="Cover of ${b.title} by ${b.author}" decoding="async"${i > 0 ? raw(' loading="lazy"') : ''}>` : ''}
    </figure>
    <div class="bk__text">
      <h2 class="bk__title">${b.title}</h2>
      ${b.subtitle ? html`<p class="bk__subtitle">${b.subtitle}</p>` : ''}
      <p class="bk__author">${b.author}</p>
      <div class="prose bk__desc">${first ? renderBlock(first) : ''}</div>
      ${rest.length ? html`<details class="bk__more"><summary><span class="bk__more-open">Read more</span><span class="bk__more-close">Show less</span></summary><div class="prose bk__desc">${rest.map(renderBlock)}</div></details>` : ''}
      <div class="actions bk__buy">${buy
        ? html`<a class="btn" href="${buy}" target="_blank" rel="noopener noreferrer">${buyLabel(buy)}${icon('external')}<span class="visually-hidden"> (opens in a new tab)</span></a>`
        : html`<span class="bk__soon">Purchase link coming soon</span>`}</div>
    </div>
  </li>`;
}

// The current published books, for the copy in the page. Asks the live site
// first; if the books service isn't there yet (before the first deploy that
// includes it) or there is no site address (local and preview builds), the
// initial records from content/books-seed are used.
export async function loadBooksForBuild(root, siteUrl) {
  const seedFile = JSON.parse(readFileSync(join(root, 'content/books-seed/books.json'), 'utf8'));
  const fromSeed = () => seedFile.books.filter((b) => b.status === 'published').sort((a, b) => a.order - b.order).map((b) => ({
    ...b, id: b.slug, cover: { url: `/books-seed/${b.cover}`, ...(seedSizes[b.cover] || {}) },
  }));
  if (!siteUrl || process.env.BOOKS_FROM_SEED === '1') return { books: fromSeed(), source: 'seed' };
  try {
    const res = await fetch(`${siteUrl.replace(/\/+$/, '')}/api/books`, { signal: AbortSignal.timeout(8000) });
    if (res.status === 404) return { books: fromSeed(), source: 'seed (books service not live yet)' };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { books: data.books || [], source: 'live' };
  } catch (err) {
    console.log(`Note: couldn't load the books from the live site (${err.message}); the Books page loads them when it opens.`);
    return { books: [], source: 'none' };
  }
}

// Pixel sizes of the original seed covers, so the page reserves their space.
const seedSizes = {};
export function readSeedSizes(root, inspect) {
  const seedFile = JSON.parse(readFileSync(join(root, 'content/books-seed/books.json'), 'utf8'));
  for (const b of seedFile.books) seedSizes[b.cover] = inspect(readFileSync(join(root, 'content/books-seed/covers', b.cover)));
}
