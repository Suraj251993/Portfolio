/* The /unsubscribe page: confirms with one button press. */
(() => {
  'use strict';
  const form = document.querySelector('[data-unsubscribe]');
  if (!form) return;
  const status = form.querySelector('[data-unsub-status]');
  const lead = document.querySelector('[data-sub-lead]');
  const token = new URLSearchParams(location.search).get('token') || '';
  if (!token) {
    if (lead) lead.textContent = 'This unsubscribe link is incomplete. Use the link at the bottom of any of my emails.';
    return;
  }
  form.hidden = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button');
    btn.disabled = true;
    status.textContent = '';
    try {
      const res = await fetch(`/api/unsubscribe?token=${encodeURIComponent(token)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
      try { localStorage.removeItem('sp-subscribe'); } catch { /* private mode */ }
      if (lead) lead.textContent = data.message;
      btn.hidden = true;
    } catch (err) {
      status.dataset.tone = 'error';
      status.textContent = err.message;
      btn.disabled = false;
    }
  });
})();
