import {
  computeGoogleRoute,
  computeGoogleAirportLoop,
  getGoogleRoutesApiKey,
} from '../../src/lib/googleRoutes.js';
import { MEDAVAKKAM_GARAGE_COORDS, MAA_AIRPORT_COORDS } from '../../src/utils/airportTransferFare.js';

/**
 * Clean Google Routes API Endpoint (/api/route-distance) — Cloudflare Pages Function
 *
 * Replaces OSRM / Nominatim / Valhalla with Google Routes API v2 + 24h Cloudflare Edge Cache.
 * Supports:
 *  - POST: Multi-stop round-trip or one-way routes (up to 10 stops)
 *  - GET: Single-destination route or airportLoop=1 (3-leg MAA transfer loop)
 */

const MAX_MULTI_STOPS = 10;
const EDGE_CACHE_VERSION = 'gr-v2';

function json(body, status = 200, cacheSeconds = 0) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };
  if (status === 200 && cacheSeconds > 0) {
    headers['Cache-Control'] = `public, max-age=${cacheSeconds}`;
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function getEdgeCache() {
  try {
    return typeof caches !== 'undefined' && caches?.default ? caches.default : null;
  } catch (_) {
    return null;
  }
}

function buildEdgeCacheRequest(kind, keyParts) {
  const key = keyParts.join('|').toLowerCase();
  return new Request(
    `https://route-cache.kalidasstravels.internal/${EDGE_CACHE_VERSION}/${kind}?k=${encodeURIComponent(key)}`,
    { method: 'GET' }
  );
}

async function readEdgeCache(cacheReq) {
  const cache = getEdgeCache();
  if (!cache || !cacheReq) return null;
  try {
    const hit = await cache.match(cacheReq);
    if (!hit) return null;
    const clone = new Response(hit.body, hit);
    clone.headers.set('X-Route-Cache', 'HIT');
    return clone;
  } catch (_) {
    return null;
  }
}

function writeEdgeCache(cacheReq, response, waitUntil) {
  const cache = getEdgeCache();
  if (!cache || !cacheReq || !response) return;
  try {
    const putPromise = cache.put(cacheReq, response.clone()).catch(() => {});
    if (typeof waitUntil === 'function') waitUntil(putPromise);
  } catch (_) {}
}

function pointKey(pt) {
  if (!pt) return 'chennai';
  if (typeof pt === 'string') return pt.trim().toLowerCase();
  const lat = Number(pt.lat);
  const lng = Number(pt.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return `${lat.toFixed(3)},${lng.toFixed(3)}`;
  return String(pt.text || pt.address || 'chennai').trim().toLowerCase();
}

export async function onRequestPost({ request, env, waitUntil }) {
  try {
    const apiKey = getGoogleRoutesApiKey(env);
    if (!apiKey) {
      return json({ error: 'GOOGLE_ROUTES_API_KEY is not configured on server' }, 500);
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return json({ error: 'Invalid JSON payload' }, 400);
    }

    const tripType = String(body.tripType || 'round').toLowerCase().includes('one') ? 'oneway' : 'round';
    const rawOrigin = body.origin || { text: 'Chennai' };
    const rawStops = Array.isArray(body.stops) ? body.stops.slice(0, MAX_MULTI_STOPS) : [];
    if (rawStops.length === 0) {
      return json({ error: 'At least one destination stop is required' }, 400);
    }

    const cacheReq = buildEdgeCacheRequest('multi', [tripType, pointKey(rawOrigin), ...rawStops.map(pointKey)]);
    const cachedHit = await readEdgeCache(cacheReq);
    if (cachedHit) return cachedHit;

    const result = await computeGoogleRoute({
      origin: rawOrigin,
      stops: rawStops,
      tripType,
      apiKey,
    });

    const response = json(result, 200, 86400);
    writeEdgeCache(cacheReq, response, waitUntil);
    return response;
  } catch (err) {
    return json({ error: err?.message || 'Google Routes calculation failed' }, 502);
  }
}

export async function onRequestGet({ request, env, waitUntil }) {
  try {
    const apiKey = getGoogleRoutesApiKey(env);
    if (!apiKey) {
      return json({ error: 'GOOGLE_ROUTES_API_KEY is not configured on server' }, 500);
    }

    const url = new URL(request.url);
    const isAirportLoop = url.searchParams.get('airportLoop') === '1';
    const originLat = parseFloat(url.searchParams.get('originLat') || '');
    const originLng = parseFloat(url.searchParams.get('originLng') || '');
    const destLat = parseFloat(url.searchParams.get('destLat') || '');
    const destLng = parseFloat(url.searchParams.get('destLng') || '');
    const originText = (url.searchParams.get('originText') || 'Chennai').trim();
    const destText = (url.searchParams.get('destText') || '').trim();

    const dest = Number.isFinite(destLat) && Number.isFinite(destLng)
      ? { text: destText || 'Destination', lat: destLat, lng: destLng }
      : destText
        ? { text: destText }
        : null;

    if (!dest) {
      return json({ error: 'Destination is required' }, 400);
    }

    if (isAirportLoop) {
      const direction = url.searchParams.get('direction') === 'to_airport' ? 'to_airport' : 'from_airport';
      const cacheReq = buildEdgeCacheRequest('airport_p2p_v3', [direction, pointKey(dest)]);
      const cachedHit = await readEdgeCache(cacheReq);
      if (cachedHit) return cachedHit;

      const loop = await computeGoogleAirportLoop({
        airportCoords: MAA_AIRPORT_COORDS,
        dest,
        direction,
        apiKey,
      });

      const response = json(loop, 200, 86400);
      writeEdgeCache(cacheReq, response, waitUntil);
      return response;
    }

    const origin = Number.isFinite(originLat) && Number.isFinite(originLng)
      ? { text: originText, lat: originLat, lng: originLng }
      : { text: originText };

    const cacheReq = buildEdgeCacheRequest('single', [pointKey(origin), pointKey(dest)]);
    const cachedHit = await readEdgeCache(cacheReq);
    if (cachedHit) return cachedHit;

    const result = await computeGoogleRoute({
      origin,
      stops: [dest],
      tripType: 'oneway',
      apiKey,
    });

    const response = json(result, 200, 86400);
    writeEdgeCache(cacheReq, response, waitUntil);
    return response;
  } catch (err) {
    return json({ error: err?.message || 'Google Routes calculation failed' }, 502);
  }
}
