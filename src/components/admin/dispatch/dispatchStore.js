import {
  encodeTripForSheet,
  decodeTripFromSheet,
  normalizeManifestStatus,
  toIsoDate
} from '../../../utils/adminBookingHelper.js';
import {
  formatIndianPlateNumber,
  inferZoneFromAddress,
  normalizeVehicleCategory
} from '../../../data/chennaiFleetStandards.js';

export const PIN_KEY = 'kt_admin_pin_verified';
export const PIN_REMEMBER_UNTIL_KEY = 'kt_admin_pin_verified_until';
export const PIN_REMEMBER_DAYS = 30;

export const GOOGLE_SHEET_URL_KEY = 'kt_admin_google_sheet_webhook_v1';
export const LOCAL_TRIPS_KEY = 'kt_admin_offline_trips_backup_v2';
export const DELETED_TRIP_IDS_KEY = 'kt_admin_deleted_trip_ids_v1';
export const DRIVERS_STORAGE_KEY = 'kt_admin_drivers_roster_v2';
export const DELETED_DRIVER_IDS_KEY = 'kt_admin_deleted_driver_ids_v1';
export const SYNC_OUTBOX_KEY = 'kt_admin_sync_outbox_v1';
export const GOOGLE_REVIEW_URL = 'https://share.google/1IOq41QwMkhDJvrLY';

export const DEFAULT_GOOGLE_SHEET_URL =
  'https://script.google.com/macros/s/AKfycbzyfKwbaG83dNG3EAWf719-UWbWxWpEoBQoRoRbJsHjD-Bx8uKUfytP5Eb2RXaJfgDz/exec';

export function sanitizeSheetUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean || clean.includes('AKfycbzjPh0a2ju')) return DEFAULT_GOOGLE_SHEET_URL;
  return clean;
}

export function isAutoWebsiteLead(trip) {
  if (!trip) return false;
  const status = normalizeManifestStatus(trip.manifestStatus);
  const hasDriver = Boolean(String(trip.driverName || '').trim() || String(trip.vehicleNumber || '').trim());
  if (hasDriver || status === 'On Trip' || status === 'Completed') return false;

  const src = String(trip.source || '').trim().toLowerCase();
  const id = String(trip.id || '').trim().toUpperCase();
  const name = String(trip.customerName || '').trim().toLowerCase();
  const notes = String(trip.notes || '').trim().toLowerCase();
  const cat = String(trip.tripCategory || '').trim().toLowerCase();
  const phone = String(trip.phone || '').trim();

  if (src === 'website_booking_engine' || src === 'website_lead') return true;
  if (id.startsWith('KT-WB-') || id.startsWith('KT-QT-')) return true;
  if (
    name === 'website whatsapp lead' ||
    name === 'direct whatsapp guest' ||
    name === 'acting driver whatsapp lead' ||
    name === 'vehicle relocation whatsapp lead'
  ) {
    return true;
  }
  if (
    notes.startsWith('website whatsapp click:') ||
    notes === 'booked via website whatsapp engine' ||
    notes === 'booked via website whatsapp' ||
    notes.includes('auto-logged from website') ||
    notes.includes('website booking engine')
  ) {
    return true;
  }
  if (cat === 'website lead' && !phone) return true;
  return false;
}

export function normalizeIdKey(id) {
  return String(id || '').trim().replace(/^#/, '').toLowerCase();
}

export function loadJsonArray(key) {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function saveJsonArray(key, arr) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(key, JSON.stringify(Array.isArray(arr) ? arr : []));
  } catch (_) {}
}

export function loadDeletedIds(key = DELETED_TRIP_IDS_KEY) {
  return loadJsonArray(key).map(normalizeIdKey).filter(Boolean);
}

export function markDeletedId(id, key = DELETED_TRIP_IDS_KEY) {
  const norm = normalizeIdKey(id);
  if (!norm) return;
  const existing = loadDeletedIds(key);
  if (!existing.includes(norm)) {
    saveJsonArray(key, [norm, ...existing].slice(0, 300));
  }
}

/**
 * Manual-only settlement math. Commission is NEVER auto-calculated at 10% —
 * it stays blank unless the operator explicitly enters a % or flat ₹ amount.
 */
export function computeManualSettlement(trip, overrides = {}) {
  const baseFare = Number(trip?.agreedRate || 0);
  const extras = Number(overrides.extraCharges ?? trip?.extraCharges ?? 0);
  const fare = baseFare + extras;
  const adv = Number(trip?.advance || 0);
  const rawPct = overrides.commissionPct ?? trip?.commissionPct;
  const rawFlat = overrides.commissionAmount ?? trip?.commissionAmount;
  const hasPct =
    rawPct !== '' && rawPct !== null && rawPct !== undefined && !Number.isNaN(Number(rawPct));
  const hasFlat =
    !hasPct &&
    rawFlat !== '' &&
    rawFlat !== null &&
    rawFlat !== undefined &&
    !Number.isNaN(Number(rawFlat)) &&
    Number(rawFlat) > 0;
  const hasCommission = hasPct || hasFlat;
  const pct = hasPct ? Math.max(0, Math.min(50, Number(rawPct))) : '';
  const commissionAmt = hasPct ? Math.round((fare * pct) / 100) : hasFlat ? Math.round(Number(rawFlat)) : 0;
  const driverNetShare = Math.max(0, fare - commissionAmt);
  const collector = overrides.paymentCollector ?? trip?.paymentCollector ?? 'Driver';
  const customerBalanceToDriver = Math.max(0, fare - adv);
  const netDiff =
    collector === 'Office' ? -driverNetShare : customerBalanceToDriver - driverNetShare;
  return {
    fare,
    baseFare,
    extras,
    adv,
    hasCommission,
    pct,
    commissionAmt,
    driverNetShare,
    customerBalanceToDriver,
    collector,
    settlementDirection: netDiff >= 0 ? 'DRIVER_PAYS_OFFICE' : 'OFFICE_PAYS_DRIVER',
    settlementAmount: Math.abs(netDiff)
  };
}

function cleanSheetTime(t) {
  if (!t) return '';
  const s = String(t).trim();
  if (s.includes('T')) {
    try {
      const dt = new Date(s);
      if (!isNaN(dt.getTime())) {
        return dt.toLocaleTimeString('en-US', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        });
      }
    } catch (_) {}
  }
  return s;
}

export function decodeRemoteTrips(rows, deletedSet) {
  return (rows || [])
    .map((row, idx) => {
      const agreed = Number(row.agreedRate) || 0;
      const adv = Number(row.advance) || 0;
      const status = normalizeManifestStatus(row.manifestStatus);
      return decodeTripFromSheet({
        ...row,
        id: row.id || `KT-BK-${Date.now()}-${idx}`,
        customerName: row.customerName || 'Customer',
        phone: String(row.phone || ''),
        tripCategory: row.tripCategory || 'Outstation',
        vehicle: row.vehicle || 'Sedan',
        route: row.route || `${row.pickupLocation || ''} -> ${row.dropLocation || ''}`,
        pickupDate: row.pickupDate ? toIsoDate(row.pickupDate) || String(row.pickupDate) : '',
        pickupTime: cleanSheetTime(row.pickupTime),
        pickupLocation: row.pickupLocation || '',
        dropLocation: row.dropLocation || '',
        agreedRate: agreed,
        advance: adv,
        balance: status === 'Completed' ? 0 : Math.max(0, agreed - adv),
        driverName: row.driverName || '',
        driverPhone: String(row.driverPhone || ''),
        vehicleNumber: row.vehicleNumber || '',
        manifestStatus: row.manifestStatus || 'Confirmed',
        notes: row.notes || '',
        createdAt: row.createdAt || new Date().toISOString(),
        updatedAt: row.updatedAt || new Date().toISOString()
      });
    })
    .filter((trip) => {
      if (isAutoWebsiteLead(trip)) return false;
      const key = normalizeIdKey(trip.id);
      return !key || !deletedSet.has(key);
    })
    .reverse();
}

export function decodeRemoteDrivers(rows, deletedSet) {
  return (rows || [])
    .filter((row) => row && (row.name || row.phone))
    .map((row, idx) => ({
      id: row.id || `DRV-${idx + 1}`,
      name: String(row.name || '').trim(),
      phone: String(row.phone || '').replace(/\D/g, '').slice(-10),
      category: row.category || normalizeVehicleCategory(row.vehicle || ''),
      vehicle: String(row.vehicle || '').trim() || 'Swift Dzire',
      plate: row.plate ? formatIndianPlateNumber(String(row.plate)) : '',
      zone: row.zone || inferZoneFromAddress(row.area || '') || 'South & OMR',
      area: String(row.area || '').trim(),
      languages: Array.isArray(row.languages)
        ? row.languages
        : String(row.languages || 'Tamil')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
      partnerType: row.partnerType || 'Owner-Driver',
      notes: String(row.notes || '').trim(),
      createdAt: row.createdAt || '',
      updatedAt: row.updatedAt || ''
    }))
    .filter((d) => !deletedSet.has(normalizeIdKey(d.id)))
    .reverse();
}

export function mergeTripsByTimestamp(remoteTrips, localTrips, deletedSet, onRePushLocal) {
  const localById = new Map(
    (localTrips || [])
      .filter((t) => !deletedSet.has(normalizeIdKey(t.id)))
      .map((t) => [normalizeIdKey(t.id), t])
  );
  const merged = remoteTrips
    .filter((t) => !isAutoWebsiteLead(t) && !deletedSet.has(normalizeIdKey(t.id)))
    .map((remoteTrip) => {
    const key = normalizeIdKey(remoteTrip.id);
    const localTrip = localById.get(key);
    if (!localTrip) return remoteTrip;
    const localTs = Date.parse(localTrip.updatedAt || 0) || 0;
    const remoteTs = Date.parse(remoteTrip.updatedAt || 0) || 0;
    if (localTs > remoteTs) {
      onRePushLocal?.(localTrip);
      return localTrip;
    }
    return remoteTrip;
  });

  const remoteKeys = new Set(remoteTrips.map((t) => normalizeIdKey(t.id)));
  const recentLocalOnly = (localTrips || []).filter((t) => {
    const key = normalizeIdKey(t.id);
    if (!key || isAutoWebsiteLead(t) || deletedSet.has(key) || remoteKeys.has(key)) return false;
    const ts = Date.parse(t.updatedAt || t.createdAt || 0) || 0;
    return Date.now() - ts < 15 * 60 * 1000;
  });
  return [...recentLocalOnly, ...merged];
}

export async function postToSheet(sheetUrl, payload) {
  if (!sheetUrl || !sheetUrl.startsWith('https://script.google.com/')) return false;
  try {
    await fetch(sheetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return true;
  } catch (_) {
    return false;
  }
}

function getOutboxKey(payload) {
  const act = payload?.action || 'UNKNOWN';
  const id = payload?.trip?.id || payload?.driver?.id || payload?.id || '';
  return `${act}:${normalizeIdKey(id)}`;
}

export function enqueueOutbox(payload) {
  const list = loadJsonArray(SYNC_OUTBOX_KEY);
  const key = getOutboxKey(payload);
  const filtered = list.filter((item) => getOutboxKey(item.payload) !== key);
  saveJsonArray(SYNC_OUTBOX_KEY, [...filtered, { payload, queuedAt: Date.now() }].slice(-100));
}

export function removeFromOutbox(payload) {
  const list = loadJsonArray(SYNC_OUTBOX_KEY);
  if (list.length === 0) return;
  const key = getOutboxKey(payload);
  saveJsonArray(SYNC_OUTBOX_KEY, list.filter((item) => getOutboxKey(item.payload) !== key));
}

export async function postWithOutbox(sheetUrl, payload) {
  enqueueOutbox(payload);
  const ok = await postToSheet(sheetUrl, payload);
  if (ok) removeFromOutbox(payload);
  return ok;
}

export async function flushOutbox(sheetUrl) {
  const list = loadJsonArray(SYNC_OUTBOX_KEY);
  if (list.length === 0) return 0;
  let flushed = 0;
  for (const item of list) {
    const ok = await postToSheet(sheetUrl, item.payload);
    if (ok) {
      removeFromOutbox(item.payload);
      flushed++;
    }
  }
  return flushed;
}

export function buildSheetTripPayload(trip) {
  return { action: 'SAVE_TRIP', trip: encodeTripForSheet(trip) };
}
