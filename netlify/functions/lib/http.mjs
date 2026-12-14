// Small helpers for JSON responses.

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY, ...headers },
  });

export const fail = (status, error, extra = {}) => json({ ok: false, error, ...extra }, status);

export const redirect = (location, status = 303) =>
  new Response(null, { status, headers: { Location: location, 'Cache-Control': 'no-store', ...SECURITY } });

// Requests that change data must come from this site (or a non-browser
// client that sends no Origin, such as an email provider's one-click
// unsubscribe). A browser on another site always sends its Origin.
export function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
}

export const clientIp = (req, context) =>
  context?.ip || req.headers.get('x-nf-client-connection-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || '';
