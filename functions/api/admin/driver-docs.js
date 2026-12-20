// Cloudflare Pages Function: /api/admin/driver-docs
// Uploads driver document images (DL, RC Book, Car Front) to Supabase Storage bucket `driver-docs`.

import { uploadSupabaseStorage, getSupabaseConfig } from '../_supabase.js';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

const ALLOWED_TYPES = new Set(['dl', 'rc', 'car']);

export async function onRequestPost({ request, env }) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Supabase not configured on server.' }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch (_) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid JSON payload.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const rawDriverId = String(body?.driverId || 'driver').trim();
  const cleanDriverId = rawDriverId.replace(/[^a-zA-Z0-9_-]/g, '') || 'driver';
  const docType = String(body?.docType || '').trim().toLowerCase();
  const base64 = String(body?.base64 || '').trim();
  const mimeType = String(body?.mimeType || 'image/jpeg').trim();

  if (!ALLOWED_TYPES.has(docType)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid docType. Expected dl, rc, or car.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  if (!base64) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Missing image data.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  const objectPath = `drivers/${cleanDriverId}/${docType}-${Date.now()}.${ext}`;

  const result = await uploadSupabaseStorage(env, 'driver-docs', objectPath, base64, mimeType);
  if (!result.ok) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: result.error || 'Failed to upload image. Ensure the "driver-docs" Supabase Storage bucket exists.'
      }),
      { status: result.status || 500, headers: JSON_HEADERS }
    );
  }

  return new Response(
    JSON.stringify({ ok: true, url: result.publicUrl, docType, driverId: rawDriverId }),
    { status: 200, headers: JSON_HEADERS }
  );
}
