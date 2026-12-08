import {
  resolveCanonicalCityCoords,
  pickBestNominatimCandidate,
  fetchVerifiedOsrmLeg,
  fetchSaneOsrmTable,
  resolveVerifiedAirportLoop,
  sampleClientTailApproach,
  findClientOptimalStopOrder,
  detectHillFromRouteCoords,
} from '../../src/utils/routeDistanceAndToll.js';
import { MEDAVAKKAM_GARAGE_COORDS, MAA_AIRPORT_COORDS } from '../../src/utils/airportTransferFare.js';

/**
 * Free-tier driving distance & exact NHAI plaza matching endpoint (Zero API Billing).
 *
 * Every OSRM call goes through the shared guarded helpers in src/utils/routeDistanceAndToll.js:
 *  - per-leg 2-point routing (overview=full, alternatives=true) + evaluateOsrmCandidates()
 *  - 15 km waypoint snap guard + Haversine physical lower bound (road km >= 0.95 x air km)
 *  - 500 m plaza matching with pairedWith de-duplication (matchPlazasAlongRoute)
 *  - sanity-checked OSRM table for shortest-order suggestions
 * Never send 5+ waypoints in one OSRM request (public OSRM snaps Chennai >130 km south).
 */

const OSRM_HEADERS = { 'User-Agent': 'KalidassTravels/1.0 (https://kalidasstravels.in)' };
const MAX_MULTI_STOPS = 5;

function json(body, status = 200, cacheSeconds = 0) {
  const headers = { 'Content-Type': 'application/json' };
  if (status === 200 && cacheSeconds > 0) headers['Cache-Control'] = `public, max-age=${cacheSeconds}`;
  return new Response(JSON.stringify(body), { status, headers });
}

async function geocodePlace(text) {
  const q = String(text || '').trim();
  if (!q) return null;

  const canonical = resolveCanonicalCityCoords(q);
  if (canonical) return canonical;

  const query = q.toLowerCase().includes('india') ? q : `${q}, India`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&q=${encodeURIComponent(query)}`;
  try {
    const res = await fetch(url, { headers: { ...OSRM_HEADERS, Accept: 'application/json' } });
    if (!res.ok) return null;
    return pickBestNominatimCandidate(await res.json());
  } catch (_) {
    return null;
  }
}

function toLegPayload(evaluated, fromPt, toPt, legIndex) {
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
    approachCoords: sampleClientTailApproach(evaluated.bestCoordinates || [], 10),
  };
}

export async function onRequestPost({ request }) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({ error: 'Invalid JSON payload' }, 400);

    const tripType = String(body.tripType || 'round').toLowerCase().includes('one') ? 'oneway' : 'round';
    const isRound = tripType === 'round';
    const rawOrigin = body.origin || { text: 'Chennai' };
    const rawStops = Array.isArray(body.stops) ? body.stops.slice(0, MAX_MULTI_STOPS) : [];
    if (rawStops.length === 0) return json({ error: 'At least one destination stop is required' }, 400);

    const resolvePoint = async (pt, fallbackText = '') => {
      const text = String(pt?.text || fallbackText || '').trim();
      let lat = Number(pt?.lat);
      let lng = Number(pt?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        const geo = await geocodePlace(text);
        if (geo) {
          lat = geo.lat;
          lng = geo.lng;
        }
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return { text: text || fallbackText, lat, lng };
    };

    const origin = await resolvePoint(rawOrigin, 'Chennai');
    if (!origin) return json({ error: 'Unable to resolve pickup coordinates' }, 400);

    const resolvedStops = [];
    for (const s of rawStops) {
      const pt = await resolvePoint(s);
      if (!pt) return json({ error: `Unable to resolve coordinates for "${s?.text || 'stop'}"` }, 400);
      resolvedStops.push(pt);
    }

    const waypoints = isRound ? [origin, ...resolvedStops, origin] : [origin, ...resolvedStops];
    const evaluatedLegs = await Promise.all(
      waypoints.slice(0, -1).map((pt, i) => fetchVerifiedOsrmLeg(pt, waypoints[i + 1], { headers: OSRM_HEADERS }))
    );
    if (evaluatedLegs.some((l) => !l)) {
      return json({ error: 'No verified driving route found for these stops' }, 502);
    }

    const legs = evaluatedLegs.map((ev, i) => toLegPayload(ev, waypoints[i], waypoints[i + 1], i));
    const allPlazas = [];
    const uniqueStates = new Set();
    const checkposts = [];
    for (const leg of legs) {
      for (const p of leg.plazas) allPlazas.push(p);
      for (const st of leg.crossesStates) uniqueStates.add(st);
      if (leg.entryCheckpost && !checkposts.includes(leg.entryCheckpost)) checkposts.push(leg.entryCheckpost);
    }

    let optimizationSuggestion = null;
    if (resolvedStops.length >= 2 && (isRound || resolvedStops.length >= 3)) {
      const table = await fetchSaneOsrmTable([origin, ...resolvedStops], { headers: OSRM_HEADERS });
      if (table) optimizationSuggestion = findClientOptimalStopOrder(table.distances, resolvedStops.length, isRound);
    }

    const totalKm = legs.reduce((sum, l) => sum + (Number(l.km) || 0), 0);
    const totalDurationMinutes = legs.reduce((sum, l) => sum + (Number(l.durationMinutes) || 0), 0);

    return json(
      {
        isMultiStop: resolvedStops.length >= 2,
        tripType,
        totalKm,
        oneWayKm: isRound ? Math.round(totalKm / 2) : totalKm,
        totalDurationMinutes,
        origin,
        stops: resolvedStops,
        legs,
        plazas: allPlazas,
        plazaCount: allPlazas.length,
        crossesStates: Array.from(uniqueStates),
        entryCheckpost: checkposts.length > 0 ? checkposts.join(' • ') : null,
        optimizationSuggestion,
        verified: legs.every((l) => Array.isArray(l.approachCoords) && l.approachCoords.length >= 2),
        source: 'osrm-multistop',
      },
      200,
      43200
    );
  } catch (err) {
    return json({ error: err?.message || 'Multi-stop route error' }, 500);
  }
}

export async function onRequestGet({ request }) {
  try {
    const url = new URL(request.url);
    const isAirportLoop = url.searchParams.get('airportLoop') === '1';
    let originLat = parseFloat(url.searchParams.get('originLat') || '');
    let originLng = parseFloat(url.searchParams.get('originLng') || '');
    let destLat = parseFloat(url.searchParams.get('destLat') || '');
    let destLng = parseFloat(url.searchParams.get('destLng') || '');

    if (isAirportLoop) {
      originLat = MAA_AIRPORT_COORDS.lat;
      originLng = MAA_AIRPORT_COORDS.lng;
    } else if (!Number.isFinite(originLat) || !Number.isFinite(originLng)) {
      const geoOrigin = await geocodePlace(url.searchParams.get('originText') || 'Chennai');
      if (geoOrigin) {
        originLat = geoOrigin.lat;
        originLng = geoOrigin.lng;
      }
    }

    if (!Number.isFinite(destLat) || !Number.isFinite(destLng)) {
      const geoDest = await geocodePlace(url.searchParams.get('destText') || '');
      if (geoDest) {
        destLat = geoDest.lat;
        destLng = geoDest.lng;
      }
    }

    if (![originLat, originLng, destLat, destLng].every(Number.isFinite)) {
      return json({ error: 'Unable to resolve coordinates' }, 400);
    }

    const origin = { lat: originLat, lng: originLng };
    const dest = { lat: destLat, lng: destLng };

    if (isAirportLoop) {
      const loop = await resolveVerifiedAirportLoop(MEDAVAKKAM_GARAGE_COORDS, MAA_AIRPORT_COORDS, dest, {
        headers: OSRM_HEADERS,
      });
      if (!loop) return json({ error: 'No verified driving loop found' }, 502);
      return json(loop, 200, 86400);
    }

    const evaluated = await fetchVerifiedOsrmLeg(origin, dest, { headers: OSRM_HEADERS });
    if (!evaluated) return json({ error: 'No verified driving route found' }, 502);

    const { bestCoordinates, ...cleanEvaluated } = evaluated;
    const hillMeta = await detectHillFromRouteCoords(bestCoordinates);
    return json({ ...cleanEvaluated, ...hillMeta, destCoords: dest, source: 'osrm' }, 200, 86400);
  } catch (err) {
    return json({ error: err?.message || 'Route distance error' }, 500);
  }
}
