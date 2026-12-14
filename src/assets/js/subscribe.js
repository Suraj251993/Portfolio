/* Email updates.
   - A small card in the corner of every page, a few seconds after it opens.
   - Closing it hides it for 7 days in this browser; subscribing hides it for
     good (local storage, no cookies).
   - Any form marked data-subscribe-form (the home page has one) works the
     same way, and any [data-subscribe-open] button opens the card. */
(() => {
  'use strict';
  const KEY = 'sp-subscribe';
  const DAY = 86400000;
  const DELAY = 4000;
  if (!window.fetch || location.pathname.startsWith('/admin')) return;

  let state = null;
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
  const remember = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } };
  const quiet = () => Boolean(state && (state.done || (state.closed && Date.now() - state.closed < 7 * DAY)));

  // Sends a form's address. Shared by the card and the home page form.
  function wire(form, msg, onDone) {
    const input = form.querySelector('input[type="email"]');
    const btn = form.querySelector('button[type="submit"]');
    const hp = form.querySelector('input[name="website"]');
    const openedAt = Date.now();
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
          body: JSON.stringify({ email, website: hp ? hp.value : '', elapsed: Date.now() - openedAt }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again later.');
        state = { done: Date.now() };
        remember(state);
        msg.dataset.tone = 'ok';
        msg.textContent = data.message;
        form.hidden = true;
        if (onDone) onDone();
      } catch (err) {
        msg.dataset.tone = 'error';
        msg.textContent = err.message;
        btn.disabled = false;
      }
    });
  }

  let box = null;
  function show({ focus = false } = {}) {
    if (box) { if (focus) box.querySelector('input[type="email"]')?.focus(); return; }
    box = document.createElement('section');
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
    const el = box;
    const close = (byVisitor) => {
      if (byVisitor && !(state && state.done)) { state = { closed: Date.now() }; remember(state); }
      el.classList.remove('is-in');
      setTimeout(() => el.remove(), 250);
      document.removeEventListener('keydown', onKey);
      box = null;
    };
    const onKey = (e) => { if (e.key === 'Escape') close(true); };
    document.addEventListener('keydown', onKey);
    el.querySelector('.sub__close').addEventListener('click', () => close(true));
    wire(el.querySelector('form'), el.querySelector('.sub__msg'));
    requestAnimationFrame(() => el.classList.add('is-in'));
    if (focus) el.querySelector('input[type="email"]').focus();
  }

  document.querySelectorAll('[data-subscribe-form]').forEach((form) => {
    const msg = form.parentElement.querySelector('[data-subscribe-msg]');
    wire(form, msg);
  });
  document.querySelectorAll('[data-subscribe-open]').forEach((b) => {
    b.hidden = false;
    b.addEventListener('click', () => {
      // From the mobile menu: close the menu first, then open the card.
      const toggle = document.querySelector('.menu-toggle[aria-expanded="true"]');
      if (toggle) toggle.click();
      show({ focus: true });
    });
  });

  if (!quiet()) {
    setTimeout(() => {
      if (quiet() || document.querySelector('.site-nav.is-open')) return;
      const active = document.activeElement;
      if (active && active.matches('[data-subscribe-form] input')) return; // already subscribing on the page
      show();
    }, DELAY);
  }
})();
