/**
 * Server-side webhook relay for Operations Control.
 * Prevents browser CORS errors when posting to Make, n8n, Zapier, or WhatsApp BSPs.
 */

function isPrivateOrBlockedHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (!h) return true;
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return true;
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

export async function onRequestPost({ request }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, status: 400, error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const targetUrl = String(body?.targetUrl || '').trim();
  const secret = String(body?.secret || '').trim();
  const payload = body?.payload ?? {};

  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return new Response(JSON.stringify({ ok: false, status: 400, error: 'Invalid target URL' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (parsed.protocol !== 'https:' || isPrivateOrBlockedHost(parsed.hostname)) {
    return new Response(
      JSON.stringify({ ok: false, status: 400, error: 'Only public HTTPS webhook URLs are allowed' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const headers = { 'Content-Type': 'application/json' };
  if (secret) headers['X-Kalidass-Secret'] = secret;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timer);
    return new Response(
      JSON.stringify({
        ok: res.ok,
        status: res.status,
        error: res.ok ? '' : `HTTP ${res.status}`
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    clearTimeout(timer);
    return new Response(
      JSON.stringify({
        ok: false,
        status: 0,
        error: err?.name === 'AbortError' ? 'Webhook timed out (10s)' : err?.message || 'Relay fetch failed'
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
