import {
  isChennaiOrigin,
  matchKnownDestination,
  matchRouteRealisticHours,
  matchesDestinationKeyword,
} from './routeDistanceAndToll.js';

/**
 * Major pilgrimage / hill / multi-attraction hubs requiring >= 3 hrs minimum realistic visit time
 * when included in a multi-stop outstation circuit.
 */
const MAJOR_HUB_KEYWORDS = [
  'tirupati',
  'tirumala',
  'sabarimala',
  'nilakkal',
  'pamba',
  'rameswaram',
  'ooty',
  'coonoor',
  'kodaikanal',
  'munnar',
  'coorg',
  'madikeri',
  'mysore',
  'mysuru',
  'kumbakonam',
  'navagraha',
  'wayanad',
  'thekkady',
  'alleppey',
  'kochi',
  'cochin',
  'yercaud',
  'valparai',
];

/**
 * Major temple / tourist towns requiring >= 2 hrs minimum realistic visit time
 * when included in a multi-stop outstation circuit.
 */
const MAJOR_TOWN_KEYWORDS = [
  'srikalahasti',
  'kanchipuram',
  'kancheepuram',
  'kanchi',
  'thiruvannamalai',
  'tiruvannamalai',
  'pondicherry',
  'puducherry',
  'auroville',
  'chidambaram',
  'thirukadaiyur',
  'madurai',
  'thanjavur',
  'tanjore',
  'velankanni',
  'tiruchendur',
  'kanyakumari',
  'palani',
  'hogenakkal',
  'courtallam',
  'kutralam',
  'yelagiri',
  'kolli hills',
];

function roundToHalfHour(hours) {
  return Math.round(Number(hours || 0) * 2) / 2;
}

export function formatIsoLocalDateTime(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function formatCompactDriveTime(hours) {
  const totalMins = Math.max(0, Math.round((Number(hours) || 0) * 60 / 5) * 5);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatHalfHourNumber(hours) {
  const val = roundToHalfHour(hours);
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

/**
 * Estimates minimum realistic visit / darshan / stopover dwell time (in hours)
 * for an individual stop in a multi-stop outstation itinerary.
 *
 * - Local city pickup / en-route stop (e.g., "Vadapalani, Chennai" on a Chennai trip): 0.5 hr
 * - Major pilgrimage / hill hub (Tirupati, Sabarimala, Ooty, Rameswaram, etc.): 3.0 hrs
 * - Major temple / tourist town (Srikalahasti, Kanchipuram, Pondicherry, Madurai, etc.): 2.0 hrs
 * - Standard outstation stop (Thiruttani, Vellore, Mahabalipuram, unlisted town): 1.5 hrs
 */
export function estimateStopDwellHours(stopText = '', { isChennaiStart = true } = {}) {
  const raw = String(stopText || '').trim();
  if (!raw) return 0;

  const known = matchKnownDestination(raw);

  // Local en-route city pickup/drop inside Chennai (not a known outstation destination)
  if (isChennaiStart && !known && isChennaiOrigin(raw)) {
    return 0.5;
  }

  if (MAJOR_HUB_KEYWORDS.some((kw) => matchesDestinationKeyword(raw, kw))) {
    return 3.0;
  }

  if (MAJOR_TOWN_KEYWORDS.some((kw) => matchesDestinationKeyword(raw, kw))) {
    return 2.0;
  }

  return 1.5;
}

/**
 * Computes effective driving hours from Google Routes API durationMinutes / legs,
 * applying the 1.25x speed-governor scaling for commercial heavy vehicles
 * (Tempo Traveller, Force Urbania, Mini Bus).
 */
export function computeEffectiveDriveHours({
  durationMinutes = 0,
  legs = null,
  totalKm = 0,
  isHeavyVehicle = false,
} = {}) {
  const safeKm = Math.max(0, Number(totalKm) || 0);
  let baseMinutes = 0;

  if (Array.isArray(legs) && legs.length > 0) {
    const legMins = legs.reduce((sum, leg) => {
      const m = Number(leg?.durationMinutes || 0);
      if (m > 0) return sum + m;
      const km = Number(leg?.km || 0);
      return sum + (km > 0 ? Math.round((km / 55) * 60) : 0);
    }, 0);
    if (legMins > 0) baseMinutes = legMins;
  }

  if (baseMinutes <= 0 && Number(durationMinutes) > 0) {
    baseMinutes = Number(durationMinutes);
  }

  if (baseMinutes <= 0 && safeKm > 0) {
    baseMinutes = Math.round((safeKm / 55) * 60);
  }

  if (baseMinutes <= 0) return 0;

  let effectiveMinutes = baseMinutes;
  if (isHeavyVehicle) {
    const governedMins = safeKm > 0 ? Math.round((safeKm / 52) * 60) : 0;
    effectiveMinutes = Math.max(Math.round(baseMinutes * 1.25), governedMins);
  }

  return effectiveMinutes / 60;
}

/**
 * Evaluates pure time-physics feasibility for an outstation round-trip itinerary.
 *
 * Key Operational Principles:
 * 1. Midnight / overnight driving is 100% allowed — NO artificial overnight sleep penalties.
 * 2. Billing days use 24-hour elapsed cycles (<=24h = 1 Day, >24h = ceil(hours/24) Days).
 * 3. For single-stop curated Chennai destinations, existing ROUTE_REALISTIC_HOURS and
 *    KNOWN_DESTINATIONS.defaultDays remain the authoritative baseline.
 * 4. For multi-stop itineraries (2+ stops) and unlisted/non-Chennai long routes,
 *    total realistic duration = effective driving time + cumulative stop dwell time + meal/fuel buffer.
 * 5. If the earliest feasible return lands between 00:00 and 04:59 AM, a calm late-night tip
 *    helps customers choose between starting earlier or extending to a relaxed 2-day schedule.
 */
export function evaluateTripDurationFeasibility({
  pickupIso = '',
  originText = 'Chennai',
  stops = [],
  totalKm = 0,
  durationMinutes = 0,
  legs = null,
  isMultiStop = false,
  isHeavyVehicle = false,
  knownMinDays = 1,
} = {}) {
  const cleanStops = (Array.isArray(stops) ? stops : [stops])
    .map((s) => String(typeof s === 'string' ? s : s?.text || '').trim())
    .filter(Boolean);

  const isChennaiStart = isChennaiOrigin(originText);
  const safeKm = Math.max(0, Number(totalKm) || 0);
  const multiStop = Boolean(isMultiStop || cleanStops.length >= 2);

  // Curated single-stop floor (preserves existing tested Chennai single-destination rules)
  let curatedFloorHours = 8;
  let maxKnownDefaultDays = Math.max(1, Number(knownMinDays) || 1);
  if (isChennaiStart) {
    for (const stopName of cleanStops) {
      const matchedHrs = matchRouteRealisticHours(stopName);
      if (matchedHrs > 0) {
        curatedFloorHours = Math.max(curatedFloorHours, matchedHrs);
      }
      const matchedDest = matchKnownDestination(stopName);
      if (matchedDest?.defaultDays) {
        maxKnownDefaultDays = Math.max(maxKnownDefaultDays, Number(matchedDest.defaultDays) || 1);
      }
    }
  }

  const driveHours = computeEffectiveDriveHours({
    durationMinutes,
    legs,
    totalKm: safeKm,
    isHeavyVehicle,
  });

  let dwellHours = 0;
  let breakBufferHours = 0;
  let physicsHours = 0;

  if (multiStop && cleanStops.length >= 2) {
    dwellHours = cleanStops.reduce(
      (sum, stopName) => sum + estimateStopDwellHours(stopName, { isChennaiStart }),
      0
    );
    breakBufferHours = driveHours > 0
      ? Math.max(0.5, roundToHalfHour((driveHours / 4) * 0.5))
      : 0.5;
    physicsHours = driveHours > 0
      ? Math.ceil(driveHours + dwellHours + breakBufferHours)
      : 0;
  } else {
    // Single-stop route: use curated floor for known Chennai routes; use km/drive physics for unlisted/non-Chennai
    const singleMatched = isChennaiStart && cleanStops[0] ? matchKnownDestination(cleanStops[0]) : null;
    if (!singleMatched) {
      dwellHours = cleanStops.length > 0 ? estimateStopDwellHours(cleanStops[0], { isChennaiStart }) : 0;
      breakBufferHours = driveHours > 0 ? roundToHalfHour((driveHours / 4) * 0.5) : 0;
      physicsHours = driveHours > 0
        ? Math.ceil(driveHours + dwellHours + breakBufferHours)
        : 0;
    }
  }

  const kmFloorHours = safeKm > 0 ? Math.round(safeKm / 35) : 0;
  const minHours = Math.max(8, curatedFloorHours, kmFloorHours, physicsHours);

  // 24-hour cycle billing days (midnight driving allowed — no artificial 16h cap)
  let minDays = Math.max(maxKnownDefaultDays, Math.ceil(minHours / 24));
  if (multiStop && safeKm > 0) {
    minDays = Math.max(minDays, Math.ceil(safeKm / 550));
  } else if (!multiStop && safeKm > 0 && (!isChennaiStart || !matchKnownDestination(cleanStops[0] || ''))) {
    const singleDayLimitKm = isChennaiStart ? 700 : 550;
    if (safeKm > singleDayLimitKm) {
      minDays = Math.max(minDays, Math.ceil(safeKm / 550));
    }
  }

  // Compute earliest physically feasible return ISO datetime
  let minReturnIso = '';
  let isLateNightReturn = false;
  let lateNightTip = '';

  if (pickupIso) {
    const pickupDate = new Date(pickupIso);
    if (!isNaN(pickupDate.getTime())) {
      const minByHours = new Date(pickupDate.getTime() + minHours * 60 * 60 * 1000);
      const minByDays = new Date(
        pickupDate.getFullYear(),
        pickupDate.getMonth(),
        pickupDate.getDate() + (minDays - 1),
        6,
        0
      );
      const finalMin = minByHours.getTime() > minByDays.getTime() ? minByHours : minByDays;
      minReturnIso = formatIsoLocalDateTime(finalMin);

      const retHour = finalMin.getHours();
      if (multiStop && physicsHours >= curatedFloorHours && retHour >= 0 && retHour < 5) {
        isLateNightReturn = true;
        const retDay = String(finalMin.getDate()).padStart(2, '0');
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const retMonth = monthNames[finalMin.getMonth()];
        lateNightTip = `Tip: Start earlier (e.g. 04:00 AM) to finish same night, or extend return to ${retDay} ${retMonth} daytime for a relaxed 2-day trip.`;
      }
    }
  }

  return {
    minDays,
    minHours,
    minReturnIso,
    driveHours,
    dwellHours,
    breakBufferHours,
    physicsHours,
    stopCount: cleanStops.length,
    isMultiStopPhysics: Boolean(multiStop && physicsHours > 0 && physicsHours >= curatedFloorHours),
    isLateNightReturn,
    lateNightTip,
  };
}
