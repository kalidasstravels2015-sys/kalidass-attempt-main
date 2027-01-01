// Cloudflare Pages Function: /api/admin/dispatch
// Supabase-backed Live Dispatch API (replaces Google Sheets, $0/month Free Tier)

import { supabaseRequest, getSupabaseConfig } from '../_supabase.js';

const OFFICE_QR_RECORD_ID = '__KT_OFFICE_QR__';
const LEGACY_QUOTE_VAULT_RECORD_ID = '__KT_QUOTE_VAULT__';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

function unwrapTripRow(row) {
  if (!row) return null;
  const payload = row.data && typeof row.data === 'object' ? row.data : {};
  return {
    ...payload,
    id: row.id || payload.id,
    manifestStatus: row.manifest_status || payload.manifestStatus || 'Confirmed',
    pickupDate: row.pickup_date || payload.pickupDate || '',
    customerName: row.customer_name || payload.customerName || 'Customer',
    phone: row.phone || payload.phone || '',
    driverName: row.driver_name || payload.driverName || '',
    vehicleNumber: row.vehicle_number || payload.vehicleNumber || '',
    createdAt: row.created_at || payload.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || payload.updatedAt || new Date().toISOString()
  };
}

function unwrapDriverRow(row) {
  if (!row) return null;
  const payload = row.data && typeof row.data === 'object' ? row.data : {};
  return {
    ...payload,
    id: row.id || payload.id,
    name: row.name || payload.name || '',
    phone: row.phone || payload.phone || '',
    category: row.category || payload.category || '',
    vehicle: row.vehicle || payload.vehicle || '',
    plate: row.plate || payload.plate || '',
    createdAt: row.created_at || payload.createdAt || '',
    updatedAt: row.updated_at || payload.updatedAt || ''
  };
}

export async function onRequestGet({ env }) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) {
    return new Response(
      JSON.stringify({
        ok: false,
        configured: false,
        backend: 'supabase',
        error: 'Supabase not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
        trips: [],
        drivers: []
      }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  const [tripsRes, driversRes] = await Promise.all([
    supabaseRequest(env, 'dispatch_trips?select=*&order=updated_at.desc&limit=1000'),
    supabaseRequest(env, 'dispatch_drivers?select=*&order=updated_at.desc&limit=500')
  ]);

  if (!tripsRes.ok || !driversRes.ok) {
    return new Response(
      JSON.stringify({
        ok: false,
        configured: true,
        backend: 'supabase',
        error: tripsRes.error || driversRes.error || 'Supabase query failed',
        trips: [],
        drivers: []
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }

  const rawDrivers = Array.isArray(driversRes.data) ? driversRes.data : [];
  const qrRow = rawDrivers.find((r) => r && r.id === OFFICE_QR_RECORD_ID);
  const officeQrUrl = qrRow?.data?.officeQrUrl ? String(qrRow.data.officeQrUrl) : '';

  return new Response(
    JSON.stringify({
      ok: true,
      configured: true,
      backend: 'supabase',
      trips: (Array.isArray(tripsRes.data) ? tripsRes.data : []).map(unwrapTripRow).filter(Boolean),
      drivers: rawDrivers
        .filter((r) => r && r.id !== OFFICE_QR_RECORD_ID && r.id !== LEGACY_QUOTE_VAULT_RECORD_ID)
        .map(unwrapDriverRow)
        .filter(Boolean),
      settings: {
        officeQrUrl
      }
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

export async function onRequestPost({ request, env }) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) {
    return new Response(
      JSON.stringify({ ok: false, configured: false, error: 'Supabase not configured' }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch (_) {
    try {
      body = JSON.parse(await request.text());
    } catch (e) {}
  }

  const action = String(body?.action || '').trim().toUpperCase();

  if (action === 'SAVE_TRIP' && body?.trip?.id) {
    const t = body.trip;
    const row = {
      id: String(t.id).trim(),
      manifest_status: String(t.manifestStatus || 'Confirmed').trim(),
      pickup_date: String(t.pickupDate || '').trim(),
      customer_name: String(t.customerName || 'Customer').trim(),
      phone: String(t.phone || '').trim(),
      driver_name: String(t.driverName || '').trim(),
      vehicle_number: String(t.vehicleNumber || '').trim(),
      data: t,
      updated_at: t.updatedAt || new Date().toISOString()
    };
    const res = await supabaseRequest(env, 'dispatch_trips?on_conflict=id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: row
    });
    return new Response(JSON.stringify({ ok: res.ok, error: res.error }), {
      status: res.ok ? 200 : 500,
      headers: JSON_HEADERS
    });
  }

  if (action === 'DELETE_TRIP' && body?.id) {
    const id = encodeURIComponent(String(body.id).trim());
    const res = await supabaseRequest(env, `dispatch_trips?id=eq.${id}`, {
      method: 'DELETE',
      prefer: 'return=minimal'
    });
    return new Response(JSON.stringify({ ok: res.ok, error: res.error }), {
      status: res.ok ? 200 : 500,
      headers: JSON_HEADERS
    });
  }

  if (action === 'SAVE_DRIVER' && body?.driver?.id) {
    const d = body.driver;
    const row = {
      id: String(d.id).trim(),
      name: String(d.name || '').trim(),
      phone: String(d.phone || '').trim(),
      category: String(d.category || '').trim(),
      vehicle: String(d.vehicle || '').trim(),
      plate: String(d.plate || '').trim(),
      data: d,
      updated_at: d.updatedAt || new Date().toISOString()
    };
    const res = await supabaseRequest(env, 'dispatch_drivers?on_conflict=id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: row
    });
    return new Response(JSON.stringify({ ok: res.ok, error: res.error }), {
      status: res.ok ? 200 : 500,
      headers: JSON_HEADERS
    });
  }

  if (action === 'SAVE_OFFICE_QR') {
    const officeQrUrl = String(body?.officeQrUrl || '').trim();
    if (officeQrUrl && officeQrUrl.length > 350000) {
      return new Response(
        JSON.stringify({ ok: false, error: 'QR image too large. Please use an image under 250 KB.' }),
        { status: 413, headers: JSON_HEADERS }
      );
    }
    const nowIso = new Date().toISOString();
    const row = {
      id: OFFICE_QR_RECORD_ID,
      name: 'KT_OFFICE_QR_SETTING',
      phone: '',
      category: 'SETTING',
      vehicle: '',
      plate: '',
      data: { officeQrUrl, updatedAt: nowIso },
      updated_at: nowIso
    };
    const res = await supabaseRequest(env, 'dispatch_drivers?on_conflict=id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: row
    });
    return new Response(JSON.stringify({ ok: res.ok, error: res.error, officeQrUrl }), {
      status: res.ok ? 200 : 500,
      headers: JSON_HEADERS
    });
  }

  if (action === 'DELETE_DRIVER' && body?.id) {
    const id = encodeURIComponent(String(body.id).trim());
    const res = await supabaseRequest(env, `dispatch_drivers?id=eq.${id}`, {
      method: 'DELETE',
      prefer: 'return=minimal'
    });
    return new Response(JSON.stringify({ ok: res.ok, error: res.error }), {
      status: res.ok ? 200 : 500,
      headers: JSON_HEADERS
    });
  }

  return new Response(JSON.stringify({ ok: false, error: 'Unsupported action' }), {
    status: 400,
    headers: JSON_HEADERS
  });
}
