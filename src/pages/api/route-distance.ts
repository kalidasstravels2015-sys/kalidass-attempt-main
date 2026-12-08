import type { APIRoute } from 'astro';
import {
  detectHillFromRouteCoords,
  resolveCanonicalCityCoords,
  pickBestNominatimCandidate,
  fetchVerifiedOsrmLeg,
  fetchSaneOsrmTable,
  resolveVerifiedAirportLoop,
  sampleClientTailApproach,
  findClientOptimalStopOrder,
  buildApproxFallbackLeg,
} from '../../utils/routeDistanceAndToll.js';
import { MEDAVAKKAM_GARAGE_COORDS, MAA_AIRPORT_COORDS } from '../../utils/airportTransferFare.js';

export const prerender = false;

interface Coords {
  lat: number;
  lng: number;
}

const OSRM_HEADERS = { 'User-Agent': 'KalidassTravels/1.0 (https://kalidasstravels.in)' };
const MAX_MULTI_STOPS = 5;

const routeCache = new Map<string, any>();
const geocodeCache = new Map<string, Coords | null>();

async function geocodePlace(query: string): Promise<Coords | null> {
  const clean = query.trim();
  if (!clean) return null;

  const canonical = resolveCanonicalCityCoords(clean);
  if (canonical) return canonical;

  const cacheKey = clean.toLowerCase().replace(/\s+/g, ' ');
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey) ?? null;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const q = clean.toLowerCase().includes('india') ? clean : `${clean}, India`;
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { ...OSRM_HEADERS, Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const data = await res.json();
    const coords = pickBestNominatimCandidate(data);
    if (coords) {
      geocodeCache.set(cacheKey, coords);
      return coords;
    }
  } catch {
    // Ignore timeout/network errors
  }

  geocodeCache.set(cacheKey, null);
  return null;
}

export async function resolveRouteServerSide(
  originText = 'Chennai',
  destText = '',
  originCoords: Coords | null = null,
  destCoords: Coords | null = null
) {
  let origin: Coords | null = originCoords;
  let dest: Coords | null = destCoords;

  if (!origin && originText) {
    if (/chennai|maa|tambaram|velachery|adyar|anna nagar|t\.?\s*nagar|omr|ecr|porur|guindy/i.test(originText)) {
      origin = { lat: 13.0827, lng: 80.2707 };
    } else {
      origin = await geocodePlace(originText);
    }
  }
  if (!dest && destText) {
    dest = await geocodePlace(destText);
  }

  if (!origin || !dest) {
    return { oneWayKm: 0, durationMinutes: 0, plazas: [], verified: false, source: 'unresolved' };
  }

  const cacheKey = `${origin.lat.toFixed(3)},${origin.lng.toFixed(3)}|${dest.lat.toFixed(3)},${dest.lng.toFixed(3)}`;
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  const evaluated = await fetchVerifiedOsrmLeg(origin, dest, { timeoutMs: 4500, headers: OSRM_HEADERS });
  if (evaluated) {
    const hillMeta = await detectHillFromRouteCoords(evaluated.bestCoordinates);
    const { bestCoordinates: _omit, ...cleanResult } = evaluated;
    const enriched = { ...cleanResult, ...hillMeta, destCoords: dest };
    routeCache.set(cacheKey, enriched);
    return enriched;
  }

  return { oneWayKm: 0, durationMinutes: 0, plazas: [], verified: false, source: 'fallback' };
}

export const GET: APIRoute = async ({ url }) => {
  const isAirportLoop = url.searchParams.get('airportLoop') === '1';
  const originLatParam = Number(url.searchParams.get('originLat'));
  const originLngParam = Number(url.searchParams.get('originLng'));
  const destLatParam = Number(url.searchParams.get('destLat'));
  const destLngParam = Number(url.searchParams.get('destLng'));
  const originText = (url.searchParams.get('originText') || 'Chennai').trim();
  const destText = (url.searchParams.get('destText') || '').trim();

  const dest: Coords | null =
    Number.isFinite(destLatParam) && Number.isFinite(destLngParam) && destLatParam !== 0
      ? { lat: destLatParam, lng: destLngParam }
      : null;

  if (isAirportLoop) {
    const resolvedDest = dest || (await geocodePlace(destText));
    if (!resolvedDest) {
      return new Response(JSON.stringify({ error: 'Unable to resolve coordinates' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const loop = await resolveVerifiedAirportLoop(MEDAVAKKAM_GARAGE_COORDS, MAA_AIRPORT_COORDS, resolvedDest, {
      timeoutMs: 5000,
      headers: OSRM_HEADERS,
    });
    if (!loop) {
      return new Response(JSON.stringify({ error: 'No verified driving loop found' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(loop), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
    });
  }

  const origin: Coords | null =
    Number.isFinite(originLatParam) && Number.isFinite(originLngParam) && originLatParam !== 0
      ? { lat: originLatParam, lng: originLngParam }
      : null;

  const result = await resolveRouteServerSide(originText, destText, origin, dest);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (result.oneWayKm > 0) {
    headers['Cache-Control'] = 'public, max-age=3600';
  }
  return new Response(JSON.stringify(result), { status: 200, headers });
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const tripType = String(body.tripType || 'round').toLowerCase().includes('one') ? 'oneway' : 'round';
    const isRound = tripType === 'round';
    const rawOrigin = body.origin || { text: 'Chennai' };
    const rawStops = Array.isArray(body.stops) ? body.stops.slice(0, MAX_MULTI_STOPS) : [];
    if (rawStops.length === 0) {
      return new Response(JSON.stringify({ error: 'At least one destination stop is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const resolvePoint = async (pt: any, fallbackText = '') => {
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
    if (!origin) {
      return new Response(JSON.stringify({ error: 'Unable to resolve pickup coordinates' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const resolvedStops = [];
    for (const s of rawStops) {
      const pt = await resolvePoint(s);
      if (!pt) {
        return new Response(JSON.stringify({ error: `Unable to resolve coordinates for "${s?.text || 'stop'}"` }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      resolvedStops.push(pt);
    }

    const waypoints = isRound ? [origin, ...resolvedStops, origin] : [origin, ...resolvedStops];
    const legPromises = waypoints
      .slice(0, -1)
      .map((pt, i) => fetchVerifiedOsrmLeg(pt, waypoints[i + 1], { headers: OSRM_HEADERS }));
    const tablePromise =
      resolvedStops.length >= 2 && (isRound || resolvedStops.length >= 3)
        ? fetchSaneOsrmTable([origin, ...resolvedStops], { timeoutMs: 1500, headers: OSRM_HEADERS }).catch(() => null)
        : Promise.resolve(null);

    const [evaluatedLegs, table] = await Promise.all([Promise.all(legPromises), tablePromise]);
    const verifiedCount = evaluatedLegs.filter(Boolean).length;

    let isApproxFallback = false;
    const legs = evaluatedLegs.map((ev: any, i: number) => {
      if (ev) {
        return {
          legIndex: i,
          fromText: waypoints[i].text,
          toText: waypoints[i + 1].text,
          toCoords: { lat: waypoints[i + 1].lat, lng: waypoints[i + 1].lng },
          km: Math.max(1, ev.oneWayKm),
          durationMinutes: Math.max(1, ev.durationMinutes),
          summary: String(ev.routeLabel || '').trim(),
          plazas: Array.isArray(ev.plazas) ? ev.plazas : [],
          crossesStates: Array.isArray(ev.crossesStates) ? ev.crossesStates : [],
          entryCheckpost: ev.entryCheckpost || null,
          approachCoords: sampleClientTailApproach(ev.bestCoordinates || [], 10),
        };
      }
      isApproxFallback = true;
      return buildApproxFallbackLeg(waypoints[i], waypoints[i + 1], i);
    });

    const allPlazas: any[] = [];
    const uniqueStates = new Set<string>();
    const checkposts: string[] = [];
    for (const leg of legs) {
      for (const p of leg.plazas) allPlazas.push(p);
      for (const st of leg.crossesStates) uniqueStates.add(st);
      if (leg.entryCheckpost && !checkposts.includes(leg.entryCheckpost)) checkposts.push(leg.entryCheckpost);
    }

    const optimizationSuggestion = table
      ? findClientOptimalStopOrder(table.distances, resolvedStops.length, isRound)
      : null;

    const totalKm = legs.reduce((sum, l) => sum + (Number(l.km) || 0), 0);
    const totalDurationMinutes = legs.reduce((sum, l) => sum + (Number(l.durationMinutes) || 0), 0);

    return new Response(
      JSON.stringify({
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
        verified: !isApproxFallback && legs.every((l) => Array.isArray(l.approachCoords) && l.approachCoords.length >= 2),
        isApproxFallback,
        source: verifiedCount === 0 ? 'haversine-multistop' : isApproxFallback ? 'osrm-multistop-partial' : 'osrm-multistop',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          ...(isApproxFallback ? {} : { 'Cache-Control': 'public, max-age=3600' }),
        },
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Multi-stop route error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
