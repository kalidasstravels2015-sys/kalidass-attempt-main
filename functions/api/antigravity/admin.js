// Cloudflare Pages Function: /api/antigravity/admin
// Proxies PIN-authenticated Admin Operations chat to the Google Antigravity SDK Cloud Run service.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Pin',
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
        error: 'ANTIGRAVITY_AGENT_URL is not configured in Cloudflare Pages environment variables.',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS } }
    );
  }

  try {
    const rawBody = await request.text();
    const adminPin = request.headers.get('x-admin-pin') || '';
    const upstream = await fetch(`${baseUrl}/api/antigravity/admin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(adminPin ? { 'X-Admin-Pin': adminPin } : {}),
      },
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
        error: `Unable to reach Admin Antigravity service: ${err?.message || 'network error'}`,
      }),
      { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS } }
    );
  }
}
