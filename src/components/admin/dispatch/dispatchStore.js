import {
  encodeTripForSheet,
  decodeTripFromSheet,
  normalizeManifestStatus,
  toIsoDate,
  resolveTripEndDateIso,
  isTripActiveOnDate,
  compareTripsByUpcomingNext,
  getTripSortTimestampIST
} from '../../../utils/adminBookingHelper.js';
import { buildCanonicalRouteString } from '../../../utils/tripSchema.js';
import {
  formatIndianPlateNumber,
  inferZoneFromAddress,
  normalizeVehicleCategory,
  cleanPlaceName,
  extractPincode,
  lookupPincodeByPlace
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
export const OFFICE_QR_STORAGE_KEY = 'kt_admin_office_qr_v1';
export const OFFICE_QR_RECORD_ID = '__KT_OFFICE_QR__';
export const ACTIVE_ADMIN_KEY = 'kt_admin_active_operator_v1';
export const ADMIN_NAMES_KEY = 'kt_admin_operator_names_v1';
export const TURNAROUND_BUFFER_KEY = 'kt_admin_turnaround_buffer_mins_v1';
export const DEFAULT_ADMIN_NAMES = ['Admin 1', 'Admin 2', 'Admin 3'];
export const GOOGLE_REVIEW_URL = 'https://share.google/1IOq41QwMkhDJvrLY';

export const DEFAULT_GOOGLE_SHEET_URL = '/api/admin/dispatch';

export function sanitizeSheetUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean || clean.includes('script.google.com')) return DEFAULT_GOOGLE_SHEET_URL;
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
 * Generate a 12-char URL-safe cryptographically random token for Driver Self-Close links.
 */
export function generateCloseToken() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function buildDriverCloseUrl(tripId, closeToken, originOverride = '') {
  const origin =
    originOverride ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://kalidasstravels.in');
  const params = new URLSearchParams({
    id: String(tripId || '').trim(),
    k: String(closeToken || '').trim()
  });
  return `${origin.replace(/\/+$/, '')}/trip-close/?${params.toString()}`;
}

/**
 * Customer-first trip closing & offline driver cash tracking math.
 * Zero commission calculations in dispatch — driver commission is settled offline.
 * Separates Customer Mid-Trip Fuel/Cash (deducted from customer balance) from
 * Office Fuel Advance to Driver (internal only; never affects customer bill).
 */
export function computeTripClosingMath(trip, overrides = {}) {
  const baseFare = Math.max(0, Number(overrides.agreedRate ?? trip?.agreedRate ?? 0) || 0);

  const startKm = Math.max(0, Number(overrides.startKm ?? trip?.startKm ?? 0) || 0);
  const rawCloseKm = Math.max(0, Number(overrides.closeKm ?? trip?.closeKm ?? 0) || 0);
  const dropOdoKm = Math.max(0, Number(overrides.dropOdoKm ?? trip?.dropOdoKm ?? 0) || 0);
  const emptyReturnKm = Math.max(0, Number(overrides.emptyReturnKm ?? trip?.emptyReturnKm ?? 0) || 0);
  const earlyDropActive = emptyReturnKm > 0 && dropOdoKm > 0;
  const closeKm = earlyDropActive ? dropOdoKm + emptyReturnKm : rawCloseKm;
  const dropRunKm = earlyDropActive && dropOdoKm > startKm ? dropOdoKm - startKm : 0;

  const hasOdoOverride =
    overrides.startKm !== undefined ||
    overrides.closeKm !== undefined ||
    overrides.dropOdoKm !== undefined ||
    overrides.emptyReturnKm !== undefined ||
    overrides.totalKm !== undefined;
  const actualKm =
    closeKm > startKm
      ? closeKm - startKm
      : Math.max(0, Number(overrides.totalKm ?? trip?.totalKm ?? 0) || 0) +
        (emptyReturnKm > 0 && dropOdoKm === 0 ? emptyReturnKm : 0);

  const quotedIncludedKm = Math.max(0, Number(overrides.includedKm ?? trip?.includedKm ?? 0) || 0);
  const extraKmRate = Math.max(0, Number(overrides.extraKmRate ?? trip?.extraKmRate ?? 0) || 0);
  const includedHrs = Math.max(0, Number(overrides.includedHrs ?? trip?.includedHrs ?? 0) || 0);
  const quotedDriverBata = Math.max(0, Number(overrides.driverBata ?? trip?.driverBata ?? 0) || 0);
  const quotedPermit = Math.max(0, Number(trip?.statePermit ?? 0) || 0);

  // Detect itemized outstation round trip (matches Quotation: Base = billableKm × rate + Driver Bata + Tolls + Permit)
  const quotedKmBase = quotedIncludedKm > 0 && extraKmRate > 0 ? quotedIncludedKm * extraKmRate : 0;
  const isItemizedOutstation =
    includedHrs === 0 &&
    quotedKmBase > 0 &&
    quotedDriverBata > 0 &&
    baseFare >= quotedKmBase + quotedDriverBata;

  const quotedDays = Math.max(1, Number(trip?.days) || 1);
  const actualDays = Math.max(
    0,
    Number(overrides.actualDays !== undefined ? overrides.actualDays : (trip?.actualDays ?? trip?.days ?? 0)) || 0
  );
  const effectiveDays = actualDays > 0 ? actualDays : quotedDays;
  const perDayBata =
    isItemizedOutstation && quotedDays > 0 ? Math.round(quotedDriverBata / quotedDays) : 0;
  const daysChanged =
    isItemizedOutstation && actualDays > 0 && actualDays !== quotedDays && perDayBata > 0;
  const driverBata = daysChanged ? perDayBata * actualDays : quotedDriverBata;

  const vehText = String(trip?.vehicle || '').toLowerCase();
  const minDailyFloor = /\b(26|mini\s*bus)\b/.test(vehText)
    ? 350
    : /\b(tempo|traveller|urbania|12|14|17|20)\b/.test(vehText)
      ? 300
      : 250;
  const includedKm = daysChanged
    ? Math.max(minDailyFloor * actualDays, actualDays > quotedDays ? quotedIncludedKm : 0)
    : quotedIncludedKm;

  const tollPolicyStr = String(trip?.tollPolicy || '').toLowerCase();
  const tollsIncludedInQuote =
    isItemizedOutstation &&
    (tollPolicyStr.includes('toll included') || tollPolicyStr.includes('all-inclusive'));
  const quotedTolls = tollsIncludedInQuote
    ? Math.max(0, baseFare - quotedKmBase - quotedDriverBata - quotedPermit)
    : 0;

  const billableKm =
    isItemizedOutstation
      ? actualKm > 0
        ? Math.max(actualKm, includedKm)
        : includedKm
      : actualKm;
  const kmBaseAmount = isItemizedOutstation ? billableKm * extraKmRate : baseFare;

  const extraKm = actualKm > 0 && includedKm > 0 && actualKm > includedKm ? actualKm - includedKm : 0;
  const extraKmCharge = isItemizedOutstation
    ? 0
    : overrides.extraKmCharge !== undefined
      ? Math.max(0, Number(overrides.extraKmCharge) || 0)
      : hasOdoOverride
        ? extraKm * extraKmRate
        : extraKm > 0 && extraKmRate > 0
          ? extraKm * extraKmRate
          : Math.max(0, Number(trip?.extraKmCharge ?? 0) || 0);

  const actualHrs = Math.max(0, Number(overrides.actualHrs ?? trip?.actualHrs ?? 0) || 0);
  const extraHrRate = Math.max(0, Number(overrides.extraHrRate ?? trip?.extraHrRate ?? 0) || 0);
  const extraHrs = actualHrs > 0 && includedHrs > 0 && actualHrs > includedHrs ? actualHrs - includedHrs : 0;
  const extraHrCharge =
    overrides.extraHrCharge !== undefined
      ? Math.max(0, Number(overrides.extraHrCharge) || 0)
      : overrides.actualHrs !== undefined
        ? extraHrs * extraHrRate
        : extraHrs > 0 && extraHrRate > 0
          ? extraHrs * extraHrRate
          : Math.max(0, Number(trip?.extraHrCharge ?? 0) || 0);

  const rawTollCharges =
    overrides.tollCharges !== undefined
      ? Math.max(0, Number(overrides.tollCharges) || 0)
      : Math.max(0, Number(trip?.tollCharges ?? 0) || 0);
  const tollPlazaCount = Math.max(
    0,
    Number(overrides.tollPlazaCount ?? trip?.tollPlazaCount ?? 0) || 0
  );
  const rawPermitCharges =
    overrides.permitCharges !== undefined
      ? Math.max(0, Number(overrides.permitCharges) || 0)
      : Math.max(0, Number(trip?.permitCharges ?? 0) || 0);

  // On itemized outstation trips, actual tolls/permit replace quoted estimates (zero double-counting)
  const tollCharges =
    isItemizedOutstation && overrides.tollCharges === undefined && rawTollCharges === 0
      ? quotedTolls
      : rawTollCharges;
  const permitCharges =
    isItemizedOutstation && overrides.permitCharges === undefined && rawPermitCharges === 0
      ? quotedPermit
      : rawPermitCharges;

  const parkingCharges = Math.max(0, Number(overrides.parkingCharges ?? trip?.parkingCharges ?? 0) || 0);
  const hasExplicitBreakdown =
    overrides.tollCharges !== undefined ||
    overrides.permitCharges !== undefined ||
    overrides.parkingCharges !== undefined ||
    overrides.otherExtras !== undefined ||
    Number(trip?.tollCharges || 0) > 0 ||
    Number(trip?.permitCharges || 0) > 0 ||
    Number(trip?.parkingCharges || 0) > 0 ||
    Number(trip?.otherExtras || 0) > 0 ||
    extraKmCharge > 0 ||
    extraHrCharge > 0;

  const legacyExtras = Math.max(0, Number(overrides.extraCharges ?? trip?.extraCharges ?? 0) || 0);
  const otherExtras = hasExplicitBreakdown
    ? Math.max(0, Number(overrides.otherExtras ?? trip?.otherExtras ?? 0) || 0)
    : legacyExtras;

  const totalExtras =
    tollCharges + permitCharges + parkingCharges + extraKmCharge + extraHrCharge + otherExtras;
  const grossCustomerBill = isItemizedOutstation
    ? kmBaseAmount + driverBata + tollCharges + permitCharges + parkingCharges + otherExtras
    : baseFare + totalExtras;
  const bookingAdvance = Math.max(0, Number(overrides.advance ?? trip?.advance ?? 0) || 0);
  const customerFuelAdvance = Math.max(
    0,
    Number(overrides.customerFuelAdvance ?? trip?.customerFuelAdvance ?? 0) || 0
  );
  const officeFuelAdvance = Math.max(
    0,
    Number(overrides.officeFuelAdvance ?? trip?.officeFuelAdvance ?? 0) || 0
  );
  const customerPaidBeforeDrop = bookingAdvance + customerFuelAdvance;
  const customerBalanceToCollect = Math.max(0, grossCustomerBill - customerPaidBeforeDrop);
  const collector =
    (overrides.paymentCollector ?? trip?.paymentCollector ?? 'Driver') === 'Office' ? 'Office' : 'Driver';

  const driverCollectedAtDrop = collector === 'Driver' ? customerBalanceToCollect : 0;
  const officeCollectedAtDrop = collector === 'Office' ? customerBalanceToCollect : 0;
  const driverCollectedFromCustomer = customerFuelAdvance + driverCollectedAtDrop;
  const totalCashWithDriver = driverCollectedFromCustomer + officeFuelAdvance;
  const officeCollectedFromCustomer = bookingAdvance + officeCollectedAtDrop;

  return {
    baseFare,
    isItemizedOutstation,
    billableKm,
    kmBaseAmount,
    driverBata,
    perDayBata,
    effectiveDays,
    quotedDays,
    quotedTolls,
    quotedPermit,
    startKm,
    closeKm,
    dropOdoKm,
    dropRunKm,
    emptyReturnKm,
    earlyDropActive,
    actualKm,
    includedKm,
    extraKm,
    extraKmRate,
    extraKmCharge,
    includedHrs,
    actualHrs,
    extraHrs,
    extraHrRate,
    extraHrCharge,
    tollCharges,
    tollPlazaCount,
    permitCharges,
    parkingCharges,
    otherExtras,
    totalExtras,
    extras: totalExtras,
    grossCustomerBill,
    fare: grossCustomerBill,
    bookingAdvance,
    adv: bookingAdvance,
    customerFuelAdvance,
    officeFuelAdvance,
    customerPaidBeforeDrop,
    customerBalanceToCollect,
    customerBalanceToDriver: customerBalanceToCollect,
    collector,
    driverCollectedAtDrop,
    officeCollectedAtDrop,
    driverCollectedFromCustomer,
    totalCashWithDriver,
    officeCollectedFromCustomer
  };
}

/**
 * Backward-compatible alias for legacy callers.
 */
export function computeManualSettlement(trip, overrides = {}) {
  return computeTripClosingMath(trip, overrides);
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
      const decoded = decodeTripFromSheet({
        ...row,
        id: row.id || `KT-BK-${Date.now()}-${idx}`,
        customerName: row.customerName || 'Customer',
        phone: String(row.phone || ''),
        tripCategory: row.tripCategory || 'Outstation Round Trip',
        vehicle: row.vehicle || 'Sedan',
        pickupDate: row.pickupDate ? toIsoDate(row.pickupDate) || String(row.pickupDate) : '',
        pickupTime: cleanSheetTime(row.pickupTime),
        pickupLocation: row.pickupLocation || '',
        dropLocation: row.dropLocation || '',
        agreedRate: agreed,
        advance: adv,
        driverName: row.driverName || '',
        driverPhone: String(row.driverPhone || ''),
        vehicleNumber: row.vehicleNumber || '',
        manifestStatus: row.manifestStatus || 'Confirmed',
        notes: row.notes || '',
        createdAt: row.createdAt || new Date().toISOString(),
        updatedAt: row.updatedAt || new Date().toISOString()
      });
      return {
        ...decoded,
        route: decoded.route || buildCanonicalRouteString(decoded)
      };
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
    .filter((row) => row && row.id !== OFFICE_QR_RECORD_ID && (row.name || row.phone))
    .map((row, idx) => {
      const rawArea = String(row.area || row.city || '').trim();
      const area = cleanPlaceName(rawArea);
      const pincode = extractPincode(row.pincode) || extractPincode(rawArea) || lookupPincodeByPlace(area);
      return {
        id: row.id || `DRV-${idx + 1}`,
        name: String(row.name || '').trim(),
        phone: String(row.phone || '').replace(/\D/g, '').slice(-10),
        category: row.category || normalizeVehicleCategory(row.vehicle || ''),
        vehicle: String(row.vehicle || '').trim() || 'Swift Dzire',
        plate: row.plate ? formatIndianPlateNumber(String(row.plate)) : '',
        zone: row.zone || inferZoneFromAddress(area) || '',
        area,
        pincode,
        boardType: row.boardType || '',
        carrier: row.carrier || '',
        driveFolderUrl: String(row.driveFolderUrl || row.docUrl || '').trim(),
        dlPhotoUrl: String(row.dlPhotoUrl || '').trim(),
        rcPhotoUrl: String(row.rcPhotoUrl || '').trim(),
        carPhotoUrl: String(row.carPhotoUrl || '').trim(),
        languages: Array.isArray(row.languages)
          ? row.languages
          : String(row.languages || 'Tamil')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
        partnerType: row.partnerType || 'Owner-Driver',
        isOwnVehicle: Boolean(row.isOwnVehicle),
        priorityRank: Number.isFinite(Number(row.priorityRank)) && Number(row.priorityRank) > 0 ? Number(row.priorityRank) : 9999,
        notes: String(row.notes || '').trim(),
        createdAt: row.createdAt || '',
        updatedAt: row.updatedAt || ''
      };
    })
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
    return Date.now() - ts < 7 * 24 * 60 * 60 * 1000;
  });
  return [...recentLocalOnly, ...merged];
}

export async function postToSheet(sheetUrl, payload) {
  const target = sanitizeSheetUrl(sheetUrl);
  if (!target) return false;
  try {
    const isLocalApi = target.startsWith('/');
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': isLocalApi ? 'application/json' : 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return res.ok;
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

/**
 * Resolve a trip's expected closing ISO date (YYYY-MM-DD):
 * uses `returnDate` if present (clamped >= `pickupDate`), otherwise derives
 * `pickupDate + (days - 1)` for multi-day non-local trips, falling back to `pickupDate`.
 */
export function getTripClosingDateIso(trip) {
  return resolveTripEndDateIso(trip);
}

/**
 * Date-chip filter for Operations Desk ('all' | 'today' | 'tomorrow' | 'needs_cab').
 * Fail-safe: on 'today', keeps overdue unclosed On Trip journeys AND past-date
 * unstarted Confirmed trips visible so none silently vanish if auto-start was skipped.
 */
export function matchesOperationsDateFilter(trip, dateFilter, { todayIso = '', tomorrowIso = '' } = {}) {
  if (!trip) return false;
  const status = normalizeManifestStatus(trip.manifestStatus);
  if (dateFilter === 'today') {
    const startIso = toIsoDate(trip.pickupDate);
    const endIso = getTripClosingDateIso(trip);
    const isOverdueClose = status === 'On Trip' && Boolean(endIso && todayIso && endIso <= todayIso);
    const isOverdueConfirmed = status === 'Confirmed' && Boolean(startIso && todayIso && startIso <= todayIso);
    if (!isTripActiveOnDate(trip, todayIso) && !isOverdueClose && !isOverdueConfirmed) return false;
  }
  if (dateFilter === 'tomorrow' && !isTripActiveOnDate(trip, tomorrowIso)) return false;
  if (
    dateFilter === 'needs_cab' &&
    !(
      status === 'Confirmed' &&
      !String(trip.driverName || '').trim() &&
      !String(trip.vehicleNumber || '').trim()
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Partition filtered dispatch trips into the operational columns/pills:
 * 1. action   — Pending quotations + Confirmed trips still needing a car/driver
 * 2. assigned — Confirmed trips with car/driver assigned, waiting for pickup
 * 3. ontrip   — Live multi-day trips still running past the target closing date
 * 4. closing  — Daily Trip Closing: On Trip journeys ending on/before `closingDateIso`
 *               (includes overdue unclosed trips from earlier days so none slip through)
 * 5. closed   — Completed trips awaiting driver settlement / bill & review
 *
 * When `closingDateIso` is omitted, `closing` stays empty and all `On Trip` journeys
 * stay in `ontrip` for backward compatibility.
 */
export function groupTripsByOperationsColumn(
  trips = [],
  { hideClosed = false, closingDateIso = '', exactClosingOnly = false } = {}
) {
  const action = [];
  const assigned = [];
  const ontrip = [];
  const closing = [];
  const closed = [];
  const targetClose = toIsoDate(closingDateIso);

  for (const t of trips) {
    if (!t) continue;
    const s = normalizeManifestStatus(t.manifestStatus);
    const hasCar = Boolean(String(t.driverName || '').trim() || String(t.vehicleNumber || '').trim());
    if (s === 'Completed') {
      const settled = Boolean(t.driverSettledOffline || t.commissionSettled);
      if (hideClosed && settled && t.reviewSent) continue;
      closed.push(t);
    } else if (s === 'On Trip') {
      const endIso = getTripClosingDateIso(t);
      const isDueForClosing =
        Boolean(targetClose && endIso) &&
        (exactClosingOnly ? endIso === targetClose : endIso <= targetClose);
      if (isDueForClosing) {
        closing.push(t);
      } else {
        ontrip.push(t);
      }
    } else if (s === 'Quotation' || (s === 'Confirmed' && !hasCar)) {
      action.push(t);
    } else {
      assigned.push(t);
    }
  }

  action.sort(compareTripsByUpcomingNext);
  assigned.sort(compareTripsByUpcomingNext);
  ontrip.sort(compareTripsByUpcomingNext);
  closing.sort((a, b) => {
    const aEnd = getTripClosingDateIso(a);
    const bEnd = getTripClosingDateIso(b);
    if (aEnd !== bEnd) return aEnd.localeCompare(bEnd);
    return compareTripsByUpcomingNext(a, b);
  });
  closed.sort((a, b) => {
    const aClosed = (a.driverSettledOffline || a.commissionSettled) && a.reviewSent ? 1 : 0;
    const bClosed = (b.driverSettledOffline || b.commissionSettled) && b.reviewSent ? 1 : 0;
    if (aClosed !== bClosed) return aClosed - bClosed;
    return getTripSortTimestampIST(b) - getTripSortTimestampIST(a);
  });

  return { action, assigned, ontrip, closing, closed };
}
