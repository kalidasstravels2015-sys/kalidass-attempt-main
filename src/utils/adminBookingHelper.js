// Shared utilities for Kalidass Travels Admin Booking Flow
// Handles WhatsApp quote/chat parsing, international phones, multi-day ranges,
// zero-breaking-change Google Sheet metadata encoding, and WA message builders.

import { isVehicleEligibleForOneWay } from './routeDistanceAndToll.js';
import {
  TRIP_CATEGORY,
  TRIP_CATEGORY_OPTIONS,
  LOCAL_PACKAGE_PRESETS,
  normalizeTripCategory,
  isLocalPackageTrip,
  formatLocalPackageLabel,
  extractCleanLocationAndMap,
  formatTripRouteDisplay
} from './tripSchema.js';

export { TRIP_CATEGORY, normalizeTripCategory, isLocalPackageTrip, formatLocalPackageLabel, formatTripRouteDisplay };

export const TRIP_CATEGORIES = TRIP_CATEGORY_OPTIONS;

export const LOCAL_PACKAGES = [
  ...LOCAL_PACKAGE_PRESETS,
  { id: 'custom', key: '', label: 'Custom Package', hrs: 0, km: 0 }
];

const META_PREFIX = '[[KT_META:';
const META_SUFFIX = ']]';

const MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

// ==========================================
// PHONE & WHATSAPP HELPERS (INTERNATIONAL SAFE)
// ==========================================

const MONTH_SHORT_UPPER = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/**
 * Normalizes any quotation/booking reference into the single unified KT/DDMMM/NN format
 * (e.g. "Q-221126-7" -> "KT/22NOV/07", "#kt/22nov/07" -> "KT/22NOV/07").
 */
export function normalizeUnifiedTripId(rawId = '') {
  const s = String(rawId || '').trim().replace(/^#+/, '').trim();
  if (!s) return '';
  const qMatch = s.match(/^Q-(\d{2})(\d{2})\d{2}-(\d+)$/i);
  if (qMatch) {
    const dd = qMatch[1];
    const mmIdx = Math.max(0, Math.min(11, parseInt(qMatch[2], 10) - 1));
    const seq = String(parseInt(qMatch[3], 10)).padStart(2, '0');
    return `KT/${dd}${MONTH_SHORT_UPPER[mmIdx] || 'NOV'}/${seq}`;
  }
  const ktMatch = s.match(/^KT\/(\d{1,2})([A-Za-z]{3})\/0*(\d+)(.*)$/i);
  if (ktMatch) {
    const dd = ktMatch[1].padStart(2, '0');
    const mon = ktMatch[2].toUpperCase();
    const seq = String(parseInt(ktMatch[3], 10)).padStart(2, '0');
    const suffix = (ktMatch[4] || '').trim();
    return `KT/${dd}${mon}/${seq}${suffix}`;
  }
  return s.toUpperCase();
}

export function normalizePhoneNumber(raw) {
  const s = String(raw || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .trim();
  if (!s) return '';
  if (s.startsWith('+')) {
    const cleaned = '+' + s.slice(1).replace(/[^\d\s-]/g, '').replace(/\s+/g, ' ').trim();
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
      return `+91 ${digits.slice(1)}`;
    }
    if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) {
      return `+91 ${digits.slice(2)}`;
    }
    return cleaned;
  }
  const digits = s.replace(/\D/g, '');
  if (!digits) return s;
  // International dialing prefix "00..." -> "+..."
  if (digits.startsWith('00') && digits.length >= 9) {
    const intl = digits.slice(2);
    if (intl.length === 12 && /^91[6-9]\d{9}$/.test(intl)) {
      return `+91 ${intl.slice(2)}`;
    }
    return '+' + intl;
  }
  // Indian mobile with leading 0 (e.g. 098408 16784)
  if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
    return `+91 ${digits.slice(1)}`;
  }
  // Bare 10-digit Indian mobile -> always include +91 country code
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91 ${digits}`;
  }
  // Indian mobile with 91 prefix without '+'
  if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) {
    return `+91 ${digits.slice(2)}`;
  }
  if (digits.length > 10) {
    return '+' + digits;
  }
  return s;
}

export function getWhatsAppDigits(rawPhone) {
  const s = String(rawPhone || '').trim();
  if (!s) return '';
  const digits = s.replace(/\D/g, '');
  if (!digits) return '';
  // Bare 10-digit Indian mobile number -> prepend 91
  if (digits.length === 10 && /^[6-9]/.test(digits) && !s.startsWith('+')) {
    return '91' + digits;
  }
  // International or already prefixed with country code (e.g. 91..., 1..., 880..., 60...)
  return digits;
}

export function stripWhatsAppIcons(text = '') {
  return String(text || '')
    .replace(/\u2794/g, '→')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, '')
    .replace(/^[ \t]+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildWhatsAppUrl(phone, text = '') {
  const digits = getWhatsAppDigits(phone);
  const cleanText = stripWhatsAppIcons(text);
  const encoded = encodeURIComponent(cleanText);
  if (digits) {
    return `https://wa.me/${digits}${encoded ? `?text=${encoded}` : ''}`;
  }
  return `https://wa.me/${encoded ? `?text=${encoded}` : ''}`;
}

export function formatPhoneForDisplay(rawPhone) {
  const s = String(rawPhone || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .trim();
  if (!s || s.includes('#ERROR') || s.includes('ERROR')) return '';
  if (s.startsWith('+')) {
    const digits = s.replace(/\D/g, '');
    if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
      return `+91 ${digits.slice(1)}`;
    }
    return s;
  }
  const digits = s.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91 ${digits}`;
  }
  if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
    return `+91 ${digits.slice(1)}`;
  }
  if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) {
    return `+91 ${digits.slice(2)}`;
  }
  if (digits.length > 10) {
    return `+${digits}`;
  }
  return s;
}

// ==========================================
// DATE & MULTI-DAY HELPERS
// ==========================================

export function toIsoDate(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  if (s.includes('T')) {
    try {
      const dt = new Date(s);
      if (!isNaN(dt.getTime())) {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(dt);
      }
    } catch (_) {}
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  // Handle natural month formats like "2 Dec 2026", "02 Dec", "Dec 2, 2026"
  const MONTHS = {
    jan: '01', january: '01',
    feb: '02', february: '02',
    mar: '03', march: '03',
    apr: '04', april: '04',
    may: '05',
    jun: '06', june: '06',
    jul: '07', july: '07',
    aug: '08', august: '08',
    sep: '09', sept: '09', september: '09',
    oct: '10', october: '10',
    nov: '11', november: '11',
    dec: '12', december: '12'
  };
  const dMonY = s.match(/\b(\d{1,2})\s+([a-zA-Z]{3,9})(?:[,\s]+(\d{2,4}))?\b/);
  if (dMonY) {
    const mm = MONTHS[dMonY[2].toLowerCase()];
    if (mm) {
      const dd = dMonY[1].padStart(2, '0');
      const fallbackYear = getTodayIsoIST().slice(0, 4);
      const yyyy = dMonY[3] ? (dMonY[3].length === 2 ? `20${dMonY[3]}` : dMonY[3]) : fallbackYear;
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  const monDY = s.match(/\b([a-zA-Z]{3,9})\s+(\d{1,2})(?:[,\s]+(\d{2,4}))?\b/);
  if (monDY) {
    const mm = MONTHS[monDY[1].toLowerCase()];
    if (mm) {
      const dd = monDY[2].padStart(2, '0');
      const fallbackYear = getTodayIsoIST().slice(0, 4);
      const yyyy = monDY[3] ? (monDY[3].length === 2 ? `20${monDY[3]}` : monDY[3]) : fallbackYear;
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return '';
}

export function addDaysToIsoDate(isoDate, offsetDays) {
  const base = toIsoDate(isoDate);
  if (!base) return '';
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (Number(offsetDays) || 0)));
  return dt.toISOString().split('T')[0];
}

export function computeTripDays(pickupDate, returnDate) {
  const p = toIsoDate(pickupDate);
  const r = toIsoDate(returnDate);
  if (!p || !r) return 1;
  const [py, pm, pd] = p.split('-').map(Number);
  const [ry, rm, rd] = r.split('-').map(Number);
  const diffMs = Date.UTC(ry, rm - 1, rd) - Date.UTC(py, pm - 1, pd);
  const diffDays = Math.round(diffMs / 86400000) + 1;
  return diffDays >= 1 ? diffDays : 1;
}

export function formatShortDate(isoDate, includeYear = false) {
  const iso = toIsoDate(isoDate);
  if (!iso) return String(isoDate || '');
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mon = months[m - 1] || '';
  return includeYear ? `${d} ${mon} ${y}` : `${d} ${mon}`;
}

export function getTodayIsoIST(offsetDays = 0, nowMs = Date.now()) {
  const now = new Date(nowMs);
  const todayIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  return offsetDays ? addDaysToIsoDate(todayIst, offsetDays) : todayIst;
}

/**
 * Resolve a trip's expected closing ISO date (YYYY-MM-DD):
 * uses `returnDate` if present (clamped to >= `pickupDate`), otherwise derives
 * `pickupDate + (days - 1)` for multi-day non-local trips, falling back to `pickupDate`.
 */
export function resolveTripEndDateIso(trip) {
  if (!trip) return '';
  const start = toIsoDate(trip.pickupDate);
  const explicitReturn = toIsoDate(trip.returnDate);
  if (explicitReturn) {
    return start && explicitReturn < start ? start : explicitReturn;
  }
  if (!start) return '';
  const days = Math.floor(Number(trip.days) || 0);
  if (days > 1 && !isLocalPackageTrip(trip)) {
    return addDaysToIsoDate(start, days - 1);
  }
  return start;
}

export function isTripActiveOnDate(trip, targetIsoDate) {
  const target = toIsoDate(targetIsoDate);
  if (!target) return false;
  const start = toIsoDate(trip?.pickupDate);
  if (!start) {
    return String(trip?.pickupDate || '').includes(target);
  }
  const end = resolveTripEndDateIso(trip) || start;
  return target >= start && target <= end;
}

// ==========================================
// 4-STAGE PIPELINE STATUS & IST AUTO-START
// ==========================================

export const PIPELINE_STAGES = ['Quotation', 'Confirmed', 'On Trip', 'Completed'];

export function normalizeManifestStatus(rawStatus) {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (!s || s === 'quotation' || s === 'follow-up' || s === 'followup' || s === 'enquiry' || s === 'inquiry' || s === 'lead') {
    return 'Quotation';
  }
  if (s === 'confirmed' || s === 'unassigned' || s === 'need driver' || s === 'needs driver' || s === 'booked') {
    return 'Confirmed';
  }
  if (s === 'on trip' || s === 'ontrip' || s === 'active' || s === 'running' || s === 'on road') {
    return 'On Trip';
  }
  if (s === 'completed' || s === 'settled' || s === 'closed' || s === 'finished') {
    return 'Completed';
  }
  return 'Confirmed';
}

export function parseTripPickupTimestampIST(pickupDate, pickupTime) {
  const iso = toIsoDate(pickupDate);
  if (!iso) return null;

  const rawTime = String(pickupTime || '').trim();
  if (!rawTime) return null;

  let hours = null;
  let minutes = 0;
  const ampm = rawTime.match(/(\d{1,2})(?:\s*[:.]\s*(\d{2}))?\s*(AM|PM)\b/i);
  const h24 = rawTime.match(/\b(\d{1,2})\s*[:.]\s*(\d{2})\b/);
  if (ampm) {
    hours = parseInt(ampm[1], 10);
    minutes = ampm[2] ? parseInt(ampm[2], 10) : 0;
    const meridiem = ampm[3].toUpperCase();
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    hours = Math.max(0, Math.min(23, hours));
    minutes = Math.max(0, Math.min(59, minutes));
  } else if (h24) {
    hours = Math.max(0, Math.min(23, parseInt(h24[1], 10)));
    minutes = Math.max(0, Math.min(59, parseInt(h24[2], 10)));
  }

  if (hours === null || Number.isNaN(hours) || Number.isNaN(minutes)) return null;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ts = Date.parse(`${iso}T${hh}:${mm}:00+05:30`);
  return Number.isNaN(ts) ? null : ts;
}

/**
 * Returns an IST epoch timestamp for sorting trips chronologically ("upcoming next").
 * Falls back to end-of-day IST when pickupDate is set without pickupTime, and
 * Number.MAX_SAFE_INTEGER when no valid pickupDate is present.
 */
export function getTripSortTimestampIST(trip) {
  const exact = parseTripPickupTimestampIST(trip?.pickupDate, trip?.pickupTime);
  if (exact !== null) return exact;

  const iso = toIsoDate(trip?.pickupDate);
  if (iso) {
    const fallback = Date.parse(`${iso}T23:59:59+05:30`);
    if (!Number.isNaN(fallback)) return fallback;
  }

  return Number.MAX_SAFE_INTEGER;
}

/**
 * Comparator that orders trips by upcoming pickup date/time first (ascending),
 * tie-breaking same-slot trips with unassigned driver first, then by trip ID.
 */
export function compareTripsByUpcomingNext(a, b) {
  const diff = getTripSortTimestampIST(a) - getTripSortTimestampIST(b);
  if (diff !== 0) return diff;

  const aMissing = !String(a?.driverName || '').trim() ? 0 : 1;
  const bMissing = !String(b?.driverName || '').trim() ? 0 : 1;
  if (aMissing !== bMissing) return aMissing - bMissing;

  return String(a?.id || '').localeCompare(String(b?.id || ''));
}

export function shouldAutoMoveToOnTrip(trip, nowMs = Date.now()) {
  if (!trip) return false;
  if (trip.disableAutoStart) return false;
  if (trip.isServiceBlock) return false;
  if (normalizeManifestStatus(trip.manifestStatus) !== 'Confirmed') return false;
  const hasDriver = Boolean(String(trip.driverName || '').trim() || String(trip.vehicleNumber || '').trim());
  if (!hasDriver) return false;
  const pickupMs = parseTripPickupTimestampIST(trip.pickupDate, trip.pickupTime);
  if (pickupMs === null) return false;
  // Never auto-promote a trip that was created after its listed pickup time had already passed
  // (e.g. entering "15 Dec @ 03:00 AM" at 10:30 AM on 15 Dec when pickup is actually early morning next day).
  const createdMs = Date.parse(trip.createdAt || '');
  if (!Number.isNaN(createdMs) && createdMs > pickupMs) return false;
  return nowMs >= pickupMs;
}

export function isOverdueWithoutDriver(trip, nowMs = Date.now()) {
  if (!trip) return false;
  if (trip.isServiceBlock) return false;
  if (normalizeManifestStatus(trip.manifestStatus) !== 'Confirmed') return false;
  const hasDriver = Boolean(String(trip.driverName || '').trim() || String(trip.vehicleNumber || '').trim());
  if (hasDriver) return false;
  const pickupMs = parseTripPickupTimestampIST(trip.pickupDate, trip.pickupTime);
  if (pickupMs === null) return false;
  return nowMs >= pickupMs;
}

function parseNaturalDate(text, fallbackYear, explicitYearFound = false) {
  const todayIst = getTodayIsoIST();
  const [istYear, istMonth] = todayIst.split('-').map(Number);
  const yearNow = fallbackYear || istYear;
  const s = String(text || '').trim();

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmy) {
    const ddNum = parseInt(dmy[1], 10);
    const mmNum = parseInt(dmy[2], 10);
    if (ddNum >= 1 && ddNum <= 31 && mmNum >= 1 && mmNum <= 12) {
      const dd = String(ddNum).padStart(2, '0');
      const mm = String(mmNum).padStart(2, '0');
      const yyyy = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
      return `${yyyy}-${mm}-${dd}`;
    }
  }

  // Scan ALL occurrences of "26 Nov", "23 Nov 2026", "26th Nov" so non-months like "3 Days" are skipped!
  const dMonRegex = /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})(?:[\s,]+(20\d{2}))?\b/gi;
  for (const m of s.matchAll(dMonRegex)) {
    const mon = MONTH_MAP[m[2].toLowerCase()];
    const dayNum = parseInt(m[1], 10);
    if (mon && dayNum >= 1 && dayNum <= 31) {
      const dd = String(dayNum).padStart(2, '0');
      const mm = String(mon).padStart(2, '0');
      let yyyy = m[3] ? Number(m[3]) : yearNow;
      // Smart year rollover if no explicit year in quote and month is >2 months behind today (e.g. quoting in Dec for Jan)
      if (!m[3] && !explicitYearFound) {
        if (mon < istMonth - 2) {
          yyyy = istYear + 1;
        }
      }
      return `${yyyy}-${mm}-${dd}`;
    }
  }

  // Also support "Nov 26" or "Nov 26, 2026"
  const monDRegex = /\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:[\s,]+(20\d{2}))?\b/gi;
  for (const m of s.matchAll(monDRegex)) {
    const mon = MONTH_MAP[m[1].toLowerCase()];
    const dayNum = parseInt(m[2], 10);
    if (mon && dayNum >= 1 && dayNum <= 31) {
      const dd = String(dayNum).padStart(2, '0');
      const mm = String(mon).padStart(2, '0');
      let yyyy = m[3] ? Number(m[3]) : yearNow;
      if (!m[3] && !explicitYearFound) {
        if (mon < istMonth - 2) {
          yyyy = istYear + 1;
        }
      }
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return '';
}

// ==========================================
// ZERO-BREAKING-CHANGE GOOGLE SHEET METADATA CODEC
// ==========================================

export function getCleanNotes(rawNotes) {
  const s = String(rawNotes || '');
  const idx = s.indexOf(META_PREFIX);
  if (idx === -1) return s.trim();
  return s.slice(0, idx).trim();
}

export function extractMetaFromNotes(rawNotes) {
  const s = String(rawNotes || '');
  const start = s.indexOf(META_PREFIX);
  if (start === -1) return null;
  const end = s.lastIndexOf(META_SUFFIX);
  if (end <= start) return null;
  try {
    const jsonStr = s.slice(start + META_PREFIX.length, end);
    return JSON.parse(jsonStr);
  } catch (_) {
    return null;
  }
}

export function encodeTripForSheet(trip) {
  const cleanNotes = getCleanNotes(trip.notes);
  const meta = {};
  if (trip.returnDate && trip.returnDate !== trip.pickupDate) meta.returnDate = trip.returnDate;
  if (trip.returnTime) meta.returnTime = String(trip.returnTime).trim();
  if (trip.pickupMapUrl) meta.pickupMapUrl = String(trip.pickupMapUrl).trim();
  if (Number(trip.days) > 1) meta.days = Number(trip.days);
  if (trip.paxCount) meta.paxCount = String(trip.paxCount).trim();
  if (trip.guestName) meta.guestName = String(trip.guestName).trim();
  if (trip.guestPhone) meta.guestPhone = String(trip.guestPhone).trim();
  if (trip.quoteRef) meta.quoteRef = String(trip.quoteRef).trim();
  if (trip.hotelName) meta.hotelName = String(trip.hotelName).trim();
  if (trip.flightNumber) meta.flightNumber = String(trip.flightNumber).trim();
  if (trip.terminal) meta.terminal = String(trip.terminal).trim();
  if (trip.airportDirection) meta.airportDirection = String(trip.airportDirection).trim();
  if (trip.packageLabel) meta.packageLabel = String(trip.packageLabel).trim();
  if (Number(trip.includedKm) > 0) meta.includedKm = Number(trip.includedKm);
  if (Number(trip.includedHrs) > 0) meta.includedHrs = Number(trip.includedHrs);
  if (Number(trip.extraKmRate) > 0) meta.extraKmRate = Number(trip.extraKmRate);
  if (Number(trip.extraHrRate) > 0) meta.extraHrRate = Number(trip.extraHrRate);
  if (Number(trip.nightStayCharge) > 0) meta.nightStayCharge = Number(trip.nightStayCharge);
  if (Number(trip.hillCharge) > 0) meta.hillCharge = Number(trip.hillCharge);
  if (trip.gstApplicable) meta.gstApplicable = true;
  if (Number(trip.gstAmount) > 0) meta.gstAmount = Number(trip.gstAmount);
  if (trip.companyGstin) meta.companyGstin = String(trip.companyGstin).trim();
  if (Number(trip.suggestedAdvance) > 0) meta.suggestedAdvance = Number(trip.suggestedAdvance);
  if (trip.tollPolicy) meta.tollPolicy = String(trip.tollPolicy).trim();
  if (Number(trip.statePermit) > 0) meta.statePermit = Number(trip.statePermit);
  if (Number(trip.driverBata) > 0) meta.driverBata = Number(trip.driverBata);
  if (Number(trip.quotedFare) > 0 && Number(trip.quotedFare) !== Number(trip.agreedRate)) {
    meta.quotedFare = Number(trip.quotedFare);
  }
  if (trip.discountType && trip.discountType !== 'none') meta.discountType = String(trip.discountType).trim();
  if (Number(trip.discountValue) > 0) meta.discountValue = Number(trip.discountValue);
  if (Number(trip.discountKm) > 0) meta.discountKm = Number(trip.discountKm);
  if (Number(trip.discountAmount) > 0) meta.discountAmount = Number(trip.discountAmount);
  if (trip.discountLabel) meta.discountLabel = String(trip.discountLabel).trim();
  if (trip.tourKey) meta.tourKey = String(trip.tourKey).trim();
  if (Number(trip.extraCharges) > 0) meta.extraCharges = Number(trip.extraCharges);
  if (Number(trip.tollCharges) > 0) meta.tollCharges = Number(trip.tollCharges);
  if (Number(trip.tollPlazaCount) > 0) meta.tollPlazaCount = Number(trip.tollPlazaCount);
  if (Number(trip.permitCharges) > 0) meta.permitCharges = Number(trip.permitCharges);
  if (Number(trip.parkingCharges) > 0) meta.parkingCharges = Number(trip.parkingCharges);
  if (Number(trip.otherExtras) > 0) meta.otherExtras = Number(trip.otherExtras);
  if (Number(trip.startKm) > 0) meta.startKm = Number(trip.startKm);
  if (Number(trip.closeKm) > 0) meta.closeKm = Number(trip.closeKm);
  if (Number(trip.dropOdoKm) > 0) meta.dropOdoKm = Number(trip.dropOdoKm);
  if (Number(trip.emptyReturnKm) > 0) meta.emptyReturnKm = Number(trip.emptyReturnKm);
  if (trip.earlyDropLocation) meta.earlyDropLocation = String(trip.earlyDropLocation).trim();
  if (trip.emptyReturnDest) meta.emptyReturnDest = String(trip.emptyReturnDest).trim();
  if (Number(trip.totalKm) > 0) meta.totalKm = Number(trip.totalKm);
  if (trip.startDateTime) meta.startDateTime = String(trip.startDateTime).trim();
  if (trip.closeDateTime) meta.closeDateTime = String(trip.closeDateTime).trim();
  if (Number(trip.actualDays) > 0) meta.actualDays = Number(trip.actualDays);
  if (Number(trip.actualHrs) > 0) meta.actualHrs = Number(trip.actualHrs);
  if (Number(trip.extraKmCharge) > 0) meta.extraKmCharge = Number(trip.extraKmCharge);
  if (Number(trip.extraHrCharge) > 0) meta.extraHrCharge = Number(trip.extraHrCharge);
  if (Number(trip.customerFuelAdvance) > 0) meta.customerFuelAdvance = Number(trip.customerFuelAdvance);
  if (Number(trip.officeFuelAdvance) > 0) meta.officeFuelAdvance = Number(trip.officeFuelAdvance);
  if (trip.extraChargesNote) meta.extraChargesNote = String(trip.extraChargesNote).trim();
  if (trip.finalCollected !== undefined && trip.finalCollected !== null && trip.finalCollected !== '') {
    meta.finalCollected = Number(trip.finalCollected);
  }
  if (trip.paymentCollector) meta.paymentCollector = String(trip.paymentCollector).trim();
  if (trip.closeToken) meta.closeToken = String(trip.closeToken).trim();
  if (trip.closedBy) meta.closedBy = String(trip.closedBy).trim();
  if (trip.driverReadingSubmitted) meta.driverReadingSubmitted = true;
  if (trip.driverSubmittedAt) meta.driverSubmittedAt = String(trip.driverSubmittedAt);
  if (trip.driverCloseLocked) meta.driverCloseLocked = true;
  if (trip.driverSettledOffline || trip.commissionSettled) {
    meta.driverSettledOffline = true;
    meta.commissionSettled = true;
  }
  if (trip.driverSettledAt || trip.commissionSettledAt) {
    const settledTs = String(trip.driverSettledAt || trip.commissionSettledAt);
    meta.driverSettledAt = settledTs;
    meta.commissionSettledAt = settledTs;
  }
  if (trip.reviewSent) meta.reviewSent = true;
  if (trip.reviewSentAt) meta.reviewSentAt = String(trip.reviewSentAt);
  if (trip.startedAt) meta.startedAt = String(trip.startedAt);
  if (trip.completedAt) meta.completedAt = String(trip.completedAt);
  if (trip.disableAutoStart) meta.disableAutoStart = true;
  if (trip.bookedBy) meta.bookedBy = String(trip.bookedBy).trim();
  if (trip.updatedBy) meta.updatedBy = String(trip.updatedBy).trim();
  if (trip.isServiceBlock) meta.isServiceBlock = true;
  if (Array.isArray(trip.dayPlan) && trip.dayPlan.length > 0) {
    meta.dayPlan = trip.dayPlan.map((d, i) => ({
      day: d.day || i + 1,
      date: d.date || '',
      pkg: d.pkg || '',
      duty: d.duty || '',
      rate: Number(d.rate) || 0
    }));
  }

  const hasMeta = Object.keys(meta).length > 0;
  const serializedNotes = hasMeta
    ? `${cleanNotes ? `${cleanNotes}\n` : ''}${META_PREFIX}${JSON.stringify(meta)}${META_SUFFIX}`
    : cleanNotes;

  return {
    ...trip,
    notes: serializedNotes,
    // Also include top-level v3 column values for sheets upgraded to v3 Apps Script
    returnDate: trip.returnDate || '',
    days: Number(trip.days) || 1,
    guestName: trip.guestName || '',
    guestPhone: trip.guestPhone || '',
    paxCount: trip.paxCount || '',
    quoteRef: trip.quoteRef || '',
    billingTerms: buildCompactTermsSummary(trip),
    dayPlanJson: Array.isArray(trip.dayPlan) && trip.dayPlan.length > 0 ? JSON.stringify(trip.dayPlan) : ''
  };
}

export function decodeTripFromSheet(row) {
  const meta = extractMetaFromNotes(row.notes) || {};
  let dayPlan = Array.isArray(meta.dayPlan) ? meta.dayPlan : [];
  if (dayPlan.length === 0 && row.dayPlanJson) {
    try {
      const parsed = JSON.parse(row.dayPlanJson);
      if (Array.isArray(parsed)) dayPlan = parsed;
    } catch (_) {}
  }

  const pickupDate = toIsoDate(row.pickupDate) || String(row.pickupDate || '');
  const returnDate = toIsoDate(row.returnDate || meta.returnDate) || '';
  const days = Number(row.days || meta.days) || (returnDate ? computeTripDays(pickupDate, returnDate) : 1);

  const status = normalizeManifestStatus(row.manifestStatus);
  const agreed = Number(row.agreedRate) || 0;
  const adv = Number(row.advance) || 0;
  const tollCh = Number(meta.tollCharges ?? row.tollCharges ?? 0) || 0;
  const permitCh = Number(meta.permitCharges ?? row.permitCharges ?? 0) || 0;
  const parkCh = Number(meta.parkingCharges ?? row.parkingCharges ?? 0) || 0;
  const extraKmCh = Number(meta.extraKmCharge ?? row.extraKmCharge ?? 0) || 0;
  const extraHrCh = Number(meta.extraHrCharge ?? row.extraHrCharge ?? 0) || 0;
  const hasExplicitExtras =
    tollCh > 0 ||
    permitCh > 0 ||
    parkCh > 0 ||
    extraKmCh > 0 ||
    extraHrCh > 0 ||
    Number(meta.otherExtras ?? row.otherExtras ?? 0) > 0;
  const otherEx = hasExplicitExtras
    ? Number(meta.otherExtras ?? row.otherExtras ?? 0) || 0
    : Number(meta.extraCharges ?? row.extraCharges ?? 0) || 0;
  const custFuelAdv = Number(meta.customerFuelAdvance ?? row.customerFuelAdvance ?? 0) || 0;
  const grossBill = agreed + tollCh + permitCh + parkCh + extraKmCh + extraHrCh + otherEx;
  const computedBalance = status === 'Completed' ? 0 : Math.max(0, grossBill - adv - custFuelAdv);

  return {
    ...row,
    pickupDate,
    returnDate,
    returnTime: String(meta.returnTime ?? row.returnTime ?? ''),
    pickupMapUrl: String(meta.pickupMapUrl ?? row.pickupMapUrl ?? ''),
    days,
    balance: computedBalance,
    paxCount: String(row.paxCount || meta.paxCount || ''),
    guestName: String(row.guestName || meta.guestName || ''),
    guestPhone: String(row.guestPhone || meta.guestPhone || ''),
    quoteRef: String(row.quoteRef || meta.quoteRef || ''),
    hotelName: String(meta.hotelName ?? row.hotelName ?? ''),
    flightNumber: String(meta.flightNumber ?? row.flightNumber ?? ''),
    terminal: String(meta.terminal ?? row.terminal ?? ''),
    airportDirection: String(meta.airportDirection ?? row.airportDirection ?? ''),
    packageLabel: String(meta.packageLabel ?? row.packageLabel ?? ''),
    includedKm: Number(meta.includedKm ?? row.includedKm) || 0,
    includedHrs: Number(meta.includedHrs ?? row.includedHrs) || 0,
    extraKmRate: Number(meta.extraKmRate ?? row.extraKmRate) || 0,
    extraHrRate: Number(meta.extraHrRate ?? row.extraHrRate) || 0,
    nightStayCharge: Number(meta.nightStayCharge ?? row.nightStayCharge) || 0,
    hillCharge: Number(meta.hillCharge ?? row.hillCharge) || 0,
    gstApplicable: Boolean(meta.gstApplicable || row.gstApplicable),
    gstAmount: Number(meta.gstAmount ?? row.gstAmount) || 0,
    companyGstin: String(meta.companyGstin ?? row.companyGstin ?? ''),
    suggestedAdvance: Number(meta.suggestedAdvance ?? row.suggestedAdvance) || 0,
    tollPolicy: String(meta.tollPolicy ?? row.tollPolicy ?? ''),
    statePermit: Number(meta.statePermit ?? row.statePermit) || 0,
    driverBata: Number(meta.driverBata ?? row.driverBata) || 0,
    quotedFare: Number(meta.quotedFare ?? row.quotedFare) || 0,
    discountType: String(meta.discountType ?? row.discountType ?? 'none'),
    discountValue: Number(meta.discountValue ?? row.discountValue) || 0,
    discountKm: Number(meta.discountKm ?? row.discountKm) || 0,
    discountAmount: Number(meta.discountAmount ?? row.discountAmount) || 0,
    discountLabel: String(meta.discountLabel ?? row.discountLabel ?? ''),
    tourKey: String(meta.tourKey ?? row.tourKey ?? ''),
    commissionPct: '',
    extraCharges: Number(meta.extraCharges ?? row.extraCharges ?? 0) || 0,
    tollCharges: Number(meta.tollCharges ?? row.tollCharges ?? 0) || 0,
    tollPlazaCount: Number(meta.tollPlazaCount ?? row.tollPlazaCount ?? 0) || 0,
    permitCharges: Number(meta.permitCharges ?? row.permitCharges ?? 0) || 0,
    parkingCharges: Number(meta.parkingCharges ?? row.parkingCharges ?? 0) || 0,
    otherExtras: Number(meta.otherExtras ?? row.otherExtras ?? 0) || 0,
    startKm: Number(meta.startKm ?? row.startKm ?? 0) || 0,
    closeKm: Number(meta.closeKm ?? row.closeKm ?? 0) || 0,
    dropOdoKm: Number(meta.dropOdoKm ?? row.dropOdoKm ?? 0) || 0,
    emptyReturnKm: Number(meta.emptyReturnKm ?? row.emptyReturnKm ?? 0) || 0,
    earlyDropLocation: String(meta.earlyDropLocation ?? row.earlyDropLocation ?? ''),
    emptyReturnDest: String(meta.emptyReturnDest ?? row.emptyReturnDest ?? ''),
    totalKm: Number(meta.totalKm ?? row.totalKm ?? 0) || 0,
    startDateTime: String(meta.startDateTime ?? row.startDateTime ?? ''),
    closeDateTime: String(meta.closeDateTime ?? row.closeDateTime ?? ''),
    actualDays: Number(meta.actualDays ?? row.actualDays ?? 0) || 0,
    actualHrs: Number(meta.actualHrs ?? row.actualHrs ?? 0) || 0,
    extraKmCharge: Number(meta.extraKmCharge ?? row.extraKmCharge ?? 0) || 0,
    extraHrCharge: Number(meta.extraHrCharge ?? row.extraHrCharge ?? 0) || 0,
    customerFuelAdvance: Number(meta.customerFuelAdvance ?? row.customerFuelAdvance ?? 0) || 0,
    officeFuelAdvance: Number(meta.officeFuelAdvance ?? row.officeFuelAdvance ?? 0) || 0,
    extraChargesNote: String(meta.extraChargesNote || row.extraChargesNote || ''),
    finalCollected: meta.finalCollected !== undefined ? Number(meta.finalCollected) : (row.finalCollected !== undefined ? Number(row.finalCollected) : undefined),
    paymentCollector: String(meta.paymentCollector || row.paymentCollector || 'Driver'),
    closeToken: String(meta.closeToken || row.closeToken || ''),
    closedBy: String(meta.closedBy || row.closedBy || ''),
    driverReadingSubmitted: Boolean(meta.driverReadingSubmitted || row.driverReadingSubmitted),
    driverSubmittedAt: String(meta.driverSubmittedAt || row.driverSubmittedAt || ''),
    driverCloseLocked: Boolean(meta.driverCloseLocked || row.driverCloseLocked),
    driverSettledOffline: Boolean(
      meta.driverSettledOffline || row.driverSettledOffline || meta.commissionSettled || row.commissionSettled
    ),
    commissionSettled: Boolean(
      meta.driverSettledOffline || row.driverSettledOffline || meta.commissionSettled || row.commissionSettled
    ),
    driverSettledAt: String(meta.driverSettledAt || row.driverSettledAt || meta.commissionSettledAt || row.commissionSettledAt || ''),
    commissionSettledAt: String(meta.driverSettledAt || row.driverSettledAt || meta.commissionSettledAt || row.commissionSettledAt || ''),
    reviewSent: Boolean(meta.reviewSent || row.reviewSent),
    reviewSentAt: String(meta.reviewSentAt || row.reviewSentAt || ''),
    startedAt: String(meta.startedAt || row.startedAt || ''),
    completedAt: String(meta.completedAt || row.completedAt || ''),
    disableAutoStart: Boolean(meta.disableAutoStart || row.disableAutoStart),
    bookedBy: String(meta.bookedBy || row.bookedBy || ''),
    updatedBy: String(meta.updatedBy || row.updatedBy || ''),
    isServiceBlock: Boolean(meta.isServiceBlock || row.isServiceBlock),
    manifestStatus: status,
    dayPlan,
    notes: getCleanNotes(row.notes)
  };
}

export function buildCompactTermsSummary(trip) {
  const parts = [];
  if (trip.packageLabel) parts.push(trip.packageLabel);
  else if (Number(trip.includedHrs) > 0 && Number(trip.includedKm) > 0) {
    parts.push(`${trip.includedHrs}Hr/${trip.includedKm}Km`);
  } else if (Number(trip.includedKm) > 0) {
    parts.push(`${trip.includedKm} Km incl.`);
  }
  if (trip.tollPolicy === 'All-Inclusive') parts.push('All-Inclusive');
  else if (trip.tollPolicy === 'Toll Included, Parking Extra') parts.push('Toll Incl. | Parking Extra');
  else if (trip.tollPolicy === 'Extra at Actuals') parts.push('Toll & Parking Extra');
  if (Number(trip.statePermit) > 0) parts.push(`Permit ₹${Number(trip.statePermit).toLocaleString('en-IN')}`);
  if (Number(trip.extraKmRate) > 0) parts.push(`ExKm ₹${trip.extraKmRate}`);
  if (Number(trip.extraHrRate) > 0) parts.push(`ExHr ₹${trip.extraHrRate}`);
  if (Number(trip.nightStayCharge) > 0) parts.push(`Night ₹${trip.nightStayCharge}`);
  return parts.join(' | ');
}

// ==========================================
// SMART WHATSAPP QUOTE & CHAT PARSER
// ==========================================

function matchKnownVehicleFromSnippet(snippet, tariffConfig) {
  const raw = String(snippet || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  const keys = Object.keys(tariffConfig?.vehicles || {});
  const seaterMatch = lower.match(/\b(\d{1,2})\s*[-–]?\s*seater\b/i);
  const seats = seaterMatch ? Number(seaterMatch[1]) : 0;
  const acSuffix = /\bnon[\s-]*ac\b/i.test(lower) ? ' (Non-AC)' : /\bac\b/i.test(lower) ? ' AC' : '';

  // 1. Force Urbania (with or without explicit seater count, e.g. "16-Seater Urbania")
  if (/urbania/i.test(lower)) {
    if (seats > 0) {
      const exactKey = keys.find(k => /urbania/i.test(k) && new RegExp(`\\b${seats}\\b`).test(k));
      if (exactKey) return exactKey;
    }
    return keys.find(k => /urbania/i.test(k)) || (seats > 0 ? `${seats}-Seater Force Urbania` : 'Force Urbania');
  }

  // 2. Any explicit large-vehicle seater count (>= 8 seats: 12, 14, 16, 17, 18, 20, 21, 25, 26, 32, 45, 50...)
  if (seats >= 8) {
    const exactKey = keys.find(k => new RegExp(`\\b${seats}[\\s-]*seater\\b`, 'i').test(k));
    if (exactKey) return exactKey;
    if (seats === 12) return '12-Seater Luxury Force Tempo';
    if (seats === 14) return '14-Seater Executive Force Tempo';
    if (seats === 17) return '17-Seater Executive Force Tempo';
    if (seats === 20) return '20-Seater Grand Force Tempo';
    if (seats === 26) return '26-Seater Mini Bus / Force Tempo';
    if (seats >= 28 || /\b(?:coach|volvo)\b/i.test(lower)) return `${seats}-Seater Bus / Coach${acSuffix}`;
    if (seats >= 21 || /mini\s*bus|\bbus\b/i.test(lower)) return `${seats}-Seater Mini Bus${acSuffix}`;
    return `${seats}-Seater Tempo Traveller${acSuffix}`;
  }

  // 3. Named buses / coaches / tempos without seater number
  if (/mini\s*bus|minibus/i.test(lower)) return keys.find(k => /26-Seater|mini\s*bus/i.test(k)) || '26-Seater Mini Bus / Force Tempo';
  if (/\b(?:volvo|luxury\s*bus|tourist\s*bus|coach)\b/i.test(lower)) return raw;
  if (/tempo|traveller/i.test(lower)) return keys.find(k => /tempo/i.test(k)) || 'Tempo Traveller';

  // 4. Prime SUVs & MUVs
  if (/hycross/i.test(lower)) return 'Innova Hycross';
  if (/crysta/i.test(lower)) return 'Innova Crysta';
  if (/fortuner/i.test(lower)) return 'Toyota Fortuner';
  if (/innova/i.test(lower)) return 'Innova';
  if (/carens/i.test(lower)) return 'Kia Carens';
  if (/xl6/i.test(lower)) return 'Maruti XL6';
  if (/marazzo/i.test(lower)) return 'Mahindra Marazzo';
  if (/tavera/i.test(lower)) return 'Chevrolet Tavera';
  if (/ertiga|\bsuv\b|\bmpv\b|\bmuv\b/i.test(lower)) return 'Maruti Ertiga';

  // 5. Sedans
  if (/aura|xcent/i.test(lower)) return 'Hyundai Aura / Xcent';
  if (/amaze/i.test(lower)) return 'Honda Amaze';
  if (/tigor|zest/i.test(lower)) return 'Tata Tigor / Zest';
  if (/etios/i.test(lower) && !/dzire/i.test(lower)) return 'Toyota Etios';
  if (/dzire|sedan/i.test(lower)) return 'Swift Dzire';

  return '';
}

export function detectVehicleFromText(text, tariffConfig) {
  const full = String(text || '');
  if (!full.trim()) return '';

  // Priority 1: Explicit labeled vehicle line ("• Cab: 25-Seater AC", "Vehicle: 12-Seater Tempo Traveller", "Required Cab: ...")
  const explicitMatch = full.match(/^(?:[-•*]\s*)?(?:Required\s+)?(?:Cab|Vehicle|Car|Bus|Coach)\s*[:\-]\s*([^\n\r]+)/im);
  if (explicitMatch) {
    const rawExplicit = explicitMatch[1]
      .replace(/\s*\(\s*(?:or\s+similar|similar)\s*\)\s*/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (rawExplicit) {
      const matched = matchKnownVehicleFromSnippet(rawExplicit, tariffConfig);
      // Never drop an explicit Cab:/Vehicle: value — preserve rawExplicit if it's a custom/specialty vehicle (e.g. Vintage Car, 33-Seater)
      return matched || rawExplicit;
    }
  }

  // Priority 2: Fallback full-text scan (strip policy "Note:" lines so disclaimers like "Tempo / Urbania / Mini Bus" don't hijack detection)
  const sanitized = full.replace(/^(?:[-•*]\s*)?Note\s*:[^\n\r]*$/gim, '');
  return matchKnownVehicleFromSnippet(sanitized, tariffConfig);
}

export function parseWhatsAppBookingText(rawText, tariffConfig = {}) {
  const text = String(rawText || '')
    // Strip invisible Unicode directional/zero-width marks injected by WhatsApp Web/Mobile
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    // Normalize non-breaking / narrow spaces (e.g. "06:00\u202FAM") to regular spaces
    .replace(/[\u00A0\u202F]/g, ' ')
    // Strip WhatsApp bold/italic formatting markers (*text*, _text_) without breaking bullets
    .replace(/\*([^*\n\r]+)\*/g, '$1')
    .replace(/\b_([^_\n\r]+)_\b/g, '$1')
    .trim();
  if (!text) return { parsed: {}, highlights: [] };

  const lower = text.toLowerCase();
  const parsed = {};
  const highlights = [];
  const explicitYearMatch = text.match(/\b(202\d)\b/);
  const explicitYearFound = Boolean(explicitYearMatch);
  const defaultYear = explicitYearMatch ? Number(explicitYearMatch[1]) : Number(getTodayIsoIST().slice(0, 4));

  // 1. Quote Ref (e.g., Ref: Q-141126-4, Ref: KT/19NOV/02, Quote Ref: #...)
  // Require word boundary on both sides + separator so "Preferred:" or "Refundable" never falsely match!
  const refMatch = text.match(/\b(?:Quote\s*Ref|Ref(?:\s*ID)?)\b\s*[:#-]\s*([A-Za-z0-9#/_-]{4,})/i);
  if (refMatch) {
    parsed.quoteRef = normalizeUnifiedTripId(refMatch[1].replace(/[)*.]+$/, '').trim());
    highlights.push(`Ref: ${parsed.quoteRef}`);
  }

  // 2. Driver info & Phone numbers (separate driver phone from customer phone)
  const driverLineMatch = text.match(/^(?:[-•*]\s*)?Driver\s*:\s*([^\n\r]+)/im);
  let driverPhoneNormalized = '';
  if (driverLineMatch) {
    const dVal = driverLineMatch[1].trim();
    if (!/^shared\s+before\s+pickup/i.test(dVal)) {
      const inlineDriverPhone = dVal.match(/(?:\+\d{1,3}[\s-]?\d[\d\s-]{7,13}|\b[6-9]\d{9}\b)/);
      if (inlineDriverPhone) {
        driverPhoneNormalized = normalizePhoneNumber(inlineDriverPhone[0]);
        parsed.driverPhone = driverPhoneNormalized;
        parsed.driverName = dVal
          .replace(inlineDriverPhone[0], '')
          .replace(/[()\-–,]+$/g, '')
          .replace(/\(\s*\)/g, '')
          .trim();
      } else {
        parsed.driverName = dVal;
      }
    }
  }
  const driverFollowingPhoneMatch = text.match(
    /^(?:[-•*]\s*)?Driver\s*:\s*[^\n\r]+\r?\n(?:[-•*]\s*)?(?:Driver\s*)?Phone\s*:\s*(\+?\d[\d\s-]{7,15})/im
  );
  if (driverFollowingPhoneMatch) {
    driverPhoneNormalized = normalizePhoneNumber(driverFollowingPhoneMatch[1]);
    parsed.driverPhone = driverPhoneNormalized;
  }
  const explicitDriverPhoneMatch = text.match(
    /^(?:[-•*]\s*)?Driver\s*Phone\s*:\s*(\+?\d[\d\s-]{7,15})/im
  );
  if (explicitDriverPhoneMatch) {
    driverPhoneNormalized = normalizePhoneNumber(explicitDriverPhoneMatch[1]);
    parsed.driverPhone = driverPhoneNormalized;
  }

  // WhatsApp copy-paste chat headers (preserve international & alternate contacts)
  // e.g. "[12:26 pm, 22/11/2026] +91 98765 43210:" or "[22/11/26, 12:26:00 PM] Customer Name:"
  const waHeaderMatches = [...text.matchAll(/^\[[^\]]+\]\s*([^:\n\r]{2,50}):/gm)];
  for (const hm of waHeaderMatches) {
    const sender = hm[1].trim();
    const senderDigits = sender.replace(/\D/g, '');
    if (senderDigits.endsWith('8939539211') || senderDigits.endsWith('9092303060') || /^kalidass/i.test(sender)) {
      continue;
    }
    if (/^\+?\d[\d\s-]{8,15}$/.test(sender)) {
      if (!parsed.phone) parsed.phone = normalizePhoneNumber(sender);
    } else if (!parsed.customerName) {
      parsed.customerName = sender;
      highlights.push(`Sender: ${sender}`);
    }
  }

  const phoneMatches = [...text.matchAll(/(?:\+\d{1,3}[\s-]?\d[\d\s-]{7,13}|\b[6-9]\d{9}\b)/g)]
    .map(m => m[0].trim())
    // Filter out our own office numbers and the driver's phone number
    .filter(p => {
      const d = p.replace(/\D/g, '');
      if (d.endsWith('8939539211') || d.endsWith('9092303060')) return false;
      if (driverPhoneNormalized && normalizePhoneNumber(p) === driverPhoneNormalized) return false;
      return true;
    });
  if (phoneMatches.length > 0) {
    const uniquePhones = [...new Set(phoneMatches.map(normalizePhoneNumber))];
    // Check if text explicitly marks an alternate contact ("My dad will contact you. 9876543210")
    const altMatch = text.match(/(?:dad|father|brother|guest|passenger|alternate|contact\s+you)[^\n\r\d]{0,30}(\+?\d[\d\s-]{8,14})/i);
    if (altMatch && uniquePhones.length >= 2) {
      parsed.guestPhone = normalizePhoneNumber(altMatch[1]);
      parsed.phone = parsed.phone || uniquePhones.find(p => p !== parsed.guestPhone) || uniquePhones[0];
    } else if (altMatch && uniquePhones.length === 1) {
      parsed.guestPhone = normalizePhoneNumber(altMatch[1]);
    } else {
      parsed.phone = parsed.phone || uniquePhones[0];
      const otherPhone = uniquePhones.find(p => p !== parsed.phone);
      if (otherPhone && !parsed.guestPhone) parsed.guestPhone = otherPhone;
    }
  }

  // 3. Guest Name, Pax Count, Hotel (line-anchored so "Driver Name:" / "Hotel Name:" never hijack customerName)
  const guestMatch = text.match(/^(?:[-•*]\s*)?(?:Guest|Passenger|Customer|Name)\s*:\s*([^\n\r]+)/im);
  if (guestMatch) {
    let rawGuest = guestMatch[1].trim();
    const paxInGuest = rawGuest.match(/\(?\s*(\d+\s*(?:pax|adults?|people|persons?|members?)(?:\s*\+\s*\d+\s*kids?)?)\s*\)?/i);
    if (paxInGuest) {
      parsed.paxCount = paxInGuest[1].trim();
      rawGuest = rawGuest.replace(paxInGuest[0], '').replace(/\(\s*\)/g, '').trim();
    }
    parsed.guestName = rawGuest;
    parsed.customerName = rawGuest;
    highlights.push(`Guest: ${rawGuest}${parsed.paxCount ? ` (${parsed.paxCount})` : ''}`);
  }
  if (!parsed.paxCount) {
    const paxMatch = text.match(/\b(\d+)\s*(?:pax|passengers?|persons?|people|adults?)\b/i);
    if (paxMatch) parsed.paxCount = `${paxMatch[1]} Pax`;
  }
  const hotelMatch = text.match(/^(?:[-•*]\s*)?Hotel\s*:\s*([^\n\r]+)/im);
  if (hotelMatch) {
    parsed.hotelName = hotelMatch[1].trim();
    parsed.pickupLocation = parsed.hotelName;
  }

  // 3b. Explicit Location: / Pickup Location: / Map: / Flight: / Terminal: lines
  const mapLineMatch = text.match(/^(?:[-•*]\s*)?Map\s*:\s*(https?:\/\/[^\s\r\n]+)/im);
  if (mapLineMatch) {
    parsed.pickupMapUrl = mapLineMatch[1].trim();
  }
  const explicitLocationMatch = text.match(/^(?:[-•*]\s*)?(?:Pickup\s*Location|Location|Address)\s*:\s*([^\n\r]+)/im);
  if (explicitLocationMatch) {
    const { text: cleanLoc, mapUrl, hasExplicitMap } = extractCleanLocationAndMap(
      explicitLocationMatch[1].trim(),
      parsed.pickupMapUrl
    );
    if (cleanLoc) parsed.pickupLocation = cleanLoc;
    if (hasExplicitMap && mapUrl) parsed.pickupMapUrl = mapUrl;
  }
  const flightLineMatch = text.match(/^(?:[-•*]\s*)?Flight\s*:\s*([^\n\r]+)/im);
  if (flightLineMatch) {
    const fVal = flightLineMatch[1].trim();
    const termInFlight = fVal.match(/\b(T[1-4](?:\s*(?:Domestic|Intl|International))?)\b/i);
    if (termInFlight) {
      parsed.terminal = termInFlight[1].trim();
      const cleanedFlight = fVal.replace(termInFlight[0], '').replace(/[()\-–]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (cleanedFlight) parsed.flightNumber = cleanedFlight;
    } else {
      parsed.flightNumber = fVal;
    }
  }
  const terminalLineMatch = text.match(/^(?:[-•*]\s*)?Terminal\s*:\s*([^\n\r]+)/im);
  if (terminalLineMatch && !parsed.terminal) {
    parsed.terminal = terminalLineMatch[1].trim();
  }

  // 4. Vehicle detection
  const veh = detectVehicleFromText(text, tariffConfig);
  if (veh) {
    parsed.vehicle = veh;
    highlights.push(veh);
  }

  // 5. Multi-Day Custom Day-by-Day Itinerary detection
  // Matches: "23 Nov (Day 1): 8 Hrs / 80 Kms\nAirport T1 Pickup (11:20 AM) + Chennai Local\nRate: ₹3,000"
  const dayBlockRegex = /(?:(\d{1,2}\s+[A-Za-z]{3,9}(?:\s+\d{4})?)\s*\(\s*Day\s*(\d+)\s*\)|Day\s*(\d+)\s*(?:\(([^)]+)\))?)\s*[:\-–]\s*([^\n\r]+)(?:\r?\n([^\n\r]+))?(?:\r?\n([^\n\r]+))?/gi;
  const dayRows = [];
  let dm;
  while ((dm = dayBlockRegex.exec(text)) !== null) {
    const dateStr = dm[1] || dm[4] || '';
    const dayNum = Number(dm[2] || dm[3] || dayRows.length + 1);
    const line1 = (dm[5] || '').trim();
    const line2 = (dm[6] || '').trim();
    const line3 = (dm[7] || '').trim();

    const combined = [line1, line2, line3].filter(Boolean).join(' | ');
    const rateMatch = combined.match(/(?:Rate|Fare|Amount)\s*:\s*₹?\s*([\d,]+)/i);
    const rate = rateMatch ? Number(rateMatch[1].replace(/,/g, '')) : 0;

    // Separate package label (e.g. "8 Hrs / 80 Kms") vs duty description
    const pkgMatch = line1.match(/(\d+\s*Hrs?\s*\/\s*\d+\s*Kms?)/i);
    const pkg = pkgMatch ? pkgMatch[1] : '';
    let duty = line2 && !/^Rate\s*:/i.test(line2) ? line2 : line1.replace(pkg, '').trim();
    if (line3 && !/^Rate\s*:/i.test(line3) && !/^(?:Total|Includes|Excludes|Please)/i.test(line3)) {
      duty = duty ? `${duty} — ${line3}` : line3;
    }

    dayRows.push({
      day: dayNum,
      date: parseNaturalDate(dateStr, defaultYear) || '',
      pkg,
      duty: duty || line1,
      rate
    });
  }

  if (dayRows.length >= 2) {
    parsed.tripCategory = 'Multi-Day Custom Itinerary';
    parsed.dayPlan = dayRows;
    parsed.days = dayRows.length;
    if (dayRows[0].date) parsed.pickupDate = dayRows[0].date;
    if (dayRows[dayRows.length - 1].date) parsed.returnDate = dayRows[dayRows.length - 1].date;
    // Extract first time mentioned in Day 1
    const t1 = dayRows[0].duty.match(/(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
    if (t1) parsed.pickupTime = t1[1].toUpperCase();
    if (!parsed.pickupLocation && /airport\s*t\d/i.test(dayRows[0].duty)) {
      parsed.pickupLocation = (dayRows[0].duty.match(/airport\s*t\d/i) || ['Chennai Airport'])[0];
    }
    parsed.dropLocation = dayRows.map(d => `D${d.day}: ${d.duty}`).join(' | ').slice(0, 140);
    highlights.push(`Multi-Day Custom (${dayRows.length} Days)`);
  }

  const normalizeExtractedTime = (rawTime) => {
    const m = String(rawTime || '').match(/(\d{1,2})\s*:\s*(\d{2})\s*(AM|PM)/i);
    if (!m) return '';
    return `${String(Number(m[1])).padStart(2, '0')}:${m[2]} ${m[3].toUpperCase()}`;
  };

  // 6. Dates & Times (if not already populated by Day-by-Day)
  if (!parsed.pickupDate) {
    // Pattern 0: Explicit "Pickup: Thu, 26 Nov, 06:00 AM" and "Return: Sat, 28 Nov, 09:00 PM" lines
    const pickupLineMatch = text.match(/^(?:[-•*]\s*)?(?:Pickup|Pick[\s-]?up|Start|Departure)\s*[:\-]\s*([^\n\r]+)/im);
    const returnLineMatch = text.match(/^(?:[-•*]\s*)?(?:Return|Drop[\s-]?off|End|Drop\s*Date)\s*[:\-]\s*([^\n\r]+)/im);

    if (pickupLineMatch) {
      const pDate = parseNaturalDate(pickupLineMatch[1], defaultYear, explicitYearFound);
      if (pDate) parsed.pickupDate = pDate;
      const pTime = pickupLineMatch[1].match(/(\d{1,2}\s*:\s*\d{2}\s*(?:AM|PM))/i);
      if (pTime) parsed.pickupTime = normalizeExtractedTime(pTime[1]);
      // If Pickup: line contains a location/Maps URL (not a date/time), extract it
      if (!pDate && !pTime && !parsed.pickupLocation) {
        const { text: cleanLoc, mapUrl, hasExplicitMap } = extractCleanLocationAndMap(
          pickupLineMatch[1].trim(),
          parsed.pickupMapUrl
        );
        if (cleanLoc) parsed.pickupLocation = cleanLoc;
        if (hasExplicitMap && mapUrl) parsed.pickupMapUrl = mapUrl;
      }
    }
    if (returnLineMatch) {
      const rDate = parseNaturalDate(returnLineMatch[1], defaultYear, explicitYearFound);
      if (rDate) parsed.returnDate = rDate;
      const rTime = returnLineMatch[1].match(/(\d{1,2}\s*:\s*\d{2}\s*(?:AM|PM))/i);
      if (rTime) parsed.returnTime = normalizeExtractedTime(rTime[1]);
    }

    if (!parsed.pickupDate) {
      // Pattern A: "21-11-2026 06:00 AM – 23-11-2026 09:00 AM"
      const rangeDmy = text.match(/(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})(?:\s+(\d{1,2}\s*:\s*\d{2}\s*(?:AM|PM)))?\s*(?:[–—-]|\bto\b)\s*(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i);
      if (rangeDmy) {
        parsed.pickupDate = parseNaturalDate(rangeDmy[1], defaultYear, true);
        parsed.returnDate = parseNaturalDate(rangeDmy[3], defaultYear, true);
        if (rangeDmy[2]) parsed.pickupTime = normalizeExtractedTime(rangeDmy[2]);
      } else {
        // Pattern B: "23 Nov - 25 Nov 2026" or "26th to 29th Nov"
        const rangeNat1 = text.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\s*(?:[-–—]|\bto\b)\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})(?:\s+(\d{4}))?/i);
        const rangeNat2 = text.match(/(\d{1,2})(?:st|nd|rd|th)?\s*(?:[-–—]|\bto\b)\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})(?:\s+(\d{4}))?/i);
        if (rangeNat1 && MONTH_MAP[rangeNat1[2].toLowerCase()] && MONTH_MAP[rangeNat1[4].toLowerCase()]) {
          const hasYr = Boolean(rangeNat1[5]) || explicitYearFound;
          const yr = rangeNat1[5] ? Number(rangeNat1[5]) : defaultYear;
          parsed.pickupDate = parseNaturalDate(`${rangeNat1[1]} ${rangeNat1[2]}${rangeNat1[5] ? ` ${yr}` : ''}`, yr, hasYr);
          parsed.returnDate = parseNaturalDate(`${rangeNat1[3]} ${rangeNat1[4]}${rangeNat1[5] ? ` ${yr}` : ''}`, yr, hasYr);
        } else if (rangeNat2 && MONTH_MAP[rangeNat2[3].toLowerCase()]) {
          const hasYr = Boolean(rangeNat2[4]) || explicitYearFound;
          const yr = rangeNat2[4] ? Number(rangeNat2[4]) : defaultYear;
          parsed.pickupDate = parseNaturalDate(`${rangeNat2[1]} ${rangeNat2[3]}${rangeNat2[4] ? ` ${yr}` : ''}`, yr, hasYr);
          parsed.returnDate = parseNaturalDate(`${rangeNat2[2]} ${rangeNat2[3]}${rangeNat2[4] ? ` ${yr}` : ''}`, yr, hasYr);
        } else {
          // Single date: "Date: Mon, 21 Dec, 06:00 AM" or "Pickup: Thu, 17 Dec, 06:00 AM" or "26th Nov"
          const singleDate = parseNaturalDate(text, defaultYear, explicitYearFound);
          if (singleDate) parsed.pickupDate = singleDate;
        }
      }
    }
  }
  if (!parsed.pickupTime) {
    // Exclude Day limit / Return / Night cutoff lines so "Till 11:59 PM" never becomes pickupTime
    const safeTimeText = text
      .split(/\r?\n/)
      .filter((line) => !/^\s*(?:[-•*]\s*)?(?:Day\s*limit|Return|Drop[\s-]?off|Drop\s*Date|End|Night\s*(?:Driving|Stay)|Cutoff)\b/i.test(line))
      .join('\n');
    const timeMatch = safeTimeText.match(/(\d{1,2}\s*:\s*\d{2}\s*(?:AM|PM))/i);
    if (timeMatch) {
      const normalized = normalizeExtractedTime(timeMatch[1]);
      if (normalized && normalized !== '11:59 PM') {
        parsed.pickupTime = normalized;
      }
    }
  }
  if (parsed.pickupDate && parsed.returnDate) {
    parsed.days = computeTripDays(parsed.pickupDate, parsed.returnDate);
    highlights.push(`${formatShortDate(parsed.pickupDate)} – ${formatShortDate(parsed.returnDate)} (${parsed.days}D)`);
  } else {
    const daysMatch = text.match(/(\d+)\s*[-]?\s*days?/i);
    if (daysMatch && !parsed.days) {
      parsed.days = Number(daysMatch[1]);
      if (parsed.pickupDate && parsed.days > 1) {
        parsed.returnDate = addDaysToIsoDate(parsed.pickupDate, parsed.days - 1);
      }
    }
    if (parsed.pickupDate && parsed.returnDate) {
      highlights.push(`${formatShortDate(parsed.pickupDate)} – ${formatShortDate(parsed.returnDate)} (${parsed.days}D)`);
    } else if (parsed.pickupDate) {
      highlights.push(`Date: ${formatShortDate(parsed.pickupDate)}`);
    }
  }

  // 7. Trip Category detection (if not Multi-Day Custom)
  // Check explicit Local Package line ("Local: 5h / 50 km", "5 Hr / 50 km", "8 Hours / 80 KM", "Local Rental") FIRST
  const explicitLocalLineMatch = text.match(/^(?:[-•*]\s*)?Local\s*:\s*([^\n\r]+)/im);
  const localPkgMatch = text.match(/\b(\d{1,2})\s*(?:hours?|hrs?|h)\s*(?:\/|&)\s*(\d{2,3})\s*(?:kms?|km)\b/i);
  if (localPkgMatch) {
    parsed.includedHrs = Number(localPkgMatch[1]);
    parsed.includedKm = Number(localPkgMatch[2]);
    parsed.packageLabel = `${parsed.includedHrs} Hr / ${parsed.includedKm} km`;
  }

  if (!parsed.tripCategory) {
    if (
      explicitLocalLineMatch ||
      localPkgMatch ||
      /\b(?:chennai\s*local|local\s*(?:rental|package|sightseeing|trip|cab|usage)|hourly\s*rental|city\s*usage)\b/i.test(lower)
    ) {
      parsed.tripCategory = TRIP_CATEGORY.LOCAL_PACKAGE;
      highlights.push(parsed.packageLabel ? `Local: ${parsed.packageLabel}` : 'Local Package');
    } else if (/acting\s*driver|call\s*driver/i.test(lower)) {
      parsed.tripCategory = TRIP_CATEGORY.ACTING_DRIVER;
    } else if (/one[\s-]?way|drop\s*only/i.test(lower)) {
      parsed.tripCategory = TRIP_CATEGORY.OUTSTATION_ONEWAY;
    } else if (
      (/airport\s*(?:pickup|drop|transfer)/i.test(lower) || Boolean(parsed.flightNumber || parsed.terminal)) &&
      (!parsed.days || parsed.days === 1) &&
      !/pondicherry|puducherry|madurai|tirupati/i.test(lower)
    ) {
      parsed.tripCategory = TRIP_CATEGORY.AIRPORT_TRANSFER;
    } else if (/tirupati|kanchipuram|pondicherry|puducherry|navagraha|rameswaram|sabarimala|temple\s*trip|tour\s*package/i.test(lower)) {
      parsed.tripCategory = TRIP_CATEGORY.TOUR_PACKAGE;
      if (/tirupati/i.test(lower)) parsed.tourKey = 'tirupati-package';
      else if (/kanchipuram/i.test(lower)) parsed.tourKey = 'kanchipuram-temple-trip';
      else if (/pondicherry|puducherry/i.test(lower)) parsed.tourKey = 'pondicherry-tour';
      else if (/rameswaram/i.test(lower)) parsed.tourKey = 'rameswaram-tour';
      else if (/navagraha/i.test(lower)) parsed.tourKey = 'navagraha-temple-tour';
    } else if (/round\s*trip|outstation|driver\s*bata|state\s*permit/i.test(lower) || (parsed.days && parsed.days > 1)) {
      parsed.tripCategory = TRIP_CATEGORY.OUTSTATION_ROUND;
    }
  }
  if (parsed.tripCategory === TRIP_CATEGORY.OUTSTATION_ONEWAY && parsed.vehicle && !isVehicleEligibleForOneWay(parsed.vehicle)) {
    parsed.tripCategory = TRIP_CATEGORY.OUTSTATION_ROUND;
  }

  // 8. Route / Pickup & Drop extraction
  // Prioritize explicit "Route:" line BEFORE unanchored arrow scans so random notes with "->" don't hijack routes!
  if (!parsed.dropLocation) {
    const routeLineMatch = text.match(/^(?:[-•*]\s*)?Route\s*[:\-]\s*([^\n\r]+)/im);
    const arrowLine = text.match(/^([^\n\r•:]+?)\s*(?:⇄|↔|➔|→|->)\s*([^\n\r•]+)/m);
    if (routeLineMatch) {
      const routeParts = routeLineMatch[1].split(/\s*(?:⇄|↔|➔|→|->|\bto\b|[–-])\s*/i).map(s => s.trim()).filter(Boolean);
      if (routeParts.length >= 2) {
        const { text: pText, mapUrl: pMap, hasExplicitMap } = extractCleanLocationAndMap(routeParts[0], parsed.pickupMapUrl);
        parsed.pickupLocation = parsed.pickupLocation || pText;
        if (hasExplicitMap && pMap) parsed.pickupMapUrl = pMap;
        parsed.dropLocation = routeParts
          .slice(1)
          .join(' → ')
          .replace(/\s*\(\s*(?:(?:Round\s*Trip|One[\s-]?Way(?:\s*Drop)?|Airport\s*Transfer)(?:\s*[-•–]\s*\d+\s*Days?)?|\d+\s*Days?)\s*\)\s*$/i, '')
          .trim();
      }
    } else if (arrowLine && parsed.tripCategory !== TRIP_CATEGORY.LOCAL_PACKAGE) {
      const { text: pText, mapUrl: pMap, hasExplicitMap } = extractCleanLocationAndMap(
        arrowLine[1].replace(/^(?:[-•*]\s*)?(?:Route\s*[:\-]\s*)?/i, '').trim(),
        parsed.pickupMapUrl
      );
      parsed.pickupLocation = parsed.pickupLocation || pText;
      if (hasExplicitMap && pMap) parsed.pickupMapUrl = pMap;
      parsed.dropLocation = arrowLine[2]
        .replace(/\s*\(\s*(?:(?:Round\s*Trip|One[\s-]?Way(?:\s*Drop)?|Airport\s*Transfer)(?:\s*[-•–]\s*\d+\s*Days?)?|\d+\s*Days?)\s*\)\s*$/i, '')
        .trim();
    } else {
      const parenRoute = text.match(/:\s*(Chennai[^)\n\r]+(?:–|-|\bto\b)[^)\n\r]+)/i);
      if (parenRoute && parsed.tripCategory !== TRIP_CATEGORY.LOCAL_PACKAGE) {
        const parts = parenRoute[1].split(/\s*(?:[–-]|\bto\b)\s*/i).map(s => s.trim()).filter(Boolean);
        if (parts.length >= 2) {
          parsed.pickupLocation = parsed.pickupLocation || parts[0];
          parsed.dropLocation = parts.slice(1).join(' → ');
        }
      } else if (parsed.tripCategory === TRIP_CATEGORY.TOUR_PACKAGE) {
        if (/tirupati/i.test(lower)) {
          parsed.pickupLocation = parsed.pickupLocation || 'Chennai';
          parsed.dropLocation = 'Tirupati Balaji Temple';
        } else if (/kanchipuram/i.test(lower)) {
          parsed.pickupLocation = parsed.pickupLocation || 'Chennai';
          parsed.dropLocation = 'Kanchipuram Temples';
        } else if (/pondicherry|puducherry/i.test(lower)) {
          parsed.pickupLocation = parsed.pickupLocation || 'Chennai';
          parsed.dropLocation = 'Pondicherry';
        }
      } else if (parsed.tripCategory === TRIP_CATEGORY.LOCAL_PACKAGE) {
        parsed.pickupLocation = parsed.pickupLocation || 'Chennai';
        parsed.dropLocation = '';
      }
    }
  }

  // 9. Included Km / Bata / Permit / Hill Charge / GST
  if (!parsed.includedKm) {
    const kmIncMatch =
      text.match(/(?:Included|Includes|covers\s*up\s*to|minimum\s*billed[^=\n\r]*=|BILLING\s*\()\s*[^0-9\n\r]{0,15}([\d,]+)\s*km/i) ||
      text.match(/\b([\d,]+)\s*km\s*[×x*@]\s*₹/i) ||
      text.match(/(?:after|beyond|if\s*>)\s*([\d,]+)\s*km/i);
    if (kmIncMatch) parsed.includedKm = Number(kmIncMatch[1].replace(/,/g, ''));
  }

  const bataMatch = text.match(/Driver\s*Bata[^\n\r:=]*[:=]\s*₹?\s*([\d,]+)/i);
  if (bataMatch) parsed.driverBata = Number(bataMatch[1].replace(/,/g, ''));

  const permitMatch = text.match(/(?:(?:State|Interstate|TN|KA|AP|KL|PY|TS|GA|MH)\s*Permit|Permit\s*\([A-Z]{2}\)|State\s*Entry\s*Tax)[^\n\r:=]*[:=]\s*₹?\s*([\d,]+)/i);
  if (permitMatch) parsed.statePermit = Number(permitMatch[1].replace(/,/g, ''));

  const hillMatch = text.match(/Hill\s*(?:Charge|Surcharge)[^\n\r:=]*[:=]\s*₹?\s*([\d,]+)/i);
  if (hillMatch) parsed.hillCharge = Number(hillMatch[1].replace(/,/g, ''));

  const gstMatch = text.match(/GST\s*\(\s*5%\s*\)[^\n\r:=]*[:=]\s*₹?\s*([\d,]+)/i);
  if (gstMatch) {
    parsed.gstApplicable = true;
    parsed.gstAmount = Number(gstMatch[1].replace(/,/g, ''));
  }
  const gstinMatch = text.match(/GSTIN\s*:\s*([A-Z0-9]{15})/i);
  if (gstinMatch) parsed.companyGstin = gstinMatch[1].toUpperCase();

  // 10. Fares: Quoted Base vs Final Negotiated, Advance, Over-limit, Toll Policy
  // Require explicit Fare/Total/Package labels (never bare "Flat" which matches "Flat 204, Adyar"!)
  const fareCandidates = [];
  const farePatterns = [
    /(?:Estimated\s*Total|Total\s*Amount|Estimated\s*Fare|Estimated\s*Base\s*Total|Total\s*Fare|Cab\s*\+\s*Driver\s*Total|Estimated\s*All-In\s*Trip\s*Cost|Package\s*=|Flat\s*(?:Fare|Rate|Package|Total))\s*[:=]?\s*~?₹?\s*([\d,]+)/i,
    /best\s*quote\s*(?:is|:)\s*~?₹?\s*([\d,]+)/i,
    /(?:Package\s*Fare|Transfer\s*Fare|^(?:[-•*]\s*)?Total|^(?:[-•*]\s*)?Fare)\s*[:=]\s*~?₹\s*([\d,]+)/im
  ];
  const baseFareMatch = text.match(farePatterns[0]) || text.match(farePatterns[2]);
  if (baseFareMatch) fareCandidates.push(Number(baseFareMatch[1].replace(/,/g, '')));
  const negotiatedMatch = text.match(farePatterns[1]);
  if (negotiatedMatch) {
    const neg = Number(negotiatedMatch[1].replace(/,/g, ''));
    if (fareCandidates.length > 0 && neg !== fareCandidates[0]) {
      parsed.quotedFare = fareCandidates[0];
    }
    parsed.agreedRate = neg;
    highlights.push(`Negotiated: ₹${neg.toLocaleString('en-IN')}`);
  } else if (fareCandidates.length > 0) {
    parsed.agreedRate = fareCandidates[0];
    highlights.push(`Fare: ₹${parsed.agreedRate.toLocaleString('en-IN')}`);
  } else if (dayRows.length >= 2) {
    const sum = dayRows.reduce((acc, d) => acc + (Number(d.rate) || 0), 0);
    if (sum > 0) {
      parsed.agreedRate = sum;
      highlights.push(`Fare: ₹${sum.toLocaleString('en-IN')}`);
    }
  }

  // Advance amount (e.g. "advance ( 500 INR )", "₹2,000 advance", "Advance now: ₹500", "Advance Paid: ₹500")
  const advMatch =
    text.match(/(?:Booking\s*)?Advance(?:\s*(?:now|paid|received))?(?:\s*\([^)\n\r]*\))?\s*[:(]\s*₹?\s*([\d,]+)/i) ||
    text.match(/₹\s*([\d,]+)\s*advance/i);
  if (advMatch) {
    parsed.suggestedAdvance = Number(advMatch[1].replace(/,/g, ''));
    if (/Advance\s*(?:paid|received)\b/i.test(advMatch[0])) {
      parsed.advance = parsed.suggestedAdvance;
    }
  }

  // Over-limit rates (prefer explicit Extra: line so base ₹14/km never hijacks extraKmRate)
  const extraLineMatch = text.match(/^(?:[-•*]\s*)?Extra(?:\s*(?:km|kms|hr|hrs|distance|running|charges?))?\s*[:\-]\s*([^\n\r]+)/im);
  if (extraLineMatch) {
    const exKmInLine = extraLineMatch[1].match(/₹\s*([\d,]+)\s*\/\s*km/i);
    if (exKmInLine) parsed.extraKmRate = Number(exKmInLine[1].replace(/,/g, ''));
    const exHrInLine = extraLineMatch[1].match(/₹\s*([\d,]+)\s*\/\s*(?:hr|hour)/i);
    if (exHrInLine) parsed.extraHrRate = Number(exHrInLine[1].replace(/,/g, ''));
  }
  if (!parsed.extraKmRate) {
    const exKmMatch =
      text.match(/Extra\s*(?:km|kms|distance|running)[^₹\n\r]*₹\s*([\d,]+)\s*\/\s*km/i) ||
      text.match(/(?:beyond|over-limit)[^\n\r]*₹\s*([\d,]+)\s*\/\s*km/i);
    if (exKmMatch) parsed.extraKmRate = Number(exKmMatch[1].replace(/,/g, ''));
  }
  if (!parsed.extraHrRate) {
    const exHrMatch =
      text.match(/Extra\s*(?:hr|hour)[^₹\n\r]*₹\s*([\d,]+)\s*\/\s*(?:hr|hour)/i) ||
      text.match(/₹\s*([\d,]+)\s*\/\s*(?:hr|hour)\b/i);
    if (exHrMatch) parsed.extraHrRate = Number(exHrMatch[1].replace(/,/g, ''));
  }

  const nightMatch = text.match(/Night\s*(?:stay|drive)[^₹\n\r]*₹\s*([\d,]+)/i);
  if (nightMatch) parsed.nightStayCharge = Number(nightMatch[1].replace(/,/g, ''));

  const hasBilledTollLine =
    /(?:^|\n)\s*(?:[-•*]\s*)?Tolls?\s*(?:\([^)\n\r]*\))?\s*[:=]\s*(?:\(?\s*approx\.?\s*\)?\s*|~\s*)?₹\s*[\d,]+/i.test(text) ||
    /toll[s]?\s*(?:included|incl\.?)/i.test(lower);
  const hasParkingOnlyExtra =
    /(?:^|\n)\s*(?:[-•*]\s*)?Parking\s*:\s*(?:Actual|Extra|Pay)/i.test(text) ||
    /(?:Balance|Collect)[^\n\r]*(?:\+|&)\s*Parking\b/i.test(text) ||
    /\+?\s*parking\s*(?:as\s*per\s*actual|extra)/i.test(lower);
  const hasTollsAndParkingExtra =
    /tolls?\s*(?:&|and)\s*parking\s*:\s*(?:actual|show\s*actual|extra)/i.test(lower) ||
    /(?:Balance|Collect)[^\n\r]*(?:\+|&)\s*Tolls?\s*(?:&|and)\s*Parking/i.test(text);

  if (/all[-\s]?inclusive/i.test(lower)) {
    parsed.tollPolicy = 'All-Inclusive';
  } else if (hasTollsAndParkingExtra) {
    parsed.tollPolicy = 'Extra at Actuals';
  } else if (hasBilledTollLine) {
    parsed.tollPolicy = hasParkingOnlyExtra ? 'Toll Included, Parking Extra' : 'All-Inclusive';
  } else if (hasParkingOnlyExtra) {
    parsed.tollPolicy = 'Toll Included, Parking Extra';
  } else if (/toll|parking/i.test(lower)) {
    parsed.tollPolicy = 'Extra at Actuals';
  }

  // 11. Detect if it looks like an unconfirmed / deferred inquiry
  if (/not\s*available|plan\s*changed|inform\s*you\s*later|please\s*share\s*(?:vehicle\s*)?availability|do\s*you\s*have\s*any\s*tour/i.test(lower)) {
    parsed.bookingStatus = 'Quotation';
    highlights.push('Suggested: Quotation / Enquiry');
  }

  return { parsed, highlights };
}

// ==========================================
// WHATSAPP MESSAGE BUILDERS (ICON-FREE)
// ==========================================

export function splitPickupAndMap(rawPickup, explicitMapUrl = '') {
  const loc = String(rawPickup || '').trim();
  const explicit = String(explicitMapUrl || '').trim();
  const urlRegex = /(https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.com|www\.google\.com\/maps)[^\s)]*)/i;
  const urlMatch = loc.match(urlRegex);
  if (urlMatch) {
    const mapUrl = explicit || urlMatch[1];
    const cleanedText = loc.replace(urlMatch[0], '').replace(/[(),]+/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      pickupText: cleanedText || 'Google Maps Pin',
      mapUrl,
      hasExplicitMap: true
    };
  }

  if (explicit) {
    const cleanedLoc = !loc || /^chennai$/i.test(loc) ? 'Google Maps Pin' : loc;
    return {
      pickupText: cleanedLoc,
      mapUrl: explicit,
      hasExplicitMap: true
    };
  }

  if (!loc || /^chennai$/i.test(loc)) {
    return { pickupText: 'Chennai (Location pending)', mapUrl: '', hasExplicitMap: false };
  }

  const plusMatch = loc.match(/\b([23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4})\b/i);
  if (plusMatch) {
    const code = plusMatch[1].toUpperCase();
    return {
      pickupText: loc,
      mapUrl: `https://maps.google.com/?q=${encodeURIComponent(code + ' Tamil Nadu')}`,
      hasExplicitMap: true
    };
  }

  return {
    pickupText: loc,
    mapUrl: `https://maps.google.com/?q=${encodeURIComponent(loc)}`,
    hasExplicitMap: false
  };
}

export function formatStructuredNoteLines(rawNotes) {
  const clean = getCleanNotes(rawNotes);
  if (!clean) return [];

  const out = [];
  const rawLines = clean.split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean);

  for (const line of rawLines) {
    const numberedMatches = line.match(/(?:^|\s)\d{1,2}\.\s+[A-Za-z]/g);
    if (numberedMatches && numberedMatches.length >= 2) {
      const splitItems = line
        .split(/\s+(?=\d{1,2}\.\s+[A-Za-z])/)
        .map((item) => item.trim())
        .filter(Boolean);
      out.push(...splitItems);
    } else {
      out.push(line);
    }
  }

  return out;
}

export function formatOneLinerNote(rawNotes) {
  const lines = formatStructuredNoteLines(rawNotes);
  if (lines.length === 0) return '';
  return lines.map((line) => line.replace(/^[-•*]\s*/, '').trim()).filter(Boolean).join(' | ');
}

export function buildReadableTermsLines(trip, { isDriver = false } = {}) {
  const items = [];
  const localPkg = formatLocalPackageLabel(trip);
  if (localPkg) {
    items.push(`Included: ${localPkg}`);
  } else if (Number(trip.includedKm) > 0) {
    items.push(`Included: ${trip.includedKm} km`);
  }

  const hasExtraKm = Number(trip.extraKmRate) > 0;
  const hasExtraHr = Number(trip.extraHrRate) > 0;
  if (hasExtraKm && hasExtraHr) {
    items.push(`Extra: ₹${trip.extraKmRate}/km | ₹${trip.extraHrRate}/hr`);
  } else if (hasExtraKm) {
    items.push(`Extra: ₹${trip.extraKmRate}/km`);
  } else if (hasExtraHr) {
    items.push(`Extra: ₹${trip.extraHrRate}/hr`);
  }

  const routeStr = `${trip.route || ''} ${trip.dropLocation || ''}`.toLowerCase();
  const isHill = Boolean(trip.isHillStation) || Number(trip.hillCharge) > 0 || /\b(ooty|kodaikanal|yelagiri|yercaud|munnar|coonoor|valparai|kolli|kotagiri)\b/i.test(routeStr);
  if (isHill) {
    items.push('AC: Off on steep climbs');
  }

  const hasPermit = Number(trip.statePermit) > 0 || /\b(tirupati|tirumala|bangalore|bengaluru|mysore|pondicherry|puducherry|kerala|munnar|kochi|sabarimala|hyderabad|andhra|karnataka)\b/i.test(routeStr);

  if (trip.tollPolicy === 'All-Inclusive') {
    items.push('Tolls & Parking: Included');
  } else if (trip.tollPolicy === 'Toll Included, Parking Extra') {
    items.push(hasPermit ? 'Toll & Permit: Included' : 'Tolls: Included');
    items.push(isDriver ? 'Parking: Actual slip' : 'Parking: Actuals');
  } else {
    items.push(isDriver ? 'Tolls & Parking: Actual slip' : 'Tolls & Parking: Actuals');
  }

  if (Number(trip.statePermit) > 0 && trip.tollPolicy !== 'Toll Included, Parking Extra' && trip.tollPolicy !== 'All-Inclusive') {
    items.push(`Permit: ₹${Number(trip.statePermit).toLocaleString('en-IN')}`);
  }

  return items;
}

export function formatLocationWithMapsLink(rawLoc, defaultCity = 'Chennai') {
  const loc = String(rawLoc || '').trim();
  if (!loc) return defaultCity;
  const plusMatch = loc.match(/\b([23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4})\b/i);
  if (plusMatch) {
    const code = plusMatch[1].toUpperCase();
    const mapUrl = `https://maps.google.com/?q=${encodeURIComponent(code + ' Tamil Nadu')}`;
    if (loc === plusMatch[1]) {
      return `${code} (${mapUrl})`;
    }
    return `${loc} (${mapUrl})`;
  }
  return loc;
}

export function formatPickupAddress(rawPickup) {
  const { pickupText, mapUrl } = splitPickupAndMap(rawPickup);
  return mapUrl ? `${pickupText} (${mapUrl})` : pickupText;
}

export function formatDropAddress(rawDrop, route = '') {
  const drop = String(rawDrop || route || '').trim();
  if (!drop) return 'As directed by guest';
  return formatLocationWithMapsLink(drop, 'Destination');
}

export function formatDateWithWeekday(isoDate) {
  const iso = toIsoDate(isoDate);
  if (!iso) return String(isoDate || '');
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const wd = weekdays[dt.getUTCDay()] || '';
  const dd = String(d).padStart(2, '0');
  const mon = months[m - 1] || '';
  return `${wd}, ${dd} ${mon} ${y}`;
}

function formatShortDateWithWeekday(isoDate) {
  const iso = toIsoDate(isoDate);
  if (!iso) return String(isoDate || '');
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const wd = weekdays[dt.getUTCDay()] || '';
  const dd = String(d).padStart(2, '0');
  const mon = months[m - 1] || '';
  return `${wd}, ${dd} ${mon}`;
}

export function buildTripScheduleLine(trip) {
  const pickup = toIsoDate(trip?.pickupDate) || trip?.pickupDate || '';
  const time = trip?.pickupTime ? `, ${trip.pickupTime}` : '';
  return `${formatShortDateWithWeekday(pickup)}${time}`;
}

function buildTripReturnLine(trip) {
  const pickup = toIsoDate(trip?.pickupDate) || trip?.pickupDate || '';
  const ret = toIsoDate(trip?.returnDate) || trip?.returnDate || '';
  if (!ret || ret === pickup) return '';
  const days = trip?.days || computeTripDays(pickup, ret);
  const timePart = trip?.returnTime ? `, ${trip.returnTime}` : '';
  return `${formatShortDateWithWeekday(ret)}${timePart} (${days} Days)`;
}

export function formatTollSuffix(tollPolicy) {
  if (tollPolicy === 'All-Inclusive') {
    return ' (All-Inclusive)';
  }
  if (tollPolicy === 'Toll Included, Parking Extra') {
    return ' + Parking';
  }
  return ' + Toll & Parking';
}

function isForeignPhoneNumber(phone) {
  const trimmed = String(phone || '').trim();
  return trimmed.startsWith('+') && !trimmed.startsWith('+91');
}

function formatAmountWithPolicy(amount, tollPolicy, collector = 'Driver') {
  const amt = Math.max(0, Number(amount) || 0);
  const suffix = formatTollSuffix(tollPolicy);
  if (amt === 0) {
    return `₹0 (Prepaid)${suffix}`;
  }
  if (collector === 'Office') {
    return `₹${amt.toLocaleString('en-IN')}${suffix} (Pay to Office)`;
  }
  return `₹${amt.toLocaleString('en-IN')}${suffix}`;
}

function getSanitizedRouteForMessage(trip) {
  const dropAddr = formatDropAddress(trip.dropLocation, trip.route);
  const rawRoute = String(trip.route || '').trim();
  const hasMapUrlInRoute = /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.com|www\.google\.com\/maps)/i.test(rawRoute);
  const hasCorruptedCategoryDrop = /->\s*(?:Outstation\s*Round\s*Trip|Outstation\s*One[\s-]?Way\s*Drop|Local\s*(?:Package|Chennai\s*Rental))\s*$/i.test(rawRoute);
  if (rawRoute && !hasMapUrlInRoute && !hasCorruptedCategoryDrop) {
    return rawRoute;
  }
  const cleanDrop = String(trip.dropLocation || '').trim();
  const isCorruptedDrop =
    !cleanDrop ||
    /^outstation\s*round\s*trip$/i.test(cleanDrop) ||
    /^outstation\s*one[\s-]?way\s*drop$/i.test(cleanDrop) ||
    /^local\s*(?:package|chennai\s*rental)$/i.test(cleanDrop);
  if (!isCorruptedDrop) {
    return dropAddr;
  }
  return formatTripRouteDisplay(trip) || dropAddr;
}

export function buildCustomerConfirmationWA(trip, math = null) {
  const unifiedId = normalizeUnifiedTripId(trip.id || trip.quoteRef) || trip.id;
  const schedLine = buildTripScheduleLine(trip);
  const returnLine = buildTripReturnLine(trip);
  const { pickupText, mapUrl, hasExplicitMap } = splitPickupAndMap(trip.pickupLocation, trip.pickupMapUrl);
  const isLocal = isLocalPackageTrip(trip);
  const localPkg = formatLocalPackageLabel(trip);

  const lines = [
    `*KALIDASS TRAVELS — CONFIRMED*`,
    `Ref: ${unifiedId}`,
    ``,
    `*TRIP*`,
    isLocal
      ? (localPkg ? `Local: ${localPkg}` : `Local Package`)
      : `Route: ${getSanitizedRouteForMessage(trip)}`,
    `Date: ${schedLine}`,
  ];

  if (!isLocal && returnLine) lines.push(`Return: ${returnLine}`);
  lines.push(`Pickup: ${pickupText}`);
  if (hasExplicitMap && mapUrl) lines.push(`Map: ${mapUrl}`);
  if (trip.flightNumber || trip.terminal) {
    lines.push(`Flight: ${[trip.terminal, trip.flightNumber].filter(Boolean).join(' - ')}`);
  }
  if (trip.hotelName) lines.push(`Hotel: ${trip.hotelName}`);

  lines.push(``);
  lines.push(`*CAB & DRIVER*`);
  lines.push(`Cab: ${trip.vehicle}`);
  if (trip.vehicleNumber) lines.push(`Car No: ${trip.vehicleNumber}`);
  if (trip.driverName) {
    lines.push(`Driver: ${trip.driverName}`);
    if (trip.driverPhone) lines.push(`Phone: ${formatPhoneForDisplay(trip.driverPhone)}`);
  } else {
    lines.push(`Driver: Shared before pickup`);
  }

  if (Array.isArray(trip.dayPlan) && trip.dayPlan.length > 0) {
    lines.push(``);
    lines.push(`*ITINERARY*`);
    trip.dayPlan.forEach((d, idx) => {
      const dLabel = d.date ? `${formatShortDate(d.date)} (D${d.day || idx + 1})` : `Day ${d.day || idx + 1}`;
      const pkgStr = d.pkg ? ` [${d.pkg}]` : '';
      lines.push(`${dLabel}:${pkgStr} ${d.duty}`);
    });
  }

  const noteLines = formatStructuredNoteLines(trip.notes);
  if (noteLines.length > 0) {
    lines.push(``);
    lines.push(`*NOTES*`);
    lines.push(...noteLines);
  }

  if (Number(trip.agreedRate) > 0) {
    const bal =
      math && typeof math.customerBalanceToCollect === 'number'
        ? Math.max(0, math.customerBalanceToCollect)
        : Math.max(
            0,
            (Number(trip.agreedRate) || 0) -
              (Number(trip.advance) || 0) -
              (Number(trip.customerFuelAdvance) || 0)
          );
    const routeStr = `${trip.route || ''} ${trip.dropLocation || ''}`.toLowerCase();
    const hasPermit = Number(trip.statePermit) > 0 || /\b(tirupati|tirumala|bangalore|bengaluru|mysore|pondicherry|puducherry|kerala|munnar|kochi|sabarimala|hyderabad|andhra|karnataka)\b/i.test(routeStr);
    const inclTag = trip.tollPolicy === 'All-Inclusive'
      ? ' (All-Inclusive)'
      : trip.tollPolicy === 'Toll Included, Parking Extra'
        ? (hasPermit ? ' (Toll/Permit incl.)' : ' (Tolls incl.)')
        : '';
    lines.push(``);
    lines.push(`*PAYMENT*`);
    if (Number(trip.discountAmount) > 0) {
      const origFare =
        Number(trip.quotedFare) > Number(trip.agreedRate)
          ? Number(trip.quotedFare)
          : Number(trip.agreedRate) + Number(trip.discountAmount);
      lines.push(`Standard Fare: ₹${origFare.toLocaleString('en-IN')}`);
      lines.push(`${trip.discountLabel || 'Regular Customer Offer'}: -₹${Number(trip.discountAmount).toLocaleString('en-IN')}`);
      lines.push(`Total Fare: *₹${Number(trip.agreedRate).toLocaleString('en-IN')}*${inclTag}`);
    } else {
      lines.push(`Total: ₹${Number(trip.agreedRate).toLocaleString('en-IN')}${inclTag}`);
    }
    // Always preserve Extra km / Extra hr rates on Local Packages (and whenever extraHrRate is set)
    if (isLocal || Number(trip.extraHrRate) > 0) {
      const hasExtraKm = Number(trip.extraKmRate) > 0;
      const hasExtraHr = Number(trip.extraHrRate) > 0;
      if (hasExtraKm && hasExtraHr) {
        lines.push(`Extra: ₹${trip.extraKmRate}/km | ₹${trip.extraHrRate}/hr`);
      } else if (hasExtraKm) {
        lines.push(`Extra: ₹${trip.extraKmRate}/km`);
      } else if (hasExtraHr) {
        lines.push(`Extra: ₹${trip.extraHrRate}/hr`);
      }
    }
    if (Number(trip.advance) > 0) {
      lines.push(`Advance Paid: ₹${Number(trip.advance).toLocaleString('en-IN')}`);
    }
    lines.push(`Balance: *${formatAmountWithPolicy(bal, trip.tollPolicy, trip.paymentCollector)}*`);
  }

  const trackUrl = buildCustomerTrackingUrl(unifiedId || trip.id || trip.quoteRef, trip.phone);
  if (trackUrl) {
    lines.push(``);
    lines.push(`Track booking: ${trackUrl}`);
  }

  return lines.join('\n');
}

export function buildCustomerTrackingUrl(tripId, _phone = '', baseOrigin = 'https://booking.kalidasstravels.in') {
  const unified = normalizeUnifiedTripId(tripId || '');
  if (!unified) return '';
  // Convert slashes to clean hyphens so Ref "KT/02JAN/01" becomes https://booking.kalidasstravels.in/KT-02JAN-01
  const cleanSlug = unified
    .replace(/^#+/, '')
    .replace(/[\/\s]+/g, '-')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleanSlug) return '';
  return `${String(baseOrigin || 'https://booking.kalidasstravels.in').replace(/\/+$/, '')}/${cleanSlug}`;
}

export function buildCustomerBookingSummaryWA(trip, math = null) {
  return buildCustomerConfirmationWA(trip, math);
}

/**
 * Cleans Android contact naming tags before showing customer names on Driver Duty Slips / WhatsApp confirmations.
 * Example: "Krishna_Bhattaru Cus" -> "Krishna Bhattaru"
 */
export function cleanCustomerDisplayName(rawName = '') {
  const s = String(rawName || '')
    .replace(/_/g, ' ')
    .replace(/\s+(?:cus|cust|customer|client|lead|guest)\b\.?$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s || String(rawName || '').trim() || 'Customer';
}

export function buildEnhancedDriverDutySlipWA(trip, math = null) {
  const unifiedId = normalizeUnifiedTripId(trip.id || trip.quoteRef) || trip.id;
  const schedLine = buildTripScheduleLine(trip);
  const returnLine = buildTripReturnLine(trip);
  const { pickupText, mapUrl } = splitPickupAndMap(trip.pickupLocation, trip.pickupMapUrl);
  const isLocal = isLocalPackageTrip(trip);
  const localPkg = formatLocalPackageLabel(trip);
  const cleanCustomerName = cleanCustomerDisplayName(trip.customerName);
  const cleanGuestName = trip.guestName ? cleanCustomerDisplayName(trip.guestName) : '';

  const lines = [
    `*KALIDASS TRAVELS — DUTY SLIP*`,
    `Ref: ${unifiedId}`,
    ``,
    `*TRIP*`,
    isLocal
      ? (localPkg ? `Local: ${localPkg}` : `Local Package`)
      : `Route: ${getSanitizedRouteForMessage(trip)}`,
    `Date: ${schedLine}`,
    ...(!isLocal && returnLine ? [`Return: ${returnLine}`] : []),
    `Pickup: ${pickupText}`,
    ...(mapUrl ? [`Map: ${mapUrl}`] : []),
    ...(trip.flightNumber || trip.terminal ? [`Flight: ${[trip.terminal, trip.flightNumber].filter(Boolean).join(' - ')}`] : []),
    ...(trip.hotelName ? [`Hotel: ${trip.hotelName}`] : []),
    ``,
    `*CAB & DRIVER*`,
    `Cab: ${trip.vehicle}`,
    ...(trip.vehicleNumber ? [`Car No: ${trip.vehicleNumber}`] : []),
    ...(trip.driverName ? [`Driver: ${trip.driverName}`] : []),
    ``,
    `*GUEST*`,
    `Name: ${cleanCustomerName}`,
  ];

  if (trip.phone) lines.push(`Phone: ${formatPhoneForDisplay(trip.phone)}`);
  if (cleanGuestName && cleanGuestName !== cleanCustomerName) {
    lines.push(`Passenger: ${cleanGuestName}`);
    if (trip.guestPhone) lines.push(`Phone: ${formatPhoneForDisplay(trip.guestPhone)}`);
  } else if (trip.guestPhone) {
    lines.push(`Alt Phone: ${formatPhoneForDisplay(trip.guestPhone)}`);
  }
  if (trip.paxCount) lines.push(`Pax: ${trip.paxCount}`);

  if (Array.isArray(trip.dayPlan) && trip.dayPlan.length > 0) {
    lines.push(``);
    lines.push(`*SCHEDULE*`);
    trip.dayPlan.forEach((d, idx) => {
      const dLabel = d.date ? `${formatShortDate(d.date)} (D${d.day || idx + 1})` : `Day ${d.day || idx + 1}`;
      lines.push(`${dLabel}: ${d.pkg ? `[${d.pkg}] ` : ''}${d.duty}`);
    });
  }

  const collector = math?.collector || (trip.paymentCollector === 'Office' ? 'Office' : 'Driver');
  const bal =
    math && typeof math.customerBalanceToCollect === 'number'
      ? Math.max(0, math.customerBalanceToCollect)
      : Math.max(
          0,
          (Number(trip.agreedRate) || 0) -
            (Number(trip.advance) || 0) -
            (Number(trip.customerFuelAdvance) || 0)
        );

  const termLines = buildReadableTermsLines(trip, { isDriver: true });
  if (Number(trip.agreedRate) > 0 || termLines.length > 0) {
    lines.push(``);
    lines.push(`*FARE DETAILS*`);
    if (Number(trip.agreedRate) > 0) {
      const incKm = Number(trip.includedKm) || 0;
      const kmRate = Number(trip.extraKmRate) || 0;
      const bata = Number(trip.driverBata) || 0;
      const permit = Number(trip.statePermit) || 0;
      const kmBase = incKm > 0 && kmRate > 0 ? incKm * kmRate : 0;
      const canItemize = !isLocal && kmBase > 0 && bata > 0 && Number(trip.agreedRate) >= kmBase + bata;

      if (canItemize) {
        const tp = String(trip.tollPolicy || '').toLowerCase();
        const estTolls =
          tp.includes('toll included') || tp.includes('all-inclusive')
            ? Math.max(0, Number(trip.agreedRate) - kmBase - bata - permit)
            : 0;
        lines.push(`Base (${incKm} km × ₹${kmRate}): ₹${kmBase.toLocaleString('en-IN')}`);
        lines.push(`Driver Bata: ₹${bata.toLocaleString('en-IN')}`);
        if (estTolls > 0) lines.push(`Tolls: ₹${estTolls.toLocaleString('en-IN')}`);
        if (permit > 0) lines.push(`Permit: ₹${permit.toLocaleString('en-IN')}`);
      } else if (Number(trip.discountAmount) > 0) {
        const origFare =
          Number(trip.quotedFare) > Number(trip.agreedRate)
            ? Number(trip.quotedFare)
            : Number(trip.agreedRate) + Number(trip.discountAmount);
        lines.push(`Standard: ₹${origFare.toLocaleString('en-IN')}`);
        lines.push(`Offer: -₹${Number(trip.discountAmount).toLocaleString('en-IN')}`);
      }
      lines.push(`*Total Fare: ₹${Number(trip.agreedRate).toLocaleString('en-IN')}*`);
      if (canItemize) {
        lines.push(`Extra: ₹${kmRate}/km`);
        lines.push(`Parking: Actual slip`);
      } else {
        lines.push(...termLines);
      }
    } else {
      lines.push(...termLines);
    }
  }

  const noteLines = formatStructuredNoteLines(trip.notes);
  const foreignPhone = isForeignPhoneNumber(trip.phone)
    ? formatPhoneForDisplay(trip.phone)
    : isForeignPhoneNumber(trip.guestPhone)
      ? formatPhoneForDisplay(trip.guestPhone)
      : '';
  const hasWhatsappCue = noteLines.some((n) => /whatsapp/i.test(n));
  if (foreignPhone && !hasWhatsappCue) {
    const guestDisplay = (cleanGuestName || cleanCustomerName || 'GUEST').toUpperCase();
    noteLines.push(`Foreign no: WhatsApp only`);
    if (trip.flightNumber || trip.terminal) {
      noteLines.push(`Name board: ${guestDisplay}`);
    }
  }

  if (noteLines.length > 0) {
    lines.push(``);
    lines.push(`*NOTES*`);
    lines.push(...noteLines);
  }

  lines.push(``);
  lines.push(`*PAYMENT*`);
  if (Number(trip.advance) > 0) {
    lines.push(`Advance: ₹${Number(trip.advance).toLocaleString('en-IN')}`);
  }
  lines.push(`Collect: *${formatAmountWithPolicy(bal, trip.tollPolicy, collector)}*`);
  lines.push(``);
  lines.push(`*TRIP CLOSE*`);
  lines.push(`Send Start & Close ODO photo`);
  lines.push(`+ Toll / Parking slips on WA`);
  lines.push(``);
  lines.push(`Dispatch: +91 89395 39211`);

  return lines.join('\n');
}

/**
 * Parse raw driver WhatsApp closing messages (both standardized 5-line template and free-form text).
 * Handles spaces/commas inside odometer digits (e.g. "St kms 377 299", "Cl kms : 378 331").
 */
export function parseDriverClosingText(rawText = '') {
  const text = String(rawText || '').trim();
  if (!text) return {};

  const out = {};
  const cleanNum = (s) => {
    const digits = String(s || '').replace(/[^\d]/g, '');
    return digits ? Number(digits) : 0;
  };

  // Start Odometer (same-line match only — never bleeds across newlines)
  const stKmMatch = text.match(
    /(?:^|\n|\r)[ \t]*(?:st(?:art)?|open(?:ing)?|op)[ \t]*(?:km|kms|odo|reading)?[ \t]*[:=\-]?[ \t]*(\d[\d ,]{2,8})(?=[ \t]*(?:km|kms)?[ \t]*(?:\r|\n|$))/im
  );
  if (stKmMatch) {
    const val = cleanNum(stKmMatch[1]);
    if (val >= 100 && val <= 9999999) out.startKm = val;
  }

  // Close Odometer (same-line match only)
  const clKmMatch = text.match(
    /(?:^|\n|\r)[ \t]*(?:cl(?:ose|osing)?|end(?:ing)?)[ \t]*(?:km|kms|odo|reading)?[ \t]*[:=\-]?[ \t]*(\d[\d ,]{2,8})(?=[ \t]*(?:km|kms)?[ \t]*(?:\r|\n|$))/im
  );
  if (clKmMatch) {
    const val = cleanNum(clKmMatch[1]);
    if (val >= 100 && val <= 9999999) out.closeKm = val;
  }

  // Total Km (computed or explicit)
  if (out.startKm && out.closeKm && out.closeKm > out.startKm) {
    out.totalKm = out.closeKm - out.startKm;
  } else {
    const totKmMatch = text.match(/(?:^|\n|\r)[ \t]*total[ \t]*(?:km|kms)?[ \t]*[:=\-]?[ \t]*(\d[\d,]{1,6})\b(?![ \t]*days?)/i);
    if (totKmMatch) out.totalKm = cleanNum(totKmMatch[1]);
  }

  // Start Date & Time (e.g. "St Time: 26 Dec 05:30 AM" or "St 05:30 am 26.12. 26")
  const stTimeMatch =
    text.match(/(?:^|\n|\r)[ \t]*(?:st(?:art)?[ \t]*time|start[ \t]*dt)[ \t]*[:=\-][ \t]*([^\n\r]+)/i) ||
    text.match(/(?:^|\n|\r)[ \t]*(?:st(?:art)?)[ \t]+(?:am|pm)?[ \t]*(\d{1,2}[:.]\d{2}[ \t]*(?:am|pm)[^\n\r]*)/i);
  if (stTimeMatch) {
    const val = stTimeMatch[1].trim().replace(/\s+/g, ' ');
    if (val && !/^[-–—]$/.test(val)) out.startDateTime = val;
  }

  // Close Date & Time (e.g. "Cl Time: 28 Dec 05:30 PM" or "Cl pm 05:30pm 28.12.26")
  const clTimeMatch =
    text.match(/(?:^|\n|\r)[ \t]*(?:cl(?:ose|osing)?[ \t]*time|end[ \t]*time)[ \t]*[:=\-][ \t]*([^\n\r]+)/i) ||
    text.match(/(?:^|\n|\r)[ \t]*(?:cl(?:ose|osing)?|end)[ \t]+(?:am|pm)?[ \t]*(\d{1,2}[:.]\d{2}[ \t]*(?:am|pm)[^\n\r]*)/i);
  if (clTimeMatch) {
    const val = clTimeMatch[1].trim().replace(/\s+/g, ' ');
    if (val && !/^[-–—]$/.test(val)) out.closeDateTime = val;
  }

  // Total Days (e.g. "Total: 3 days")
  const daysMatch = text.match(/(?:total[ \t]*[:=\-]?[ \t]*)?(\d{1,2})[ \t]*days?\b/i);
  if (daysMatch) {
    const d = Number(daysMatch[1]);
    if (d >= 1 && d <= 31) out.actualDays = d;
  }

  // Total Hours (e.g. "10 hrs" or "10 hours")
  const hrsMatch = text.match(/(?:total[ \t]*[:=\-]?[ \t]*)?(\d{1,2}(?:\.\d)?)[ \t]*(?:hrs?|hours?)\b/i);
  if (hrsMatch) {
    const h = Math.round(Number(hrsMatch[1]));
    if (h >= 1 && h <= 48) out.actualHrs = h;
  }

  // Combined "Toll / Park / Permit: 1015 / 0 / 900" line or separate lines (same-line match only)
  const comboMatch = text.match(/toll[ \t]*\/[ \t]*park(?:ing)?[ \t]*\/[ \t]*permit[ \t]*[:=\-][ \t]*([^\n\r]+)/i);
  if (comboMatch) {
    const parts = comboMatch[1].split(/[\/,|]+/).map((p) => cleanNum(p));
    if (parts[0] > 0) out.tollCharges = parts[0];
    if (parts[1] > 0) out.parkingCharges = parts[1];
    if (parts[2] > 0) out.permitCharges = parts[2];
  } else {
    const tollMatch = text.match(/\btolls?\b(?:\s*\([^)]*\))?[ \t]*[:=\-]?[ \t]*₹?[ \t]*(\d[\d,]*)/i);
    if (tollMatch) out.tollCharges = cleanNum(tollMatch[1]);

    const parkMatch = text.match(/\bpark(?:ing)?\b[ \t]*[:=\-]?[ \t]*₹?[ \t]*(\d[\d,]*)/i);
    if (parkMatch) out.parkingCharges = cleanNum(parkMatch[1]);

    const permitMatch = text.match(/\bpermit\b(?:\s*\([^)]*\))?[ \t]*[:=\-]?[ \t]*₹?[ \t]*(\d[\d,]*)/i);
    if (permitMatch) out.permitCharges = cleanNum(permitMatch[1]);
  }

  const fuelMatch = text.match(/\b(?:fuel|diesel|petrol)\b[^:\n\r]*[:=\-]?[ \t]*₹?[ \t]*(\d[\d,]*)/i);
  if (fuelMatch) out.customerFuelAdvance = cleanNum(fuelMatch[1]);

  return out;
}

/**
 * Step 1 Customer WhatsApp Verification: Clean Start/Close ODO & Time check (≤ 35 chars/line).
 */
export function buildCustomerOdoCheckWA(trip, closing = {}) {
  const unifiedId = normalizeUnifiedTripId(trip.id || trip.quoteRef) || trip.id;
  const startKm = Number(closing.startKm ?? trip.startKm) || 0;
  const dropOdoKm = Number(closing.dropOdoKm ?? trip.dropOdoKm) || 0;
  const emptyReturnKm = Number(closing.emptyReturnKm ?? trip.emptyReturnKm) || 0;
  const earlyDropLoc = String(closing.earlyDropLocation ?? trip.earlyDropLocation ?? '').split(',')[0].trim();
  const returnDest = String(closing.emptyReturnDest ?? trip.emptyReturnDest ?? '').split(',')[0].trim() || 'Chennai';
  const earlyDropActive = dropOdoKm > 0 && emptyReturnKm > 0;

  const closeKm = earlyDropActive
    ? dropOdoKm + emptyReturnKm
    : Number(closing.closeKm ?? trip.closeKm) || 0;
  const totalKm =
    closeKm > startKm ? closeKm - startKm : Number(closing.totalKm ?? trip.totalKm) || 0;
  const startDt = String(closing.startDateTime ?? trip.startDateTime ?? '').trim();
  const closeDt = String(closing.closeDateTime ?? trip.closeDateTime ?? '').trim();
  const actualDays = Number(closing.actualDays ?? trip.actualDays ?? trip.days) || 0;
  const actualHrs = Number(closing.actualHrs ?? trip.actualHrs) || 0;

  const odoLines = earlyDropActive
    ? [
        ...(startKm > 0 ? [`Start Km: ${startKm.toLocaleString('en-IN')}`] : []),
        `Drop Km${earlyDropLoc ? ` (${earlyDropLoc})` : ''}: ${dropOdoKm.toLocaleString('en-IN')}`,
        `Return${earlyDropLoc ? ` (${earlyDropLoc} → ${returnDest})` : ` to ${returnDest}`}: +${emptyReturnKm.toLocaleString('en-IN')} km`,
      ]
    : [
        ...(startKm > 0 ? [`Start Km: ${startKm.toLocaleString('en-IN')}`] : []),
        ...(closeKm > 0 ? [`Close Km: ${closeKm.toLocaleString('en-IN')}`] : []),
      ];

  const lines = [
    `*KALIDASS TRAVELS — TRIP READING*`,
    ...(unifiedId ? [`Ref: ${unifiedId}`] : []),
    ``,
    ...odoLines,
    ...(totalKm > 0 ? [`*Total: ${totalKm.toLocaleString('en-IN')} km*`] : []),
    ...(startDt ? [`Start: ${startDt}`] : []),
    ...(closeDt ? [`Close: ${closeDt}`] : []),
    ...(actualHrs > 0
      ? [`Duration: ${actualHrs} Hrs`]
      : actualDays > 0
        ? [`Days: ${actualDays} ${actualDays === 1 ? 'Day' : 'Days'}`]
        : []),
    ``,
    `Please confirm reading.`
  ];
  return lines.join('\n');
}

/**
 * Step 2 Customer WhatsApp Final Bill — aligned to Quotation / Confirmed / Duty Slip structure:
 * Header/Ref -> *TRIP* -> *FARE DETAILS* -> *PAYMENT* -> Call (≤ 35 chars/line).
 */
export function buildCustomerFinalBillWA(trip, math, closing = {}) {
  const unifiedId = normalizeUnifiedTripId(trip.id || trip.quoteRef) || trip.id;
  const routeText = getSanitizedRouteForMessage(trip);
  const startKm = Number(closing.startKm ?? math.startKm ?? trip.startKm) || 0;
  const dropOdoKm = Number(closing.dropOdoKm ?? math.dropOdoKm ?? trip.dropOdoKm) || 0;
  const emptyReturnKm = Number(closing.emptyReturnKm ?? math.emptyReturnKm ?? trip.emptyReturnKm) || 0;
  const earlyDropLoc = String(closing.earlyDropLocation ?? trip.earlyDropLocation ?? '').split(',')[0].trim();
  const returnDest = String(closing.emptyReturnDest ?? trip.emptyReturnDest ?? '').split(',')[0].trim() || 'Chennai';
  const earlyDropActive = dropOdoKm > 0 && emptyReturnKm > 0;

  const closeKm = earlyDropActive
    ? dropOdoKm + emptyReturnKm
    : Number(closing.closeKm ?? math.closeKm ?? trip.closeKm) || 0;
  const totalKm = Number(math.actualKm ?? closing.totalKm ?? trip.totalKm) || 0;
  const startDt = String(closing.startDateTime ?? trip.startDateTime ?? '').trim();
  const closeDt = String(closing.closeDateTime ?? trip.closeDateTime ?? '').trim();
  const tollPlazaCount = Number(closing.tollPlazaCount ?? math.tollPlazaCount ?? trip.tollPlazaCount) || 0;

  const includedKm = Number(math.includedKm ?? trip.includedKm) || 0;
  const extraKm = Number(math.extraKm) || 0;
  const extraKmRate = Number(math.extraKmRate ?? trip.extraKmRate) || 0;
  const extraKmCharge = Number(math.extraKmCharge) || 0;
  const extraHrs = Number(math.extraHrs) || 0;
  const extraHrRate = Number(math.extraHrRate ?? trip.extraHrRate) || 0;
  const extraHrCharge = Number(math.extraHrCharge) || 0;

  const vehNum = String(closing.vehicleNumber || trip.vehicleNumber || '').trim();
  const cabLine = vehNum
    ? `${trip.vehicle || 'Cab'} (${vehNum})`
    : trip.vehicle || 'Cab';

  const odoLines = earlyDropActive
    ? [
        ...(startKm > 0 ? [`Start Km: ${startKm.toLocaleString('en-IN')}`] : []),
        `Drop Km${earlyDropLoc ? ` (${earlyDropLoc})` : ''}: ${dropOdoKm.toLocaleString('en-IN')}`,
        `Return${earlyDropLoc ? ` (${earlyDropLoc} → ${returnDest})` : ` to ${returnDest}`}: +${emptyReturnKm.toLocaleString('en-IN')} km`,
        ...(totalKm > 0 ? [`Total Run: ${totalKm.toLocaleString('en-IN')} km`] : []),
      ]
    : [
        ...(startKm > 0 ? [`Start Km: ${startKm.toLocaleString('en-IN')}`] : []),
        ...(closeKm > 0 ? [`Close Km: ${closeKm.toLocaleString('en-IN')}`] : []),
        ...(totalKm > 0
          ? [
              emptyReturnKm > 0
                ? `Total Run: ${totalKm.toLocaleString('en-IN')} km (incl. +${emptyReturnKm} km return)`
                : `Total Run: ${totalKm.toLocaleString('en-IN')} km`
            ]
          : []),
      ];

  const effDays = Number(closing.actualDays || math.effectiveDays || trip.actualDays || trip.days) || 1;
  const perDayBata = Number(math.perDayBata) || (effDays > 0 ? Math.round((Number(math.driverBata) || 0) / effDays) : 0);
  const bataLine =
    effDays > 1 && perDayBata > 0 && perDayBata * effDays === Number(math.driverBata)
      ? `Driver Bata (${effDays} × ₹${perDayBata.toLocaleString('en-IN')}): ₹${Number(math.driverBata || 0).toLocaleString('en-IN')}`
      : `Driver Bata: ₹${Number(math.driverBata || 0).toLocaleString('en-IN')}`;

  const lines = [
    `*KALIDASS TRAVELS — FINAL BILL*`,
    ...(unifiedId ? [`Ref: ${unifiedId}`] : []),
    ``,
    `*TRIP*`,
    ...(routeText ? [`Route: ${routeText}`] : []),
    `Cab: ${cabLine}`,
    ...odoLines,
    ...(startDt ? [`Start: ${startDt}`] : []),
    ...(closeDt ? [`Close: ${closeDt}`] : []),
    ``,
    `*FARE DETAILS*`,
    ...(math.isItemizedOutstation
      ? [
          `Base (${Number(math.billableKm || 0).toLocaleString('en-IN')} km × ₹${extraKmRate}): ₹${Number(math.kmBaseAmount || 0).toLocaleString('en-IN')}`,
          bataLine
        ]
      : [
          includedKm > 0
            ? `Base (${includedKm} km): ₹${Number(math.baseFare || 0).toLocaleString('en-IN')}`
            : `Base Fare: ₹${Number(math.baseFare || 0).toLocaleString('en-IN')}`
        ])
  ];

  if (!math.isItemizedOutstation && extraKmCharge > 0) {
    lines.push(
      `Extra (${extraKm} km × ₹${extraKmRate}): ₹${extraKmCharge.toLocaleString('en-IN')}`
    );
  }
  if (extraHrCharge > 0) {
    lines.push(
      `Extra (${extraHrs} hr × ₹${extraHrRate}): ₹${extraHrCharge.toLocaleString('en-IN')}`
    );
  }
  if (Number(math.tollCharges) > 0) {
    const tollLabel =
      tollPlazaCount > 0
        ? `Tolls (${tollPlazaCount} ${tollPlazaCount === 1 ? 'Plaza' : 'Plazas'}, FASTag)`
        : 'Tolls';
    lines.push(`${tollLabel}: ₹${Number(math.tollCharges).toLocaleString('en-IN')}`);
  }
  if (Number(math.permitCharges) > 0) {
    lines.push(`Permit: ₹${Number(math.permitCharges).toLocaleString('en-IN')}`);
  }
  if (Number(math.parkingCharges) > 0) {
    lines.push(`Parking: ₹${Number(math.parkingCharges).toLocaleString('en-IN')}`);
  }
  if (Number(math.otherExtras) > 0) {
    lines.push(`Other: ₹${Number(math.otherExtras).toLocaleString('en-IN')}`);
  }
  lines.push(`*Total Fare: ₹${Number(math.grossCustomerBill || 0).toLocaleString('en-IN')}*`);

  lines.push(``);
  lines.push(`*PAYMENT*`);
  if (Number(math.bookingAdvance) > 0) {
    lines.push(`Advance Paid: -₹${Number(math.bookingAdvance).toLocaleString('en-IN')}`);
  }
  if (Number(math.customerFuelAdvance) > 0) {
    lines.push(`Fuel/Cash Paid: -₹${Number(math.customerFuelAdvance).toLocaleString('en-IN')}`);
  }
  if (closing.extraChargesNote || trip.extraChargesNote) {
    lines.push(`Note: ${String(closing.extraChargesNote || trip.extraChargesNote).trim()}`);
  }
  if (Number(math.customerBalanceToCollect || 0) > 0) {
    lines.push(`UPI: saravn.appu@okhdfcbank`);
    lines.push(`Name: Saravanan K`);
  }
  lines.push(`Balance: *₹${Number(math.customerBalanceToCollect || 0).toLocaleString('en-IN')}*`);
  const trackUrl = buildCustomerTrackingUrl(unifiedId || trip.id || trip.quoteRef, trip.phone);
  if (trackUrl) {
    lines.push(``);
    lines.push(`PDF receipt & review: ${trackUrl}`);
  }
  lines.push(``);
  lines.push(`Call: +91 89395 39211`);

  return lines.join('\n');
}

export function buildDriverCloseLinkWA(trip, closeUrl) {
  const unifiedId = normalizeUnifiedTripId(trip.id || trip.quoteRef) || trip.id;
  const routeText = formatTripRouteDisplay(trip);

  const lines = [
    `*KALIDASS TRAVELS — SUBMIT READING*`,
    `Ref: ${unifiedId}`,
    `Guest: ${trip.customerName || 'Customer'}`,
    ...(routeText ? [isLocalPackageTrip(trip) ? routeText : `Route: ${routeText}`] : []),
    ``,
    `After drop, submit ODO & slips here:`,
    closeUrl,
    ``,
    `Dispatch: +91 89395 39211`
  ];
  return lines.join('\n');
}

export function buildCustomerFinalBillAndReviewWA(trip, math, reviewUrl = '') {
  const unifiedId = normalizeUnifiedTripId(trip.id || trip.quoteRef) || trip.id;
  const routeText = formatTripRouteDisplay(trip);
  const paidMethod = math.collector === 'Office' ? 'Office QR' : 'Driver Cash/UPI';

  const lines = [
    `*KALIDASS TRAVELS — FINAL TRIP BILL*`,
    `Ref: ${unifiedId}`,
    `Guest: ${trip.customerName || 'Customer'}`,
    `Vehicle: ${trip.vehicle || 'Cab'}${trip.vehicleNumber ? ` (${trip.vehicleNumber})` : ''}`,
    ...(routeText ? [isLocalPackageTrip(trip) ? routeText : `Route: ${routeText}`] : []),
    ``,
    `*BILL SUMMARY*`,
    ...(Number(trip.discountAmount) > 0
      ? [
          `Standard Fare: ₹${(
            Number(trip.quotedFare) > Number(math.baseFare)
              ? Number(trip.quotedFare)
              : Number(math.baseFare) + Number(trip.discountAmount)
          ).toLocaleString('en-IN')}`,
          `${trip.discountLabel || 'Regular Customer Offer'}: -₹${Number(trip.discountAmount).toLocaleString('en-IN')}`,
          `Discounted Fare: ₹${Number(math.baseFare || 0).toLocaleString('en-IN')}`
        ]
      : [`Base Fare: ₹${Number(math.baseFare || 0).toLocaleString('en-IN')}`])
  ];

  if (Number(math.tollCharges) > 0) {
    lines.push(`Toll: ₹${Number(math.tollCharges).toLocaleString('en-IN')}`);
  }
  if (Number(math.parkingCharges) > 0) {
    lines.push(`Parking: ₹${Number(math.parkingCharges).toLocaleString('en-IN')}`);
  }
  if (Number(math.otherExtras) > 0) {
    lines.push(`Other / Extra Km: ₹${Number(math.otherExtras).toLocaleString('en-IN')}`);
  }
  lines.push(`Total Bill: ₹${Number(math.grossCustomerBill || 0).toLocaleString('en-IN')}`);
  if (Number(math.bookingAdvance) > 0) {
    lines.push(`Booking Advance: -₹${Number(math.bookingAdvance).toLocaleString('en-IN')}`);
  }
  if (Number(math.customerFuelAdvance) > 0) {
    lines.push(`Mid-Trip Fuel/Cash Paid: -₹${Number(math.customerFuelAdvance).toLocaleString('en-IN')}`);
  }
  if (trip.extraChargesNote) {
    lines.push(`Note: ${String(trip.extraChargesNote).trim()}`);
  }
  lines.push(
    `*Final Balance Paid: ₹${Number(math.customerBalanceToCollect || 0).toLocaleString('en-IN')} (${paidMethod})*`
  );

  if (reviewUrl) {
    lines.push(``);
    lines.push(`Google Review: ${reviewUrl}`);
  }
  lines.push(`Helpline: +91 89395 39211`);
  return lines.join('\n');
}

export function buildFollowUpReminderWA(trip) {
  const unifiedId = normalizeUnifiedTripId(trip.id || trip.quoteRef) || trip.id;
  return `Vanakkam ${trip.customerName} Sir/Mam,

Following up on your enquiry${unifiedId ? ` (Ref: *${unifiedId}*)` : ''} with *Kalidass Travels* for *${trip.vehicle}* (${trip.dropLocation || trip.route || trip.tripCategory})${trip.pickupDate ? ` on ${formatShortDate(trip.pickupDate, true)}` : ''}.

Have your travel plans been finalized? Please let us know if you would like us to reserve the vehicle for your dates.

*Kalidass Travels, Chennai:* +91 89395 39211`;
}

/**
 * Computes discounted fare & offer metadata for regular customer bookings.
 * Supports:
 *  - 'none'    : no discount
 *  - 'percent' : e.g. 5% off (Local package) or 1% off (Outstation)
 *  - 'per_km'  : e.g. ₹1/km off (multiplied by kmBasis or includedKm, default 250 km)
 *  - 'flat'    : flat ₹ off
 */
export function computeCustomerDiscount({
  baseFare = 0,
  discountType = 'none',
  discountValue = 0,
  kmBasis = 0,
  discountLabel = ''
} = {}) {
  const gross = Math.max(0, Number(baseFare) || 0);
  const val = Math.max(0, Number(discountValue) || 0);
  const km = Math.max(0, Number(kmBasis) || 0);
  const type = String(discountType || 'none').trim().toLowerCase();

  if (!gross || !val || type === 'none') {
    return {
      quotedFare: gross,
      discountType: 'none',
      discountValue: 0,
      discountKm: 0,
      discountAmount: 0,
      discountLabel: '',
      finalFare: gross
    };
  }

  let discountAmount = 0;
  let defaultLabel = '';
  let effectiveKm = 0;

  if (type === 'percent') {
    discountAmount = Math.round((gross * val) / 100);
    defaultLabel = `Regular Customer Offer (${val}% Off)`;
  } else if (type === 'per_km') {
    effectiveKm = km > 0 ? km : 250;
    discountAmount = Math.round(effectiveKm * val);
    defaultLabel = `Regular Customer Offer (₹${val}/km × ${effectiveKm} km)`;
  } else if (type === 'flat') {
    discountAmount = Math.round(val);
    defaultLabel = `Regular Customer Offer (₹${val.toLocaleString('en-IN')} Off)`;
  }

  discountAmount = Math.min(gross, Math.max(0, discountAmount));
  const finalFare = Math.max(0, gross - discountAmount);

  return {
    quotedFare: gross,
    discountType: type,
    discountValue: val,
    discountKm: effectiveKm,
    discountAmount,
    discountLabel: String(discountLabel || '').trim() || defaultLabel,
    finalFare
  };
}

/**
 * Finds the most recent regular-customer offer applied to a customer by phone or exact name.
 */
export function findLastCustomerOffer(trips = [], phone = '', customerName = '') {
  if (!Array.isArray(trips) || trips.length === 0) return null;
  const targetDigits = String(phone || '').replace(/\D/g, '').slice(-10);
  const targetName = String(customerName || '').trim().toLowerCase();
  if (!targetDigits && !targetName) return null;

  let best = null;
  let bestTs = -1;

  for (const t of trips) {
    if (!t || !t.discountType || t.discountType === 'none' || !(Number(t.discountValue) > 0)) continue;
    const tDigits = String(t.phone || '').replace(/\D/g, '').slice(-10);
    const tName = String(t.customerName || '').trim().toLowerCase();
    const phoneMatch = targetDigits.length >= 7 && tDigits === targetDigits;
    const nameMatch = targetName.length >= 3 && tName === targetName;
    if (!phoneMatch && !nameMatch) continue;

    const ts = Date.parse(t.updatedAt || t.createdAt || '') || 0;
    if (ts >= bestTs) {
      bestTs = ts;
      best = {
        discountType: t.discountType,
        discountValue: Number(t.discountValue) || 0,
        discountKm: Number(t.discountKm) || 0,
        discountLabel: t.discountLabel || ''
      };
    }
  }
  return best;
}
