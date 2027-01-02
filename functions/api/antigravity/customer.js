// Cloudflare Pages Function: /api/antigravity/customer
// Proxies public customer chat to the locked-down Google Antigravity SDK Cloud Run service.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost({ request, env }) {
  const baseUrl = String(env?.ANTIGRAVITY_AGENT_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Antigravity agent service is not configured yet. Call +91 89395 39211 or WhatsApp for instant fares.',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS } }
    );
  }

  try {
    const rawBody = await request.text();
    const upstream = await fetch(`${baseUrl}/api/antigravity/customer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: rawBody,
    });
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: `Unable to reach Antigravity service: ${err?.message || 'network error'}`,
      }),
      { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS } }
    );
  }
}
