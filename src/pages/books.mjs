import { html } from '../lib/html.mjs';
import { breadcrumbLd } from '../lib/seo.mjs';
import { bookCard, safeBuyUrl } from '../lib/books.mjs';

export default function books(ctx) {
  const { site, data } = ctx;
  const list = data.publishedBooks || [];

  const body = html`
<section class="band band--clay page-head" aria-labelledby="page-title">
  <div class="wrap">
    <div class="grid page-head__grid">
      <div class="page-head__title">
        <p class="kicker-mono">// Books</p>
        <h1 class="h-page" id="page-title">Books</h1>
        <p class="lead">Books by ${site.name}, available on Amazon.</p>
      </div>
    </div>
  </div>
</section>

<section class="band band--paper" aria-label="Books">
  <div class="wrap" data-books>
    <ul class="bk-list" role="list" data-books-list>${list.map((b, i) => bookCard(ctx, b, i))}</ul>
    <p class="bk-status" role="status" aria-live="polite" data-books-status${list.length ? ' hidden' : ''}>${list.length ? '' : 'Loading the books…'}</p>
    <noscript>${list.length ? '' : html`<p class="bk-status">The books list needs JavaScript. You can also find the books on Amazon by searching for ${site.name}.</p>`}</noscript>
  </div>
</section>`;

  return {
    id: 'books',
    current: 'books',
    title: 'Books',
    canonical: 'books',
    description: `Books by ${site.name}, with a short description of each and a link to buy it on Amazon.`,
    scripts: ['assets/js/books.js'],
    jsonLd: [breadcrumbLd(ctx, [['Home', ''], ['Books', 'books']]), list.length ? {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: list.map((b, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Book',
          name: b.subtitle ? `${b.title}: ${b.subtitle}` : b.title,
          author: { '@type': 'Person', name: b.author },
          ...(safeBuyUrl(b.purchaseUrl) ? { url: safeBuyUrl(b.purchaseUrl) } : {}),
        },
      })),
    } : null].filter(Boolean),
    body,
  };
}
