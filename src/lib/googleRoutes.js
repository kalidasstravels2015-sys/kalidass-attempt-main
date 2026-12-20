/**
 * Clean Google Routes API v2 Client — Kalidass Travels
 *
 * Replaces the 2,358-line OSRM / Nominatim / FOSSGIS Valhalla / NHAI-plaza maze
 * with a single, verified Google Routes API (directions/v2:computeRoutes) call.
 *
 * Security:
 *  - Server-side ONLY. Uses `GOOGLE_ROUTES_API_KEY` (never exposed to browser JS).
 */

import {
  matchPlazasAlongRoute,
  detectRouteStateAndCheckpost,
  inferRouteLabel,
  sampleClientTailApproach,
  buildGoogleMapsMultiStopUrl,
} from '../utils/routeDistanceAndToll.js';

const GOOGLE_ROUTES_ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Decodes an encoded Google polyline string into [lng, lat] pairs
 * compatible with matchPlazasAlongRoute() & detectRouteStateAndCheckpost().
 */
export function decodeGooglePolyline(encoded = '') {
  if (!encoded || typeof encoded !== 'string') return [];
  const coords = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let b;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = (result & 1) ? ~(result >> 1) : (result >> 1);
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = (result & 1) ? ~(result >> 1) : (result >> 1);
    lng += dlng;

    coords.push([lng / 1e5, lat / 1e5]);
  }
  return coords;
}

const HILL_KEYWORDS = [
  { pattern: /\b(ooty|udhagamandalam|coonoor|kotagiri|kothagiri|masinagudi|mudumalai|nilgiris)\b/i, name: 'Ooty / Nilgiris' },
  { pattern: /\b(kodaikanal|kodai|poombarai|mannavanur|vattakanal)\b/i, name: 'Kodaikanal' },
  { pattern: /\b(yercaud|shevaroy|shervaroy)\b/i, name: 'Yercaud' },
  { pattern: /\b(yelagiri|elagiri|athanavoor|nilavoor)\b/i, name: 'Yelagiri' },
  { pattern: /\b(munnar|devikulam|chinnakanal|marayoor)\b/i, name: 'Munnar' },
  { pattern: /\b(valparai|topslip)\b/i, name: 'Valparai' },
  { pattern: /\b(kolli\s*hills?|kolli\s*malai|kollimalai|semmedu)\b/i, name: 'Kolli Hills' },
  { pattern: /\b(coorg|madikeri|kodagu)\b/i, name: 'Coorg' },
  { pattern: /\b(wayanad|kalpetta)\b/i, name: 'Wayanad' },
  { pattern: /\b(thekkady|kumily|vagamon|idukki|peermade|kattappana|gavi)\b/i, name: 'Idukki / Thekkady' },
  { pattern: /\b(meghamalai|megamalai|sirumalai|pachamalai|javadi|jawadhu|kalrayan|manjolai|kurangani|bodimettu|kolukkumalai)\b/i, name: 'Ghat / Hill Station' },
  { pattern: /\b(sabarimala|pamba|nilakkal)\b/i, name: 'Sabarimala / Pamba' },
  { pattern: /\b(tirumala)\b/i, name: 'Tirumala Hills' },
  { pattern: /\b(srisailam|horsley\s*hills?|araku|lambasingi)\b/i, name: 'Andhra Ghat / Hill Station' },
  { pattern: /\b(chikmagalur|sakleshpur|kemmangundi|nandi\s*hills?|br\s*hills?|mm\s*hills?|male\s*mahadeshwara|agumbe|kudremukh)\b/i, name: 'Karnataka Hill Station' },
  { pattern: /\b(ponmudi|nelliyampathy)\b/i, name: 'Kerala Hill Station' },
];

const STATE_KEYWORDS = [
  {
    code: 'PY',
    pattern: /\b(pondicherry|puducherry|pondy|pondich\w*|puduch\w*|auroville|karaikal|yanam|mahe|kalapet|white\s*town)\b/i,
  },
  {
    code: 'AP',
    pattern: /\b(tirupati|tirumala|srikalahasti|kanipakam|nellore|chittoor|vijayawada|guntur|kadapa|kurnool|ongole|tada|sullurpeta|kona\s*falls|kailasakona|nagalapuram|puttur|narayanavanam|surutapalli|renigunta|andhra\s*pradesh)\b/i,
  },
  {
    code: 'KA',
    pattern: /\b(bangalore|bengaluru|mysore|mysuru|coorg|madikeri|mangalore|mangaluru|udupi|chikmagalur|hampi|belur|halebeedu|kolar|hoskote|attibele|electronic\s*city|whitefield|kempegowda|karnataka)\b/i,
  },
  {
    code: 'KL',
    pattern: /\b(kerala|kochi|cochin|ernakulam|trivandrum|thiruvananthapuram|munnar|alleppey|alappuzha|thekkady|kumily|wayanad|thrissur|guruvayur|kozhikode|calicut|palakkad|kottayam|varkala|kovalam|sabarimala|pamba|nilakkal|mookambika)\b/i,
  },
];

// Simple in-memory cache for Node / Astro dev server (Cloudflare uses caches.default on top)
const memCache = new Map();
const MEM_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

export function getGoogleRoutesApiKey(env = null) {
  const fromEnvObj = env && (env.GOOGLE_ROUTES_API_KEY || env.GOOGLE_MAPS_API_KEY);
  if (fromEnvObj) return String(fromEnvObj).trim();
  if (typeof process !== 'undefined' && process.env) {
    const fromProc = process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
    if (fromProc) return String(fromProc).trim();
  }
  return '';
}

function normalizePlaceAddress(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return 'Chennai, Tamil Nadu, India';
  if (/\bindia\b/i.test(clean)) return clean;
  return `${clean}, India`;
}

function toGoogleWaypoint(pt) {
  if (!pt) return { address: 'Chennai, Tamil Nadu, India' };
  if (typeof pt === 'string') return { address: normalizePlaceAddress(pt) };
  const lat = Number(pt.lat);
  const lng = Number(pt.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) > 0.1 && Math.abs(lng) > 0.1) {
    return {
      location: {
        latLng: { latitude: lat, longitude: lng },
      },
    };
  }
  return { address: normalizePlaceAddress(pt.text || pt.address || 'Chennai') };
}

function parseGoogleDurationMinutes(durationStr) {
  const m = String(durationStr || '').match(/^(\d+(?:\.\d+)?)s$/);
  if (!m) return 0;
  return Math.max(1, Math.round(Number(m[1]) / 60));
}

export function detectStatesFromText(texts = []) {
  const combined = texts.filter(Boolean).join(' | ');
  const found = [];
  for (const rule of STATE_KEYWORDS) {
    if (rule.pattern.test(combined)) found.push(rule.code);
  }
  return found;
}

export function detectHillFromText(texts = []) {
  const combined = texts.filter(Boolean).join(' | ');
  for (const rule of HILL_KEYWORDS) {
    if (rule.pattern.test(combined)) {
      return { isHillRoute: true, hillDestination: rule.name };
    }
  }
  return { isHillRoute: false, hillDestination: null };
}

async function callComputeRoutes(payload, apiKey, timeoutMs = DEFAULT_TIMEOUT_MS) {
  if (!apiKey) {
    throw new Error('GOOGLE_ROUTES_API_KEY is not configured');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(GOOGLE_ROUTES_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'routes.distanceMeters,routes.duration,routes.description,routes.travelAdvisory.tollInfo,routes.legs.distanceMeters,routes.legs.duration,routes.legs.startLocation,routes.legs.endLocation,routes.legs.polyline.encodedPolyline,routes.legs.travelAdvisory.tollInfo,routes.legs.steps.navigationInstruction',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Google Routes API ${res.status}: ${errText.slice(0, 240)}`);
    }

    const data = await res.json();
    const route = Array.isArray(data?.routes) ? data.routes[0] : null;
    if (!route || !Number.isFinite(Number(route.distanceMeters))) {
      throw new Error('Google Routes API returned no driving route');
    }
    return route;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Computes a single or multi-stop driving route via Google Routes API.
 *
 * @param {object} opts
 * @param {string|{text?:string,lat?:number,lng?:number}} opts.origin
 * @param {Array<string|{text?:string,lat?:number,lng?:number}>} opts.stops
 * @param {'round'|'oneway'} [opts.tripType='round']
 * @param {string} [opts.apiKey]
 * @param {object} [opts.env]
 */
export async function computeGoogleRoute({
  origin = 'Chennai',
  stops = [],
  tripType = 'round',
  apiKey = '',
  env = null,
} = {}) {
  const key = apiKey || getGoogleRoutesApiKey(env);
  const isRound = !String(tripType || 'round').toLowerCase().includes('one');
  const normOrigin =
    typeof origin === 'string'
      ? { text: origin.trim() || 'Chennai' }
      : {
          text: String(origin?.text || origin?.address || 'Chennai').trim() || 'Chennai',
          lat: Number.isFinite(Number(origin?.lat)) ? Number(origin.lat) : undefined,
          lng: Number.isFinite(Number(origin?.lng)) ? Number(origin.lng) : undefined,
        };

  const normStops = (Array.isArray(stops) ? stops : [stops])
    .map((s) =>
      typeof s === 'string'
        ? { text: s.trim() }
        : {
            text: String(s?.text || s?.address || '').trim(),
            lat: Number.isFinite(Number(s?.lat)) ? Number(s.lat) : undefined,
            lng: Number.isFinite(Number(s?.lng)) ? Number(s.lng) : undefined,
          }
    )
    .filter((s) => s.text || (Number.isFinite(s.lat) && Number.isFinite(s.lng)));

  if (normStops.length === 0) {
    throw new Error('At least one destination stop is required');
  }

  // Strip duplicate return-to-origin if user wrote "Chennai - Rameswaram - Madurai - Chennai"
  const originBase = normOrigin.text.toLowerCase().split(',')[0].trim();
  if (isRound && normStops.length >= 2) {
    const lastBase = normStops[normStops.length - 1].text.toLowerCase().split(',')[0].trim();
    if (originBase && lastBase && (lastBase === originBase || lastBase.startsWith(originBase))) {
      normStops.pop();
    }
  }

  const cacheKey = JSON.stringify({
    t: isRound ? 'round' : 'oneway',
    o: normOrigin.lat ? `${normOrigin.lat.toFixed(3)},${normOrigin.lng.toFixed(3)}` : normOrigin.text.toLowerCase(),
    s: normStops.map((s) => (s.lat ? `${s.lat.toFixed(3)},${s.lng.toFixed(3)}` : s.text.toLowerCase())),
  });

  const cached = memCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < MEM_CACHE_TTL_MS) {
    return cached.value;
  }

  const originWp = toGoogleWaypoint(normOrigin);
  let destWp;
  let intermediates = [];
  let legPoints = [];

  if (isRound) {
    destWp = originWp;
    intermediates = normStops.map(toGoogleWaypoint);
    legPoints = [normOrigin, ...normStops, normOrigin];
  } else {
    destWp = toGoogleWaypoint(normStops[normStops.length - 1]);
    intermediates = normStops.slice(0, -1).map(toGoogleWaypoint);
    legPoints = [normOrigin, ...normStops];
  }

  const payload = {
    origin: originWp,
    destination: destWp,
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_UNAWARE',
    polylineQuality: 'HIGH_QUALITY',
    extraComputations: ['TOLLS'],
    routeModifiers: {
      vehicleInfo: { emissionType: 'GASOLINE' },
      tollPasses: ['IN_FASTAG'],
    },
    languageCode: 'en-US',
    units: 'METRIC',
  };
  if (intermediates.length > 0) {
    payload.intermediates = intermediates;
  }

  const route = await callComputeRoutes(payload, key);
  const rawLegs = Array.isArray(route.legs) ? route.legs : [];

  const legs = rawLegs.map((leg, i) => {
    const fromPt = legPoints[i] || normOrigin;
    const toPt = legPoints[i + 1] || normStops[normStops.length - 1];
    const endLatLng = leg?.endLocation?.latLng;
    const km = Math.max(1, Math.round(Number(leg?.distanceMeters || 0) / 1000));
    const durationMinutes = parseGoogleDurationMinutes(leg?.duration);
    const legCoords = decodeGooglePolyline(leg?.polyline?.encodedPolyline || '');
    const rawLegPlazas = legCoords.length >= 2 ? matchPlazasAlongRoute(legCoords) : [];
    const legPlazas = rawLegPlazas.map((plaza) => {
      if (legCoords.length < 2 || !Number.isFinite(plaza.lat) || !Number.isFinite(plaza.lng)) return plaza;
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let k = 0; k < legCoords.length; k++) {
        const [lng, lat] = legCoords[k];
        const dSq = (lat - plaza.lat) ** 2 + (lng - plaza.lng) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = k;
        }
      }
      const legFraction = legCoords.length > 1 ? bestIdx / (legCoords.length - 1) : 0;
      return { ...plaza, approxKmInLeg: Math.max(1, Math.round(km * legFraction)) };
    });
    const legBorder = legCoords.length >= 2 ? detectRouteStateAndCheckpost(legCoords) : { crossesStates: [], entryCheckpost: null };
    const textStates = detectStatesFromText([fromPt.text, toPt.text]);
    const legStates = Array.from(new Set([...(legBorder.crossesStates || []), ...textStates]));
    const legTollPrice = leg?.travelAdvisory?.tollInfo?.estimatedPrice?.[0];
    const googleFastagCarToll = legTollPrice ? Math.max(0, Math.round(Number(legTollPrice.units || 0))) : 0;
    const rawSteps = Array.isArray(leg?.steps) ? leg.steps : [];
    const tollRoadStepCount = rawSteps.filter((s) =>
      /\btoll\b/i.test(String(s?.navigationInstruction?.instructions || ''))
    ).length;
    const hasTollRoadStep = tollRoadStepCount > 0;
    return {
      legIndex: i,
      fromText: fromPt.text || `Stop ${i}`,
      toText: toPt.text || `Stop ${i + 1}`,
      toCoords: endLatLng
        ? { lat: Number(endLatLng.latitude), lng: Number(endLatLng.longitude) }
        : toPt.lat && toPt.lng
          ? { lat: toPt.lat, lng: toPt.lng }
          : null,
      km,
      durationMinutes,
      summary: route.description ? `Via ${route.description}` : '',
      plazas: legPlazas,
      googleFastagCarToll,
      hasTollRoadStep,
      tollRoadStepCount,
      crossesStates: legStates,
      entryCheckpost: legBorder.entryCheckpost || null,
      approachCoords: sampleClientTailApproach(legCoords, 10),
    };
  });

  const totalKm = Math.max(1, Math.round(Number(route.distanceMeters) / 1000));
  const totalDurationMinutes = parseGoogleDurationMinutes(route.duration);
  const oneWayKm = isRound ? Math.round(totalKm / 2) : totalKm;
  const roundTripKm = isRound ? totalKm : totalKm * 2;

  const allTexts = [normOrigin.text, ...normStops.map((s) => s.text)];
  const allPlazas = legs.flatMap((l) => l.plazas || []);
  const crossesStates = Array.from(
    new Set([
      ...legs.flatMap((l) => l.crossesStates || []),
      ...detectStatesFromText(allTexts),
    ])
  );
  const checkposts = legs.map((l) => l.entryCheckpost).filter(Boolean);
  const hillMeta = detectHillFromText(allTexts);

  const firstStart = rawLegs[0]?.startLocation?.latLng;
  const resolvedOrigin = {
    ...normOrigin,
    lat: normOrigin.lat ?? (firstStart ? Number(firstStart.latitude) : undefined),
    lng: normOrigin.lng ?? (firstStart ? Number(firstStart.longitude) : undefined),
  };

  const resolvedStops = normStops.map((s, idx) => {
    const endLatLng = rawLegs[idx]?.endLocation?.latLng;
    return {
      ...s,
      lat: s.lat ?? (endLatLng ? Number(endLatLng.latitude) : undefined),
      lng: s.lng ?? (endLatLng ? Number(endLatLng.longitude) : undefined),
    };
  });

  const googleMapsUrl = buildGoogleMapsMultiStopUrl(
    resolvedOrigin.text,
    resolvedStops,
    isRound ? 'round' : 'oneway'
  );

  const routeTollPrice = route?.travelAdvisory?.tollInfo?.estimatedPrice?.[0];
  const googleFastagCarToll = routeTollPrice
    ? Math.max(0, Math.round(Number(routeTollPrice.units || 0)))
    : legs.reduce((s, l) => s + (Number(l.googleFastagCarToll) || 0), 0);

  const result = {
    ok: true,
    source: 'google_routes',
    verified: true,
    isApproxFallback: false,
    isMultiStop: normStops.length >= 2,
    tripType: isRound ? 'round' : 'oneway',
    totalKm,
    oneWayKm,
    roundTripKm,
    durationMinutes: totalDurationMinutes,
    totalDurationMinutes,
    googleFastagCarToll,
    routeLabel: route.description ? `Via ${route.description}` : 'Google Fastest Highway Route',
    googleMapsUrl,
    origin: resolvedOrigin,
    stops: resolvedStops,
    destCoords: resolvedStops[resolvedStops.length - 1]?.lat
      ? { lat: resolvedStops[resolvedStops.length - 1].lat, lng: resolvedStops[resolvedStops.length - 1].lng }
      : null,
    legs,
    plazas: allPlazas,
    plazaCount: allPlazas.length,
    crossesStates,
    entryCheckpost: checkposts.length > 0 ? Array.from(new Set(checkposts)).join(' • ') : null,
    ...hillMeta,
  };

  memCache.set(cacheKey, { ts: Date.now(), value: result });
  return result;
}

/**
 * Computes the 3-leg Chennai Airport (MAA) transfer loop via Google Routes API:
 * Garage (Medavakkam) -> MAA Airport -> Destination -> Garage (Medavakkam)
 *
 * Decodes all 3 leg polylines to extract verified NHAI FASTag toll plazas,
 * interstate border crossings / checkposts, and a clean highway route label.
 */
export async function computeGoogleAirportLoop({
  garageCoords,
  airportCoords,
  dest,
  apiKey = '',
  env = null,
}) {
  const key = apiKey || getGoogleRoutesApiKey(env);
  const destText = typeof dest === 'string' ? dest.trim() : String(dest?.text || dest?.address || '').trim();
  const destLat = Number(dest?.lat);
  const destLng = Number(dest?.lng);
  const hasDestCoords = Number.isFinite(destLat) && Number.isFinite(destLng) && Math.abs(destLat) > 0.1 && Math.abs(destLng) > 0.1;

  const cacheKey = JSON.stringify({
    t: 'airport_loop_v2',
    d: hasDestCoords ? `${destLat.toFixed(3)},${destLng.toFixed(3)}` : destText.toLowerCase(),
  });
  const cached = memCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < MEM_CACHE_TTL_MS) {
    return cached.value;
  }

  const payload = {
    origin: toGoogleWaypoint(garageCoords),
    destination: toGoogleWaypoint(garageCoords),
    intermediates: [toGoogleWaypoint(airportCoords), toGoogleWaypoint(dest)],
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_UNAWARE',
    polylineQuality: 'HIGH_QUALITY',
    languageCode: 'en-US',
    units: 'METRIC',
  };

  const route = await callComputeRoutes(payload, key);
  const legs = Array.isArray(route.legs) ? route.legs : [];
  const leg1Km = Math.max(1, Math.round(Number(legs[0]?.distanceMeters || 0) / 1000));
  const leg2Km = Math.max(1, Math.round(Number(legs[1]?.distanceMeters || 0) / 1000));
  const leg3Km = Math.max(1, Math.round(Number(legs[2]?.distanceMeters || 0) / 1000));
  const totalLoopKm = leg1Km + leg2Km + leg3Km;

  const leg1Coords = decodeGooglePolyline(legs[0]?.polyline?.encodedPolyline || '');
  const leg2Coords = decodeGooglePolyline(legs[1]?.polyline?.encodedPolyline || '');
  const leg3Coords = decodeGooglePolyline(legs[2]?.polyline?.encodedPolyline || '');
  const allCoords = [...leg1Coords, ...leg2Coords, ...leg3Coords];

  // Match plazas per leg so asymmetric loops (e.g. GST outbound, ECR return) charge
  // single-way FASTag for 1-way plazas and 24h return FASTag for 2-way plazas.
  const leg1Plazas = leg1Coords.length >= 2 ? matchPlazasAlongRoute(leg1Coords) : [];
  const leg2Plazas = leg2Coords.length >= 2 ? matchPlazasAlongRoute(leg2Coords) : [];
  const leg3Plazas = leg3Coords.length >= 2 ? matchPlazasAlongRoute(leg3Coords) : [];
  const plazaMap = new Map();
  for (const legPlazas of [leg1Plazas, leg2Plazas, leg3Plazas]) {
    for (const p of legPlazas) {
      const existing = plazaMap.get(p.id);
      if (existing) {
        existing.crossingCount += 1;
      } else {
        plazaMap.set(p.id, { ...p, crossingCount: 1 });
      }
    }
  }
  const plazas = Array.from(plazaMap.values());
  const border = allCoords.length >= 2
    ? detectRouteStateAndCheckpost(allCoords)
    : { crossesStates: [], entryCheckpost: null };
  const textStates = leg2Km > 50 ? detectStatesFromText([destText]) : [];
  const crossesStates = Array.from(new Set([...(border.crossesStates || []), ...textStates]));
  const entryCheckpost = border.entryCheckpost || null;
  const hillMeta = detectHillFromText([destText]);

  const leg2End = legs[1]?.endLocation?.latLng;
  const resolvedDestCoords = leg2End
    ? { lat: Number(leg2End.latitude), lng: Number(leg2End.longitude) }
    : hasDestCoords
      ? { lat: destLat, lng: destLng }
      : null;

  const inferredLabel = inferRouteLabel(leg2Plazas.length > 0 ? leg2Plazas : plazas, entryCheckpost, null);
  const routeLabel =
    inferredLabel && inferredLabel !== 'Direct Highway Route'
      ? inferredLabel
      : route.description
        ? `Via ${route.description}`
        : inferredLabel || 'Google Fastest Route';

  const result = {
    ok: true,
    resolved: true,
    leg1Km,
    leg2Km,
    leg3Km,
    totalLoopKm,
    leg1GarageToAirportKm: leg1Km,
    leg2PassengerKm: leg2Km,
    leg3DropToGarageKm: leg3Km,
    totalGarageLoopKm: totalLoopKm,
    oneWayKm: leg2Km,
    durationMinutes: parseGoogleDurationMinutes(legs[1]?.duration || route.duration),
    destCoords: resolvedDestCoords,
    plazas,
    plazaCount: plazas.length,
    crossesStates,
    entryCheckpost,
    routeLabel,
    ...hillMeta,
    verified: allCoords.length >= 2,
    source: 'google_routes',
  };

  memCache.set(cacheKey, { ts: Date.now(), value: result });
  return result;
}
