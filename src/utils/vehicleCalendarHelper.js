// Vehicle Booking Calendar & Conflict Detection Engine (IST-aware)
// Handles multi-day spans, same-day split/back-to-back trips, turnaround buffers, and vehicle roster grouping.

import {
  toIsoDate,
  addDaysToIsoDate,
  getTodayIsoIST,
  normalizeManifestStatus,
  parseTripPickupTimestampIST
} from './adminBookingHelper.js';
import {
  formatIndianPlateNumber,
  normalizeVehicleCategory
} from '../data/chennaiFleetStandards.js';
import { TRIP_CATEGORY, isLocalPackageTrip } from './tripSchema.js';

export const DEFAULT_TURNAROUND_BUFFER_MINS = 120; // 2 hours default buffer
export const TURNAROUND_BUFFER_OPTIONS = [60, 90, 120, 180];

/**
 * Normalize a vehicle plate into a canonical key for matching (e.g. "TN09AB1234").
 */
export function normalizePlateKey(plate) {
  return String(plate || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

/**
 * Build a stable VEHICLE key for matching trips to fleet rows.
 * Strictly prefers normalized plate number so rotating drivers on a Company Vehicle
 * still match the exact same vehicle! Falls back to phone/name only if no plate exists.
 */
export function getVehicleMatchKey(tripOrDriver) {
  const plateKey = normalizePlateKey(tripOrDriver?.vehicleNumber || tripOrDriver?.plate);
  if (plateKey) return `PLATE:${plateKey}`;
  const phone = String(tripOrDriver?.driverPhone || tripOrDriver?.phone || '')
    .replace(/\D/g, '')
    .slice(-10);
  if (phone.length === 10) return `PHONE:${phone}`;
  const name = String(tripOrDriver?.driverName || tripOrDriver?.name || '')
    .trim()
    .toLowerCase();
  if (name) return `NAME:${name}`;
  return '';
}

/**
 * Build a stable DRIVER key independent of vehicle plate.
 * Used to track rotating drivers (Hari, Karthik, Mani) across Company Cars AND Acting Driver duties.
 */
export function getDriverMatchKey(tripOrDriver) {
  const phone = String(tripOrDriver?.driverPhone || tripOrDriver?.phone || '')
    .replace(/\D/g, '')
    .slice(-10);
  if (phone.length === 10) return `DRV_PHONE:${phone}`;
  const name = String(tripOrDriver?.driverName || tripOrDriver?.name || '')
    .trim()
    .toLowerCase();
  if (name) return `DRV_NAME:${name}`;
  return '';
}

export function isActingOrDriverOnlyRecord(d) {
  if (!d) return false;
  const cat = String(d.category || '').toLowerCase();
  const pt = String(d.partnerType || '').toLowerCase();
  const hasPlate = Boolean(normalizePlateKey(d.plate));
  if (cat.includes('acting') || pt.includes('acting') || pt === 'company driver') return true;
  if (!hasPlate && !d.isOwnVehicle) return true;
  return false;
}

/**
 * Format a timestamp (ms) in IST as "03:00 PM".
 */
export function formatTimeIST(ms) {
  if (!Number.isFinite(ms)) return '';
  const istMs = ms + 330 * 60 * 1000;
  const d = new Date(istMs);
  let h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
}

/**
 * Convert an IST timestamp (ms) to YYYY-MM-DD in IST.
 */
export function msToIsoDateIST(ms) {
  if (!Number.isFinite(ms)) return '';
  const istMs = ms + 330 * 60 * 1000;
  const d = new Date(istMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Format duration in minutes into a concise label like "4h", "1h 30m", or "45m".
 */
export function formatGapLabel(minutes) {
  const mins = Math.round(Number(minutes) || 0);
  if (mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Compute exact IST start & expected end timestamps for a trip.
 * Uses returnDate + returnTime if set; otherwise applies realistic operational defaults by trip type.
 */
export function getTripTimeWindow(trip) {
  const startIso = toIsoDate(trip?.pickupDate);
  if (!startIso) return null;

  const startMs = parseTripPickupTimestampIST(startIso, trip?.pickupTime || '06:00 AM');
  if (!Number.isFinite(startMs)) return null;

  const status = normalizeManifestStatus(trip?.manifestStatus);
  const returnIsoRaw = toIsoDate(trip?.returnDate);
  const effectiveEndIso = returnIsoRaw && returnIsoRaw >= startIso ? returnIsoRaw : startIso;
  const hasExplicitReturnTime = Boolean(String(trip?.returnTime || '').trim());

  let endMs;
  let isEstimatedEnd = false;

  if (hasExplicitReturnTime) {
    endMs = parseTripPickupTimestampIST(effectiveEndIso, trip.returnTime);
  } else if (returnIsoRaw && returnIsoRaw > startIso) {
    // Multi-day trip without explicit return time: default to 09:00 PM on return date
    endMs = parseTripPickupTimestampIST(returnIsoRaw, '09:00 PM');
    isEstimatedEnd = true;
  } else if (trip?.tripCategory === TRIP_CATEGORY.AIRPORT_TRANSFER) {
    endMs = startMs + 3 * 60 * 60 * 1000;
    isEstimatedEnd = true;
  } else if (isLocalPackageTrip(trip)) {
    const hrs = Math.max(2, Number(trip?.includedHrs) || 5);
    endMs = startMs + hrs * 60 * 60 * 1000;
    isEstimatedEnd = true;
  } else if (trip?.tripCategory === TRIP_CATEGORY.OUTSTATION_ONEWAY) {
    endMs = startMs + 6 * 60 * 60 * 1000;
    isEstimatedEnd = true;
  } else if (trip?.isServiceBlock) {
    endMs = parseTripPickupTimestampIST(effectiveEndIso, '11:59 PM');
    isEstimatedEnd = false;
  } else {
    // Same-day Outstation Round Trip / Tour / General: default to 09:00 PM or +8h minimum
    const ninePm = parseTripPickupTimestampIST(startIso, '09:00 PM');
    endMs = Math.max(ninePm, startMs + 8 * 60 * 60 * 1000);
    isEstimatedEnd = true;
  }

  // Only let completedAt shorten a trip that actually finished early on/before its scheduled end date.
  // Never let a late administrative settlement (e.g. closing yesterday's trip today) stretch the trip onto later days.
  if (status === 'Completed' && trip?.completedAt) {
    const completedMs = Date.parse(trip.completedAt);
    const completedIso = msToIsoDateIST(completedMs);
    if (
      Number.isFinite(completedMs) &&
      completedMs >= startMs &&
      completedIso &&
      completedIso <= effectiveEndIso &&
      (!Number.isFinite(endMs) || completedMs <= endMs)
    ) {
      endMs = completedMs;
      isEstimatedEnd = false;
    }
  }

  // Guard against endMs earlier than startMs
  if (!Number.isFinite(endMs) || endMs <= startMs) {
    endMs = startMs + 2 * 60 * 60 * 1000;
    isEstimatedEnd = true;
  }

  const endIso = msToIsoDateIST(endMs) || effectiveEndIso;

  return {
    startMs,
    endMs,
    startIso,
    endIso,
    startTimeLabel: formatTimeIST(startMs),
    endTimeLabel: formatTimeIST(endMs),
    isMultiDay: endIso > startIso,
    isEstimatedEnd,
    isCompleted: status === 'Completed'
  };
}

/**
 * Check whether assigning `candidateTrip` to a vehicle creates a hard overlap or tight turnaround.
 *
 * Returns:
 * {
 *   level: 'clear' | 'hold' | 'tight' | 'overlap',
 *   conflicts: [{ trip, level, gapMinutes, direction, window }]
 * }
 */
export function checkVehicleConflict(
  candidateTrip,
  allTrips = [],
  { bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS, ignoreCompleted = true } = {}
) {
  const empty = { level: 'clear', conflicts: [] };
  if (!candidateTrip) return empty;

  const targetKey = getVehicleMatchKey(candidateTrip);
  if (!targetKey) return empty;

  const candWindow = getTripTimeWindow(candidateTrip);
  if (!candWindow) return empty;

  const candId = String(candidateTrip.id || '').trim().toLowerCase();
  const bufferMs = Math.max(0, Number(bufferMinutes) || 0) * 60 * 1000;
  const conflicts = [];

  for (const other of allTrips || []) {
    if (!other) continue;
    const otherId = String(other.id || '').trim().toLowerCase();
    if (candId && otherId && candId === otherId) continue;

    const status = normalizeManifestStatus(other.manifestStatus);
    if (status === 'Cancelled') continue;
    if (ignoreCompleted && status === 'Completed') continue;

    const otherKey = getVehicleMatchKey(other);
    if (!otherKey || otherKey !== targetKey) continue;

    const otherWindow = getTripTimeWindow(other);
    if (!otherWindow) continue;

    const isHoldOnly = status === 'Quotation';

    // Check direct time overlap: A starts before B ends AND B starts before A ends
    if (candWindow.startMs < otherWindow.endMs && otherWindow.startMs < candWindow.endMs) {
      const overlapMins = Math.round(
        (Math.min(candWindow.endMs, otherWindow.endMs) -
          Math.max(candWindow.startMs, otherWindow.startMs)) /
          60000
      );
      conflicts.push({
        trip: other,
        level: isHoldOnly ? 'hold' : 'overlap',
        gapMinutes: -Math.max(1, overlapMins),
        direction: 'overlapping',
        window: otherWindow
      });
      continue;
    }

    // Check turnaround gap if back-to-back
    if (candWindow.startMs >= otherWindow.endMs) {
      const gapMs = candWindow.startMs - otherWindow.endMs;
      if (gapMs < bufferMs) {
        conflicts.push({
          trip: other,
          level: isHoldOnly ? 'hold' : 'tight',
          gapMinutes: Math.round(gapMs / 60000),
          direction: 'after_closing',
          window: otherWindow
        });
      }
    } else if (otherWindow.startMs >= candWindow.endMs) {
      const gapMs = otherWindow.startMs - candWindow.endMs;
      if (gapMs < bufferMs) {
        conflicts.push({
          trip: other,
          level: isHoldOnly ? 'hold' : 'tight',
          gapMinutes: Math.round(gapMs / 60000),
          direction: 'before_starting',
          window: otherWindow
        });
      }
    }
  }

  // Sort most severe first: overlap > tight > hold
  const severityRank = { overlap: 3, tight: 2, hold: 1, clear: 0 };
  conflicts.sort((a, b) => severityRank[b.level] - severityRank[a.level] || a.gapMinutes - b.gapMinutes);

  const level = conflicts.length > 0 ? conflicts[0].level : 'clear';
  return { level, conflicts };
}

/**
 * Check whether assigning `candidateTrip` to a DRIVER creates a hard overlap or tight turnaround
 * across ALL their duties (Company Cars, Attached Cabs, AND Acting Driver duties).
 */
export function checkDriverConflict(
  candidateTrip,
  allTrips = [],
  { bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS, ignoreCompleted = true } = {}
) {
  const empty = { level: 'clear', conflicts: [] };
  if (!candidateTrip) return empty;

  const targetKey = getDriverMatchKey(candidateTrip);
  if (!targetKey) return empty;

  const candWindow = getTripTimeWindow(candidateTrip);
  if (!candWindow) return empty;

  const candId = String(candidateTrip.id || '').trim().toLowerCase();
  const bufferMs = Math.max(0, Number(bufferMinutes) || 0) * 60 * 1000;
  const conflicts = [];

  for (const other of allTrips || []) {
    if (!other) continue;
    const otherId = String(other.id || '').trim().toLowerCase();
    if (candId && otherId && candId === otherId) continue;

    const status = normalizeManifestStatus(other.manifestStatus);
    if (status === 'Cancelled') continue;
    if (ignoreCompleted && status === 'Completed') continue;

    const otherKey = getDriverMatchKey(other);
    if (!otherKey || otherKey !== targetKey) continue;

    const otherWindow = getTripTimeWindow(other);
    if (!otherWindow) continue;

    const isHoldOnly = status === 'Quotation';

    if (candWindow.startMs < otherWindow.endMs && otherWindow.startMs < candWindow.endMs) {
      const overlapMins = Math.round(
        (Math.min(candWindow.endMs, otherWindow.endMs) -
          Math.max(candWindow.startMs, otherWindow.startMs)) /
          60000
      );
      conflicts.push({
        trip: other,
        level: isHoldOnly ? 'hold' : 'overlap',
        gapMinutes: -Math.max(1, overlapMins),
        direction: 'overlapping',
        window: otherWindow
      });
      continue;
    }

    if (candWindow.startMs >= otherWindow.endMs) {
      const gapMs = candWindow.startMs - otherWindow.endMs;
      if (gapMs < bufferMs) {
        conflicts.push({
          trip: other,
          level: isHoldOnly ? 'hold' : 'tight',
          gapMinutes: Math.round(gapMs / 60000),
          direction: 'after_closing',
          window: otherWindow
        });
      }
    } else if (otherWindow.startMs >= candWindow.endMs) {
      const gapMs = otherWindow.startMs - candWindow.endMs;
      if (gapMs < bufferMs) {
        conflicts.push({
          trip: other,
          level: isHoldOnly ? 'hold' : 'tight',
          gapMinutes: Math.round(gapMs / 60000),
          direction: 'before_starting',
          window: otherWindow
        });
      }
    }
  }

  const severityRank = { overlap: 3, tight: 2, hold: 1, clear: 0 };
  conflicts.sort((a, b) => severityRank[b.level] - severityRank[a.level] || a.gapMinutes - b.gapMinutes);

  const level = conflicts.length > 0 ? conflicts[0].level : 'clear';
  return { level, conflicts };
}

/**
 * Build a unified list of VEHICLES (Company Own Cars + Attached Owner-Drivers).
 * Excludes driver-only / Acting Driver records (those appear in buildDriverRoster).
 */
export function buildVehicleRoster(drivers = [], trips = []) {
  const byKey = new Map();

  for (const d of drivers || []) {
    if (!d) continue;
    if (isActingOrDriverOnlyRecord(d)) continue;
    const plate = formatIndianPlateNumber(d.plate) || String(d.plate || '').trim().toUpperCase();
    const key = getVehicleMatchKey({ plate, phone: d.phone, name: d.name });
    if (!key) continue;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        plate,
        vehicle: d.vehicle || 'Cab',
        category: d.category || normalizeVehicleCategory(d.vehicle || ''),
        driverName: d.isOwnVehicle ? '' : d.name || '',
        driverPhone: d.isOwnVehicle ? '' : d.phone || '',
        source: 'roster',
        driverId: d.id,
        isOwnVehicle: Boolean(d.isOwnVehicle),
        priorityRank:
          Number.isFinite(Number(d.priorityRank)) && Number(d.priorityRank) > 0
            ? Number(d.priorityRank)
            : 9999
      });
    }
  }

  for (const t of trips || []) {
    if (!t) continue;
    if (normalizeManifestStatus(t.manifestStatus) === 'Cancelled') continue;
    if (t.tripCategory === TRIP_CATEGORY.ACTING_DRIVER) continue;
    const plate = formatIndianPlateNumber(t.vehicleNumber) || String(t.vehicleNumber || '').trim().toUpperCase();
    if (!plate) continue;
    const key = `PLATE:${normalizePlateKey(plate)}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        plate,
        vehicle: t.vehicle || 'Cab',
        category: normalizeVehicleCategory(t.vehicle || ''),
        driverName: t.driverName || '',
        driverPhone: t.driverPhone || '',
        source: 'trip',
        isOwnVehicle: false,
        priorityRank: 9999
      });
    } else {
      const existing = byKey.get(key);
      if (!existing.plate && plate) existing.plate = plate;
      if (!existing.isOwnVehicle) {
        if (!existing.driverName && t.driverName) existing.driverName = t.driverName;
        if (!existing.driverPhone && t.driverPhone) existing.driverPhone = t.driverPhone;
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    // 1. Company Own Vehicles ALWAYS come first
    if (Boolean(a.isOwnVehicle) !== Boolean(b.isOwnVehicle)) {
      return a.isOwnVehicle ? -1 : 1;
    }
    // 2. Explicit priorityRank order (1, 2, 3...)
    const rankA = Number(a.priorityRank) || 9999;
    const rankB = Number(b.priorityRank) || 9999;
    if (rankA !== rankB) return rankA - rankB;
    // 3. Fallback: category then vehicle/plate name
    const catCmp = String(a.category || '').localeCompare(String(b.category || ''));
    if (catCmp !== 0) return catCmp;
    return String(a.vehicle || a.plate || a.driverName).localeCompare(
      String(b.vehicle || b.plate || b.driverName)
    );
  });
}

/**
 * Build a unified list of DRIVERS (Company/Acting drivers first, then Owner-Drivers).
 * Used for the Drivers / Acting Calendar view and Driver conflict checks.
 */
export function buildDriverRoster(drivers = [], trips = []) {
  const byKey = new Map();

  for (const d of drivers || []) {
    if (!d) continue;
    const key = getDriverMatchKey({ phone: d.phone, name: d.name });
    if (!key) continue;
    const isActing = isActingOrDriverOnlyRecord(d);
    const roleType = isActing
      ? 'Acting / Company Driver'
      : d.isOwnVehicle
      ? 'Company Driver'
      : 'Owner-Driver';
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        driverId: d.id,
        name: d.name || 'Driver',
        phone: String(d.phone || '').replace(/\D/g, '').slice(-10),
        roleType,
        isActingOrCompany: isActing || Boolean(d.isOwnVehicle),
        attachedVehicle: d.isOwnVehicle || isActing ? '' : d.vehicle || '',
        attachedPlate: d.isOwnVehicle || isActing ? '' : formatIndianPlateNumber(d.plate) || d.plate || ''
      });
    }
  }

  for (const t of trips || []) {
    if (!t) continue;
    if (normalizeManifestStatus(t.manifestStatus) === 'Cancelled') continue;
    const key = getDriverMatchKey(t);
    if (!key) continue;
    if (!byKey.has(key)) {
      const isActingTrip = t.tripCategory === TRIP_CATEGORY.ACTING_DRIVER || !normalizePlateKey(t.vehicleNumber);
      byKey.set(key, {
        key,
        name: t.driverName || 'Driver',
        phone: String(t.driverPhone || '').replace(/\D/g, '').slice(-10),
        roleType: isActingTrip ? 'Acting / Company Driver' : 'Owner-Driver',
        isActingOrCompany: isActingTrip,
        attachedVehicle: isActingTrip ? '' : t.vehicle || '',
        attachedPlate: isActingTrip ? '' : formatIndianPlateNumber(t.vehicleNumber) || t.vehicleNumber || ''
      });
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (a.isActingOrCompany !== b.isActingOrCompany) return a.isActingOrCompany ? -1 : 1;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

/**
 * Get all trips for a specific DRIVER on a specific ISO date (across Company Cars, Attached Cabs, and Acting Duties).
 */
export function getDriverTripsForDate(driverKey, targetIsoDate, allTrips = [], bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS) {
  if (!driverKey || !targetIsoDate) return [];

  const matches = [];
  for (const trip of allTrips || []) {
    if (!trip) continue;
    const status = normalizeManifestStatus(trip.manifestStatus);
    if (status === 'Cancelled') continue;
    if (getDriverMatchKey(trip) !== driverKey) continue;

    const win = getTripTimeWindow(trip);
    if (!win) continue;
    if (targetIsoDate < win.startIso || targetIsoDate > win.endIso) continue;

    let role = 'single';
    if (win.isMultiDay) {
      if (targetIsoDate === win.startIso) role = 'start';
      else if (targetIsoDate === win.endIso) role = 'end';
      else role = 'middle';
    }

    matches.push({ trip, window: win, role, status });
  }

  matches.sort((a, b) => a.window.startMs - b.window.startMs);

  return matches.map((entry, idx) => {
    if (idx === 0) return { ...entry, gapBeforeMinutes: null, gapStatus: 'none' };
    const prev = matches[idx - 1];
    const gapMins = Math.round((entry.window.startMs - prev.window.endMs) / 60000);
    let gapStatus = 'safe';
    if (prev.status === 'Completed' || entry.status === 'Completed') {
      gapStatus = 'safe';
    } else if (gapMins < 0) {
      gapStatus = 'overlap';
    } else if (gapMins < bufferMinutes) {
      gapStatus = 'tight';
    }
    return { ...entry, gapBeforeMinutes: gapMins, gapStatus };
  });
}

/**
 * Get all trips for a specific vehicle on a specific ISO date, sorted chronologically,
 * with role ('single' | 'start' | 'middle' | 'end') and turnaround gap from the prior trip.
 */
export function getVehicleTripsForDate(vehicleKey, targetIsoDate, allTrips = [], bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS) {
  if (!vehicleKey || !targetIsoDate) return [];

  const matches = [];
  for (const trip of allTrips || []) {
    if (!trip) continue;
    const status = normalizeManifestStatus(trip.manifestStatus);
    if (status === 'Cancelled') continue;
    if (getVehicleMatchKey(trip) !== vehicleKey) continue;

    const win = getTripTimeWindow(trip);
    if (!win) continue;
    if (targetIsoDate < win.startIso || targetIsoDate > win.endIso) continue;

    let role = 'single';
    if (win.isMultiDay) {
      if (targetIsoDate === win.startIso) role = 'start';
      else if (targetIsoDate === win.endIso) role = 'end';
      else role = 'middle';
    }

    matches.push({
      trip,
      window: win,
      role,
      status
    });
  }

  matches.sort((a, b) => a.window.startMs - b.window.startMs);

  // Annotate gaps / overlaps between consecutive trips on this day
  return matches.map((entry, idx) => {
    if (idx === 0) {
      return { ...entry, gapBeforeMinutes: null, gapStatus: 'none' };
    }
    const prev = matches[idx - 1];
    const gapMins = Math.round((entry.window.startMs - prev.window.endMs) / 60000);
    let gapStatus = 'safe';
    if (prev.status === 'Completed' || entry.status === 'Completed') {
      gapStatus = 'safe';
    } else if (gapMins < 0) {
      gapStatus = 'overlap';
    } else if (gapMins < bufferMinutes) {
      gapStatus = 'tight';
    }
    return {
      ...entry,
      gapBeforeMinutes: gapMins,
      gapStatus
    };
  });
}

/**
 * Get unassigned trips (no vehicle plate and no driver assigned) active on a given ISO date.
 */
export function getUnassignedTripsForDate(targetIsoDate, allTrips = []) {
  if (!targetIsoDate) return [];
  const results = [];
  for (const trip of allTrips || []) {
    if (!trip) continue;
    const status = normalizeManifestStatus(trip.manifestStatus);
    if (status === 'Cancelled' || status === 'Completed') continue;
    if (getVehicleMatchKey(trip)) continue;

    const win = getTripTimeWindow(trip);
    if (!win) continue;
    if (targetIsoDate >= win.startIso && targetIsoDate <= win.endIso) {
      results.push({ trip, window: win, status });
    }
  }
  return results.sort((a, b) => a.window.startMs - b.window.startMs);
}

/**
 * Generate an array of consecutive ISO dates starting from `startIso`.
 */
export function buildDateRange(startIso = getTodayIsoIST(), count = 7) {
  const base = toIsoDate(startIso) || getTodayIsoIST();
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(addDaysToIsoDate(base, i));
  }
  return out;
}

/**
 * Format an ISO date ("2026-12-24") into { weekday: "Thu", dayNum: "24", monthShort: "Dec" }.
 */
export function formatCalendarDayParts(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return { weekday: '', dayNum: '', monthShort: '' };
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    weekday: weekdays[d.getUTCDay()],
    dayNum: String(Number(m[3])),
    monthShort: months[d.getUTCMonth()],
    isWeekend: d.getUTCDay() === 0 || d.getUTCDay() === 6
  };
}

/**
 * Suggest a clean next start time (e.g. "01:00 PM") after a closing trip + buffer.
 */
export function suggestNextStartTime(closingTrip, bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS) {
  const win = getTripTimeWindow(closingTrip);
  if (!win) return '02:00 PM';
  const nextMs = win.endMs + Math.max(30, bufferMinutes) * 60 * 1000;
  // Round up to nearest 30 mins
  const roundedMs = Math.ceil(nextMs / (30 * 60 * 1000)) * (30 * 60 * 1000);
  return formatTimeIST(roundedMs);
}

const GENERIC_VEHICLE_RE = /^(cab|car|taxi|any|tbd|vehicle|auto)$/i;
const EXPLICIT_SEDAN_RE = /\b(sedan|dzire|etios|aura|xcent|amaze|tigor|zest|ciaz|verna|city|sunny|4\+1|4-?seater)\b/i;

/**
 * Extract large-vehicle seating capacity (8–60 seats) from a vehicle string
 * such as "12 seater tempo", "Tempo Traveller 12-Seater", "12S Tempo", "17+1", or "Tempo 12".
 */
export function extractVehicleSeatCount(raw = '', { allowBareAfterType = true } = {}) {
  const low = String(raw || '').toLowerCase();
  if (!low) return 0;
  const explicit = low.match(/\b(\d{1,2})\s*(?:[-–]?\s*seater\b|s\b|\+\s*1\b)/);
  if (explicit) {
    const n = Number(explicit[1]);
    if (n >= 8 && n <= 60) return n;
  }
  if (allowBareAfterType) {
    const afterType = low.match(/\b(?:tempo|traveller|traveler|urbania|mini\s*bus|minibus|coach|bus)\s*[-–:#]?\s*(\d{1,2})\b/);
    if (afterType) {
      const n = Number(afterType[1]);
      if (n >= 8 && n <= 60) return n;
    }
  }
  return 0;
}

/**
 * Resolve a fleet record's canonical vehicle category, prioritizing its actual
 * vehicle model string over a potentially stale saved `category` field.
 */
export function resolveFleetVehicleCategory(vehicle = '', savedCategory = '') {
  const v = String(vehicle || '').trim();
  const c = String(savedCategory || '').trim();
  if (v && !GENERIC_VEHICLE_RE.test(v)) {
    const fromVehicle = normalizeVehicleCategory(v);
    if (fromVehicle !== 'Sedan' || EXPLICIT_SEDAN_RE.test(v)) {
      return fromVehicle;
    }
  }
  if (c && !GENERIC_VEHICLE_RE.test(c)) {
    return normalizeVehicleCategory(c);
  }
  return v ? normalizeVehicleCategory(v) : '';
}

/**
 * Determine the default AssignDriverModal filter chip and optional strict sub-model /
 * seat-count constraints for a given trip (e.g. Crysta → only Crysta, 12S Tempo → only 12S Tempo).
 */
export function resolveTripVehicleFilter(trip) {
  if (!trip) return { filterId: 'ALL', strictModelKeyword: '', strictSeatCount: 0 };
  if (trip.tripCategory === TRIP_CATEGORY.ACTING_DRIVER) {
    return { filterId: 'ACTING', strictModelKeyword: '', strictSeatCount: 0 };
  }
  const raw = String(trip.vehicle || '').trim();
  if (!raw || GENERIC_VEHICLE_RE.test(raw)) {
    return { filterId: 'ALL', strictModelKeyword: '', strictSeatCount: 0 };
  }
  const cat = normalizeVehicleCategory(raw);
  if (cat === 'Acting Driver') {
    return { filterId: 'ACTING', strictModelKeyword: '', strictSeatCount: 0 };
  }
  const low = raw.toLowerCase();
  let strictModelKeyword = '';
  if (low.includes('crysta')) {
    strictModelKeyword = 'crysta';
  } else if (low.includes('hycross')) {
    strictModelKeyword = 'hycross';
  } else if (low.includes('urbania')) {
    strictModelKeyword = 'urbania';
  }
  const strictSeatCount = cat === 'Tempo Traveller' ? extractVehicleSeatCount(raw) : 0;
  return { filterId: cat, strictModelKeyword, strictSeatCount };
}

/**
 * Check whether a unified fleet item matches the currently active filter chip
 * and optional strict model keyword / seat count.
 */
export function matchesFleetFilter(item, activeFilter, strictModelKeyword = '', strictSeatCount = 0) {
  if (!item) return false;
  if (activeFilter === 'ALL') return true;
  if (activeFilter === 'COMPANY') return item.kind === 'company';
  if (activeFilter === 'ACTING') return false;
  if (item.category !== activeFilter) return false;
  if (strictModelKeyword) {
    const hay = `${item.vehicle || ''} ${item.name || ''}`.toLowerCase();
    if (!hay.includes(strictModelKeyword)) return false;
  }
  if (strictSeatCount > 0) {
    const itemSeats =
      extractVehicleSeatCount(item.vehicle || '', { allowBareAfterType: true }) ||
      extractVehicleSeatCount(item.name || '', { allowBareAfterType: false });
    if (itemSeats !== strictSeatCount) return false;
  }
  return true;
}
