import { getVehiclePermitCategory } from './masterTariff.js';
import {
  MEDAVAKKAM_GARAGE_COORDS,
  MAA_AIRPORT_COORDS,
  DEFAULT_LEG1_GARAGE_TO_MAA_KM,
  matchKnownChennaiAirportPlace,
  estimateShortRoadKm,
} from './airportTransferFare.js';
import nhaiTollData from '../data/nhaiTollPlazas.json' with { type: 'json' };

const PLAZA_BY_ID = new Map((nhaiTollData?.plazas || []).map((p) => [p.id, p]));
const ALL_PLAZAS = nhaiTollData?.plazas || [];
const MATCH_RADIUS_METERS = 500;

const STATE_CHECKPOST_ANCHORS = [
  { state: 'PY', name: 'Kalapet / Kanagachettykulam (ECR)', lat: 12.0355, lng: 79.858, radiusMeters: 3000 },
  { state: 'PY', name: 'Gorimedu (Tindivanam Rd)', lat: 11.9645, lng: 79.796, radiusMeters: 2500 },
  { state: 'PY', name: 'Madagadipet (Villupuram Rd)', lat: 11.926, lng: 79.631, radiusMeters: 2500 },
  { state: 'PY', name: 'Kanniyakoil / Mullodai (Cuddalore Rd)', lat: 11.8165, lng: 79.787, radiusMeters: 2500 },
  { state: 'PY', name: 'Puducherry (Kalapet / Gorimedu)', lat: 11.935, lng: 79.83, radiusMeters: 5000 },
  { state: 'PY', name: 'Karaikal Border', lat: 10.9254, lng: 79.838, radiusMeters: 4500 },
  { state: 'AP', name: 'Tada / Sullurpeta Border (NH 16)', lat: 13.536, lng: 80.025, radiusMeters: 4000 },
  { state: 'AP', name: 'Chittoor / Palamaner Border', lat: 13.217, lng: 79.1, radiusMeters: 6000 },
  { state: 'AP', name: 'Renigunta / Tirupati Border', lat: 13.38, lng: 79.58, radiusMeters: 5000 },
  { state: 'KA', name: 'Attibele / Hosur Border (NH 44)', lat: 12.778, lng: 77.77, radiusMeters: 3500 },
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

function matchPlazasAlongRoute(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
  const matched = [];
  for (const plaza of ALL_PLAZAS) {
    let minDist = Infinity;
    let bestIdx = -1;
    for (let i = 0; i < coordinates.length - 1; i++) {
      const [aLng, aLat] = coordinates[i];
      const [bLng, bLat] = coordinates[i + 1];
      const minLat = Math.min(aLat, bLat) - 0.02;
      const maxLat = Math.max(aLat, bLat) + 0.02;
      const minLng = Math.min(aLng, bLng) - 0.02;
      const maxLng = Math.max(aLng, bLng) + 0.02;
      if (plaza.lat < minLat || plaza.lat > maxLat || plaza.lng < minLng || plaza.lng > maxLng) continue;
      const d = pointToSegmentDistanceMeters(plaza.lat, plaza.lng, aLat, aLng, bLat, bLng);
      if (d < minDist) {
        minDist = d;
        bestIdx = i;
      }
    }
    if (minDist <= (plaza.matchRadiusMeters || MATCH_RADIUS_METERS) && bestIdx >= 0) {
      matched.push({ plaza, segmentIndex: bestIdx });
    }
  }
  matched.sort((a, b) => a.segmentIndex - b.segmentIndex);
  return matched.map((m) => m.plaza);
}

function detectRouteStateAndCheckpost(coordinates) {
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

function inferRouteLabel(plazas, entryCheckpost, candidate = null) {
  const ids = new Set(plazas.map((p) => p.id));
  if (ids.has('akkarai-ecr') || entryCheckpost?.includes('ECR')) return 'Via ECR (East Coast Road)';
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

  // Sample up to 10 points along the final ~30 km of the route (plus destination)
  // to measure steep ghat climb into the destination without flagging gradual plateaus like Bangalore/Hosur.
  const n = coordinates.length;
  const sampleIndices = new Set();
  const tailStartIdx = Math.max(0, n - Math.max(2, Math.ceil(n * 0.25)));
  const step = Math.max(1, Math.floor((n - 1 - tailStartIdx) / 8));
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
    const hillClimbM = Math.round(Math.max(destElevationM - minApproachM, maxApproachM - minApproachM));

    // True hill station / ghat climb:
    // 1. High-altitude hill station (> 1,050 m; excludes Bangalore ~910 m & Hosur ~880 m)
    // 2. Or steep ghat climb (>= 250 m climb in approach) reaching >= 600 m (catches Yelagiri ~843 m, Javadi ~742 m, Tirumala ~853 m)
    const isHillStation =
      destElevationM >= 1050 ||
      (destElevationM >= 600 && hillClimbM >= 250);

    return {
      isHillStation,
      hillElevationM: destElevationM,
      hillClimbM,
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

async function geocodePlaceClient(query) {
  const clean = String(query || '').trim();
  if (!clean || typeof fetch !== 'function') return null;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q=${encodeURIComponent(clean)}`,
      { signal: controller?.signal }
    );
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data[0]?.lat && data[0]?.lon) {
      const lat = Number(data[0].lat);
      const lng = Number(data[0].lon);
      if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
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
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson&alternatives=true`;
    const res = await fetch(osrmUrl, { signal: controller?.signal });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const evaluated = evaluateOsrmCandidates(data?.routes || []);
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
  tirupati: { name: 'Tirupati Balaji', oneWayKm: 135, roundTripKm: 270, stateCode: 'AP', defaultDays: 1, corridor: 'nh16_tirupati', plazaIds: ['pattaraiperumbudur', 'sv-puram-tirupati'] },
  tirumala: { name: 'Tirumala Hills', oneWayKm: 155, roundTripKm: 310, stateCode: 'AP', defaultDays: 1, corridor: 'nh16_tirupati', plazaIds: ['pattaraiperumbudur', 'sv-puram-tirupati'] },
  srikalahasti: { name: 'Srikalahasti Temple', oneWayKm: 115, roundTripKm: 230, stateCode: 'AP', defaultDays: 1, corridor: 'nh16_tirupati', plazaIds: ['nallur', 'sullurpeta'] },
  kanipakam: { name: 'Kanipakam Vinayaka', oneWayKm: 165, roundTripKm: 330, stateCode: 'AP', defaultDays: 1, corridor: 'nh48_vellore', plazaIds: ['nemili-sriperumbudur', 'chennasamudram'] },
  pondicherry: { name: 'Pondicherry & Auroville', oneWayKm: 151, roundTripKm: 302, stateCode: 'PY', crossesStates: ['PY'], entryCheckpost: 'Kalapet / Kanagachettykulam (ECR)', routeLabel: 'Via ECR (East Coast Road)', defaultDays: 1, corridor: 'ecr_coastal', plazaIds: ['akkarai-ecr'] },
  puducherry: { name: 'Pondicherry & Auroville', oneWayKm: 151, roundTripKm: 302, stateCode: 'PY', crossesStates: ['PY'], entryCheckpost: 'Kalapet / Kanagachettykulam (ECR)', routeLabel: 'Via ECR (East Coast Road)', defaultDays: 1, corridor: 'ecr_coastal', plazaIds: ['akkarai-ecr'] },
  auroville: { name: 'Auroville & Pondicherry', oneWayKm: 145, roundTripKm: 290, stateCode: 'PY', crossesStates: ['PY'], entryCheckpost: 'Kalapet / Kanagachettykulam (ECR)', routeLabel: 'Via ECR (East Coast Road)', defaultDays: 1, corridor: 'ecr_coastal', plazaIds: ['akkarai-ecr'] },
  thiruvannamalai: { name: 'Thiruvannamalai Girivalam', oneWayKm: 195, roundTripKm: 390, stateCode: 'TN', defaultDays: 1, corridor: 'nh32_tindivanam', plazaIds: ['paranur', 'athur'] },
  tiruvannamalai: { name: 'Thiruvannamalai Girivalam', oneWayKm: 195, roundTripKm: 390, stateCode: 'TN', defaultDays: 1, corridor: 'nh32_tindivanam', plazaIds: ['paranur', 'athur'] },
  kanchipuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kancheepuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kanchi: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kanchepuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kanjipuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  kanhipuram: { name: 'Kanchipuram Temples', oneWayKm: 75, roundTripKm: 150, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  vellore: { name: 'Vellore Golden Temple & CMC', oneWayKm: 140, roundTripKm: 280, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_vellore', plazaIds: ['nemili-sriperumbudur', 'chennasamudram'] },
  sholingur: { name: 'Sholingur Narasimhar', oneWayKm: 110, roundTripKm: 220, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_kanchi', plazaIds: ['nemili-sriperumbudur'] },
  mahabalipuram: { name: 'Mahabalipuram Shore', oneWayKm: 55, roundTripKm: 110, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'ecr_short', plazaIds: ['akkarai-ecr'] },
  mamallapuram: { name: 'Mahabalipuram Shore', oneWayKm: 55, roundTripKm: 110, minDailyKm: 250, stateCode: 'TN', defaultDays: 1, corridor: 'ecr_short', plazaIds: ['akkarai-ecr'] },

  // Dharmapuri / Krishnagiri / Hogenakkal / Salem / Hills
  hogenakkal: { name: 'Hogenakkal Water Falls', oneWayKm: 327, roundTripKm: 654, stateCode: 'TN', defaultDays: 1, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri'] },
  dharmapuri: { name: 'Dharmapuri', oneWayKm: 295, roundTripKm: 590, stateCode: 'TN', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri'] },
  krishnagiri: { name: 'Krishnagiri', oneWayKm: 255, roundTripKm: 510, stateCode: 'TN', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri'] },
  hosur: { name: 'Hosur', oneWayKm: 305, roundTripKm: 610, stateCode: 'TN', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri'] },
  yelagiri: { name: 'Yelagiri Hills', oneWayKm: 230, roundTripKm: 460, stateCode: 'TN', defaultDays: 2, corridor: 'nh48_vellore', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda'] },
  yercaud: { name: 'Yercaud Hills', oneWayKm: 365, roundTripKm: 730, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_salem', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti'] },
  salem: { name: 'Salem', oneWayKm: 340, roundTripKm: 680, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_salem', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti'] },
  'kolli hills': { name: 'Kolli Hills', oneWayKm: 375, roundTripKm: 750, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_salem', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti'] },

  // Delta / Trichy / South TN
  chidambaram: { name: 'Chidambaram Natarajar', oneWayKm: 230, roundTripKm: 460, stateCode: 'TN', crossesStates: ['PY'], entryCheckpost: 'Kalapet / Kanagachettykulam (ECR)', routeLabel: 'Via ECR (East Coast Road)', defaultDays: 1, corridor: 'ecr_coastal', plazaIds: ['akkarai-ecr', 'morattandi'] },
  thirukadaiyur: { name: 'Thirukadaiyur Temple', oneWayKm: 275, roundTripKm: 550, stateCode: 'TN', crossesStates: ['PY'], entryCheckpost: 'Kalapet / Kanagachettykulam (ECR)', routeLabel: 'Via ECR (East Coast Road)', defaultDays: 1, corridor: 'ecr_coastal', plazaIds: ['akkarai-ecr', 'morattandi'] },
  kumbakonam: { name: 'Kumbakonam Navagraha', oneWayKm: 310, roundTripKm: 620, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi'] },
  navagraha: { name: 'Kumbakonam Navagraha', oneWayKm: 310, roundTripKm: 620, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi'] },
  thanjavur: { name: 'Thanjavur Brihadeeswarar', oneWayKm: 345, roundTripKm: 690, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'valavanthankottai'] },
  tanjore: { name: 'Thanjavur Brihadeeswarar', oneWayKm: 345, roundTripKm: 690, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'valavanthankottai'] },
  velankanni: { name: 'Velankanni Shrine', oneWayKm: 340, roundTripKm: 680, stateCode: 'TN', crossesStates: ['PY'], entryCheckpost: 'Kalapet / Kanagachettykulam (ECR)', routeLabel: 'Via ECR (East Coast Road)', defaultDays: 2, corridor: 'ecr_coastal', plazaIds: ['akkarai-ecr', 'morattandi'] },
  nagapattinam: { name: 'Nagapattinam', oneWayKm: 325, roundTripKm: 650, stateCode: 'TN', crossesStates: ['PY'], entryCheckpost: 'Kalapet / Kanagachettykulam (ECR)', routeLabel: 'Via ECR (East Coast Road)', defaultDays: 2, corridor: 'ecr_coastal', plazaIds: ['akkarai-ecr', 'morattandi'] },
  karaikal: { name: 'Karaikal', oneWayKm: 305, roundTripKm: 610, stateCode: 'PY', crossesStates: ['PY'], entryCheckpost: 'Kalapet / Kanagachettykulam (ECR)', routeLabel: 'Via ECR (East Coast Road)', defaultDays: 2, corridor: 'ecr_coastal', plazaIds: ['akkarai-ecr', 'morattandi'] },
  trichy: { name: 'Trichy Srirangam', oneWayKm: 332, roundTripKm: 664, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram'] },
  tiruchirappalli: { name: 'Trichy Srirangam', oneWayKm: 332, roundTripKm: 664, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram'] },
  madurai: { name: 'Madurai Meenakshi', oneWayKm: 462, roundTripKm: 924, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti'] },
  dindigul: { name: 'Dindigul', oneWayKm: 425, roundTripKm: 850, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti'] },
  palani: { name: 'Palani Murugan', oneWayKm: 485, roundTripKm: 970, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti'] },
  rameswaram: { name: 'Rameswaram Jyotirlinga', oneWayKm: 559, roundTripKm: 1118, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'paramakudi-bogalur'] },
  kanyakumari: { name: 'Kanyakumari', oneWayKm: 705, roundTripKm: 1410, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur', 'nanguneri'] },
  tirunelveli: { name: 'Tirunelveli', oneWayKm: 625, roundTripKm: 1250, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur'] },
  tiruchendur: { name: 'Tiruchendur Murugan', oneWayKm: 625, roundTripKm: 1250, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur'] },
  nagercoil: { name: 'Nagercoil', oneWayKm: 690, roundTripKm: 1380, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur', 'nanguneri'] },
  thoothukudi: { name: 'Thoothukudi (Tuticorin)', oneWayKm: 605, roundTripKm: 1210, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur'] },
  tuticorin: { name: 'Thoothukudi (Tuticorin)', oneWayKm: 605, roundTripKm: 1210, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam', 'salaipudur'] },
  courtallam: { name: 'Courtallam Waterfalls', oneWayKm: 605, roundTripKm: 1210, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam'] },
  kutralam: { name: 'Courtallam Waterfalls', oneWayKm: 605, roundTripKm: 1210, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_kanyakumari', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam'] },
  karaikudi: { name: 'Karaikudi Chettinad', oneWayKm: 415, roundTripKm: 830, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram'] },

  // West TN & Hill Stations
  coimbatore: { name: 'Coimbatore Isha Yoga', oneWayKm: 505, roundTripKm: 1010, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur'] },
  erode: { name: 'Erode', oneWayKm: 405, roundTripKm: 810, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_salem', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham'] },
  tirupur: { name: 'Tiruppur', oneWayKm: 455, roundTripKm: 910, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam'] },
  karur: { name: 'Karur', oneWayKm: 390, roundTripKm: 780, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_trichy', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'manavasi'] },
  pollachi: { name: 'Pollachi & Topslip', oneWayKm: 540, roundTripKm: 1080, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur'] },
  valparai: { name: 'Valparai Hills', oneWayKm: 600, roundTripKm: 1200, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur'] },
  ooty: { name: 'Ooty Nilgiris', oneWayKm: 555, roundTripKm: 1110, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam'] },
  coonoor: { name: 'Coonoor Nilgiris', oneWayKm: 535, roundTripKm: 1070, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam'] },
  kodaikanal: { name: 'Kodaikanal Hills', oneWayKm: 528, roundTripKm: 1056, stateCode: 'TN', defaultDays: 3, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'pudupatti-kodai'] },
  theni: { name: 'Theni', oneWayKm: 510, roundTripKm: 1020, stateCode: 'TN', defaultDays: 2, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'pudupatti-kodai'] },

  // Interstate: Karnataka, Kerala, Telangana/AP
  bangalore: { name: 'Bangalore / Bengaluru', oneWayKm: 346, roundTripKm: 692, stateCode: 'KA', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele'] },
  bengaluru: { name: 'Bangalore / Bengaluru', oneWayKm: 346, roundTripKm: 692, stateCode: 'KA', defaultDays: 2, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele'] },
  mysore: { name: 'Mysore Palace', oneWayKm: 480, roundTripKm: 960, stateCode: 'KA', defaultDays: 3, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele', 'kaniminike', 'ganangur'] },
  mysuru: { name: 'Mysore Palace', oneWayKm: 480, roundTripKm: 960, stateCode: 'KA', defaultDays: 3, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele', 'kaniminike', 'ganangur'] },
  coorg: { name: 'Coorg (Madikeri)', oneWayKm: 590, roundTripKm: 1180, stateCode: 'KA', defaultDays: 3, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele', 'kaniminike', 'ganangur'] },
  munnar: { name: 'Munnar Tea Hills', oneWayKm: 590, roundTripKm: 1180, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'pudupatti-kodai'] },
  thekkady: { name: 'Thekkady Periyar', oneWayKm: 595, roundTripKm: 1190, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'ponnambalapatti', 'pudupatti-kodai'] },
  kochi: { name: 'Kochi / Ernakulam', oneWayKm: 690, roundTripKm: 1380, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur', 'pampampallam', 'paliyekkara'] },
  cochin: { name: 'Kochi / Ernakulam', oneWayKm: 690, roundTripKm: 1380, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur', 'pampampallam', 'paliyekkara'] },
  wayanad: { name: 'Wayanad Hills', oneWayKm: 625, roundTripKm: 1250, stateCode: 'KL', defaultDays: 3, corridor: 'nh48_dharmapuri', plazaIds: ['nemili-sriperumbudur', 'chennasamudram', 'pallikonda', 'vaniyambadi', 'krishnagiri', 'attibele', 'kaniminike', 'ganangur'] },
  alleppey: { name: 'Alleppey Backwaters', oneWayKm: 740, roundTripKm: 1480, stateCode: 'KL', defaultDays: 4, corridor: 'nh32_coimbatore', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti', 'vaikuntham', 'vijayamangalam', 'kaniyur', 'pampampallam', 'paliyekkara', 'kumbalam'] },
  sabarimala: { name: 'Sabarimala Pilgrimage', oneWayKm: 650, roundTripKm: 1300, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam'] },
  nilakkal: { name: 'Sabarimala (Nilakkal)', oneWayKm: 650, roundTripKm: 1300, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam'] },
  pamba: { name: 'Sabarimala (Pamba)', oneWayKm: 650, roundTripKm: 1300, stateCode: 'KL', defaultDays: 3, corridor: 'nh32_madurai', plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'chittampatti', 'kappalur', 'etturvattam'] },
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
  coimbatore: 24,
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

export function matchKnownDestination(destinationText = '') {
  const raw = String(destinationText || '').toLowerCase().trim();
  if (!raw) return null;

  // Prefer longer keyword matches first (e.g. "thiruvannamalai" before "tiruvannamalai")
  const keys = Object.keys(KNOWN_DESTINATIONS).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (raw.includes(key)) {
      return { key, ...KNOWN_DESTINATIONS[key] };
    }
  }
  return null;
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
  return Math.max(10, Math.round(straightKm * 1.28));
}

// ── In-memory + sessionStorage cache for free routing responses ──
const routeMemoryCache = new Map();
const CACHE_PREFIX = 'kt_route_km_v4:';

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
 * Resolves exact one-way driving km with zero paid API calls:
 * 1. KNOWN_DESTINATIONS (for Chennai-area origins)
 * 2. sessionStorage / memory cache
 * 3. /api/route-distance (free OSRM / optional free ORS)
 * 4. Haversine × 1.28 fallback when coordinates exist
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
      alternatives: [],
    };
  }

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
      } else {
        params.set('originText', cleanOrigin);
      }
      if (destCoords) {
        params.set('destLat', String(destCoords.lat));
        params.set('destLng', String(destCoords.lng));
      } else {
        params.set('destText', cleanDest);
      }

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;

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
            source: data.source || 'osrm',
            routeLabel: data.routeLabel || null,
            crossesStates: Array.isArray(data.crossesStates) ? data.crossesStates : [],
            entryCheckpost: data.entryCheckpost || null,
            destCoords: data.destCoords || destCoords || null,
            isHillStation: Boolean(data.isHillStation),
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
export async function resolveAirportLoopDistance({ destText = '', destCoords = null } = {}) {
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

  const cacheKey = `airport_loop|${
    hasCoords
      ? `${Number(destCoords.lat).toFixed(3)},${Number(destCoords.lng).toFixed(3)}`
      : cleanDest.toLowerCase()
  }`;
  const cached = readCachedRoute(cacheKey);
  if (cached && Number(cached.totalGarageLoopKm) > 0) {
    return { ...cached, resolved: true, source: 'cache', matchedDest: matchedOutstation };
  }

  // 1. Server endpoint (/api/route-distance?airportLoop=1)
  if (typeof fetch === 'function') {
    try {
      const params = new URLSearchParams({ airportLoop: '1' });
      if (hasCoords) {
        params.set('destLat', String(destCoords.lat));
        params.set('destLng', String(destCoords.lng));
      } else {
        params.set('destText', cleanDest);
      }

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
      const res = await fetch(`/api/route-distance?${params.toString()}`, {
        signal: controller?.signal,
      });
      if (timer) clearTimeout(timer);

      if (res.ok) {
        const data = await res.json();
        if (data && Number(data.oneWayKm) > 0 && Number(data.totalGarageLoopKm) > 0) {
          const result = {
            resolved: true,
            oneWayKm: Math.round(Number(data.oneWayKm)),
            leg1GarageToAirportKm: Math.round(Number(data.leg1GarageToAirportKm || DEFAULT_LEG1_GARAGE_TO_MAA_KM)),
            leg2PassengerKm: Math.round(Number(data.leg2PassengerKm || data.oneWayKm)),
            leg3DropToGarageKm: Math.round(Number(data.leg3DropToGarageKm || 0)),
            totalGarageLoopKm: Math.round(Number(data.totalGarageLoopKm)),
            durationMinutes: data.durationMinutes || null,
            destCoords: data.destCoords || (hasCoords ? destCoords : null),
            plazas: Array.isArray(data.plazas) ? data.plazas : [],
            verified: Boolean(data.verified),
            source: data.source || 'osrm-loop',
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
        const loopCoordsStr = [
          `${MEDAVAKKAM_GARAGE_COORDS.lng},${MEDAVAKKAM_GARAGE_COORDS.lat}`,
          `${MAA_AIRPORT_COORDS.lng},${MAA_AIRPORT_COORDS.lat}`,
          `${resolvedDestCoords.lng},${resolvedDestCoords.lat}`,
          `${MEDAVAKKAM_GARAGE_COORDS.lng},${MEDAVAKKAM_GARAGE_COORDS.lat}`,
        ].join(';');
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
        const osrmRes = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${loopCoordsStr}?overview=full&geometries=geojson`,
          { signal: controller?.signal }
        );
        if (timer) clearTimeout(timer);

        if (osrmRes.ok) {
          const osrmData = await osrmRes.json();
          const route = osrmData?.routes?.[0];
          const legs = Array.isArray(route?.legs) ? route.legs : [];
          if (route && route.distance > 0 && legs.length >= 3) {
            const coords = route.geometry?.coordinates || [];
            const plazas = matchPlazasAlongRoute(coords);
            const { crossesStates, entryCheckpost } = detectRouteStateAndCheckpost(coords);
            const routeLabel = inferRouteLabel(plazas, entryCheckpost, route);
            const leg1 = Math.max(1, Math.round((legs[0]?.distance || 0) / 1000));
            const leg2 = Math.max(1, Math.round((legs[1]?.distance || 0) / 1000));
            const leg3 = Math.max(1, Math.round((legs[2]?.distance || 0) / 1000));
            const result = {
              resolved: true,
              oneWayKm: leg2,
              leg1GarageToAirportKm: leg1,
              leg2PassengerKm: leg2,
              leg3DropToGarageKm: leg3,
              totalGarageLoopKm: leg1 + leg2 + leg3,
              durationMinutes: Math.round((legs[1]?.duration || 0) / 60),
              destCoords: resolvedDestCoords,
              plazas,
              verified: plazas.length > 0,
              source: 'osrm-loop',
              routeLabel,
              crossesStates,
              entryCheckpost,
              alternatives: [],
            };
            writeCachedRoute(cacheKey, result);
            return { ...result, matchedDest: matchedOutstation };
          }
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
  nh32_tindivanam: { plazas: 2, car: 140, lcv: 230, bus: 480 },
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

  const cat = getVehiclePermitCategory(vehicleNameOrId);
  if (cat === 'tempo' || cat === 'coach') {
    return { key: 'lcv', label: 'Tempo / LCV (Class 2)' };
  }
  return { key: 'car', label: 'Car / SUV / MUV (Class 1)' };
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

  let resolvedPlazas = Array.isArray(plazas) && verified ? plazas : null;

  // Synchronous fallback for verified Chennai-area KNOWN_DESTINATIONS
  if (!resolvedPlazas && isChennaiOrigin(originText) && destinationText) {
    const matched = matchKnownDestination(destinationText);
    if (matched?.plazaIds) {
      resolvedPlazas = resolvePlazasByIds(matched.plazaIds);
    }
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
    const applied = !isRound ? s : within24h ? r24 : s * 2;
    singleWayToll += s;
    exactToll += applied;
    plazaBreakdown.push({
      id: plaza.id,
      name: plaza.name,
      highway: plaza.highway || '',
      single: s,
      return24h: r24,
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
