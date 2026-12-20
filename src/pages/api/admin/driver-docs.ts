import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';

export const prerender = false;

const ALLOWED_TYPES = new Set(['dl', 'rc', 'car']);

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json().catch(() => ({}));
    const rawDriverId = String(body?.driverId || 'driver').trim();
    const cleanDriverId = rawDriverId.replace(/[^a-zA-Z0-9_-]/g, '') || 'driver';
    const docType = String(body?.docType || '').trim().toLowerCase();
    const base64 = String(body?.base64 || '').trim();
    const mimeType = String(body?.mimeType || 'image/jpeg').trim();

    if (!ALLOWED_TYPES.has(docType) || !base64) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid docType or empty image.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    const uploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'driver-docs');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
    const fileName = `${cleanDriverId}-${docType.toUpperCase()}-${Date.now()}.${ext}`;
    const cleanB64 = base64.replace(/^data:[^;]+;base64,/, '');
    fs.writeFileSync(path.join(uploadDir, fileName), Buffer.from(cleanB64, 'base64'));

    return new Response(
      JSON.stringify({ ok: true, url: `/uploads/driver-docs/${fileName}`, docType, driverId: rawDriverId }),
      { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || 'Upload failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
};
