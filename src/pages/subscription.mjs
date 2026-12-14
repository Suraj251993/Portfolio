import { html } from '../lib/html.mjs';

// Pages for the email subscription: after confirming, when a link doesn't
// work, and the unsubscribe page (its button posts to /api/unsubscribe, so
// email link scanners can't unsubscribe anyone by opening the link).

const page = (ctx, { id, title, lead, extra = '', scripts }) => ({
  id, current: '', title, canonical: id, noindex: true, noSubscribe: true, scripts,
  body: html`
<section class="band band--clay simple" aria-labelledby="page-title">
  <div class="wrap">
    <h1 class="h-page" id="page-title">${title}</h1>
    <p class="lead mt-2" data-sub-lead>${lead}</p>
    ${extra}
    <div class="actions" data-sub-actions>
      <a class="btn" href="${ctx.href('')}">Back to the home page</a>
      <a class="btn btn--ghost" href="${ctx.href('blog')}">Read the blog</a>
    </div>
  </div>
</section>`,
});

export const subscribed = (ctx) => page(ctx, {
  id: 'subscribed',
  title: 'You’re subscribed',
  lead: 'Thank you. You’ll get an email when I publish new articles, research and other work. Every email has a link to unsubscribe.',
});

export const subscriptionProblem = (ctx) => page(ctx, {
  id: 'subscription-problem',
  title: 'That link didn’t work',
  lead: 'The confirmation link may be incomplete, or the subscription was cancelled. You can subscribe again from any page of the site.',
});

export const unsubscribePage = (ctx) => page(ctx, {
  id: 'unsubscribe',
  title: 'Unsubscribe',
  lead: 'Stop receiving emails when I publish something new.',
  scripts: ['assets/js/unsubscribe.js'],
  extra: html`<form class="unsub" data-unsubscribe hidden>
      <button class="btn" type="submit">Unsubscribe</button>
      <p class="form__status" role="status" aria-live="polite" data-unsub-status></p>
    </form>
    <noscript><p class="lead">Unsubscribing needs JavaScript. Or reply to any of my emails and ask, and I’ll remove you.</p></noscript>`,
});
