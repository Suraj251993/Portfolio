# Books, Book Management and email updates

Three features that run without a build:

| Feature | Where | Stored in |
|---|---|---|
| Books page | `/books`, linked in the main navigation | Netlify Blobs (store `books`, covers in `book-covers`) |
| Book Management | `/admin/books`, also linked from the content manager at `/admin` | same |
| Email updates | a small card on every page, plus `/subscribed`, `/unsubscribe` | Netlify Blobs (`subscribers`, `notifications`) |

They run as Netlify Functions in `netlify/functions/` (served under `/api/…`). The rest of the site is unchanged: still static pages, still built from `content/`.

## Managing books

1. Open `/admin` and sign in with GitHub as usual.
2. Click **Book Management** in the top bar (or open `/admin/books`).
3. **Add a new book**: title, subtitle (optional), cover, author (defaults to Suraj Prakash), description, purchase URL, Draft or Published, and display order.
4. **Save.** A published book appears on `/books` within about 30 seconds. No commit, no Netlify build, no credits used.

In the list you can edit, publish or unpublish, delete (after a confirmation) and move books up or down. Replacing the cover deletes the old file.

**Descriptions:** leave a blank line between paragraphs. The first paragraph shows on the Books page and the rest opens with “Read more”. Lines starting with `•` become a list.

**Rules the server enforces:** only GitHub accounts that can push to this repository can change books. Covers must be JPEG, PNG or WebP under 4 MB (checked by the file's contents, not its name). Purchase links must be complete `https://` addresses. A book can only be published with a description, a purchase link and a cover. Drafts and their covers are never returned to visitors.

**The first five books** come from `content/books-seed/` (the content brief's text, original covers and Amazon links). They are copied into the books store the first time it is used, once per site: production after merging, and each deploy preview into its own separate store. After that, Book Management is the only place books change. Deleting them all does not bring them back.

**The Books page without JavaScript / for search engines:** each build puts a copy of the current published books into `/books`. The page then loads the latest list when it opens.

## Email updates

**Signing up:** the card appears once per visit after 20 seconds or half way down a page. Closing it hides it for 30 days in that browser; subscribing hides it for good. Signing up stores the address as *pending* and sends a confirmation link. Only confirmed subscribers get emails. Every email has an unsubscribe link and the one-click unsubscribe header that Gmail and others show.

**Spam protection:** a hidden field bots fill in, a minimum time on the form, and at most 5 sign-up attempts per IP address per hour. Repeating a sign-up never creates a second record, and the confirmation is re-sent at most every 10 minutes.

**What triggers an email:** after each **production** deploy, Netlify runs `deploy-succeeded`. It reads `/notify-manifest.json` from the deploy (published blog posts dated today or earlier, research papers, visible LinkedIn posts) and announces only items it hasn't seen before. A book published for the first time in Book Management is announced too.

- Drafts and scheduled posts are not in the list, so they never trigger an email (a scheduled post is announced on the day it goes live).
- Editing something keeps its ID, so it is never announced again. Redeploys and rebuilds find nothing new.
- Deploy previews and branch deploys never send notifications.
- The first time this runs, everything already on the site is recorded without sending, so subscribers don't get the back catalogue. The five initial books aren't announced either.
- Each email is claimed in the store before sending and sent with an idempotency key, so no subscriber gets the same email twice, even if two runs overlap or a send is retried. Failed sends are retried up to 3 times.
- Resend's free plan sends 100 emails a day. The sender stops at 90 (keeping 10 for confirmation emails) and a daily run at 09:30 Kuala Lumpur time carries on with the rest.

The blog post's category decides the subject line: Research or Analysis → “New Research Published | Suraj Prakash”, anything else → “New Article Published | Suraj Prakash”. Papers use the research subject, LinkedIn posts “New LinkedIn Post”, books “New Book Published”.

## Settings (Netlify → Project configuration → Environment variables)

| Variable | Needed | What it does |
|---|---|---|
| `RESEND_API_KEY` | Yes, to send email | Resend API key. Without it, emails are only written to the function log (useful for local testing). |
| `EMAIL_FROM` | No | Sender. Default `Suraj Prakash <updates@surajpmportfolio.com>`; the domain must be verified in Resend. |
| `EMAIL_REPLY_TO` | No | Where replies go. |
| `EMAIL_DAILY_LIMIT` | No | Default 100 (Resend free plan). Raise it on a paid plan. |
| `EMAIL_CONFIRM_RESERVE` | No | Sends kept back each day for confirmations. Default 10. |
| `SITE_URL` | No | Already used by the build. Also used for links in emails. |

No secrets are in the code or the browser. The browser only ever holds the GitHub sign-in the content manager already uses.

## Trying it locally

```bash
npm install
npx netlify-cli dev            # site, functions and a local Blobs store on http://localhost:8888
```

With `netlify dev`, the functions use separate `dev-…` stores. Set `ADMIN_DEV_TOKEN=some-long-text` in your shell to use Book Management without GitHub: in the browser console on `/admin/books`, run `localStorage.setItem('decap-cms-user', JSON.stringify({ token: 'some-long-text' }))` and reload. That token is ignored everywhere except local development. Without `RESEND_API_KEY`, confirmation emails are printed in the terminal; open the link from there.

`npm test` runs the tests for the books rules, sign-in checks, subscriptions and the no-duplicate notification rules.

## Costs

Netlify Functions and Blobs are included in the Free plan; function time uses credits at 10 per GB-hour, so normal use here is a few credits a month. Book changes use no deploy credits. Resend's free plan: 3,000 emails a month, 100 a day.
