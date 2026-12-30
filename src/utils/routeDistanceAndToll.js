import { getVehiclePermitCategory } from './masterTariff.js';
import {
  MEDAVAKKAM_GARAGE_COORDS,
  MAA_AIRPORT_COORDS,
  DEFAULT_LEG1_GARAGE_TO_MAA_KM,
  matchKnownChennaiAirportPlace,
  estimateShortRoadKm,
} from './airportTransferFare.js';
import nhaiTollData from '../data/nhaiTollPlazas.generated.js';

const PLAZA_BY_ID = new Map((nhaiTollData?.plazas || []).map((p) => [p.id, p]));
const ALL_PLAZAS = nhaiTollData?.plazas || [];
const MATCH_RADIUS_METERS = 150;

const STATE_CHECKPOST_ANCHORS = [
  { state: 'PY', name: 'Kalapet / Kanagachettykulam (ECR)', lat: 12.0355, lng: 79.858, radiusMeters: 3000 },
  { state: 'PY', name: 'Gorimedu (Tindivanam Rd)', lat: 11.9645, lng: 79.796, radiusMeters: 2500 },
  { state: 'PY', name: 'Madagadipet (Villupuram Rd)', lat: 11.926, lng: 79.631, radiusMeters: 2500 },
  { state: 'PY', name: 'Kanniyakoil / Mullodai (Cuddalore Rd)', lat: 11.8165, lng: 79.787, radiusMeters: 2500 },
  { state: 'PY', name: 'Puducherry (Kalapet / Gorimedu)', lat: 11.935, lng: 79.83, radiusMeters: 5000 },
  { state: 'PY', name: 'Karaikal Border', lat: 10.9254, lng: 79.838, radiusMeters: 4500 },
  { state: 'AP', name: 'Tada / Sullurpeta Border (NH 16)', lat: 13.536, lng: 80.025, radiusMeters: 6000 },
  { state: 'AP', name: 'Satyavedu / Uthukottai Border (AP)', lat: 13.435, lng: 79.92, radiusMeters: 7000 },
  { state: 'AP', name: 'Srikalahasti / Pitchatur Corridor (AP)', lat: 13.7498, lng: 79.6984, radiusMeters: 6000 },
  { state: 'AP', name: 'Chittoor / Palamaner Border', lat: 13.217, lng: 79.1, radiusMeters: 6000 },
  { state: 'AP', name: 'V. Kota / NE-7 Border (AP)', lat: 12.9896, lng: 78.5007, radiusMeters: 8000 },
  { state: 'AP', name: 'Renigunta / Tirupati Border', lat: 13.38, lng: 79.58, radiusMeters: 5000 },
  { state: 'KA', name: 'Attibele / Hosur Border (NH 44)', lat: 12.778, lng: 77.77, radiusMeters: 3500 },
  { state: 'KA', name: 'Nangali / Kolar Border (NH 75)', lat: 13.2006, lng: 78.5152, radiusMeters: 6000 },
  { state: 'KA', name: 'Bangarpet / Hoskote Border (NE-7)', lat: 12.9992, lng: 78.3256, radiusMeters: 8000 },
  { state: 'KL', name: 'Walayar Border (NH 544)', lat: 10.838, lng: 76.846, radiusMeters: 4000 },
  { state: 'KL', name: 'Kumily / Thekkady Border', lat: 9.61, lng: 77.16, radiusMeters: 4500 },
];

function pointToSegmentDistanceMeters(pLat, pLng, aLat, aLng, bLat, bLng) {
  const cosLat = Math.cos((pLat * Math.PI) / 180);
  const mPerDegLat = 111132;
  const mPerDegLng = 111320 * cosLat;
  const px = (pLng - aLng) * mPerDegLng;
  const py = (pLat - aLat) * mPerDegLat;
  const bx = (bLng - aLng) * mPerDegLng;
  const by = (bLat - aLat) * mPerDegLat;
  const lenSq = bx * bx + by * by;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (px * bx + py * by) / lenSq)) : 0;
  const dx = px - t * bx;
  const dy = py - t * by;
  return Math.sqrt(dx * dx + dy * dy);
}

function minDistanceToPolylineMeters(lat, lng, coordinates) {
  let minDist = Infinity;
  let bestIdx = -1;
  for (let i = 0; i < coordinates.length - 1; i++) {
    const [aLng, aLat] = coordinates[i];
    const [bLng, bLat] = coordinates[i + 1];
    const minLat = Math.min(aLat, bLat) - 0.02;
    const maxLat = Math.max(aLat, bLat) + 0.02;
    const minLng = Math.min(aLng, bLng) - 0.02;
    const maxLng = Math.max(aLng, bLng) + 0.02;
    if (lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) continue;
    const d = pointToSegmentDistanceMeters(lat, lng, aLat, aLng, bLat, bLng);
    if (d < minDist) {
      minDist = d;
      bestIdx = i;
    }
  }
  return { minDist, bestIdx };
}

export function matchPlazasAlongRoute(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
  const matched = [];
  for (const plaza of ALL_PLAZAS) {
    const { minDist, bestIdx } = minDistanceToPolylineMeters(plaza.lat, plaza.lng, coordinates);
    if (minDist <= (plaza.matchRadiusMeters || MATCH_RADIUS_METERS) && bestIdx >= 0) {
      if (plaza.gateLine?.before && plaza.gateLine?.after) {
        const gateRadius = plaza.gateLine.radiusMeters || 60;
        const bHit = minDistanceToPolylineMeters(plaza.gateLine.before[0], plaza.gateLine.before[1], coordinates);
        const aHit = minDistanceToPolylineMeters(plaza.gateLine.after[0], plaza.gateLine.after[1], coordinates);
        if (bHit.minDist > gateRadius || aHit.minDist > gateRadius) continue;
      }
      matched.push({ plaza, segmentIndex: bestIdx });
    }
  }
  matched.sort((a, b) => a.segmentIndex - b.segmentIndex);
  const seenPaired = new Set();
  const deduped = [];
  for (const m of matched) {
    if (seenPaired.has(m.plaza.id)) continue;
    deduped.push(m.plaza);
    if (m.plaza.pairedWith) seenPaired.add(m.plaza.pairedWith);
  }
  return deduped;
}

export function detectRouteStateAndCheckpost(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return { crossesStates: [], entryCheckpost: null };
  }
  const hits = [];
  for (const anchor of STATE_CHECKPOST_ANCHORS) {
    let bestIdx = -1;
    for (let i = 0; i < coordinates.length - 1; i++) {
      const [aLng, aLat] = coordinates[i];
      const [bLng, bLat] = coordinates[i + 1];
      const minLat = Math.min(aLat, bLat) - 0.06;
      const maxLat = Math.max(aLat, bLat) + 0.06;
      const minLng = Math.min(aLng, bLng) - 0.06;
      const maxLng = Math.max(aLng, bLng) + 0.06;
      if (anchor.lat < minLat || anchor.lat > maxLat || anchor.lng < minLng || anchor.lng > maxLng) continue;
      if (pointToSegmentDistanceMeters(anchor.lat, anchor.lng, aLat, aLng, bLat, bLng) <= anchor.radiusMeters) {
        bestIdx = i;
        break;
      }
    }
    if (bestIdx >= 0) hits.push({ state: anchor.state, name: anchor.name, segmentIndex: bestIdx });
  }
  hits.sort((a, b) => a.segmentIndex - b.segmentIndex);
  const crossesStates = Array.from(new Set(hits.map((h) => h.state)));
  const namedHit =
    hits.find((h) => h.name && !h.name.startsWith('Puducherry (')) ||
    hits.find((h) => h.name);
  return { crossesStates, entryCheckpost: namedHit?.name || null };
}

export function inferRouteLabel(plazas, entryCheckpost, candidate = null) {
  const ids = new Set(plazas.map((p) => p.id));
  if (ids.has('akkarai-ecr') || entryCheckpost?.includes('ECR')) return 'Via ECR (East Coast Road)';
  if (ids.has('nangilikondan') || ids.has('kariyamangalam')) return 'Via NH 32 / NH 77 (GST–Tindivanam)';
  if (ids.has('paranur') || ids.has('athur') || ids.has('vikravandi')) return 'Via NH 32 (GST / Tindivanam)';
  if (ids.has('nemili-sriperumbudur') || ids.has('chennasamudram')) return 'Via NH 48 (Bangalore Hwy)';
  if (ids.has('nallur') || ids.has('sullurpeta') || ids.has('pattaraiperumbudur')) return 'Via NH 16 / Tirupati Hwy';
  const osrmSummary = String(candidate?.legs?.[0]?.summary || '').trim();
  if (osrmSummary) return `Via ${osrmSummary}`;
  if (plazas.length > 0) return `Via ${plazas[0].name}`;
  if (entryCheckpost) return `Via ${entryCheckpost}`;
  return 'Direct Highway Route';
}

export async function detectHillFromRouteCoords(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2 || typeof fetch !== 'function') {
    return { isHillStation: false, hillElevationM: null, hillClimbM: null };
  }

  // Sample up to 12 points along the final ~35% of the route (plus destination)
  // to measure steep ghat climbs and mountain passes (e.g., Kumily/Peermade into Sabarimala/Nilakkal)
  // without flagging gradual plateaus like Bangalore/Hosur.
  const n = coordinates.length;
  const sampleIndices = new Set();
  const tailStartIdx = Math.max(0, n - Math.max(2, Math.ceil(n * 0.35)));
  const step = Math.max(1, Math.floor((n - 1 - tailStartIdx) / 10));
  for (let i = tailStartIdx; i < n - 1; i += step) {
    sampleIndices.add(i);
  }
  sampleIndices.add(n - 1);

  const sampled = Array.from(sampleIndices).sort((a, b) => a - b);
  const lats = sampled.map((idx) => Number(coordinates[idx][1]).toFixed(5)).join(',');
  const lngs = sampled.map((idx) => Number(coordinates[idx][0]).toFixed(5)).join(',');

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
    const res = await fetch(
      `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`,
      { signal: controller?.signal }
    );
    if (timer) clearTimeout(timer);
    if (!res.ok) return { isHillStation: false, hillElevationM: null, hillClimbM: null };

    const data = await res.json();
    const elevations = Array.isArray(data?.elevation) ? data.elevation.map(Number).filter(Number.isFinite) : [];
    if (elevations.length < 2) {
      return { isHillStation: false, hillElevationM: null, hillClimbM: null };
    }

    const destElevationM = Math.round(elevations[elevations.length - 1]);
    const minApproachM = Math.min(...elevations);
    const maxApproachM = Math.max(...elevations);
    const fullClimbM = Math.round(Math.max(destElevationM - minApproachM, maxApproachM - minApproachM));

    // Final-approach climb (last ~25% of route) avoids flagging gradual highway plateaus like Krishnagiri -> Bangalore
    const tailSliceStart = Math.max(0, Math.floor(elevations.length * 0.3));
    const tailElevations = elevations.slice(tailSliceStart);
    const tailMinM = Math.min(...tailElevations);
    const tailMaxM = Math.max(...tailElevations);
    const hillClimbM = Math.round(Math.max(destElevationM - tailMinM, tailMaxM - tailMinM));

    // True hill station / ghat climb:
    // 1. High-altitude hill station (> 1,050 m; excludes Bangalore ~910 m & Hosur ~880 m)
    // 2. Or steep ghat climb (>= 250 m climb in final approach) reaching >= 600 m (catches Yelagiri ~843 m, Javadi ~742 m, Tirumala ~853 m)
    // 3. Or major mountain/ghat pass crossed on approach (peak >= 950 m, climb >= 600 m, descent >= 300 m into valley; catches Sabarimala / Nilakkal / Pamba via Kumily–Peermade Western Ghats)
    const crossedMajorGhatPass =
      maxApproachM >= 950 &&
      fullClimbM >= 600 &&
      (maxApproachM - destElevationM) >= 300;
    const isHillStation =
      destElevationM >= 1050 ||
      (destElevationM >= 600 && hillClimbM >= 250) ||
      crossedMajorGhatPass;

    return {
      isHillStation,
      hillElevationM: destElevationM,
      hillClimbM: crossedMajorGhatPass ? fullClimbM : hillClimbM,
    };
  } catch (_) {
    return { isHillStation: false, hillElevationM: null, hillClimbM: null };
  }
}

export function evaluateOsrmCandidates(candidates = []) {
  const valid = candidates.filter((r) => Number(r?.distance) > 0);
  if (valid.length === 0) return null;

  const evaluated = valid.map((candidate) => {
    const coords = candidate.geometry?.coordinates || [];
    const plazas = matchPlazasAlongRoute(coords);
    const { crossesStates, entryCheckpost } = detectRouteStateAndCheckpost(coords);
    const routeLabel = inferRouteLabel(plazas, entryCheckpost, candidate);
    const tollScore = plazas.reduce(
      (sum, p) => sum + (Number(p?.rates?.lcv?.single) || Number(p?.rates?.car?.single) || 0),
      0
    );
    return {
      plazas,
      tollScore,
      crossesStates,
      entryCheckpost,
      routeLabel,
      duration: Number(candidate.duration || Infinity),
      distance: Number(candidate.distance || Infinity),
      coordinates: coords,
    };
  });

  evaluated.sort((a, b) => {
    if (b.tollScore !== a.tollScore) return b.tollScore - a.tollScore;
    if (b.plazas.length !== a.plazas.length) return b.plazas.length - a.plazas.length;
    return a.duration - b.duration;
  });

  const best = evaluated[0];
  return {
    oneWayKm: Math.round(best.distance / 1000),
    durationMinutes: Math.round(best.duration / 60),
    plazas: best.plazas,
    verified: best.plazas.length > 0,
    source: 'osrm',
    routeLabel: best.routeLabel,
    crossesStates: best.crossesStates,
    entryCheckpost: best.entryCheckpost,
    bestCoordinates: best.coordinates,
    alternatives: evaluated.slice(0, 3).map((ev) => ({
      routeLabel: ev.routeLabel,
      oneWayKm: Math.round(ev.distance / 1000),
      durationMinutes: Math.round(ev.duration / 60),
      plazas: ev.plazas,
      verified: ev.plazas.length > 0,
      plazaCount: ev.plazas.length,
      plazaNames: ev.plazas.map((p) => p.name),
      crossesStates: ev.crossesStates,
      entryCheckpost: ev.entryCheckpost,
    })),
  };
}

// ── Shared OSRM Safety Guards (single source of truth for server + client) ──
// Public OSRM demo server can snap waypoints >130 km away on multi-waypoint Chennai–South TN
// queries. Every route/table call MUST pass these guards before its km or plazas are trusted.
export const OSRM_MAX_SNAP_METERS = 15000;
export const OSRM_MIN_AIR_KM_FOR_SANITY = 25;
export const OSRM_MIN_ROAD_TO_AIR_RATIO = 0.95;

export function hasOsrmSnapJump(points) {
  return Array.isArray(points) && points.some((p) => Number(p?.distance || 0) > OSRM_MAX_SNAP_METERS);
}

export function isPhysicallyImpossibleRoadKm(fromPt, toPt, drivingKm) {
  const aLat = Number(fromPt?.lat);
  const aLng = Number(fromPt?.lng);
  const bLat = Number(toPt?.lat);
  const bLng = Number(toPt?.lng);
  const km = Number(drivingKm);
  if (![aLat, aLng, bLat, bLng, km].every(Number.isFinite)) return true;
  const airKm = haversineKm(aLat, aLng, bLat, bLng);
  return airKm > OSRM_MIN_AIR_KM_FOR_SANITY && km < airKm * OSRM_MIN_ROAD_TO_AIR_RATIO;
}

/** Validates an OSRM /table response (snap + Haversine lower bound on every cell). */
export function isOsrmTableSane(tableData, points) {
  if (!tableData || !Array.isArray(tableData.distances) || !Array.isArray(points)) return false;
  if (hasOsrmSnapJump(tableData.sources) || hasOsrmSnapJump(tableData.destinations)) return false;
  for (let i = 0; i < points.length; i++) {
    for (let j = 0; j < points.length; j++) {
      if (i === j) continue;
      const meters = Number(tableData.distances[i]?.[j]);
      if (!Number.isFinite(meters)) return false;
      if (isPhysicallyImpossibleRoadKm(points[i], points[j], meters / 1000)) return false;
    }
  }
  return true;
}

/** Decodes a Valhalla precision-6 encoded polyline into GeoJSON [lng, lat] coordinates. */
function decodePolyline6(encoded) {
  if (typeof encoded !== 'string' || !encoded) return [];
  const coords = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const len = encoded.length;
  while (index < len) {
    let shift = 0;
    let result = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < len);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < len);
    lng += (result & 1) ? ~(result >> 1) : (result >> 1);

    coords.push([lng / 1e6, lat / 1e6]);
  }
  return coords;
}

async function fetchOsrmLegFromBase(baseUrl, fromPt, toPt, { timeoutMs = 4500, headers = undefined } = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const url = `${baseUrl}/${fromPt.lng},${fromPt.lat};${toPt.lng},${toPt.lat}?overview=full&geometries=geojson&alternatives=true`;
    const res = await fetch(url, { signal: controller?.signal, ...(headers ? { headers } : {}) });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (hasOsrmSnapJump(data?.waypoints)) return null;
    const evaluated = evaluateOsrmCandidates(data?.routes || []);
    if (!evaluated || !(evaluated.oneWayKm > 0)) return null;
    if (isPhysicallyImpossibleRoadKm(fromPt, toPt, evaluated.oneWayKm)) return null;
    return evaluated;
  } catch (_) {
    if (timer) clearTimeout(timer);
    return null;
  }
}

async function fetchValhallaLeg(fromPt, toPt, { timeoutMs = 4500, headers = undefined } = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch('https://valhalla1.openstreetmap.de/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(headers || {}) },
      body: JSON.stringify({
        locations: [
          { lat: Number(fromPt.lat), lon: Number(fromPt.lng) },
          { lat: Number(toPt.lat), lon: Number(toPt.lng) },
        ],
        costing: 'auto',
        costing_options: { auto: { use_highways: 1.0, use_tolls: 1.0 } },
        units: 'kilometers',
      }),
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const summary = data?.trip?.summary;
    const leg = data?.trip?.legs?.[0];
    const oneWayKm = Math.round(Number(summary?.length || 0));
    if (!(oneWayKm > 0) || isPhysicallyImpossibleRoadKm(fromPt, toPt, oneWayKm)) return null;
    const coords = decodePolyline6(leg?.shape || '');
    if (coords.length < 2) return null;
    const plazas = matchPlazasAlongRoute(coords);
    const { crossesStates, entryCheckpost } = detectRouteStateAndCheckpost(coords);
    const routeLabel = inferRouteLabel(plazas, entryCheckpost, null);
    const durationMinutes = Math.max(1, Math.round(Number(summary?.time || 0) / 60));
    return {
      oneWayKm,
      durationMinutes,
      plazas,
      verified: plazas.length > 0,
      source: 'valhalla',
      routeLabel,
      crossesStates,
      entryCheckpost,
      bestCoordinates: coords,
      alternatives: [],
    };
  } catch (_) {
    if (timer) clearTimeout(timer);
    return null;
  }
}

/**
 * Fetches ONE verified 2-point driving leg with automatic multi-router failover:
 *  1. Primary OSRM (router.project-osrm.org)
 *  2. FOSSGIS OSRM (routing.openstreetmap.de/routed-car)
 *  3. FOSSGIS Valhalla (valhalla1.openstreetmap.de)
 * Every tier enforces 15 km snap guard and physical Haversine lower bound.
 */
export async function fetchVerifiedOsrmLeg(fromPt, toPt, { timeoutMs = 4500, headers = undefined } = {}) {
  if (typeof fetch !== 'function' || !fromPt || !toPt) return null;
  const perTierTimeout = Math.min(timeoutMs, 4500);
  const primary = await fetchOsrmLegFromBase(
    'https://router.project-osrm.org/route/v1/driving',
    fromPt,
    toPt,
    { timeoutMs: perTierTimeout, headers }
  );
  if (primary) return primary;

  const fossgisOsrm = await fetchOsrmLegFromBase(
    'https://routing.openstreetmap.de/routed-car/route/v1/driving',
    fromPt,
    toPt,
    { timeoutMs: perTierTimeout, headers }
  );
  if (fossgisOsrm) return { ...fossgisOsrm, source: 'osrm-fossgis' };

  const valhalla = await fetchValhallaLeg(fromPt, toPt, { timeoutMs: perTierTimeout, headers });
  if (valhalla) return valhalla;

  return null;
}

/** Builds a calibrated distance-tiered fallback leg when all live routers fail for one leg. */
export function buildApproxFallbackLeg(fromPt, toPt, legIndex) {
  const km = estimateRoadKmFromCoords(fromPt, toPt) || 100;
  return {
    legIndex,
    fromText: fromPt.text,
    toText: toPt.text,
    toCoords: { lat: toPt.lat, lng: toPt.lng },
    km,
    durationMinutes: Math.max(10, Math.round((km / 55) * 60)),
    summary: '',
    plazas: [],
    crossesStates: [],
    entryCheckpost: null,
    approachCoords: [],
    isApproxFallback: true,
  };
}

/** Fetches an OSRM distance table and returns it only when it passes every sanity guard. */
export async function fetchSaneOsrmTable(points, { timeoutMs = 1500, headers = undefined } = {}) {
  if (typeof fetch !== 'function' || !Array.isArray(points) || points.length < 2) return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const coords = points.map((w) => `${w.lng},${w.lat}`).join(';');
    const res = await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?annotations=distance`, {
      signal: controller?.signal,
      ...(headers ? { headers } : {}),
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return isOsrmTableSane(data, points) ? data : null;
  } catch (_) {
    if (timer) clearTimeout(timer);
    return null;
  }
}

/**
 * Builds the Medavakkam garage → MAA → destination → garage loop from 3 verified 2-point legs.
 * Plaza matching runs on the concatenated geometry (same semantics as a single loop polyline).
 */
export async function resolveVerifiedAirportLoop(garage, airport, dest, opts = {}) {
  const [l1, l2, l3] = await Promise.all([
    fetchVerifiedOsrmLeg(garage, airport, opts),
    fetchVerifiedOsrmLeg(airport, dest, opts),
    fetchVerifiedOsrmLeg(dest, garage, opts),
  ]);
  if (!l1 || !l2 || !l3) return null;
  const coords = [...(l1.bestCoordinates || []), ...(l2.bestCoordinates || []), ...(l3.bestCoordinates || [])];
  const plazas = matchPlazasAlongRoute(coords);
  const { crossesStates, entryCheckpost } = detectRouteStateAndCheckpost(coords);
  const leg1 = Math.max(1, l1.oneWayKm);
  const leg2 = Math.max(1, l2.oneWayKm);
  const leg3 = Math.max(1, l3.oneWayKm);
  return {
    resolved: true,
    oneWayKm: leg2,
    leg1GarageToAirportKm: leg1,
    leg2PassengerKm: leg2,
    leg3DropToGarageKm: leg3,
    totalGarageLoopKm: leg1 + leg2 + leg3,
    durationMinutes: l2.durationMinutes,
    destCoords: { lat: dest.lat, lng: dest.lng },
    plazas,
    verified: plazas.length > 0,
    source: 'osrm-loop',
    routeLabel: inferRouteLabel(plazas, entryCheckpost, null) || l2.routeLabel,
    crossesStates,
    entryCheckpost,
    alternatives: [],
  };
}

// Canonical verified city/landmark coordinates across South India so short queries never
// fall back to state/UT boundary centroids (e.g. "Pondicherry" -> Karaikal) or fail under
// Nominatim burst rate limits during multi-stop trip resolution.
export const CANONICAL_CITY_COORDS = {
  chennai: { lat: 13.0827, lng: 80.2707 },
  'chennai airport': { lat: 12.9941, lng: 80.1709 },
  'chennai international airport': { lat: 12.9941, lng: 80.1709 },
  'maa airport': { lat: 12.9941, lng: 80.1709 },
  'meenambakkam': { lat: 12.9875, lng: 80.1753 },
  'bangalore airport': { lat: 13.1986, lng: 77.7066 },
  'bengaluru airport': { lat: 13.1986, lng: 77.7066 },
  'kempegowda international airport': { lat: 13.1986, lng: 77.7066 },
  'blr airport': { lat: 13.1986, lng: 77.7066 },
  puttaparthi: { lat: 14.1652, lng: 77.8117 },
  'prasanthi nilayam': { lat: 14.1652, lng: 77.8117 },
  lepakshi: { lat: 13.8034, lng: 77.6094 },
  mantralayam: { lat: 15.9455, lng: 77.4272 },
  srisailam: { lat: 16.0733, lng: 78.8687 },
  'kona falls': { lat: 13.3849, lng: 79.6874 },
  kailasakona: { lat: 13.3849, lng: 79.6874 },
  'kone falls': { lat: 13.3849, lng: 79.6874 },
  tada: { lat: 13.5919, lng: 80.0369 },
  chikmagalur: { lat: 13.3161, lng: 75.7720 },
  mangalore: { lat: 12.9141, lng: 74.8560 },
  mangaluru: { lat: 12.9141, lng: 74.8560 },
  udupi: { lat: 13.3409, lng: 74.7421 },
  tirupati: { lat: 13.6288, lng: 79.4192 },
  tirumala: { lat: 13.6833, lng: 79.3472 },
  srikalahasti: { lat: 13.7498, lng: 79.6984 },
  kanipakam: { lat: 13.2816, lng: 79.0372 },
  pondicherry: { lat: 11.9341, lng: 79.8306 },
  puducherry: { lat: 11.9341, lng: 79.8306 },
  auroville: { lat: 12.0069, lng: 79.8106 },
  thiruvannamalai: { lat: 12.2253, lng: 79.0747 },
  tiruvannamalai: { lat: 12.2253, lng: 79.0747 },
  kanchipuram: { lat: 12.8342, lng: 79.7036 },
  thiruttani: { lat: 13.1746, lng: 79.6117 },
  tiruttani: { lat: 13.1746, lng: 79.6117 },
  kancheepuram: { lat: 12.8342, lng: 79.7036 },
  kanchi: { lat: 12.8342, lng: 79.7036 },
  kanchepuram: { lat: 12.8342, lng: 79.7036 },
  kanjipuram: { lat: 12.8342, lng: 79.7036 },
  kanhipuram: { lat: 12.8342, lng: 79.7036 },
  vellore: { lat: 12.9165, lng: 79.1325 },
  sholingur: { lat: 13.1112, lng: 79.4235 },
  mahabalipuram: { lat: 12.6269, lng: 80.1927 },
  mamallapuram: { lat: 12.6269, lng: 80.1927 },
  hogenakkal: { lat: 12.1182, lng: 77.7768 },
  dharmapuri: { lat: 12.1211, lng: 78.1582 },
  krishnagiri: { lat: 12.5186, lng: 78.2137 },
  hosur: { lat: 12.7409, lng: 77.8253 },
  yelagiri: { lat: 12.5796, lng: 78.6347 },
  yercaud: { lat: 11.7753, lng: 78.2093 },
  salem: { lat: 11.6643, lng: 78.1460 },
  'kolli hills': { lat: 11.2485, lng: 78.3387 },
  chidambaram: { lat: 11.3982, lng: 79.6954 },
  thirukadaiyur: { lat: 11.0762, lng: 79.8054 },
  kumbakonam: { lat: 10.9602, lng: 79.3845 },
  navagraha: { lat: 10.9602, lng: 79.3845 },
  thanjavur: { lat: 10.7870, lng: 79.1378 },
  tanjore: { lat: 10.7870, lng: 79.1378 },
  velankanni: { lat: 10.6819, lng: 79.8437 },
  nagapattinam: { lat: 10.7672, lng: 79.8449 },
  karaikal: { lat: 10.9254, lng: 79.8380 },
  trichy: { lat: 10.7905, lng: 78.7047 },
  tiruchirappalli: { lat: 10.7905, lng: 78.7047 },
  madurai: { lat: 9.9252, lng: 78.1198 },
  dindigul: { lat: 10.3624, lng: 77.9695 },
  palani: { lat: 10.4489, lng: 77.5209 },
  rameswaram: { lat: 9.2876, lng: 79.3129 },
  rameshwaram: { lat: 9.2876, lng: 79.3129 },
  kanyakumari: { lat: 8.0883, lng: 77.5385 },
  tirunelveli: { lat: 8.7139, lng: 77.7567 },
  tiruchendur: { lat: 8.4966, lng: 78.1277 },
  nagercoil: { lat: 8.1833, lng: 77.4119 },
  thoothukudi: { lat: 8.7642, lng: 78.1348 },
  tuticorin: { lat: 8.7642, lng: 78.1348 },
  courtallam: { lat: 8.9341, lng: 77.2778 },
  kutralam: { lat: 8.9341, lng: 77.2778 },
  karaikudi: { lat: 10.0735, lng: 78.7732 },
  coimbatore: { lat: 11.0168, lng: 76.9558 },
  erode: { lat: 11.3410, lng: 77.7172 },
  tirupur: { lat: 11.1085, lng: 77.3411 },
  tiruppur: { lat: 11.1085, lng: 77.3411 },
  karur: { lat: 10.9601, lng: 78.0766 },
  pollachi: { lat: 10.6581, lng: 77.0087 },
  valparai: { lat: 10.3270, lng: 76.9554 },
  ooty: { lat: 11.4102, lng: 76.6950 },
  udhagamandalam: { lat: 11.4102, lng: 76.6950 },
  coonoor: { lat: 11.3530, lng: 76.7959 },
  kodaikanal: { lat: 10.2381, lng: 77.4892 },
  theni: { lat: 10.0104, lng: 77.4768 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  mysore: { lat: 12.2958, lng: 76.6394 },
  mysuru: { lat: 12.2958, lng: 76.6394 },
  coorg: { lat: 12.4244, lng: 75.7382 },
  madikeri: { lat: 12.4244, lng: 75.7382 },
  munnar: { lat: 10.0889, lng: 77.0595 },
  thekkady: { lat: 9.6031, lng: 77.1615 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  cochin: { lat: 9.9312, lng: 76.2673 },
  ernakulam: { lat: 9.9816, lng: 76.2999 },
  wayanad: { lat: 11.6854, lng: 76.1320 },
  alleppey: { lat: 9.4981, lng: 76.3388 },
  alappuzha: { lat: 9.4981, lng: 76.3388 },
  sabarimala: { lat: 9.4328, lng: 77.0819 },
  nilakkal: { lat: 9.3910, lng: 76.9708 },
  pamba: { lat: 9.4139, lng: 77.0684 },
  nellore: { lat: 14.4426, lng: 79.9865 },
  vijayawada: { lat: 16.5062, lng: 80.6480 },
  hyderabad: { lat: 17.3850, lng: 78.4867 },
  goa: { lat: 15.4909, lng: 73.8278 },
};

const CANONICAL_CITY_KEYS_SORTED = Object.keys(CANONICAL_CITY_COORDS).sort((a, b) => b.length - a.length);

export function resolveCanonicalCityCoords(query) {
  const clean = String(query || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return null;
  if (CANONICAL_CITY_COORDS[clean]) return { ...CANONICAL_CITY_COORDS[clean] };
  // Strip trailing state/country qualifiers like ", tamil nadu, india" or "hills" / "temple"
  const primary = clean.split(',')[0].trim();
  if (CANONICAL_CITY_COORDS[primary]) return { ...CANONICAL_CITY_COORDS[primary] };
  // Only match multi-word known tourist phrases (e.g. "vellore golden temple", "yelagiri hills", "kumbakonam navagraha")
  // without hijacking specific street/landmark addresses in other areas.
  const isCityOrTourPhrase =
    clean.split(',').length <= 3 &&
    !/\b(road|rd|street|st|nagar|colony|layout|phase|sector|cross|main|airport|station|junction|hospital|college|university|resort|hotel)\b/i.test(primary);
  if (isCityOrTourPhrase) {
    for (const key of CANONICAL_CITY_KEYS_SORTED) {
      const re = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(primary)) {
        return { ...CANONICAL_CITY_COORDS[key] };
      }
    }
  }
  return null;
}

export function pickBestNominatimCandidate(results) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const preferredTypes = new Set(['city', 'town', 'village', 'municipality', 'suburb', 'hamlet', 'tourism', 'amenity']);
  const nonState = results.find((r) => {
    const t = String(r?.addresstype || r?.type || '').toLowerCase();
    return preferredTypes.has(t);
  });
  const chosen = nonState || results.find((r) => String(r?.addresstype || '').toLowerCase() !== 'state') || results[0];
  const lat = Number(chosen?.lat);
  const lng = Number(chosen?.lon);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  return null;
}

async function geocodePlaceClient(query) {
  const clean = String(query || '').trim();
  if (!clean) return null;
  const canonical = resolveCanonicalCityCoords(clean);
  if (canonical) return canonical;
  if (typeof fetch !== 'function') return null;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(clean)}`,
      { signal: controller?.signal }
    );
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const best = pickBestNominatimCandidate(data);
    if (best) return best;
  } catch (_) {}
  return null;
}

const CHENNAI_DEFAULT_COORDS = { lat: 13.0827, lng: 80.2707 };

async function resolveRouteViaClientOsrm({ originText, destText, originCoords, destCoords }) {
  if (typeof fetch !== 'function') return null;
  const origin =
    originCoords ||
    (isChennaiOrigin(originText) ? CHENNAI_DEFAULT_COORDS : await geocodePlaceClient(originText));
  const dest = destCoords || (await geocodePlaceClient(destText));
  if (!origin || !dest) return null;

  try {
    const evaluated = await fetchVerifiedOsrmLeg(origin, dest, { timeoutMs: 5000 });
    if (!evaluated) return null;
    const hillMeta = await detectHillFromRouteCoords(evaluated.bestCoordinates);
    const { bestCoordinates: _omit, ...cleanEvaluated } = evaluated;
    return { ...cleanEvaluated, ...hillMeta, destCoords: dest };
  } catch (_) {
    return null;
  }
}

function resolvePlazasByIds(ids) {
  if (!Array.isArray(ids)) return null;
  const resolved = ids.map((id) => PLAZA_BY_ID.get(id)).filter(Boolean);
  return resolved.length === ids.length ? resolved : null;
}

/**
 * Master database of known outstation destinations from Chennai.
 * Distances are verified driving km (one-way) and highway round-trip km.
 */
export const KNOWN_DESTINATIONS = {
  // Pilgrimage & Nearby TN / AP / PY
  tirupati: { name: 'Tirupati Balaji', oneWayKm: 135, roundTripKm: 270, stateCode: 'AP', entryCheckpost: 'Renigunta / Tirupati Border', defaultDays: 1, corridor: 'nh16_tirupati', plazaIds: ['pattaraiperumbudur', 'sv-puram-tirupati'] },
  tirumala: { name: 'Tirumala Hills', oneWayKm: 155, roundTripKm: 310, stateCode: 'AP', entryCheckpost: 'Renigunta / Tirupati Border', defaultDays: 1, isHillStation: true, corridor: 'nh16_tirupati', plazaIds: ['pattaraiperumbudur', 'sv-puram-tirupati', 'sapthagiri-toll-plaza'] },
  srikalahasti: { name: 'Srikalahasti Temple', oneWayKm: 115, roundTripKm: 230, stateCode: 'AP', defaultDays: 1, corridor: 'nh16_tirupati', plazaIds: ['nallur', 'sullurpeta'] },
  kanipakam: { name: 'Kanipakam Vinayaka', oneWayKm: 178, roundTripKm: 356, stateCode: 'AP', defaultDays: 1, corridor: 'nh48_vellore', plazaIds: ['nemili-sriperumbudur', 'chennasamudram'] },
  pondicherry: { name: 'Pondicherry & Auroville', oneWayKm: 160, roundTripKm: 320, stateCode: 'PY', crossesStates: ['PY'], entryCheckpost: 'Gorimedu / Madagadipet (Tindivanam Rd)', routeLabel: 'Via NH-32 / Tindivanam (GST Rd; optional ECR ₹50 via Akkarai)', defaultDays: 1, corridor: 'nh32_tindivanam', plazaIds: ['paranur', 'athur', 'morattandi'] },
  puducherry: { name: 'Pondicherry & Auroville', oneWayKm: 160, roundTripKm: 320, stateCode: 'PY', crossesStates: ['PY'], entryCheckpost: 'Gorimedu / Madagadipet (Tindivanam Rd)', routeLabel: 'Via NH-32 / Tindivanam (GST Rd; optional ECR ₹50 via Akkarai)', defaultDays: 1, corridor: 'nh32_tindivanam', plazaIds: ['paranur', 'athur', 'morattandi'] },
  auroville: { name: 'Auroville & Pondicherry', oneWayKm: 155, roundTripKm: 310, stateCode: 'PY', crossesStates: ['PY'], entryCheckpost: 'Gorimedu / Madagadipet (Tindivanam Rd)', routeLabel: 'Via NH-32 / Tindivanam (GST Rd)', defaultDays: 1, corridor: 'nh32_tindivanam', plazaIds: ['paranur', 'athur', 'morattandi'] },
  thiruvannamalai: { name: 'Thiruvannamalai Girivalam', oneWayKm: 195, roundTripKm: 390, stateCode: 'TN', defaultDays: 1, corridor: 'nh32_tindivanam', plazaIds: ['paranur', 'athur', 'nangilikondan'] },
  tiruvannamalai: { name: 'Thiruvannamalai Girivalam', oneWayKm: 195, roundTripKm: 390, stateCode: 'TN', defaultDays: 1, corridor: 'nh32_tindivanam', plazaIds: ['paranur', 'athur', 'nangilikondan'] },
  kanchipuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kancheepuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kanchi: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kanchepuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kanjipuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kanhipuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  vellore: { name: 'Vellore Golden Temple & CMC', oneWayKm: 140, roundTripKm: 280, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_vellore', plazaIds: ['nemili-sriperumbudur', 'chennasamudram'] },
  sholingur: { name: 'Sholingur Narasimhar', oneWayKm: 110, roundTripKm: 220, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  thiruttani: { name: 'Thiruttani Murugan', oneWayKm: 85, roundTripKm: 170, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh16_tirupati', plazaIds: ['pattaraiperumbudur'] },
  tiruttani: { name: 'Thiruttani Murugan', oneWayKm: 85, roundTripKm: 170, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh16_tirupati', plazaIds: ['pattaraiperumbudur'] },
  mahabalipuram: { name: 'Mahabalipuram Shore', oneWayKm: 55, roundTripKm: 110, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'ecr_short', plazaIds: ['akkarai-ecr'] },
  mamallapuram: { name: 'Mahabalipuram Shore', oneWayKm: 55, roundTripKm: 110, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'ecr_short', plazaIds: ['akkarai-ecr'] },

  // Dharmapuri / Krishnagiri / Hogenakkal / Salem / Hills
  hogenakkal: { name: 'Hogenakkal Water Falls', oneWayKm: 327, roundTripKm: 654, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi'] },
  dharmapuri: { name: 'Dharmapuri', oneWayKm: 303, roundTripKm: 606, stateCode: 'TN', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi'] },
  krishnagiri: { name: 'Krishnagiri', oneWayKm: 250, roundTripKm: 500, stateCode: 'TN', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi'] },
  hosur: { name: 'Hosur', oneWayKm: 305, roundTripKm: 610, stateCode: 'TN', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri'] },
  yelagiri: { name: 'Yelagiri Hills', oneWayKm: 230, roundTripKm: 460, stateCode: 'TN', defaultDays: 2, isHillStation: true, corridor: 'nh48_vellore', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda'] },
  yercaud: { name: 'Yercaud Hills', oneWayKm: 342, roundTripKm: 684, stateCode: 'TN', defaultDays: 2, isHillStation: true, corridor: 'nh48_vellore', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi'] },
  salem: { name: 'Salem', oneWayKm: 340, roundTripKm: 680, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_salem', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai', 'mettupatti'] },
  'kolli hills': { name: 'Kolli Hills', oneWayKm: 374, roundTripKm: 748, stateCode: 'TN', defaultDays: 2, isHillStation: true, corridor: 'nh32_salem', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai'] },

  // Delta / Trichy / South TN
  chidambaram: { name: 'Chidambaram Natarajar', oneWayKm: 229, roundTripKm: 458, stateCode: 'TN', crossesStates: ['PY'], entryCheckpost: 'Gorimedu / Madagadipet (Pondicherry)', routeLabel: 'Via NH-32 / Tindivanam & Pondicherry', defaultDays: 1, corridor: 'ecr_coastal', plazaIds: ['paranur', 'athur', 'morattandi', 'kothattai'] },
  thirukadaiyur: { name: 'Thirukadaiyur Temple', oneWayKm: 276, roundTripKm: 552, stateCode: 'TN', crossesStates: ['PY'], entryCheckpost: 'Gorimedu / Madagadipet (Pondicherry)', routeLabel: 'Via NH-32 / Tindivanam & Pondicherry', defaultDays: 1, corridor: 'ecr_coastal', plazaIds: ['paranur', 'athur', 'morattandi', 'kothattai'] },
  kumbakonam: { name: 'Kumbakonam Navagraha', oneWayKm: 310, roundTripKm: 620, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'manambadi'] },
  navagraha: { name: 'Kumbakonam Navagraha', oneWayKm: 310, roundTripKm: 620, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'manambadi'] },
  thanjavur: { name: 'Thanjavur Brihadeeswarar', oneWayKm: 315, roundTripKm: 630, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'manambadi', 'vembukudi'] },
  tanjore: { name: 'Thanjavur Brihadeeswarar', oneWayKm: 315, roundTripKm: 630, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'manambadi', 'vembukudi'] },
  velankanni: { name: 'Velankanni Shrine', oneWayKm: 326, roundTripKm: 652, stateCode: 'TN', crossesStates: ['PY'], entryCheckpost: 'Gorimedu / Madagadipet (Pondicherry)', routeLabel: 'Via NH-32 / Tindivanam & Pondicherry', defaultDays: 2, corridor: 'ecr_coastal', plazaIds: ['paranur', 'athur', 'morattandi', 'kothattai'] },
  nagapattinam: { name: 'Nagapattinam', oneWayKm: 316, roundTripKm: 632, stateCode: 'TN', crossesStates: ['PY'], entryCheckpost: 'Gorimedu / Madagadipet (Pondicherry)', routeLabel: 'Via NH-32 / Tindivanam & Pondicherry', defaultDays: 2, corridor: 'ecr_coastal', plazaIds: ['paranur', 'athur', 'morattandi', 'kothattai'] },
  karaikal: { name: 'Karaikal', oneWayKm: 297, roundTripKm: 594, stateCode: 'PY', crossesStates: ['PY'], entryCheckpost: 'Gorimedu / Madagadipet (Pondicherry)', routeLabel: 'Via NH-32 / Tindivanam & Pondicherry', defaultDays: 2, corridor: 'ecr_coastal', plazaIds: ['paranur', 'athur', 'morattandi', 'kothattai'] },
  trichy: { name: 'Trichy Srirangam', oneWayKm: 332, roundTripKm: 664, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram'] },
  tiruchirappalli: { name: 'Trichy Srirangam', oneWayKm: 332, roundTripKm: 664, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram'] },
  madurai: { name: 'Madurai Meenakshi', oneWayKm: 462, roundTripKm: 924, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti'] },
  dindigul: { name: 'Dindigul', oneWayKm: 425, roundTripKm: 850, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti'] },
  palani: { name: 'Palani Murugan', oneWayKm: 485, roundTripKm: 970, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'chatrapatti-nh83'] },
  rameswaram: { name: 'Rameswaram Jyotirlinga', oneWayKm: 559, roundTripKm: 1118, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'paramakudi-bogalur'] },
  kanyakumari: { name: 'Kanyakumari', oneWayKm: 702, roundTripKm: 1404, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur', 'nanguneri'] },
  tirunelveli: { name: 'Tirunelveli', oneWayKm: 618, roundTripKm: 1236, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur'] },
  tiruchendur: { name: 'Tiruchendur Murugan', oneWayKm: 633, roundTripKm: 1266, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'eliyarpathi', 'pudhurpandiyapuram'] },
  nagercoil: { name: 'Nagercoil', oneWayKm: 701, roundTripKm: 1402, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur', 'nanguneri'] },
  thoothukudi: { name: 'Thoothukudi (Tuticorin)', oneWayKm: 602, roundTripKm: 1204, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'eliyarpathi', 'pudhurpandiyapuram'] },
  tuticorin: { name: 'Thoothukudi (Tuticorin)', oneWayKm: 602, roundTripKm: 1204, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'eliyarpathi', 'pudhurpandiyapuram'] },
  courtallam: { name: 'Courtallam Waterfalls', oneWayKm: 632, roundTripKm: 1264, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'nathampatti-nh744'] },
  kutralam: { name: 'Courtallam Waterfalls', oneWayKm: 632, roundTripKm: 1264, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'nathampatti-nh744'] },
  karaikudi: { name: 'Karaikudi Chettinad', oneWayKm: 415, roundTripKm: 830, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'lembalakudi-nh536'] },

  // West TN & Hill Stations
  coimbatore: { name: 'Coimbatore Isha Yoga', oneWayKm: 503, roundTripKm: 1006, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur'] },
  erode: { name: 'Erode', oneWayKm: 403, roundTripKm: 806, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_salem', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai', 'mettupatti', 'vaikuntham'] },
  tirupur: { name: 'Tiruppur', oneWayKm: 461, roundTripKm: 922, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam'] },
  karur: { name: 'Karur', oneWayKm: 379, roundTripKm: 758, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'manavasi'] },
  pollachi: { name: 'Pollachi & Topslip', oneWayKm: 542, roundTripKm: 1084, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'chatrapatti-nh83', 'gomangalam-nh83'] },
  valparai: { name: 'Valparai Hills', oneWayKm: 596, roundTripKm: 1192, stateCode: 'TN', defaultDays: 3, isHillStation: true, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'chatrapatti-nh83'] },
  ooty: { name: 'Ooty Nilgiris', oneWayKm: 553, roundTripKm: 1106, stateCode: 'TN', defaultDays: 3, isHillStation: true, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam'] },
  coonoor: { name: 'Coonoor Nilgiris', oneWayKm: 535, roundTripKm: 1070, stateCode: 'TN', defaultDays: 3, isHillStation: true, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam'] },
  kodaikanal: { name: 'Kodaikanal Hills', oneWayKm: 520, roundTripKm: 1040, stateCode: 'TN', defaultDays: 3, isHillStation: true, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'sevugampatti'] },
  theni: { name: 'Theni', oneWayKm: 515, roundTripKm: 1030, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'sevugampatti'] },

  // Interstate: Karnataka, Kerala, Telangana/AP
  bangalore: { name: 'Bangalore / Bengaluru', oneWayKm: 346, roundTripKm: 692, stateCode: 'KA', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele'] },
  bengaluru: { name: 'Bangalore / Bengaluru', oneWayKm: 346, roundTripKm: 692, stateCode: 'KA', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele'] },
  mysore: { name: 'Mysore Palace', oneWayKm: 480, roundTripKm: 960, stateCode: 'KA', defaultDays: 3, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele', 'nice-road-blr', 'kaniminike', 'ganangur'] },
  mysuru: { name: 'Mysore Palace', oneWayKm: 480, roundTripKm: 960, stateCode: 'KA', defaultDays: 3, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele', 'nice-road-blr', 'kaniminike', 'ganangur'] },
  coorg: { name: 'Coorg (Madikeri)', oneWayKm: 583, roundTripKm: 1166, stateCode: 'KA', defaultDays: 3, isHillStation: true, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele', 'nice-road-blr', 'kaniminike', 'ganangur'] },
  munnar: { name: 'Munnar Tea Hills', oneWayKm: 584, roundTripKm: 1168, stateCode: 'KL', defaultDays: 3, isHillStation: true, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'sevugampatti'] },
  thekkady: { name: 'Thekkady Periyar', oneWayKm: 565, roundTripKm: 1130, stateCode: 'KL', defaultDays: 3, isHillStation: true, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'sevugampatti'] },
  kochi: { name: 'Kochi / Ernakulam', oneWayKm: 687, roundTripKm: 1374, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur', 'pampampallam', 'panniyankara', 'paliyekkara'] },
  cochin: { name: 'Kochi / Ernakulam', oneWayKm: 687, roundTripKm: 1374, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'veeracholapuram', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur', 'pampampallam', 'panniyankara', 'paliyekkara'] },
  wayanad: { name: 'Wayanad Hills', oneWayKm: 625, roundTripKm: 1250, stateCode: 'KL', defaultDays: 3, isHillStation: true, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele', 'nice-road-blr', 'kaniminike', 'ganangur'] },
  alleppey: { name: 'Alleppey Backwaters', oneWayKm: 703, roundTripKm: 1406, stateCode: 'KL', defaultDays: 4, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'sevugampatti'] },
  sabarimala: { name: 'Sabarimala Pilgrimage', oneWayKm: 672, roundTripKm: 1344, stateCode: 'KL', defaultDays: 3, isHillStation: true, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'sevugampatti'] },
  nilakkal: { name: 'Sabarimala (Nilakkal)', oneWayKm: 672, roundTripKm: 1344, stateCode: 'KL', defaultDays: 3, isHillStation: true, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'sevugampatti'] },
  pamba: { name: 'Sabarimala (Pamba)', oneWayKm: 672, roundTripKm: 1344, stateCode: 'KL', defaultDays: 3, isHillStation: true, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'sevugampatti'] },
  nellore: { name: 'Nellore', oneWayKm: 175, roundTripKm: 350, stateCode: 'AP', defaultDays: 1, corridor: 'nh16_tirupati', plazaIds: ['nallur', 'sullurpeta', 'budanam', 'venkatachalam'] },
  vijayawada: { name: 'Vijayawada', oneWayKm: 455, roundTripKm: 910, stateCode: 'AP', defaultDays: 2, corridor: 'nh16_tirupati', plazaIds: ['nallur', 'sullurpeta', 'budanam', 'venkatachalam', 'tangutur', 'bolapalli', 'kaza'] },
  hyderabad: { name: 'Hyderabad', oneWayKm: 630, roundTripKm: 1260, stateCode: 'TS', defaultDays: 3, corridor: 'nh16_tirupati', plazaIds: ['nallur', 'sullurpeta', 'budanam', 'venkatachalam', 'tangutur', 'bolapalli', 'kaza', 'chillakallu', 'korlapahad', 'panthangi'] },
};

export const ROUTE_REALISTIC_HOURS = {
  tirupati: 12,
  tirumala: 12,
  srikalahasti: 10,
  kanipakam: 12,
  thiruvannamalai: 14,
  tiruvannamalai: 14,
  pondicherry: 11,
  puducherry: 11,
  auroville: 11,
  kanchipuram: 8,
  kancheepuram: 8,
  kanchi: 8,
  kanchepuram: 8,
  kanjipuram: 8,
  kanhipuram: 8,
  vellore: 10,
  sholingur: 9,
  thiruttani: 8,
  tiruttani: 8,
  mahabalipuram: 8,
  mamallapuram: 8,
  chidambaram: 14,
  thirukadaiyur: 14,
  yelagiri: 14,
  hogenakkal: 24,
  dharmapuri: 24,
  krishnagiri: 24,
  hosur: 24,
  yercaud: 24,
  kumbakonam: 36,
  navagraha: 36,
  thanjavur: 24,
  tanjore: 24,
  velankanni: 24,
  nagapattinam: 24,
  rameswaram: 48,
  sabarimala: 48,
  nilakkal: 48,
  pamba: 48,
  tiruchendur: 36,
  kanyakumari: 48,
  tirunelveli: 48,
  nagercoil: 48,
  bangalore: 24,
  bengaluru: 24,
  mysore: 36,
  mysuru: 36,
  coimbatore: 24,
  madurai: 24,
  trichy: 24,
  tiruchirappalli: 24,
  salem: 24,
  ooty: 48,
  kodaikanal: 48,
  munnar: 48,
  coorg: 48,
  palani: 36,
  pollachi: 36,
  valparai: 48,
  erode: 24,
  karur: 24,
  tirupur: 24,
  theni: 24,
  dindigul: 24,
  courtallam: 48,
  kutralam: 48,
  karaikudi: 24,
  wayanad: 48,
  thekkady: 48,
  kochi: 48,
  cochin: 48,
  alleppey: 48,
  nellore: 10,
  vijayawada: 24,
  hyderabad: 48,
  'kolli hills': 24,
  thoothukudi: 36,
  tuticorin: 36,
};

const CHENNAI_AREA_KEYWORDS = [
  'chennai', 'kumananchavadi', 'poonamallee', 'porur', 'pallavaram', 'tambaram',
  'chromepet', 'guindy', 'velachery', 't. nagar', 't nagar', 'anna nagar',
  'adyar', 'ambattur', 'avadi', 'koyambedu', 'central', 'egmore', 'madhavaram',
  'meenambakkam', 'sholinganallur', 'thoraipakkam', 'perungudi', 'alandur',
  'mylapore', 'nungambakkam', 'vadapalani', 'kodambakkam', 'madipakkam',
  'medavakkam', 'perungalathur', 'vandalur', 'guduvanchery', 'urapakkam',
  'red hills', 'redhills', 'kolathur', 'mogappair', 'thiruvanmiyur', 'airport', 'maa'
];

export function isChennaiOrigin(originText = '') {
  const raw = String(originText || '').toLowerCase().trim();
  if (!raw) return true;
  return CHENNAI_AREA_KEYWORDS.some((kw) => raw.includes(kw));
}

export function matchesDestinationKeyword(text = '', keyword = '') {
  const raw = String(text || '').toLowerCase().trim();
  const key = String(keyword || '').toLowerCase().trim();
  if (!raw || !key) return false;
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(raw);
}

const KNOWN_DESTINATION_KEYS_SORTED = Object.keys(KNOWN_DESTINATIONS).sort((a, b) => b.length - a.length);
const ROUTE_REALISTIC_HOUR_KEYS_SORTED = Object.keys(ROUTE_REALISTIC_HOURS).sort((a, b) => b.length - a.length);

export function matchKnownDestination(destinationText = '') {
  const raw = String(destinationText || '').toLowerCase().trim();
  if (!raw) return null;

  // Prefer longer keyword matches first (e.g. "thiruvannamalai" before "tiruvannamalai")
  // Use word boundaries so Chennai neighborhoods like "Vadapalani" never match "palani".
  for (const key of KNOWN_DESTINATION_KEYS_SORTED) {
    if (matchesDestinationKeyword(raw, key)) {
      return { key, ...KNOWN_DESTINATIONS[key] };
    }
  }
  return null;
}

export function matchRouteRealisticHours(destinationText = '') {
  const raw = String(destinationText || '').toLowerCase().trim();
  if (!raw) return 0;

  let maxHours = 0;
  for (const key of ROUTE_REALISTIC_HOUR_KEYS_SORTED) {
    if (matchesDestinationKeyword(raw, key)) {
      maxHours = Math.max(maxHours, ROUTE_REALISTIC_HOURS[key] || 0);
    }
  }
  return maxHours;
}

/**
 * Computes Round-Trip package km from highway round-trip distance
 * without rounding up to 50s or 100s:
 * returns minimum package km, plus any remaining distance if over minimum package.
 */
export function computeRoundTripPackageKm(oneWayKm, minDailyKm = 250, days = 1) {
  const safeOneWay = Math.max(0, Number(oneWayKm) || 0);
  const safeDays = Math.max(1, Number(days) || 1);
  const minPackageKm = (Number(minDailyKm) || 250) * safeDays;

  if (safeOneWay <= 0) {
    return {
      highwayRoundTripKm: minPackageKm,
      localBufferKm: 0,
      suggestedRoundTripKm: minPackageKm,
      minPackageKm,
      remainingKm: 0,
      billedKm: minPackageKm,
    };
  }

  const highwayRoundTripKm = Math.round(safeOneWay * 2);
  const suggestedRoundTripKm = highwayRoundTripKm;
  const remainingKm = Math.max(0, highwayRoundTripKm - minPackageKm);
  const billedKm = minPackageKm + remainingKm;
  const localBufferKm = Math.max(0, billedKm - highwayRoundTripKm);

  return {
    highwayRoundTripKm,
    localBufferKm,
    suggestedRoundTripKm,
    minPackageKm,
    remainingKm,
    billedKm,
  };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function estimateRoadKmFromCoords(originCoords, destCoords) {
  if (
    !originCoords || !destCoords ||
    !Number.isFinite(originCoords.lat) || !Number.isFinite(originCoords.lng) ||
    !Number.isFinite(destCoords.lat) || !Number.isFinite(destCoords.lng)
  ) {
    return null;
  }
  const straightKm = haversineKm(originCoords.lat, originCoords.lng, destCoords.lat, destCoords.lng);
  // Distance-tiered South India highway ratio: long 4-lane NH corridors average ~1.14x air distance,
  // regional highways ~1.22x, and short urban/ghat legs ~1.28x.
  const factor = straightKm >= 250 ? 1.14 : straightKm >= 80 ? 1.22 : 1.28;
  return Math.max(10, Math.round(straightKm * factor));
}

// ── In-memory + sessionStorage cache for free routing responses ──
const routeMemoryCache = new Map();
const CACHE_PREFIX = 'kt_route_km_v17:';

function readCachedRoute(cacheKey) {
  if (routeMemoryCache.has(cacheKey)) return routeMemoryCache.get(cacheKey);
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(CACHE_PREFIX + cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Number(parsed.oneWayKm) > 0) {
          routeMemoryCache.set(cacheKey, parsed);
          return parsed;
        }
      }
    } catch (_) {}
  }
  return null;
}

function writeCachedRoute(cacheKey, value) {
  routeMemoryCache.set(cacheKey, value);
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(CACHE_PREFIX + cacheKey, JSON.stringify(value));
    } catch (_) {}
  }
}

const CORRIDOR_ROUTE_LABELS = {
  ecr_short: 'Via ECR (East Coast Road)',
  ecr_coastal: 'Via ECR (East Coast Road)',
  nh48_kanchi: 'Via NH 48 (Chennai–Bengaluru Hwy)',
  nh48_vellore: 'Via NH 48 (Chennai–Vellore Hwy)',
  nh48_dharmapuri: 'Via NH 48 / NH 44 (Krishnagiri–Bengaluru Hwy)',
  nh16_tirupati: 'Via NH 16 / NH 716 (Tirupati Hwy)',
  nh32_tindivanam: 'Via NH 32 / NH 77 (GST–Tindivanam)',
  nh32_trichy: 'Via NH 32 / NH 38 (GST–Trichy Hwy)',
  nh32_salem: 'Via NH 32 / NH 79 (Ulundurpet–Salem Hwy)',
  nh32_madurai: 'Via NH 32 / NH 38 (Trichy–Madurai Hwy)',
  nh32_coimbatore: 'Via NH 32 / NH 544 (Salem–Coimbatore Hwy)',
  nh32_kanyakumari: 'Via NH 32 / NH 44 (Madurai–Kanyakumari Hwy)',
};

const STATE_DEFAULT_CHECKPOSTS = {
  PY: 'Kalapet / Gorimedu Border',
  AP: 'Tada / Sullurpeta Border (NH 16)',
  KA: 'Attibele / Hosur Border (NH 44)',
  KL: 'Walayar / Kumily Border',
  TS: 'Tada / Kodad Interstate Border',
};

function getKnownRouteLabel(matched) {
  if (!matched) return null;
  return matched.routeLabel || CORRIDOR_ROUTE_LABELS[matched.corridor] || 'Direct Highway Route';
}

function getKnownEntryCheckpost(matched) {
  if (!matched) return null;
  if (matched.entryCheckpost) return matched.entryCheckpost;
  if (matched.corridor === 'nh48_vellore' && matched.stateCode === 'AP') {
    return 'Chittoor / Palamaner Border';
  }
  const interstate = (matched.crossesStates || []).find((s) => s && s !== 'TN') ||
    (matched.stateCode && matched.stateCode !== 'TN' ? matched.stateCode : null);
  return interstate ? (STATE_DEFAULT_CHECKPOSTS[interstate] || null) : null;
}

/**
 * Resolves exact one-way driving km for the user's specific pickup & destination:
 * 1. sessionStorage / memory cache
 * 2. /api/route-distance (Google Routes API v2 + 24h Cloudflare Edge Cache)
 * 3. Client OSRM fallback (when API endpoint is unavailable)
 * 4. Haversine × 1.28 / KNOWN_DESTINATIONS offline fallback
 */
export async function resolveExactRouteDistance({
  originText = 'Chennai',
  destText = '',
  originCoords = null,
  destCoords = null,
} = {}) {
  const cleanDest = String(destText || '').trim();
  const cleanOrigin = String(originText || 'Chennai').trim() || 'Chennai';

  const matched = matchKnownDestination(cleanDest);

  if (!cleanDest && !(originCoords && destCoords)) {
    return { oneWayKm: null, plazas: [], verified: false, source: 'none', matchedDest: null };
  }

  const coordKey = [
    originCoords ? `${originCoords.lat.toFixed(3)},${originCoords.lng.toFixed(3)}` : cleanOrigin.toLowerCase(),
    destCoords ? `${destCoords.lat.toFixed(3)},${destCoords.lng.toFixed(3)}` : cleanDest.toLowerCase(),
  ].join('|');

  const cached = readCachedRoute(coordKey);
  if (cached) {
    return { ...cached, source: 'cache', matchedDest: matched };
  }

  if (typeof fetch === 'function') {
    try {
      const params = new URLSearchParams();
      if (originCoords) {
        params.set('originLat', String(originCoords.lat));
        params.set('originLng', String(originCoords.lng));
      }
      if (cleanOrigin) {
        params.set('originText', cleanOrigin);
      }
      if (destCoords) {
        params.set('destLat', String(destCoords.lat));
        params.set('destLng', String(destCoords.lng));
      }
      if (cleanDest) {
        params.set('destText', cleanDest);
      }

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;

      const res = await fetch(`/api/route-distance?${params.toString()}`, {
        signal: controller?.signal,
      });
      if (timer) clearTimeout(timer);

      if (res.ok) {
        const data = await res.json();
        if (data && Number(data.oneWayKm) > 0) {
          const result = {
            oneWayKm: Math.round(Number(data.oneWayKm)),
            durationMinutes: data.durationMinutes || null,
            plazas: Array.isArray(data.plazas) ? data.plazas : [],
            verified: Boolean(data.verified),
            source: data.source || 'google_routes',
            routeLabel: data.routeLabel || null,
            crossesStates: Array.isArray(data.crossesStates) ? data.crossesStates : [],
            entryCheckpost: data.entryCheckpost || null,
            destCoords: data.destCoords || destCoords || null,
            isHillStation: Boolean(data.isHillStation || matched?.isHillStation),
            hillElevationM: data.hillElevationM ?? null,
            hillClimbM: data.hillClimbM ?? null,
            alternatives: Array.isArray(data.alternatives) ? data.alternatives : [],
          };
          writeCachedRoute(coordKey, result);
          return { ...result, matchedDest: matched };
        }
      }
    } catch (_) {
      // Fall through to client OSRM / coordinate fallback
    }

    // Fallback when /api/route-distance is unavailable (e.g. static preview / CDN)
    const clientOsrm = await resolveRouteViaClientOsrm({
      originText: cleanOrigin,
      destText: cleanDest,
      originCoords,
      destCoords,
    });
    if (clientOsrm && Number(clientOsrm.oneWayKm) > 0) {
      writeCachedRoute(coordKey, clientOsrm);
      return { ...clientOsrm, matchedDest: matched };
    }
  }

  const effectiveOriginCoords =
    originCoords || (isChennaiOrigin(cleanOrigin) ? CHENNAI_DEFAULT_COORDS : null);
  const haversineEst = estimateRoadKmFromCoords(effectiveOriginCoords, destCoords);
  if (haversineEst) {
    return {
      oneWayKm: haversineEst,
      plazas: [],
      verified: false,
      source: 'haversine',
      matchedDest: matched,
      routeLabel: 'Direct Highway Route',
      destCoords: destCoords || null,
      crossesStates: [],
      entryCheckpost: null,
      alternatives: [],
    };
  }

  if (matched && isChennaiOrigin(cleanOrigin)) {
    const knownPlazas = resolvePlazasByIds(matched.plazaIds);
    return {
      oneWayKm: matched.oneWayKm,
      plazas: knownPlazas || [],
      verified: Boolean(knownPlazas),
      source: 'known',
      matchedDest: matched,
      routeLabel: getKnownRouteLabel(matched),
      crossesStates: matched.crossesStates || (matched.stateCode && matched.stateCode !== 'TN' ? [matched.stateCode] : []),
      entryCheckpost: getKnownEntryCheckpost(matched),
      isHillStation: Boolean(matched.isHillStation),
      alternatives: [],
    };
  }

  return { oneWayKm: null, source: 'fallback', matchedDest: null };
}

/**
 * Resolves exact 3-leg Medavakkam garage loop driving distance for ANY airport transfer destination:
 *   Leg 1: Medavakkam Registered Office -> Chennai Airport (MAA)
 *   Leg 2: Chennai Airport (MAA) -> Customer Destination (oneWayKm / passengerKm)
 *   Leg 3: Customer Destination -> Medavakkam Registered Office (returnToGarageKm)
 *
 * Returns `{ resolved: false }` when the destination text cannot be geocoded, preventing
 * fabricated cheap fallback quotes on unknown/invalid text.
 */
export async function resolveAirportLoopDistance({ destText = '', destCoords = null, direction = 'from_airport' } = {}) {
  const normDirection = String(direction || '').toLowerCase() === 'to_airport' ? 'to_airport' : 'from_airport';
  const cleanDest = String(destText || '').trim();
  const hasCoords = Boolean(
    destCoords &&
    Number.isFinite(Number(destCoords.lat)) &&
    Number.isFinite(Number(destCoords.lng))
  );

  if (!cleanDest && !hasCoords) {
    return {
      resolved: false,
      oneWayKm: null,
      totalGarageLoopKm: null,
      plazas: [],
      verified: false,
      source: 'none',
      matchedDest: null,
    };
  }

  const matchedOutstation = matchKnownDestination(cleanDest);
  const matchedCityPlace = !matchedOutstation ? matchKnownChennaiAirportPlace(cleanDest) : null;

  // Fast instant match when user typed/clicked a known Chennai locality without needing a network round-trip
  if (!hasCoords && matchedCityPlace) {
    return {
      resolved: true,
      oneWayKm: matchedCityPlace.passengerKm,
      leg1GarageToAirportKm: matchedCityPlace.leg1GarageToAirportKm,
      leg2PassengerKm: matchedCityPlace.passengerKm,
      leg3DropToGarageKm: matchedCityPlace.returnToGarageKm,
      totalGarageLoopKm: matchedCityPlace.totalGarageLoopKm,
      destCoords: matchedCityPlace.coords,
      plazas: [],
      verified: false,
      source: 'known-city',
      matchedDest: null,
      crossesStates: [],
      entryCheckpost: null,
      alternatives: [],
    };
  }

  // Fast instant match for known outstation destinations when no custom street coordinates were selected
  if (!hasCoords && matchedOutstation) {
    const knownPlazas = resolvePlazasByIds(matchedOutstation.plazaIds);
    const leg1 = DEFAULT_LEG1_GARAGE_TO_MAA_KM;
    const pKm = matchedOutstation.oneWayKm;
    const retKm = matchedOutstation.oneWayKm;
    return {
      resolved: true,
      oneWayKm: pKm,
      leg1GarageToAirportKm: leg1,
      leg2PassengerKm: pKm,
      leg3DropToGarageKm: retKm,
      totalGarageLoopKm: leg1 + pKm + retKm,
      plazas: knownPlazas || [],
      verified: Boolean(knownPlazas),
      source: 'known',
      matchedDest: matchedOutstation,
      routeLabel: getKnownRouteLabel(matchedOutstation),
      crossesStates:
        matchedOutstation.crossesStates ||
        (matchedOutstation.stateCode && matchedOutstation.stateCode !== 'TN'
          ? [matchedOutstation.stateCode]
          : []),
      entryCheckpost: getKnownEntryCheckpost(matchedOutstation),
      alternatives: [],
    };
  }

  const cacheKey = `airport_p2p_v3|${normDirection}|${
    hasCoords
      ? `${Number(destCoords.lat).toFixed(3)},${Number(destCoords.lng).toFixed(3)}`
      : cleanDest.toLowerCase()
  }`;
  const cached = readCachedRoute(cacheKey);
  if (cached && Number(cached.oneWayKm) > 0) {
    return { ...cached, resolved: true, source: 'cache', matchedDest: matchedOutstation };
  }

  // 1. Server endpoint (/api/route-distance?airportLoop=1&direction=...)
  if (typeof fetch === 'function') {
    try {
      const params = new URLSearchParams({ airportLoop: '1', direction: normDirection });
      if (hasCoords) {
        params.set('destLat', String(destCoords.lat));
        params.set('destLng', String(destCoords.lng));
      }
      if (cleanDest) {
        params.set('destText', cleanDest);
      }

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
      const res = await fetch(`/api/route-distance?${params.toString()}`, {
        signal: controller?.signal,
      });
      if (timer) clearTimeout(timer);

      if (res.ok) {
        const data = await res.json();
        const resolvedLoopKm = Number(data?.totalGarageLoopKm || data?.totalLoopKm || 0);
        if (data && Number(data.oneWayKm) > 0 && resolvedLoopKm > 0) {
          const result = {
            resolved: true,
            oneWayKm: Math.round(Number(data.oneWayKm)),
            leg1GarageToAirportKm: Math.round(Number(data.leg1GarageToAirportKm || data.leg1Km || DEFAULT_LEG1_GARAGE_TO_MAA_KM)),
            leg2PassengerKm: Math.round(Number(data.leg2PassengerKm || data.leg2Km || data.oneWayKm)),
            leg3DropToGarageKm: Math.round(Number(data.leg3DropToGarageKm || data.leg3Km || 0)),
            totalGarageLoopKm: Math.round(resolvedLoopKm),
            durationMinutes: data.durationMinutes || null,
            destCoords: data.destCoords || (hasCoords ? destCoords : null),
            plazas: Array.isArray(data.plazas) ? data.plazas : [],
            verified: Boolean(data.verified),
            source: data.source || 'google_routes',
            routeLabel: data.routeLabel || null,
            crossesStates: Array.isArray(data.crossesStates) ? data.crossesStates : [],
            entryCheckpost: data.entryCheckpost || null,
            alternatives: [],
          };
          writeCachedRoute(cacheKey, result);
          return { ...result, matchedDest: matchedOutstation };
        }
      }
    } catch (_) {
      // Fall through to client OSRM 3-leg loop
    }

    // 2. Client-side 3-leg OSRM fallback (works in static preview / CDN)
    try {
      const resolvedDestCoords = hasCoords
        ? { lat: Number(destCoords.lat), lng: Number(destCoords.lng) }
        : await geocodePlaceClient(
            cleanDest.toLowerCase().includes('india') ? cleanDest : `${cleanDest}, Tamil Nadu, India`
          ) || await geocodePlaceClient(`${cleanDest}, India`);

      if (resolvedDestCoords) {
        const loopResult = await resolveVerifiedAirportLoop(
          MEDAVAKKAM_GARAGE_COORDS,
          MAA_AIRPORT_COORDS,
          resolvedDestCoords,
          { timeoutMs: 5000 }
        );
        if (loopResult) {
          writeCachedRoute(cacheKey, loopResult);
          return { ...loopResult, matchedDest: matchedOutstation };
        }

        // OSRM failed but we have valid geocoded coordinates -> Haversine x 1.28 loop
        const leg2Est = estimateShortRoadKm(MAA_AIRPORT_COORDS, resolvedDestCoords);
        const leg3Est = estimateShortRoadKm(resolvedDestCoords, MEDAVAKKAM_GARAGE_COORDS);
        if (leg2Est && leg3Est) {
          const leg1 = DEFAULT_LEG1_GARAGE_TO_MAA_KM;
          const result = {
            resolved: true,
            oneWayKm: leg2Est,
            leg1GarageToAirportKm: leg1,
            leg2PassengerKm: leg2Est,
            leg3DropToGarageKm: leg3Est,
            totalGarageLoopKm: leg1 + leg2Est + leg3Est,
            destCoords: resolvedDestCoords,
            plazas: [],
            verified: false,
            source: 'haversine-loop',
            routeLabel: 'Direct Route',
            crossesStates: [],
            entryCheckpost: null,
            alternatives: [],
          };
          writeCachedRoute(cacheKey, result);
          return { ...result, matchedDest: matchedOutstation };
        }
      }
    } catch (_) {
      // Fall through to coordinate fallback
    }
  }

  // 3. Offline / no-fetch coordinate fallback (Google Places coords already available)
  if (hasCoords) {
    const leg2Est = estimateShortRoadKm(MAA_AIRPORT_COORDS, destCoords);
    const leg3Est = estimateShortRoadKm(destCoords, MEDAVAKKAM_GARAGE_COORDS);
    if (leg2Est && leg3Est) {
      const leg1 = DEFAULT_LEG1_GARAGE_TO_MAA_KM;
      return {
        resolved: true,
        oneWayKm: leg2Est,
        leg1GarageToAirportKm: leg1,
        leg2PassengerKm: leg2Est,
        leg3DropToGarageKm: leg3Est,
        totalGarageLoopKm: leg1 + leg2Est + leg3Est,
        destCoords,
        plazas: [],
        verified: false,
        source: 'haversine-loop',
        routeLabel: 'Direct Route',
        crossesStates: [],
        entryCheckpost: null,
        alternatives: [],
        matchedDest: matchedOutstation,
      };
    }
  }

  // 4. Fallback to known tables if present (when coords were supplied but OSRM failed)
  if (matchedCityPlace) {
    return {
      resolved: true,
      oneWayKm: matchedCityPlace.passengerKm,
      leg1GarageToAirportKm: matchedCityPlace.leg1GarageToAirportKm,
      leg2PassengerKm: matchedCityPlace.passengerKm,
      leg3DropToGarageKm: matchedCityPlace.returnToGarageKm,
      totalGarageLoopKm: matchedCityPlace.totalGarageLoopKm,
      destCoords: matchedCityPlace.coords,
      plazas: [],
      verified: false,
      source: 'known-city',
      matchedDest: null,
      crossesStates: [],
      entryCheckpost: null,
      alternatives: [],
    };
  }

  if (matchedOutstation) {
    const knownPlazas = resolvePlazasByIds(matchedOutstation.plazaIds);
    const leg1 = DEFAULT_LEG1_GARAGE_TO_MAA_KM;
    const pKm = matchedOutstation.oneWayKm;
    return {
      resolved: true,
      oneWayKm: pKm,
      leg1GarageToAirportKm: leg1,
      leg2PassengerKm: pKm,
      leg3DropToGarageKm: pKm,
      totalGarageLoopKm: leg1 + pKm * 2,
      plazas: knownPlazas || [],
      verified: Boolean(knownPlazas),
      source: 'known',
      matchedDest: matchedOutstation,
      routeLabel: getKnownRouteLabel(matchedOutstation),
      crossesStates:
        matchedOutstation.crossesStates ||
        (matchedOutstation.stateCode && matchedOutstation.stateCode !== 'TN'
          ? [matchedOutstation.stateCode]
          : []),
      entryCheckpost: getKnownEntryCheckpost(matchedOutstation),
      alternatives: [],
    };
  }

  return {
    resolved: false,
    oneWayKm: null,
    totalGarageLoopKm: null,
    plazas: [],
    verified: false,
    source: 'unresolved',
    matchedDest: null,
  };
}

/**
 * Resolves the effective interstate permit code ('PY', 'AP', 'KA', 'KL', 'TS', or 'TN')
 * by checking both the destination's stateCode and any states crossed by the driving route.
 */
export function resolveEffectivePermitState(explicitStateCode = 'TN', routeDistanceResult = null) {
  if (explicitStateCode && explicitStateCode !== 'TN') {
    return explicitStateCode;
  }
  const crossed = routeDistanceResult?.crossesStates;
  if (Array.isArray(crossed)) {
    const nonTn = crossed.find((code) => code && code !== 'TN');
    if (nonTn) return nonTn;
  }
  return explicitStateCode || 'TN';
}

// ── NHAI FASTag Vehicle-Class Toll Estimator (Zero API Billing) ──
// Single-way toll estimates by corridor (based on NHAI plaza classes)
const CORRIDOR_TOLL_PROFILES = {
  ecr_short: { plazas: 1, car: 55, lcv: 90, bus: 185 },
  ecr_coastal: { plazas: 2, car: 120, lcv: 195, bus: 410 },
  nh48_kanchi: { plazas: 2, car: 155, lcv: 380, bus: 670 },
  nh48_vellore: { plazas: 3, car: 195, lcv: 320, bus: 670 },
  nh48_dharmapuri: { plazas: 6, car: 410, lcv: 670, bus: 1410 },
  nh16_tirupati: { plazas: 2, car: 150, lcv: 245, bus: 510 },
  nh32_tindivanam: { plazas: 3, car: 215, lcv: 350, bus: 700 },
  nh32_trichy: { plazas: 5, car: 360, lcv: 590, bus: 1240 },
  nh32_salem: { plazas: 5, car: 375, lcv: 615, bus: 1290 },
  nh32_madurai: { plazas: 7, car: 510, lcv: 835, bus: 1750 },
  nh32_coimbatore: { plazas: 7, car: 525, lcv: 860, bus: 1800 },
  nh32_kanyakumari: { plazas: 10, car: 720, lcv: 1180, bus: 2480 },
};

export function getNhaiTollClass(vehicleNameOrId = '') {
  const v = String(vehicleNameOrId || '').toLowerCase();
  if (
    v.includes('26-seater') || v.includes('26 seater') ||
    v.includes('21') || v.includes('25') ||
    v.includes('mini bus') || v.includes('minibus') || v.includes('bus')
  ) {
    return { key: 'bus', label: 'Bus / Coach (Class 3)' };
  }

  // Ashok Leyland Bada Dost i4 (3,490 kg GVW) & Mini Trucks carry NHAI Class 5 LCV FASTag.
  if (
    v.includes('bada dost') ||
    v.includes('mini truck') ||
    v.includes('goods carrier') ||
    v === 'lcv' ||
    /\blcv\b/.test(v)
  ) {
    return { key: 'lcv', label: 'LCV / Mini Truck (Class 5)' };
  }

  // 14S / 17S / 20S Tempo Travellers & Force Urbania carry Class 5 LCV FASTag.
  // 12-Seater Tempo Traveller (Maxi Cab / LMV ≤7.5t, e.g. TN14AV9837) carries Class 4 (Car / Jeep / Van) FASTag.
  if (
    /\b(14|16|17|18|20)\s*-?\s*(seater|s\b)/i.test(v) ||
    /tempo_(14|16|17|18|20)/i.test(v) ||
    v.includes('urbania')
  ) {
    return { key: 'lcv', label: 'Tempo / LCV (Class 5)' };
  }

  if (
    v === 'tempo' ||
    v === 'tempo_12' ||
    v.includes('12-seater') ||
    v.includes('12 seater') ||
    v.includes('tempo traveller') ||
    v.includes('tempo traveler')
  ) {
    return { key: 'car', label: 'Car / Jeep / Van (Class 4)' };
  }

  const cat = getVehiclePermitCategory(vehicleNameOrId);
  if (cat === 'tempo' || cat === 'coach') {
    return { key: 'lcv', label: 'Tempo / LCV (Class 5)' };
  }
  return { key: 'car', label: 'Car / Jeep / Van (Class 4)' };
}

/**
 * Estimates NHAI FASTag toll charges for a given vehicle & route.
 * Factors in:
 * - Vehicle toll class (Car vs LCV/Tempo vs Bus)
 * - Corridor toll plazas (or highway-km fallback ~1 plaza per 65 km)
 * - Return-journey discount (~1.5x for <= 1 day / 24h return, 2.0x for >= 2 days)
 */
/**
 * Calculates EXACT NHAI FASTag toll charges from verified plaza geometry.
 * Safe Strict Mode: returns verified: false (exactToll: 0) whenever plazas
 * cannot be 100% verified, so callers fall back to "Toll & Parking Extra".
 */
export function calculateExactRouteToll({
  plazas = null,
  verified = false,
  destinationText = '',
  originText = 'Chennai',
  vehicleNameOrId = '',
  tripType = 'round',
  durationHours = 0,
  days = 1,
} = {}) {
  const tollClass = getNhaiTollClass(vehicleNameOrId);
  const isRound = String(tripType || '').toLowerCase().includes('round');
  const safeDays = Math.max(1, Number(days) || 1);
  const within24h = isRound && (Number(durationHours) > 0 ? Number(durationHours) <= 24 : safeDays <= 1);

  let resolvedPlazas = Array.isArray(plazas) && verified && plazas.length > 0 ? plazas : null;

  // Synchronous fallback for verified Chennai-area KNOWN_DESTINATIONS
  if (!resolvedPlazas && isChennaiOrigin(originText) && destinationText) {
    const matched = matchKnownDestination(destinationText);
    if (matched?.plazaIds) {
      resolvedPlazas = resolvePlazasByIds(matched.plazaIds);
    }
  }
  if (!resolvedPlazas && Array.isArray(plazas) && verified) {
    resolvedPlazas = plazas;
  }

  if (!resolvedPlazas) {
    return {
      verified: false,
      exactToll: 0,
      singleWayToll: 0,
      plazaCount: 0,
      plazaNames: [],
      plazaBreakdown: [],
      tollClass: tollClass.key,
      tollClassLabel: tollClass.label,
      returnRule: 'Unverified route — pay as per slip',
    };
  }

  let singleWayToll = 0;
  let exactToll = 0;
  const plazaBreakdown = [];

  for (const plaza of resolvedPlazas) {
    const rateObj = plaza?.rates?.[tollClass.key] || plaza?.rates?.car;
    if (!rateObj) continue;
    const s = Number(rateObj.single) || 0;
    const r24 = Number(rateObj.return24h) || Math.round((s * 1.5) / 5) * 5;
    const explicitCrossings = Number(plaza?.crossingCount);
    const applied =
      explicitCrossings === 1
        ? s
        : !isRound
          ? s
          : within24h
            ? r24
            : s * 2;
    singleWayToll += s;
    exactToll += applied;
    plazaBreakdown.push({
      id: plaza.id,
      name: plaza.name,
      highway: plaza.highway || '',
      single: s,
      return24h: r24,
      crossingCount: Number.isFinite(explicitCrossings) && explicitCrossings > 0 ? explicitCrossings : undefined,
      applied,
    });
  }

  const returnRule = !isRound
    ? 'One-Way FASTag'
    : within24h
      ? '24h Return FASTag'
      : `${safeDays}-Day Both-Way FASTag`;

  return {
    verified: true,
    exactToll,
    singleWayToll,
    plazaCount: resolvedPlazas.length,
    plazaNames: resolvedPlazas.map((p) => p.name),
    plazaBreakdown,
    tollClass: tollClass.key,
    tollClassLabel: tollClass.label,
    returnRule,
  };
}

function extractClientLegPolyline(leg) {
  const coords = [];
  const steps = Array.isArray(leg?.steps) ? leg.steps : [];
  for (const step of steps) {
    const stepCoords = step?.geometry?.coordinates;
    if (!Array.isArray(stepCoords)) continue;
    for (const pt of stepCoords) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const last = coords[coords.length - 1];
      if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
        coords.push(pt);
      }
    }
  }
  return coords;
}

export function sampleClientTailApproach(coords, maxPoints = 10) {
  if (!Array.isArray(coords) || coords.length < 2) return [];
  const n = coords.length;
  const tailStart = Math.max(0, n - Math.max(2, Math.ceil(n * 0.25)));
  const step = Math.max(1, Math.floor((n - tailStart) / (maxPoints - 1)));
  const sampled = [];
  for (let i = tailStart; i < n; i += step) {
    sampled.push(coords[i]);
    if (sampled.length >= maxPoints - 1) break;
  }
  const finalPt = coords[n - 1];
  const lastSampled = sampled[sampled.length - 1];
  if (!lastSampled || lastSampled[0] !== finalPt[0] || lastSampled[1] !== finalPt[1]) {
    sampled.push(finalPt);
  }
  return sampled;
}

function getClientPermutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const result = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const perm of getClientPermutations(rest)) {
      result.push([arr[i], ...perm]);
    }
  }
  return result;
}

export function findClientOptimalStopOrder(distanceMatrix, stopCount, isRound) {
  if (!Array.isArray(distanceMatrix) || stopCount < 2) return null;
  if (!isRound && stopCount < 3) return null;
  const evalPathMeters = (stopOrder1Based) => {
    let total = 0;
    let prev = 0;
    for (const idx of stopOrder1Based) {
      const d = distanceMatrix[prev]?.[idx];
      if (!Number.isFinite(d)) return Infinity;
      total += d;
      prev = idx;
    }
    if (isRound) {
      const ret = distanceMatrix[prev]?.[0];
      if (!Number.isFinite(ret)) return Infinity;
      total += ret;
    }
    return total;
  };
  const currentOrder = Array.from({ length: stopCount }, (_, i) => i + 1);
  const currentMeters = evalPathMeters(currentOrder);
  if (!Number.isFinite(currentMeters)) return null;
  const permPool = isRound ? currentOrder : currentOrder.slice(0, -1);
  const fixedTail = isRound ? [] : [currentOrder[currentOrder.length - 1]];
  let bestOrder = currentOrder;
  let bestMeters = currentMeters;
  for (const perm of getClientPermutations(permPool)) {
    const candidate = [...perm, ...fixedTail];
    const meters = evalPathMeters(candidate);
    if (meters < bestMeters) {
      bestMeters = meters;
      bestOrder = candidate;
    }
  }
  const savedKm = Math.round((currentMeters - bestMeters) / 1000);
  if (savedKm < 20) return null;
  return {
    optimalStopIndices: bestOrder.map((i) => i - 1),
    currentKm: Math.round(currentMeters / 1000),
    optimalKm: Math.round(bestMeters / 1000),
    savedKm,
  };
}

async function resolveSingleLegViaClientOsrm(fromPt, toPt, legIndex) {
  const evaluated = await fetchVerifiedOsrmLeg(fromPt, toPt, { timeoutMs: 6000 });
  if (!evaluated) return null;
  const legCoords = evaluated.bestCoordinates || [];
  return {
    legIndex,
    fromText: fromPt.text,
    toText: toPt.text,
    toCoords: { lat: toPt.lat, lng: toPt.lng },
    km: Math.max(1, evaluated.oneWayKm),
    durationMinutes: Math.max(1, evaluated.durationMinutes),
    summary: String(evaluated.routeLabel || '').trim(),
    plazas: Array.isArray(evaluated.plazas) ? evaluated.plazas : [],
    crossesStates: Array.isArray(evaluated.crossesStates) ? evaluated.crossesStates : [],
    entryCheckpost: evaluated.entryCheckpost || null,
    approachCoords: sampleClientTailApproach(legCoords, 10),
  };
}

async function resolveMultiStopViaClientOsrm({ originText, originCoords, stops, tripType }) {
  if (typeof fetch !== 'function') return null;
  const isRound = tripType === 'round';
  const resolvedOrigin =
    originCoords ||
    (isChennaiOrigin(originText) ? CHENNAI_DEFAULT_COORDS : await geocodePlaceClient(originText));
  if (!resolvedOrigin) return null;

  const resolvedStops = [];
  for (const s of stops) {
    const pt =
      (s?.coords && Number.isFinite(Number(s.coords.lat)) && Number.isFinite(Number(s.coords.lng)))
        ? { lat: Number(s.coords.lat), lng: Number(s.coords.lng) }
        : await geocodePlaceClient(s?.text || '');
    if (!pt) return null;
    resolvedStops.push({ text: String(s?.text || '').trim(), lat: pt.lat, lng: pt.lng });
  }

  const originObj = { text: originText || 'Chennai', lat: resolvedOrigin.lat, lng: resolvedOrigin.lng };
  const waypoints = isRound ? [originObj, ...resolvedStops, originObj] : [originObj, ...resolvedStops];

  try {
    // Route each leg in parallel via 2-point multi-router cascade + run optional /table in parallel
    // under a strict 1.5s cap so /table adds 0 ms latency and never delays or aborts the quote.
    const legPromises = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
      legPromises.push(resolveSingleLegViaClientOsrm(waypoints[i], waypoints[i + 1], i));
    }
    const tablePromise =
      resolvedStops.length >= 2 && (isRound || resolvedStops.length >= 3)
        ? fetchSaneOsrmTable([originObj, ...resolvedStops], { timeoutMs: 1500 }).catch(() => null)
        : Promise.resolve(null);

    const [rawLegResults, tData] = await Promise.all([Promise.all(legPromises), tablePromise]);
    const verifiedCount = rawLegResults.filter(Boolean).length;
    if (verifiedCount === 0) return null;

    let hasApproxFallback = false;
    const legs = rawLegResults.map((leg, i) => {
      if (leg) return leg;
      hasApproxFallback = true;
      return buildApproxFallbackLeg(waypoints[i], waypoints[i + 1], i);
    });

    const allPlazas = [];
    const uniqueStates = new Set();
    const checkposts = [];

    for (const leg of legs) {
      for (const p of leg.plazas) allPlazas.push(p);
      for (const st of leg.crossesStates) uniqueStates.add(st);
      if (leg.entryCheckpost && !checkposts.includes(leg.entryCheckpost)) checkposts.push(leg.entryCheckpost);
    }

    const optimizationSuggestion = tData
      ? findClientOptimalStopOrder(tData.distances, resolvedStops.length, isRound)
      : null;

    const totalKm = legs.reduce((sum, l) => sum + (Number(l.km) || 0), 0);
    const totalDurationMinutes = legs.reduce((sum, l) => sum + (Number(l.durationMinutes) || 0), 0);
    return {
      isMultiStop: true,
      tripType,
      totalKm,
      oneWayKm: isRound ? Math.round(totalKm / 2) : totalKm,
      totalDurationMinutes,
      origin: originObj,
      stops: resolvedStops,
      legs,
      plazas: allPlazas,
      plazaCount: allPlazas.length,
      crossesStates: Array.from(uniqueStates),
      entryCheckpost: checkposts.length > 0 ? checkposts.join(' • ') : null,
      optimizationSuggestion,
      verified: !hasApproxFallback && legs.every((l) => Array.isArray(l.approachCoords) && l.approachCoords.length >= 2),
      isApproxFallback,
      source: hasApproxFallback ? 'osrm-multistop-partial' : 'osrm-multistop-client',
    };
  } catch (_) {
    return null;
  }
}

/**
 * Resolves a multi-stop outstation trip (2 to 5 stops) with per-leg distances,
 * per-leg NHAI toll plazas (preserving repeated crossings), multi-state border detection,
 * physics-first hill detection across every stop, and shortest-order optimization suggestion.
 * Delegates to resolveExactRouteDistance when stops.length === 1.
 */
export async function resolveMultiStopRoute({
  originText = 'Chennai',
  originCoords = null,
  stops = [],
  tripType = 'round',
} = {}) {
  const cleanOrigin = String(originText || 'Chennai').trim() || 'Chennai';
  const normalizedTripType = String(tripType || 'round').toLowerCase().includes('one') ? 'oneway' : 'round';
  const isRound = normalizedTripType === 'round';
  const validStops = (Array.isArray(stops) ? stops : [])
    .slice(0, 5)
    .filter((s) => String(s?.text || '').trim() || (s?.coords && Number.isFinite(Number(s.coords.lat))));

  if (validStops.length === 0) {
    return { isMultiStop: false, totalKm: null, oneWayKm: null, legs: [], plazas: [], verified: false, source: 'none' };
  }

  if (validStops.length === 1) {
    const single = await resolveExactRouteDistance({
      originText: cleanOrigin,
      destText: validStops[0].text || '',
      originCoords,
      destCoords: validStops[0].coords || null,
    });
    return { ...single, isMultiStop: false, legs: [] };
  }

  const originKey = originCoords
    ? `${Number(originCoords.lat).toFixed(3)},${Number(originCoords.lng).toFixed(3)}`
    : cleanOrigin.toLowerCase();
  const stopsKey = validStops
    .map((s) =>
      s?.coords && Number.isFinite(Number(s.coords.lat))
        ? `${Number(s.coords.lat).toFixed(3)},${Number(s.coords.lng).toFixed(3)}`
        : String(s.text || '').trim().toLowerCase()
    )
    .join('>');
  const cacheKey = `multi|${normalizedTripType}|${originKey}|${stopsKey}`;

  const cached = readCachedRoute(cacheKey);
  if (cached && cached.isMultiStop) {
    return { ...cached, source: 'cache' };
  }

  let data = null;

  if (typeof fetch === 'function') {
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
      const res = await fetch('/api/route-distance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripType: normalizedTripType,
          origin: {
            text: cleanOrigin,
            ...(originCoords ? { lat: originCoords.lat, lng: originCoords.lng } : {}),
          },
          stops: validStops.map((s) => ({
            text: String(s.text || '').trim(),
            ...(s.coords ? { lat: s.coords.lat, lng: s.coords.lng } : {}),
          })),
        }),
        signal: controller?.signal,
      });
      if (timer) clearTimeout(timer);
      if (res.ok) {
        const parsed = await res.json();
        if (parsed && Number(parsed.totalKm) > 0 && Array.isArray(parsed.legs) && parsed.legs.length > 0) {
          // Physical sanity check: reject any server response where a leg's driving km is
          // shorter than straight-line Haversine distance (catches OSRM waypoint snapping jumps).
          const parsedOrigin = parsed.origin;
          const legCoordsChain =
            parsedOrigin && Number.isFinite(Number(parsedOrigin.lat)) && Number.isFinite(Number(parsedOrigin.lng))
              ? [
                  { lat: Number(parsedOrigin.lat), lng: Number(parsedOrigin.lng) },
                  ...parsed.legs.map((l) => l?.toCoords || null),
                ]
              : [];
          const hasImpossibleLeg =
            legCoordsChain.length === parsed.legs.length + 1 &&
            parsed.legs.some((l, idx) => {
              const a = legCoordsChain[idx];
              const b = legCoordsChain[idx + 1];
              if (!a || !b || !Number.isFinite(Number(a.lat)) || !Number.isFinite(Number(b.lat))) return false;
              return isPhysicallyImpossibleRoadKm(a, b, Number(l?.km || 0));
            });
          if (!hasImpossibleLeg) {
            // Drop any server reorder suggestion whose saving is physically implausible
            if (parsed.optimizationSuggestion && !(Number(parsed.optimizationSuggestion.optimalKm) > 0)) {
              parsed.optimizationSuggestion = null;
            }
            data = parsed;
          }
        }
      }
    } catch (_) {
      // Fall through to client OSRM fallback
    }

    if (!data) {
      data = await resolveMultiStopViaClientOsrm({
        originText: cleanOrigin,
        originCoords,
        stops: validStops,
        tripType: normalizedTripType,
      });
    }
  }

  if (!data) {
    // Coordinate-only haversine loop fallback when network/OSRM is unavailable
    const pts = [];
    const effOrigin = originCoords || (isChennaiOrigin(cleanOrigin) ? CHENNAI_DEFAULT_COORDS : null);
    if (effOrigin) pts.push({ text: cleanOrigin, ...effOrigin });
    for (const s of validStops) {
      if (s?.coords && Number.isFinite(Number(s.coords.lat))) {
        pts.push({ text: s.text || 'Stop', lat: Number(s.coords.lat), lng: Number(s.coords.lng) });
      }
    }
    if (pts.length === validStops.length + 1) {
      const chain = isRound ? [...pts, pts[0]] : pts;
      const legs = [];
      let totalKm = 0;
      for (let i = 0; i < chain.length - 1; i++) {
        const km = estimateRoadKmFromCoords(chain[i], chain[i + 1]) || 100;
        totalKm += km;
        legs.push({
          legIndex: i,
          fromText: chain[i].text,
          toText: chain[i + 1].text,
          toCoords: { lat: chain[i + 1].lat, lng: chain[i + 1].lng },
          km,
          durationMinutes: Math.round((km / 55) * 60),
          summary: '',
          plazas: [],
          crossesStates: [],
          entryCheckpost: null,
          approachCoords: [],
          isApproxFallback: true,
        });
      }
      return {
        isMultiStop: true,
        tripType: normalizedTripType,
        totalKm,
        oneWayKm: isRound ? Math.round(totalKm / 2) : totalKm,
        totalDurationMinutes: legs.reduce((s, l) => s + l.durationMinutes, 0),
        legs,
        plazas: [],
        plazaCount: 0,
        crossesStates: [],
        entryCheckpost: null,
        isHillStation: false,
        hillElevationM: null,
        hillClimbM: null,
        hillStopNames: [],
        optimizationSuggestion: null,
        verified: false,
        isApproxFallback: true,
        source: 'haversine-multistop',
        routeLabel: `${validStops.length}-Stop ${isRound ? 'Round-Trip Loop' : 'One-Way Chain'}`,
        alternatives: [],
      };
    }
    return { isMultiStop: true, totalKm: null, oneWayKm: null, legs: [], plazas: [], verified: false, source: 'none' };
  }

  // Upgrade any Chennai <-> KNOWN_DESTINATIONS leg whose OSRM back-road shortcut skipped verified NHAI highway plazas
  const upgradedPlazas = [];
  const upgradedStates = new Set();
  const upgradedLegs = data.legs.map((leg) => {
    const legPlazas = Array.isArray(leg.plazas) ? leg.plazas : [];
    const legStates = Array.isArray(leg.crossesStates) ? [...leg.crossesStates] : [];
    let finalPlazas = legPlazas;

    const fromChennai = isChennaiOrigin(leg.fromText);
    const toChennai = isChennaiOrigin(leg.toText);
    if (fromChennai && !toChennai) {
      const matched = matchKnownDestination(leg.toText || '');
      const knownPlazas = matched?.plazaIds ? resolvePlazasByIds(matched.plazaIds) : null;
      if (Array.isArray(knownPlazas) && knownPlazas.length > legPlazas.length) {
        finalPlazas = knownPlazas;
        // Replace shortcut-derived states (e.g. NE-7 clipping AP on Chennai->Bangalore) with
        // the verified highway corridor's exact interstate list.
        legStates.length = 0;
      }
      if (matched?.stateCode && matched.stateCode !== 'TN' && !legStates.includes(matched.stateCode)) {
        legStates.push(matched.stateCode);
      }
      if (Array.isArray(matched?.crossesStates)) {
        for (const st of matched.crossesStates) {
          if (st && st !== 'TN' && !legStates.includes(st)) legStates.push(st);
        }
      }
    } else if (toChennai && !fromChennai) {
      const matched = matchKnownDestination(leg.fromText || '');
      const knownPlazas = matched?.plazaIds ? resolvePlazasByIds(matched.plazaIds).slice().reverse() : null;
      if (Array.isArray(knownPlazas) && knownPlazas.length > legPlazas.length) {
        finalPlazas = knownPlazas;
        legStates.length = 0;
      }
      if (matched?.stateCode && matched.stateCode !== 'TN' && !legStates.includes(matched.stateCode)) {
        legStates.push(matched.stateCode);
      }
      if (Array.isArray(matched?.crossesStates)) {
        for (const st of matched.crossesStates) {
          if (st && st !== 'TN' && !legStates.includes(st)) legStates.push(st);
        }
      }
    } else {
      // Inter-city middle leg: ensure any known interstate stop's state permit is preserved
      for (const endpointText of [leg.fromText, leg.toText]) {
        const matched = matchKnownDestination(endpointText || '');
        if (matched?.stateCode && matched.stateCode !== 'TN' && !legStates.includes(matched.stateCode)) {
          legStates.push(matched.stateCode);
        }
      }
    }

    for (const p of finalPlazas) upgradedPlazas.push(p);
    for (const st of legStates) upgradedStates.add(st);

    return {
      ...leg,
      plazas: finalPlazas,
      crossesStates: legStates,
    };
  });

  // Batched physics-first hill detection across all destination legs in 1 single Open-Meteo request
  // (avoids rate-limiting / silent null failures from rapid per-leg sequential calls)
  const destLegCount = isRound ? Math.max(0, upgradedLegs.length - 1) : upgradedLegs.length;
  let isHillStation = false;
  let maxElevationM = null;
  let maxClimbM = null;
  const hillStopNames = [];

  if (typeof fetch === 'function' && destLegCount > 0) {
    const legSlices = [];
    const batchLats = [];
    const batchLngs = [];

    for (let i = 0; i < destLegCount; i++) {
      const leg = upgradedLegs[i];
      const pts = Array.isArray(leg?.approachCoords) ? leg.approachCoords : [];
      if (pts.length < 2) continue;
      const startIdx = batchLats.length;
      for (const pt of pts) {
        if (!Array.isArray(pt) || pt.length < 2) continue;
        batchLngs.push(Number(pt[0]).toFixed(4));
        batchLats.push(Number(pt[1]).toFixed(4));
      }
      const endIdx = batchLats.length;
      if (endIdx - startIdx >= 2) {
        legSlices.push({ leg, startIdx, endIdx });
      }
    }

    if (batchLats.length >= 2) {
      try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
        const elevRes = await fetch(
          `https://api.open-meteo.com/v1/elevation?latitude=${batchLats.join(',')}&longitude=${batchLngs.join(',')}`,
          { signal: controller?.signal }
        );
        if (timer) clearTimeout(timer);
        if (elevRes.ok) {
          const elevData = await elevRes.json();
          const allElevs = Array.isArray(elevData?.elevation) ? elevData.elevation.map(Number) : [];
          for (const slice of legSlices) {
            const elevs = allElevs.slice(slice.startIdx, slice.endIdx).filter((v) => Number.isFinite(v));
            if (elevs.length < 2) continue;
            const destElev = Math.round(elevs[elevs.length - 1]);
            const minApproach = Math.round(Math.min(...elevs.slice(0, -1)));
            const climb = Math.max(0, destElev - minApproach);
            if (destElev >= 1050 || (destElev >= 600 && climb >= 250)) {
              isHillStation = true;
              maxElevationM = maxElevationM === null ? destElev : Math.max(maxElevationM, destElev);
              maxClimbM = maxClimbM === null ? climb : Math.max(maxClimbM, climb);
              if (slice.leg.toText) hillStopNames.push(slice.leg.toText);
            }
          }
        }
      } catch (_) {
        // Fallback safely to coordinate geofence & keyword matching in getHillChargeForRoute
      }
    }
  }

  const finalResult = {
    ...data,
    legs: upgradedLegs,
    plazas: upgradedPlazas,
    plazaCount: upgradedPlazas.length,
    crossesStates: Array.from(upgradedStates),
    isMultiStop: true,
    isHillStation,
    hillElevationM: maxElevationM,
    hillClimbM: maxClimbM,
    hillStopNames,
    routeLabel: `${validStops.length}-Stop ${isRound ? 'Loop' : 'Route'} (${upgradedLegs.length} Legs)`,
    alternatives: [],
  };

  if (!finalResult.isApproxFallback) {
    writeCachedRoute(cacheKey, finalResult);
  }
  return finalResult;
}

/**
 * Calculates itemized per-leg NHAI FASTag tolls across a multi-stop route,
 * preserving repeated crossings of the same plaza on different days/legs.
 */
export function calculateMultiStopToll({
  legs = [],
  vehicleNameOrId = '',
  days = 1,
  isApproxFallback = false,
} = {}) {
  const tollClass = getNhaiTollClass(vehicleNameOrId);
  const safeDays = Math.max(1, Number(days) || 1);
  const within24h = safeDays <= 1;

  if (!Array.isArray(legs) || legs.length === 0) {
    return {
      verified: false,
      isMultiStop: true,
      exactToll: 0,
      singleWayToll: 0,
      totalCrossings: 0,
      plazaCount: 0,
      plazaNames: [],
      plazaBreakdown: [],
      legBreakdowns: [],
      tollClass: tollClass.key,
      tollClassLabel: tollClass.label,
      returnRule: 'Unverified route — pay as per slip',
    };
  }

  let exactToll = 0;
  let totalCrossings = 0;
  const seenCounts = new Map();
  const flatBreakdown = [];
  const legBreakdowns = [];
  const tollAuditWarnings = [];

  // Plazas that Google Routes IN_FASTAG does not track (local municipal/forest fees & private NICE Rd).
  // Note: Chennai Bypass (Vanagaram ₹55 & Surapattu ₹75) IS tracked by Google IN_FASTAG (verified ₹130 total).
  const isGoogleFastagExcludedPlaza = (plaza) => {
    const id = String(plaza?.id || '').toLowerCase();
    return (
      id === 'nice-road-blr' ||
      /(munc|municipal|forest|check-post|entry)/.test(id)
    );
  };

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const legPlazas = Array.isArray(leg?.plazas) ? leg.plazas : [];
    const legItems = [];
    let legToll = 0;
    let legCarSingleSum = 0;
    let legFastagCarSingleSum = 0;
    let legExpectedGoogleCarSum = 0;
    let legHasExcludedPlaza = false;
    let legHasReturn24hDiscount = false;

    for (const plaza of legPlazas) {
      const rateObj = plaza?.rates?.[tollClass.key] || plaza?.rates?.car;
      if (!rateObj) continue;
      const carSingle = Number(plaza?.rates?.car?.single) || 0;
      legCarSingleSum += carSingle;
      if (isGoogleFastagExcludedPlaza(plaza)) {
        legHasExcludedPlaza = true;
      } else {
        legFastagCarSingleSum += carSingle;
        legExpectedGoogleCarSum += Number(plaza?.googleCarSingle) || carSingle;
      }
      const s = Number(rateObj.single) || 0;
      const r24 = Number(rateObj.return24h) || Math.round((s * 1.5) / 5) * 5;
      const prevCount = seenCounts.get(plaza.id) || 0;
      const isReturn24hLeg = within24h && prevCount % 2 === 1;
      if (isReturn24hLeg) legHasReturn24hDiscount = true;
      const applied = isReturn24hLeg ? Math.max(0, r24 - s) : s;
      seenCounts.set(plaza.id, prevCount + 1);

      legToll += applied;
      exactToll += applied;
      totalCrossings += 1;

      const item = {
        id: `${plaza.id}-leg${i}`,
        plazaId: plaza.id,
        name: plaza.name,
        highway: plaza.highway || '',
        approxKmInLeg: plaza.approxKmInLeg || null,
        single: s,
        return24h: r24,
        applied,
        legIndex: i,
        legLabel: `Leg ${i + 1}: ${String(leg.fromText || '').split(',')[0]} ➔ ${String(leg.toText || '').split(',')[0]}`,
      };
      legItems.push(item);
      flatBreakdown.push(item);
    }

    // Bidirectional Live Google Routes IN_FASTAG cross-check guard:
    // 1. Underbilling guard (carGap > ₹20): add class-scaled adjustment for newly commissioned / unlisted plazas.
    // 2. Overbilling guard (overcharge > ₹15 on pure single-pass FASTag legs): auto-reconcile down to live
    //    Google IN_FASTAG so stale JSON rates never overcharge customers, and log a tollAuditWarning.
    const googleLegCar = Number(leg?.googleFastagCarToll) || 0;
    const carGap = googleLegCar - legExpectedGoogleCarSum;
    if (googleLegCar > 0 && carGap > 20) {
      const classMult = tollClass.key === 'bus' ? 3.38 : tollClass.key === 'lcv' ? 1.62 : 1;
      const adjSingle = Math.max(5, Math.round((carGap * classMult) / 5) * 5);
      const adjRet = Math.max(5, Math.round((adjSingle * 1.5) / 5) * 5);
      legToll += adjSingle;
      exactToll += adjSingle;
      totalCrossings += 1;
      const adjItem = {
        id: `google-fastag-adj-leg${i}`,
        plazaId: 'google-fastag-adj',
        name: 'Additional NHAI Plaza (Google FASTag Sync)',
        highway: leg.summary || 'NHAI Highway',
        approxKmInLeg: null,
        single: adjSingle,
        return24h: adjRet,
        applied: adjSingle,
        legIndex: i,
        legLabel: `Leg ${i + 1}: ${String(leg.fromText || '').split(',')[0]} ➔ ${String(leg.toText || '').split(',')[0]}`,
      };
      legItems.push(adjItem);
      flatBreakdown.push(adjItem);
      tollAuditWarnings.push({
        legIndex: i,
        type: 'UNDERCHARGE_RECONCILED',
        googleLegCar,
        jsonFastagCar: legFastagCarSingleSum,
        diff: carGap,
        plazas: legPlazas.map((p) => p.id),
      });
    } else if (
      googleLegCar > 0 &&
      !legHasExcludedPlaza &&
      !legHasReturn24hDiscount &&
      legFastagCarSingleSum - googleLegCar > 15
    ) {
      // Diagnostic warning only — never auto-subtract real verified NHAI plazas
      // (Google IN_FASTAG omits some active NHAI plazas like Merlapaka NH-71 & Chennai Bypass).
      tollAuditWarnings.push({
        legIndex: i,
        type: 'OVERCHARGE_DRIFT',
        googleLegCar,
        jsonFastagCar: legFastagCarSingleSum,
        diff: googleLegCar - legFastagCarSingleSum,
        plazas: legPlazas.map((p) => p.id),
      });
    } else if (leg?.hasTollRoadStep && legPlazas.length === 0 && googleLegCar === 0) {
      tollAuditWarnings.push({
        legIndex: i,
        type: 'UNPRICED_TOLL_ROAD',
        googleLegCar: 0,
        jsonFastagCar: 0,
        diff: 0,
        plazas: [],
        note: `Google flagged ${leg.tollRoadStepCount || 1} toll-road step(s) on Leg ${i + 1} with ₹0 priced`,
      });
    }

    legBreakdowns.push({
      legIndex: i,
      fromShort: String(leg.fromText || '').split(',')[0].trim(),
      toShort: String(leg.toText || '').split(',')[0].trim(),
      km: leg.km || 0,
      plazaCount: legItems.length,
      legToll,
      plazas: legItems,
    });
  }

  // Corridor fallback: ONLY when route geometry is unavailable (e.g. offline Haversine fallback),
  // resolve verified NHAI plazas from KNOWN_DESTINATIONS across stops on Chennai-origin multi-stop trips.
  // Never invent corridor tolls over a real routed polyline (Google Routes / OSRM / Valhalla) that genuinely
  // used toll-free state/local roads.
  const hasRealRouteGeometry =
    !isApproxFallback &&
    legs.some(
      (l) =>
        !l?.isApproxFallback &&
        (l?.googleFastagCarToll !== undefined ||
          l?.hasTollRoadStep !== undefined ||
          (Array.isArray(l?.approachCoords) && l.approachCoords.length >= 2) ||
          Boolean(l?.summary))
    );
  let isCorridorFallback = false;

  if (!hasRealRouteGeometry && totalCrossings === 0 && isChennaiOrigin(legs[0]?.fromText || '')) {
    const uniquePlazaIds = [];
    const seenIds = new Set();
    const corridorFamilies = new Set();
    for (const leg of legs) {
      if (isChennaiOrigin(leg?.toText || '')) continue;
      const matched = matchKnownDestination(leg?.toText || '');
      if (matched?.plazaIds?.length) {
        const family = String(matched.corridor || matched.name || '').split('_')[0];
        if (family) corridorFamilies.add(family);
        for (const pid of matched.plazaIds) {
          if (!seenIds.has(pid)) {
            seenIds.add(pid);
            uniquePlazaIds.push(pid);
          }
        }
      }
    }
    if (uniquePlazaIds.length > 0) {
      const fallbackPlazas = resolvePlazasByIds(uniquePlazaIds);
      const lastTo = String(legs[legs.length - 1]?.toText || '');
      const firstFrom = String(legs[0]?.fromText || '');
      const isRoundLoop =
        isChennaiOrigin(lastTo) ||
        (firstFrom && lastTo && firstFrom.split(',')[0].trim().toLowerCase() === lastTo.split(',')[0].trim().toLowerCase());
      // Multi-corridor triangular loops (e.g. Kanchipuram NH-48 + Mahabalipuram ECR) exit on one
      // corridor and return on another, so each corridor's plaza is crossed once (single-way), not both ways.
      const chargeBothWays = isRoundLoop && corridorFamilies.size <= 1;

      for (const plaza of fallbackPlazas) {
        const rateObj = plaza?.rates?.[tollClass.key] || plaza?.rates?.car;
        if (!rateObj) continue;
        const s = Number(rateObj.single) || 0;
        const r24 = Number(rateObj.return24h) || Math.round((s * 1.5) / 5) * 5;
        const applied = !chargeBothWays ? s : within24h ? r24 : s * 2;
        exactToll += applied;
        totalCrossings += chargeBothWays ? 2 : 1;
        flatBreakdown.push({
          id: `${plaza.id}-corridor`,
          plazaId: plaza.id,
          name: plaza.name,
          highway: plaza.highway || '',
          approxKmInLeg: null,
          single: s,
          return24h: r24,
          applied,
          legIndex: 0,
          legLabel: chargeBothWays ? `${plaza.name} (Both Ways)` : plaza.name,
        });
      }
      if (flatBreakdown.length > 0) {
        isCorridorFallback = true;
        // Clear empty per-leg breakdowns so the UI renders flatBreakdown instead of contradicting ₹0 legs
        legBreakdowns.length = 0;
      }
    }
  }

  const hasUnpricedTollRoad = tollAuditWarnings.some((w) => w.type === 'UNPRICED_TOLL_ROAD');
  const tollConfidence = hasUnpricedTollRoad ? 'NEEDS_REVIEW' : isCorridorFallback ? 'ESTIMATED' : 'VERIFIED';

  return {
    verified: totalCrossings > 0,
    tollConfidence,
    isCorridorFallback,
    isMultiStop: true,
    exactToll,
    singleWayToll: exactToll,
    totalCrossings,
    plazaCount: totalCrossings,
    plazaNames: flatBreakdown.map((p) => p.name),
    plazaBreakdown: flatBreakdown,
    legBreakdowns,
    tollClass: tollClass.key,
    tollClassLabel: tollClass.label,
    tollAuditWarnings,
    returnRule: safeDays > 1 ? `${safeDays}-Day Per-Leg FASTag` : '24h Multi-Stop FASTag',
  };
}

/**
 * Formats realistic leg travel duration, applying 80 km/h speed-governed scaling
 * for commercial Tempo Travellers, Urbania, and Mini Buses.
 */
export function formatRealisticLegDuration(durationMinutes = 0, km = 0, isHeavyVehicle = false) {
  let mins = Math.max(10, Number(durationMinutes) || Math.round(((Number(km) || 0) / 55) * 60));
  if (isHeavyVehicle) {
    const governedMins = Math.round(((Number(km) || 0) / 52) * 60);
    mins = Math.max(Math.round(mins * 1.25), governedMins);
  }
  const rounded = Math.round(mins / 5) * 5;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h <= 0) return `~${m} min`;
  if (m === 0) return `~${h} hr${h > 1 ? 's' : ''}`;
  return `~${h}h ${m}m`;
}

function computeRealisticMinutes(
  durationMinutes = 0,
  km = 0,
  { isHeavyVehicle = false, isHillStation = false, isAirportCity = false } = {}
) {
  const safeKm = Math.max(0, Number(km) || 0);
  const rawMins = Number(durationMinutes);
  let mins;

  if (Number.isFinite(rawMins) && rawMins > 0) {
    mins = rawMins;
  } else if (safeKm > 0) {
    const avgSpeedKmh = isAirportCity ? 28 : isHillStation ? 48 : 55;
    mins = Math.round((safeKm / avgSpeedKmh) * 60);
  } else {
    return 0;
  }

  const floorMins = isAirportCity ? 15 : 10;
  mins = Math.max(floorMins, mins);

  if (isHeavyVehicle) {
    if (isAirportCity) {
      mins = Math.round(mins * 1.15);
    } else {
      const governedMins = Math.round((safeKm / 52) * 60);
      mins = Math.max(Math.round(mins * 1.25), governedMins);
    }
  }

  return Math.max(floorMins, Math.round(mins / 5) * 5);
}

function formatRoundedDurationMinutes(roundedMins) {
  const h = Math.floor(roundedMins / 60);
  const m = roundedMins % 60;
  if (h <= 0) return `~${m} min`;
  if (m === 0) return `~${h} hr${h > 1 ? 's' : ''}`;
  return `~${h}h ${m}m`;
}

/**
 * Estimates realistic approximate driving time across all BookingEngine modes:
 * - Outstation Round Trip (single stop): "~6 hrs each way"
 * - Outstation One-Way Drop (single stop): "~6 hrs drive"
 * - Outstation Multi-Stop: sums per-leg realistic durations -> "~15h 20m total drive"
 * - Airport Transfer (city <=50 km or highway >50 km): strictly passenger leg -> "~30 min drive" / "~2h 20m drive"
 */
export function estimateTripDrivingTime({
  durationMinutes = null,
  oneWayKm = 0,
  legs = null,
  tripType = 'round',
  isMultiStop = false,
  isAirport = false,
  isHeavyVehicle = false,
  isHillStation = false,
} = {}) {
  if (isMultiStop && Array.isArray(legs) && legs.length >= 2) {
    const totalMins = legs.reduce((sum, leg) => {
      return (
        sum +
        computeRealisticMinutes(leg?.durationMinutes, leg?.km, {
          isHeavyVehicle,
          isHillStation: false,
          isAirportCity: false,
        })
      );
    }, 0);
    if (totalMins <= 0) return null;
    const rounded = Math.round(totalMins / 5) * 5;
    const formatted = formatRoundedDurationMinutes(rounded);
    return {
      minutes: rounded,
      formatted,
      label: `${formatted} total drive`,
    };
  }

  const safeOneWayKm = Math.max(0, Number(oneWayKm) || 0);
  const hasRawDuration = Number.isFinite(Number(durationMinutes)) && Number(durationMinutes) > 0;
  if (safeOneWayKm <= 0 && !hasRawDuration) return null;

  const isAirportCity = Boolean(isAirport && safeOneWayKm > 0 && safeOneWayKm <= 50);
  const rounded = computeRealisticMinutes(durationMinutes, safeOneWayKm, {
    isHeavyVehicle,
    isHillStation: Boolean(isHillStation && !isAirportCity),
    isAirportCity,
  });
  if (rounded <= 0) return null;

  const formatted = formatRoundedDurationMinutes(rounded);
  const isRoundSingle = !isAirport && String(tripType || 'round').toLowerCase().includes('round');
  return {
    minutes: rounded,
    formatted,
    label: isRoundSingle ? `${formatted} each way` : `${formatted} drive`,
  };
}

/**
 * Zero-cost Google Maps multi-stop deep link for visual route preview.
 */
export function buildGoogleMapsMultiStopUrl(originText = 'Chennai', stops = [], tripType = 'round') {
  const cleanOrigin = String(originText || 'Chennai').trim() || 'Chennai';
  const cleanStops = (Array.isArray(stops) ? stops : [])
    .map((s) => String(typeof s === 'string' ? s : s?.text || '').trim())
    .filter(Boolean);
  if (cleanStops.length === 0) return '';

  const isRound = String(tripType || 'round').toLowerCase().includes('round');
  const params = new URLSearchParams({
    api: '1',
    origin: cleanOrigin,
    travelmode: 'driving',
  });

  if (isRound) {
    params.set('destination', cleanOrigin);
    params.set('waypoints', cleanStops.join('|'));
  } else {
    params.set('destination', cleanStops[cleanStops.length - 1]);
    if (cleanStops.length > 1) {
      params.set('waypoints', cleanStops.slice(0, -1).join('|'));
    }
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Legacy wrapper preserved for callers migrating to calculateExactRouteToll.
 * Returns verified exactToll in estimatedToll when verified, or 0 when unverified.
 */
export function estimateRouteToll(opts = {}) {
  const res = calculateExactRouteToll(opts);
  return {
    ...res,
    estimatedToll: res.verified ? res.exactToll : 0,
    isEstimated: !res.verified,
  };
}

/**
 * One-way drops are strictly limited to cars up to 7 passenger seats
 * (Sedan 4+1, Ertiga 6+1, Innova / Innova Crysta 7+1).
 * Larger vehicles (Tempo Traveller, Force Urbania, Mini Bus) cannot return empty.
 */
export const ONE_WAY_INELIGIBLE_MESSAGE =
  'One-way is for cars up to 7 seaters only. Tempo Traveller, Force Urbania & Mini Bus require Round Trip.';

export { isVehicleEligibleForOneWay } from './vehicleEligibility.js';
