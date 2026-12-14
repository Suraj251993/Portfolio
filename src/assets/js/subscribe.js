/* Email updates: a small, non-blocking card in the corner of the page.
   - Appears once per visit, after 20 seconds or half way down the page.
   - Closing it keeps it away for 30 days; subscribing keeps it away for good
     (remembered in this browser's local storage, no cookies).
   - Never shown to visitors who prefer it not to move about, beyond a fade. */
(() => {
  'use strict';
  const KEY = 'sp-subscribe';
  const SESSION = 'sp-subscribe-shown';
  const DAY = 86400000;
  let state = null;
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
  if (state && (state.done || (state.closed && Date.now() - state.closed < 30 * DAY))) return;
  try { if (sessionStorage.getItem(SESSION)) return; } catch { /* private mode: show once per page */ }
  if (!window.fetch || location.pathname.startsWith('/admin')) return;

  const remember = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } };
  let shown = false;
  let openedAt = 0;

  function build() {
    const box = document.createElement('section');
    box.className = 'sub';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'false');
    box.setAttribute('aria-labelledby', 'sub-title');
    box.innerHTML = `
<button class="sub__close" type="button" aria-label="Close">×</button>
<h2 class="sub__title" id="sub-title">Stay Updated with My Latest Work</h2>
<p class="sub__text">Subscribe to receive updates whenever I publish new articles, industry research, insights and professional content related to AdTech, MarTech, OOH, DOOH and emerging technology.</p>
<form class="sub__form" novalidate>
  <label class="visually-hidden" for="sub-email">Email address</label>
  <input id="sub-email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required maxlength="254">
  <div class="sub__hp" aria-hidden="true"><label for="sub-website">Leave this empty</label><input id="sub-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
  <button class="btn" type="submit">Subscribe</button>
</form>
<p class="sub__msg" role="status" aria-live="polite"></p>
<p class="sub__privacy">I’ll only use your email to send these updates. You’ll be asked to confirm, and every email has a one-click unsubscribe link.</p>`;
    document.body.append(box);
    const form = box.querySelector('form');
    const input = form.elements.email;
    const msg = box.querySelector('.sub__msg');
    const btn = form.querySelector('button');
    const close = () => {
      box.classList.remove('is-in');
      setTimeout(() => box.remove(), 250);
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => { if (e.key === 'Escape') { remember({ closed: Date.now() }); close(); } };
    document.addEventListener('keydown', onKey);
    box.querySelector('.sub__close').addEventListener('click', () => { remember({ closed: Date.now() }); close(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.dataset.tone = '';
      const email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        msg.dataset.tone = 'error';
        msg.textContent = 'Please enter a valid email address.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      input.removeAttribute('aria-invalid');
      btn.disabled = true;
      msg.textContent = 'Subscribing…';
      try {
        const res = await fetch('/api/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, website: form.elements.website.value, elapsed: Date.now() - openedAt }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again later.');
        remember({ done: Date.now() });
        msg.dataset.tone = 'ok';
        msg.textContent = data.message;
        form.hidden = true;
      } catch (err) {
        msg.dataset.tone = 'error';
        msg.textContent = err.message;
        btn.disabled = false;
      }
    });
    return box;
  }

  function show() {
    if (shown || document.querySelector('.site-nav.is-open')) return;
    shown = true;
    window.removeEventListener('scroll', onScroll);
    try { sessionStorage.setItem(SESSION, '1'); } catch { /* ignore */ }
    const box = build();
    openedAt = Date.now();
    requestAnimationFrame(() => box.classList.add('is-in'));
  }
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    if (h > 0 && scrollY / h > 0.5) show();
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  setTimeout(show, 20000);
})();
