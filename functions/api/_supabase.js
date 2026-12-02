// Zero-dependency Supabase PostgREST helper for Cloudflare Pages Functions & Node/Astro
// Uses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (server-side only, $0/month Free Tier)

export function getSupabaseConfig(env) {
  const procEnv = typeof process !== 'undefined' && process.env ? process.env : {};
  const url = String(
    (env && (env.SUPABASE_URL || env.PUBLIC_SUPABASE_URL)) ||
      procEnv.SUPABASE_URL ||
      procEnv.PUBLIC_SUPABASE_URL ||
      ''
  )
    .trim()
    .replace(/\/+$/, '');
  const key = String(
    (env && (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY)) ||
      procEnv.SUPABASE_SERVICE_ROLE_KEY ||
      procEnv.SUPABASE_ANON_KEY ||
      ''
  ).trim();
  return { url, key, configured: Boolean(url && key) };
}

export async function supabaseRequest(env, path, { method = 'GET', body, headers = {}, prefer } = {}) {
  const { url, key, configured } = getSupabaseConfig(env);
  if (!configured) {
    return { ok: false, status: 503, configured: false, data: null, error: 'Supabase not configured' };
  }
  const reqHeaders = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...headers
  };
  if (prefer) reqHeaders.Prefer = prefer;

  try {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (_) {
        data = text;
      }
    }
    return {
      ok: res.ok,
      status: res.status,
      configured: true,
      data,
      error: res.ok ? null : (data && (data.message || data.error)) || `HTTP ${res.status}`
    };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      configured: true,
      data: null,
      error: err?.message || 'Supabase fetch failed'
    };
  }
}
