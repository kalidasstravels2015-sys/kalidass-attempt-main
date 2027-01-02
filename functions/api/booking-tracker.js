// Cloudflare Pages Function: /api/booking-tracker
// Customer-safe live booking lookup backed by Supabase dispatch_trips.
// Strictly sanitizes output (never exposes driver payout, company margin, or internal office notes).

import { supabaseRequest, getSupabaseConfig } from './_supabase.js';

const META_PREFIX = '[[KT_META:';
const META_SUFFIX = ']]';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'no-store, max-age=0'
};

function normalizeDigits(val) {
  return String(val || '').replace(/\D/g, '');
}

function decodeMobileParam(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  // If already looks like phone digits (e.g. 9876543210 or 3210 or +919876543210)
  if (/^[+\d\s()-]{4,20}$/.test(s)) {
    return normalizeDigits(s);
  }
  // Try URL-safe or standard Base64 decode (matches bookings link format)
  try {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(b64);
    const digits = normalizeDigits(decoded);
    if (digits.length >= 4) return digits;
  } catch (_) {}
  return normalizeDigits(s);
}

function phonesMatch(storedPhone, providedDigits) {
  const stored = normalizeDigits(storedPhone);
  const provided = normalizeDigits(providedDigits);
  if (!stored) return true; // If booking has no phone recorded, allow exact ID lookup
  if (!provided || provided.length < 4) return false;
  const storedLast10 = stored.slice(-10);
  const providedLast10 = provided.slice(-10);
  if (providedLast10.length >= 10 && storedLast10 === providedLast10) return true;
  if (stored.slice(-4) === provided.slice(-4) && provided.length === 4) return true;
  if (stored.endsWith(provided) && provided.length >= 4) return true;
  return false;
}

function maskPhone(raw) {
  const d = normalizeDigits(raw);
  if (d.length < 6) return '';
  const last4 = d.slice(-4);
  const prefix = d.length > 10 ? `+${d.slice(0, d.length - 10)} ` : '+91 ';
  return `${prefix}••••• ${last4}`;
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

function stripMetaNotes(rawNotes) {
  const s = String(rawNotes || '');
  const start = s.indexOf(META_PREFIX);
  return (start === -1 ? s : s.slice(0, start)).trim();
}

function normalizeStatus(rawStatus) {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (!s || ['quotation', 'quote', 'follow-up', 'followup', 'enquiry', 'inquiry', 'lead'].includes(s)) {
    return 'Quotation';
  }
  if (['on trip', 'ontrip', 'active', 'running', 'on road'].includes(s)) {
    return 'On Trip';
  }
  if (['completed', 'settled', 'closed', 'finished'].includes(s)) {
    return 'Completed';
  }
  if (['cancelled', 'canceled'].includes(s)) {
    return 'Cancelled';
  }
  return 'Confirmed';
}

function inferVehicleCapacity(vehicleName = '') {
  const low = String(vehicleName).toLowerCase();
  if (low.includes('urbania')) return { seats: '16+1 Seats', bags: '16 Bags' };
  if (low.includes('26') || low.includes('mini bus') || low.includes('minibus') || low.includes('coach')) {
    return { seats: '26+1 Seats', bags: '25 Bags' };
  }
  if (low.includes('20') && low.includes('tempo')) return { seats: '20+1 Seats', bags: '18 Bags' };
  if (low.includes('17') && low.includes('tempo')) return { seats: '17+1 Seats', bags: '15 Bags' };
  if (low.includes('14') && low.includes('tempo')) return { seats: '14+1 Seats', bags: '12 Bags' };
  if (low.includes('tempo') || low.includes('traveller')) return { seats: '12+1 Seats', bags: '10 Bags' };
  if (low.includes('crysta') || low.includes('hycross') || low.includes('innova')) {
    return { seats: '7+1 Seats', bags: '4 Bags' };
  }
  if (low.includes('ertiga') || low.includes('carens') || low.includes('xl6') || low.includes('suv')) {
    return { seats: '6+1 Seats', bags: '3 Bags' };
  }
  if (low.includes('acting')) return { seats: 'Your Vehicle', bags: 'Driver Only' };
  return { seats: '4+1 Seats', bags: '2 Bags' };
}

function computeProgressStage(status, hasDriver) {
  if (status === 'Cancelled') return { stepIndex: -1, label: 'Cancelled', badge: 'Cancelled' };
  if (status === 'Completed') return { stepIndex: 4, label: 'Completed', badge: 'Trip Completed' };
  if (status === 'On Trip') return { stepIndex: 3, label: 'On Trip', badge: 'Trip in Progress' };
  if (status === 'Confirmed' && hasDriver) return { stepIndex: 2, label: 'Driver Assigned', badge: 'Chauffeur Assigned' };
  if (status === 'Confirmed') return { stepIndex: 1, label: 'Confirmed', badge: 'Booking Confirmed' };
  return { stepIndex: 0, label: 'Quote', badge: 'Quotation Ready' };
}

function sanitizeTripForCustomer(row) {
  const payload = row?.data && typeof row.data === 'object' ? row.data : {};
  const meta = extractMetaFromNotes(payload.notes);

  const status = normalizeStatus(row.manifest_status || payload.manifestStatus);
  const driverName = String(row.driver_name || payload.driverName || '').trim();
  const driverPhone = String(payload.driverPhone || '').trim();
  const vehicleNumber = String(row.vehicle_number || payload.vehicleNumber || '').trim();
  const hasDriver = Boolean(driverName || vehicleNumber);
  const progress = computeProgressStage(status, hasDriver);

  const vehicle = String(payload.vehicle || payload.vehicleCategory || 'Sedan AC').trim();
  const capacity = inferVehicleCapacity(vehicle);

  const agreedRate = Math.max(0, Number(payload.agreedRate || 0) || 0);
  const advancePaid = Math.max(0, Number(payload.advance || 0) || 0);
  const customerFuelAdvance = Math.max(0, Number(payload.customerFuelAdvance || 0) || 0);
  const tollCharges = Math.max(0, Number(meta.tollCharges ?? payload.tollCharges ?? 0) || 0);
  const permitCharges = Math.max(0, Number(meta.permitCharges ?? payload.permitCharges ?? 0) || 0);
  const parkingCharges = Math.max(0, Number(meta.parkingCharges ?? payload.parkingCharges ?? 0) || 0);
  const otherExtras = Math.max(0, Number(meta.otherExtras ?? payload.otherExtras ?? 0) || 0);
  const driverBata = Math.max(0, Number(payload.driverBata || 0) || 0);
  const startKm = Math.max(0, Number(meta.startKm ?? payload.startKm ?? 0) || 0);
  const closeKm = Math.max(0, Number(meta.closeKm ?? payload.closeKm ?? 0) || 0);
  const totalKm = closeKm > startKm ? closeKm - startKm : Math.max(0, Number(meta.totalKm ?? payload.totalKm ?? payload.includedKm ?? 0) || 0);

  const grossFare = Math.max(
    agreedRate,
    Number(meta.grossCustomerBill ?? payload.grossCustomerBill ?? 0) || agreedRate
  );
  const balanceDue = Math.max(0, grossFare - advancePaid - customerFuelAdvance);

  const rawId = String(row.id || payload.id || '').trim();
  const displayRef = normalizeUnifiedRef(rawId || payload.quoteRef || '') || rawId;

  return {
    id: displayRef,
    rawId,
    status,
    stepIndex: progress.stepIndex,
    statusBadge: progress.badge,
    customerName: String(row.customer_name || payload.customerName || 'Valued Guest').trim(),
    maskedPhone: maskPhone(row.phone || payload.phone || ''),
    tripCategory: String(payload.tripCategory || payload.tripType || 'Outstation').trim(),
    tripType: String(payload.tripType || '').trim(),
    pickupDate: String(row.pickup_date || payload.pickupDate || '').trim(),
    pickupTime: String(payload.pickupTime || '').trim(),
    returnDate: String(payload.returnDate || '').trim(),
    days: Number(payload.days || 1) || 1,
    pickupLocation: String(payload.pickupLocation || '').trim(),
    dropLocation: String(payload.dropLocation || '').trim(),
    route: String(payload.route || '').trim(),
    stops: Array.isArray(payload.stops) ? payload.stops.filter(Boolean) : [],
    flightNumber: String(payload.flightNumber || '').trim(),
    terminal: String(payload.terminal || '').trim(),
    hotelName: String(payload.hotelName || '').trim(),
    vehicle,
    seatsLabel: capacity.seats,
    bagsLabel: capacity.bags,
    paxCount: String(payload.paxCount || payload.partySize || '').trim(),
    packageLabel: String(payload.packageLabel || '').trim(),
    includedKm: Number(payload.includedKm || 0) || 0,
    includedHrs: Number(payload.includedHrs || 0) || 0,
    extraKmRate: Number(payload.extraKmRate || 0) || 0,
    extraHrRate: Number(payload.extraHrRate || 0) || 0,
    startKm,
    closeKm,
    totalKm,
    tollPolicy: String(payload.tollPolicy || '').trim(),
    agreedRate,
    grossFare,
    driverBata,
    tollCharges,
    permitCharges,
    parkingCharges,
    otherExtras,
    advancePaid,
    customerFuelAdvance,
    balanceDue,
    hasDriver,
    driver: hasDriver
      ? {
          name: driverName || 'Designated Chauffeur',
          phone: driverPhone,
          vehicleNumber,
          vehicleModel: String(payload.assignedVehicleModel || vehicle).trim()
        }
      : null,
    dayPlan: Array.isArray(payload.dayPlan) ? payload.dayPlan : [],
    notes: stripMetaNotes(payload.notes),
    updatedAt: String(row.updated_at || payload.updatedAt || '').trim()
  };
}

const MONTH_SHORT_UPPER = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function normalizeUnifiedRef(rawId = '') {
  const s = String(rawId || '').trim().replace(/^#+/, '').trim();
  if (!s) return '';
  const qMatch = s.match(/^Q-(\d{2})(\d{2})\d{2}-(\d+)$/i);
  if (qMatch) {
    const dd = qMatch[1];
    const mmIdx = Math.max(0, Math.min(11, parseInt(qMatch[2], 10) - 1));
    const seq = String(parseInt(qMatch[3], 10)).padStart(2, '0');
    return `KT/${dd}${MONTH_SHORT_UPPER[mmIdx] || 'NOV'}/${seq}`;
  }
  const ktMatch = s.match(/^KT[\/-](\d{1,2})([A-Za-z]{3})[\/-]0*(\d+)(.*)$/i);
  if (ktMatch) {
    const dd = ktMatch[1].padStart(2, '0');
    const mon = ktMatch[2].toUpperCase();
    const seq = String(parseInt(ktMatch[3], 10)).padStart(2, '0');
    const suffix = (ktMatch[4] || '').trim();
    return `KT/${dd}${mon}/${seq}${suffix}`;
  }
  return s.toUpperCase();
}

function normalizeIdCompare(id) {
  return normalizeUnifiedRef(id).replace(/[^A-Z0-9]/g, '');
}

function looksLikePhoneQuery(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  // Must not contain letters (like KT-1042)
  if (/[a-zA-Z]/.test(s)) return false;
  const digits = normalizeDigits(s);
  return digits.length >= 10 && digits.length <= 13;
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const rawQuery = (url.searchParams.get('q') || '').trim();
    const rawId = (url.searchParams.get('id') || url.searchParams.get('bookingId') || url.searchParams.get('ref') || '').trim();
    const rawMobile = (url.searchParams.get('m') || url.searchParams.get('mobile') || url.searchParams.get('phone') || '').trim();

    const effectiveInput = rawQuery || rawId || rawMobile;
    if (!effectiveInput) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Please enter your Booking ID (e.g. KT-1042) or 10-digit Mobile Number.' }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    const cfg = getSupabaseConfig(env);
    if (!cfg.configured) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Live booking tracker service is temporarily unavailable. Please call +91 89395 39211.' }),
        { status: 503, headers: JSON_HEADERS }
      );
    }

    const isPhoneLookup = (!rawId && looksLikePhoneQuery(rawQuery || rawMobile));

    // Mode A: Lookup by 10-digit Mobile Number
    if (isPhoneLookup) {
      const last10 = normalizeDigits(rawQuery || rawMobile).slice(-10);
      const phoneRes = await supabaseRequest(
        env,
        `dispatch_trips?phone=ilike.${encodeURIComponent(`*${last10}*`)}&order=updated_at.desc&limit=10`
      );
      const rows = (phoneRes.ok && Array.isArray(phoneRes.data) ? phoneRes.data : []).filter(
        (r) => r && normalizeDigits(r.phone || r?.data?.phone).slice(-10) === last10
      );

      if (rows.length === 0) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: `No booking found for mobile number ending in ${last10.slice(-4)}. Please check the number or call +91 89395 39211.`
          }),
          { status: 404, headers: JSON_HEADERS }
        );
      }

      // Prioritize active trips (On Trip / Confirmed) first, then latest updated
      const rankStatus = (r) => {
        const st = normalizeStatus(r.manifest_status || r?.data?.manifestStatus);
        if (st === 'On Trip') return 0;
        if (st === 'Confirmed') return 1;
        if (st === 'Quotation') return 2;
        if (st === 'Completed') return 3;
        return 4;
      };
      const sorted = [...rows].sort((a, b) => rankStatus(a) - rankStatus(b));
      const primary = sanitizeTripForCustomer(sorted[0]);
      const otherBookings = sorted.map((r) => {
        const s = sanitizeTripForCustomer(r);
        return {
          id: s.id,
          pickupDate: s.pickupDate,
          route: s.dropLocation || s.route || s.tripCategory,
          statusBadge: s.statusBadge
        };
      });

      return new Response(JSON.stringify({ ok: true, booking: primary, otherBookings }), {
        status: 200,
        headers: JSON_HEADERS
      });
    }

    // Mode B: Lookup by Booking Ref Number (e.g. KT/02JAN/01, Q-020127-1, etc.)
    const cleanId = (rawId || rawQuery).replace(/^#+/, '').trim();
    const normalizedRef = normalizeUnifiedRef(cleanId);
    const targetNorm = normalizeIdCompare(cleanId);
    let matchedRow = null;

    // 1. Direct match on exact ID or normalized Ref
    const directCandidates = Array.from(new Set([cleanId, normalizedRef].filter(Boolean)));
    for (const candidate of directCandidates) {
      const directRes = await supabaseRequest(
        env,
        `dispatch_trips?id=ilike.${encodeURIComponent(candidate)}&limit=1`
      );
      if (directRes.ok && Array.isArray(directRes.data) && directRes.data.length > 0) {
        matchedRow = directRes.data[0];
        break;
      }
    }

    // 2. Fallback: scan recent trips to match normalized Ref (handles Q-DDMMYY-N <-> KT/DDMON/NN seamlessly)
    if (!matchedRow) {
      const recentRes = await supabaseRequest(
        env,
        `dispatch_trips?select=*&order=updated_at.desc&limit=250`
      );
      if (recentRes.ok && Array.isArray(recentRes.data) && recentRes.data.length > 0) {
        matchedRow =
          recentRes.data.find((r) => normalizeIdCompare(r.id) === targetNorm) ||
          recentRes.data.find((r) => normalizeIdCompare(r?.data?.quoteRef) === targetNorm) ||
          recentRes.data.find((r) => normalizeIdCompare(r.id).endsWith(targetNorm)) ||
          null;
      }
    }

    if (!matchedRow) {
      return new Response(
        JSON.stringify({ ok: false, error: `Booking "${cleanId}" was not found. Please check your Booking ID or try your 10-digit mobile number.` }),
        { status: 404, headers: JSON_HEADERS }
      );
    }

    const booking = sanitizeTripForCustomer(matchedRow);
    return new Response(JSON.stringify({ ok: true, booking, otherBookings: [] }), {
      status: 200,
      headers: JSON_HEADERS
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Unable to load booking details right now. Please call +91 89395 39211.' }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
