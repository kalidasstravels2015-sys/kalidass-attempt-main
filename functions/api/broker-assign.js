// Cloudflare Pages Function: /api/broker-assign
// Token-gated Broker / Vendor Car & Driver Self-Submit API backed by Supabase dispatch_trips.
// STRICT PRIVACY INVARIANT: Never expose customer fare, advance, customer phone, or internal notes to brokers!

import { supabaseRequest, getSupabaseConfig } from './_supabase.js';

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

function formatIndianPlate(raw) {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';
  const m = clean.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/);
  if (m) {
    return [m[1], m[2].padStart(2, '0'), m[3], m[4]].filter(Boolean).join(' ');
  }
  return String(raw || '').toUpperCase().replace(/\s+/g, ' ').trim();
}

function normalizeVehicleCategory(vehicle) {
  const s = String(vehicle || '').toLowerCase();
  if (/tempo|traveller|urbania|mini\s*bus|26|25|21|20|17|14|12/.test(s)) return 'Tempo Traveller';
  if (/crysta|innova|hycross|fortuner/.test(s)) return 'Innova Crysta';
  if (/ertiga|xl6|carens|marazzo|tavera|xylo|bolero|suv|muv/.test(s)) return 'SUV / Ertiga';
  return 'Sedan';
}

export function sanitizeTripForBroker(row) {
  const payload = row?.data && typeof row.data === 'object' ? row.data : {};
  const status = String(row?.manifest_status || payload.manifestStatus || 'Confirmed').trim();
  const isClosed = status.toLowerCase() === 'completed';

  return {
    id: row?.id || payload.id || '',
    pickupDate: row?.pickup_date || payload.pickupDate || '',
    returnDate: payload.returnDate || '',
    pickupTime: payload.pickupTime || '',
    tripCategory: payload.tripCategory || '',
    pickupLocation: payload.pickupLocation || '',
    dropLocation: payload.dropLocation || '',
    route: payload.route || [payload.pickupLocation, payload.dropLocation].filter(Boolean).join(' → '),
    vehicle: payload.vehicle || 'Cab',
    days: Number(payload.days) || 1,
    manifestStatus: status,
    locked: isClosed,
    driverName: row?.driver_name || payload.driverName || '',
    driverPhone: payload.driverPhone || '',
    vehicleNumber: row?.vehicle_number || payload.vehicleNumber || '',
    brokerSubmittedAt: payload.brokerSubmittedAt || ''
  };
}

function getStoredAssignToken(row) {
  const payload = row?.data && typeof row.data === 'object' ? row.data : {};
  return String(payload.assignToken || '').trim();
}

async function fetchTripRow(env, tripId) {
  const encodedId = encodeURIComponent(tripId);
  const tripRes = await supabaseRequest(env, `dispatch_trips?id=eq.${encodedId}&select=*&limit=1`);
  const tripRow = Array.isArray(tripRes.data) && tripRes.data.length > 0 ? tripRes.data[0] : null;
  return { tripRes, tripRow };
}

export async function onRequestGet({ request, env }) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Dispatch server not configured.' }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  const url = new URL(request.url);
  const tripId = String(url.searchParams.get('id') || '').trim();
  const token = String(url.searchParams.get('k') || '').trim();

  if (!tripId || !token) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid or incomplete allotment link.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const { tripRes, tripRow } = await fetchTripRow(env, tripId);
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

  const storedToken = getStoredAssignToken(tripRow);
  if (!storedToken || !safeTokenEqual(token, storedToken)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid or expired link. Ask Dispatch for a fresh link.' }),
      { status: 403, headers: JSON_HEADERS }
    );
  }

  return new Response(
    JSON.stringify({ ok: true, trip: sanitizeTripForBroker(tripRow) }),
    { status: 200, headers: JSON_HEADERS }
  );
}

export async function onRequestPost({ request, env }) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Dispatch server not configured.' }),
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

  const { tripRes, tripRow } = await fetchTripRow(env, tripId);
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

  const storedToken = getStoredAssignToken(tripRow);
  if (!storedToken || !safeTokenEqual(token, storedToken)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid or expired link.' }),
      { status: 403, headers: JSON_HEADERS }
    );
  }

  const payload = tripRow.data && typeof tripRow.data === 'object' ? tripRow.data : {};
  const existingStatus = String(tripRow.manifest_status || payload.manifestStatus || '').trim().toLowerCase();
  if (existingStatus === 'completed') {
    return new Response(
      JSON.stringify({ ok: false, locked: true, error: 'This trip is already completed.' }),
      { status: 409, headers: JSON_HEADERS }
    );
  }

  const driverName = String(body.driverName || '').trim().slice(0, 80);
  const driverPhone = String(body.driverPhone || '').replace(/\D/g, '').slice(-10);
  const vehicleNumber = formatIndianPlate(body.vehicleNumber).slice(0, 20);
  const vehicleModel = String(body.vehicleModel || payload.vehicle || '').trim().slice(0, 60);

  if (!driverName || driverPhone.length < 10) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Please enter Driver Name and 10-digit Mobile Number.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const nowIso = new Date().toISOString();
  const nextStatus = existingStatus === 'quotation' ? 'Confirmed' : (tripRow.manifest_status || payload.manifestStatus || 'Confirmed');
  const nextPayload = {
    ...payload,
    id: tripRow.id || payload.id,
    manifestStatus: nextStatus,
    driverName,
    driverPhone,
    vehicleNumber,
    ...(vehicleModel ? { vehicle: vehicleModel } : {}),
    assignedViaBrokerLink: true,
    brokerSubmittedAt: nowIso,
    updatedAt: nowIso
  };

  const tripUpdateRow = {
    id: String(tripRow.id).trim(),
    manifest_status: nextStatus,
    pickup_date: String(tripRow.pickup_date || payload.pickupDate || '').trim(),
    customer_name: String(tripRow.customer_name || payload.customerName || 'Customer').trim(),
    phone: String(tripRow.phone || payload.phone || '').trim(),
    driver_name: driverName,
    vehicle_number: vehicleNumber,
    data: nextPayload,
    updated_at: nowIso
  };

  const saveRes = await supabaseRequest(env, 'dispatch_trips?on_conflict=id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: tripUpdateRow
  });

  if (!saveRes.ok) {
    return new Response(
      JSON.stringify({ ok: false, error: saveRes.error || 'Could not save car details.' }),
      { status: 500, headers: JSON_HEADERS }
    );
  }

  // Also save into Fleet Roster (dispatch_drivers) so future assignments are 1 tap!
  const driverId = `DRV-${driverPhone}`;
  const driverRecord = {
    id: driverId,
    name: driverName,
    phone: driverPhone,
    category: normalizeVehicleCategory(vehicleModel),
    vehicle: vehicleModel || 'Cab',
    plate: vehicleNumber,
    zone: 'Chennai',
    languages: ['Tamil'],
    partnerType: 'Owner-Driver',
    isOwnVehicle: false,
    updatedAt: nowIso
  };
  await supabaseRequest(env, 'dispatch_drivers?on_conflict=id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: {
      id: driverId,
      name: driverName,
      phone: driverPhone,
      category: driverRecord.category,
      vehicle: driverRecord.vehicle,
      plate: vehicleNumber,
      data: driverRecord,
      updated_at: nowIso
    }
  }).catch(() => {});

  return new Response(
    JSON.stringify({
      ok: true,
      trip: sanitizeTripForBroker({ ...tripUpdateRow, data: nextPayload })
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}
