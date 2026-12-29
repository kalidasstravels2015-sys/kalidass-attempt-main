// Cloudflare Pages Function: /api/driver-close
// Token-gated Driver Self-Close API backed by Supabase dispatch_trips

import { supabaseRequest, getSupabaseConfig } from './_supabase.js';

const OFFICE_QR_RECORD_ID = '__KT_OFFICE_QR__';
const META_PREFIX = '[[KT_META:';
const META_SUFFIX = ']]';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

function safeTokenEqual(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (!s1 || !s2 || s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function extractMetaFromNotes(rawNotes) {
  const s = String(rawNotes || '');
  const start = s.indexOf(META_PREFIX);
  if (start === -1) return {};
  const end = s.lastIndexOf(META_SUFFIX);
  if (end <= start) return {};
  try {
    const parsed = JSON.parse(s.slice(start + META_PREFIX.length, end));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function mergeNotesMeta(rawNotes, patch) {
  const s = String(rawNotes || '');
  const start = s.indexOf(META_PREFIX);
  const cleanNotes = start === -1 ? s.trim() : s.slice(0, start).trim();
  const existingMeta = extractMetaFromNotes(s);
  const nextMeta = { ...existingMeta, ...patch };
  return `${cleanNotes ? `${cleanNotes}\n` : ''}${META_PREFIX}${JSON.stringify(nextMeta)}${META_SUFFIX}`;
}

function clampAmount(val) {
  const n = Math.round(Number(val) || 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(500000, n);
}

function sanitizeTripForDriver(row) {
  const payload = row?.data && typeof row.data === 'object' ? row.data : {};
  const meta = extractMetaFromNotes(payload.notes);

  const tollCharges = clampAmount(meta.tollCharges ?? payload.tollCharges ?? 0);
  const permitCharges = clampAmount(meta.permitCharges ?? payload.permitCharges ?? 0);
  const parkingCharges = clampAmount(meta.parkingCharges ?? payload.parkingCharges ?? 0);

  const status = String(row.manifest_status || payload.manifestStatus || 'Confirmed').trim();
  const locked = Boolean(meta.driverCloseLocked || payload.driverCloseLocked || status.toLowerCase() === 'completed');

  return {
    id: row.id || payload.id || '',
    customerName: row.customer_name || payload.customerName || 'Customer',
    vehicle: payload.vehicle || 'Cab',
    vehicleNumber: row.vehicle_number || payload.vehicleNumber || '',
    driverName: row.driver_name || payload.driverName || '',
    pickupDate: row.pickup_date || payload.pickupDate || '',
    pickupTime: payload.pickupTime || '',
    pickupLocation: payload.pickupLocation || '',
    dropLocation: payload.dropLocation || '',
    route: payload.route || '',
    startKm: Math.max(0, Math.min(9999999, Math.round(Number(meta.startKm ?? payload.startKm ?? 0) || 0))),
    closeKm: Math.max(0, Math.min(9999999, Math.round(Number(meta.closeKm ?? payload.closeKm ?? 0) || 0))),
    totalKm: clampAmount(meta.totalKm ?? payload.totalKm ?? 0),
    startDateTime: String(meta.startDateTime ?? payload.startDateTime ?? ''),
    closeDateTime: String(meta.closeDateTime ?? payload.closeDateTime ?? ''),
    tollCharges,
    permitCharges,
    parkingCharges,
    extraChargesNote: String(meta.extraChargesNote || payload.extraChargesNote || ''),
    manifestStatus: status,
    driverReadingSubmitted: Boolean(meta.driverReadingSubmitted || payload.driverReadingSubmitted),
    driverSubmittedAt: String(meta.driverSubmittedAt || payload.driverSubmittedAt || ''),
    driverCloseLocked: locked
  };
}

async function fetchTripAndQr(env, tripId) {
  const encodedId = encodeURIComponent(tripId);
  const encodedQrId = encodeURIComponent(OFFICE_QR_RECORD_ID);
  const [tripRes, qrRes] = await Promise.all([
    supabaseRequest(env, `dispatch_trips?id=eq.${encodedId}&select=*&limit=1`),
    supabaseRequest(env, `dispatch_drivers?id=eq.${encodedQrId}&select=data&limit=1`)
  ]);
  const tripRow = Array.isArray(tripRes.data) && tripRes.data.length > 0 ? tripRes.data[0] : null;
  const qrRow = Array.isArray(qrRes.data) && qrRes.data.length > 0 ? qrRes.data[0] : null;
  const officeQrUrl = qrRow?.data?.officeQrUrl ? String(qrRow.data.officeQrUrl) : '';
  return { tripRes, tripRow, officeQrUrl };
}

function getStoredCloseToken(row) {
  const payload = row?.data && typeof row.data === 'object' ? row.data : {};
  const meta = extractMetaFromNotes(payload.notes);
  return String(payload.closeToken || meta.closeToken || '').trim();
}

export async function onRequestGet({ request, env }) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Dispatch server not configured' }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  const url = new URL(request.url);
  const tripId = String(url.searchParams.get('id') || '').trim();
  const token = String(url.searchParams.get('k') || '').trim();

  if (!tripId || !token) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid or incomplete trip close link.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const { tripRes, tripRow, officeQrUrl } = await fetchTripAndQr(env, tripId);
  if (!tripRes.ok) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Unable to load trip right now. Please try again.' }),
      { status: 500, headers: JSON_HEADERS }
    );
  }

  if (!tripRow) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Trip not found. Please contact Dispatch.' }),
      { status: 404, headers: JSON_HEADERS }
    );
  }

  const storedToken = getStoredCloseToken(tripRow);
  if (!storedToken || !safeTokenEqual(token, storedToken)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid or expired close link. Ask Dispatch for a fresh link.' }),
      { status: 403, headers: JSON_HEADERS }
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      trip: sanitizeTripForDriver(tripRow, officeQrUrl)
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

export async function onRequestPost({ request, env }) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Dispatch server not configured' }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch (_) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid JSON request body.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const tripId = String(body?.id || '').trim();
  const token = String(body?.k || '').trim();
  if (!tripId || !token) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Missing trip reference or security token.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const { tripRes, tripRow, officeQrUrl } = await fetchTripAndQr(env, tripId);
  if (!tripRes.ok) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Database unavailable. Please retry.' }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
  if (!tripRow) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Trip not found.' }),
      { status: 404, headers: JSON_HEADERS }
    );
  }

  const storedToken = getStoredCloseToken(tripRow);
  if (!storedToken || !safeTokenEqual(token, storedToken)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid or expired close link.' }),
      { status: 403, headers: JSON_HEADERS }
    );
  }

  const payload = tripRow.data && typeof tripRow.data === 'object' ? tripRow.data : {};
  const existingMeta = extractMetaFromNotes(payload.notes);
  const existingStatus = String(tripRow.manifest_status || payload.manifestStatus || '').trim().toLowerCase();
  const alreadyLocked = Boolean(
    existingMeta.driverCloseLocked || payload.driverCloseLocked || existingStatus === 'completed'
  );
  if (alreadyLocked) {
    return new Response(
      JSON.stringify({
        ok: false,
        locked: true,
        error: 'This trip has already been closed and locked.',
        trip: sanitizeTripForDriver(tripRow, officeQrUrl)
      }),
      { status: 409, headers: JSON_HEADERS }
    );
  }

  const startKm = Math.max(0, Math.min(9999999, Math.round(Number(body.startKm) || 0)));
  const closeKm = Math.max(0, Math.min(9999999, Math.round(Number(body.closeKm) || 0)));
  const totalKm = closeKm > startKm ? closeKm - startKm : 0;
  const startDateTime = String(body.startDateTime || '').trim().slice(0, 60);
  const closeDateTime = String(body.closeDateTime || '').trim().slice(0, 60);

  const tollCharges = clampAmount(body.tollCharges);
  const permitCharges = clampAmount(body.permitCharges);
  const parkingCharges = clampAmount(body.parkingCharges);
  const extraChargesNote = String(body.extraChargesNote || '').trim().slice(0, 240);
  const nowIso = new Date().toISOString();

  // Save driver's raw readings WITHOUT locking or closing the trip — Office verifies & bills.
  const currentStatus = String(tripRow.manifest_status || payload.manifestStatus || 'On Trip').trim();

  const updatedMetaPatch = {
    startKm,
    closeKm,
    totalKm,
    startDateTime,
    closeDateTime,
    tollCharges,
    permitCharges,
    parkingCharges,
    extraChargesNote,
    closeToken: storedToken,
    driverReadingSubmitted: true,
    driverSubmittedAt: nowIso
  };

  const updatedData = {
    ...payload,
    id: tripRow.id || payload.id,
    manifestStatus: currentStatus,
    startKm,
    closeKm,
    totalKm,
    startDateTime,
    closeDateTime,
    tollCharges,
    permitCharges,
    parkingCharges,
    extraChargesNote,
    closeToken: storedToken,
    driverReadingSubmitted: true,
    driverSubmittedAt: nowIso,
    updatedAt: nowIso,
    notes: mergeNotesMeta(payload.notes, updatedMetaPatch)
  };

  const rowToUpsert = {
    id: tripRow.id,
    manifest_status: currentStatus,
    pickup_date: tripRow.pickup_date || updatedData.pickupDate || '',
    customer_name: tripRow.customer_name || updatedData.customerName || 'Customer',
    phone: tripRow.phone || updatedData.phone || '',
    driver_name: tripRow.driver_name || updatedData.driverName || '',
    vehicle_number: tripRow.vehicle_number || updatedData.vehicleNumber || '',
    data: updatedData,
    updated_at: nowIso
  };

  const saveRes = await supabaseRequest(env, 'dispatch_trips?on_conflict=id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: rowToUpsert
  });

  if (!saveRes.ok) {
    return new Response(
      JSON.stringify({ ok: false, error: saveRes.error || 'Could not save trip closure. Please retry.' }),
      { status: 500, headers: JSON_HEADERS }
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      trip: sanitizeTripForDriver(rowToUpsert, officeQrUrl)
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}
