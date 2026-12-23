import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeGoogleRoute,
  computeGoogleAirportLoop,
  getGoogleRoutesApiKey,
} from '../../lib/googleRoutes.js';
import { MEDAVAKKAM_GARAGE_COORDS, MAA_AIRPORT_COORDS } from '../../utils/airportTransferFare.js';

export const prerender = false;

const MAX_MULTI_STOPS = 10;

function readServerGoogleRoutesKey(): string {
  const envKey = getGoogleRoutesApiKey();
  if (envKey) return envKey;
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const match = fs.readFileSync(envPath, 'utf8').match(/^GOOGLE_ROUTES_API_KEY\s*=\s*(.+)$/m);
      if (match) return match[1].replace(/["']/g, '').trim();
    }
  } catch (_) {}
  return '';
}

function json(body: any, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function resolveRouteServerSide(
  originText = 'Chennai',
  destText = '',
  originCoords: { lat: number; lng: number } | null = null,
  destCoords: { lat: number; lng: number } | null = null
) {
  const apiKey = readServerGoogleRoutesKey();
  if (!apiKey || !destText) {
    return { oneWayKm: 0, durationMinutes: 0, plazas: [], verified: false, source: 'unresolved' };
  }
  const origin = originCoords ? { text: originText, ...originCoords } : { text: originText };
  const dest = destCoords ? { text: destText, ...destCoords } : { text: destText };
  return computeGoogleRoute({ origin, stops: [dest], tripType: 'oneway', apiKey });
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const apiKey = readServerGoogleRoutesKey();
    if (!apiKey) {
      return json({ error: 'GOOGLE_ROUTES_API_KEY is not configured in .env' }, 500);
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

    const result = await computeGoogleRoute({
      origin: rawOrigin,
      stops: rawStops,
      tripType,
      apiKey,
    });

    return json(result, 200);
  } catch (err: any) {
    return json({ error: err?.message || 'Google Routes calculation failed' }, 502);
  }
};

export const GET: APIRoute = async ({ request }) => {
  try {
    const apiKey = readServerGoogleRoutesKey();
    if (!apiKey) {
      return json({ error: 'GOOGLE_ROUTES_API_KEY is not configured in .env' }, 500);
    }

    const url = new URL(request.url);
    const isAirportLoop = url.searchParams.get('airportLoop') === '1';
    const originLat = parseFloat(url.searchParams.get('originLat') || '');
    const originLng = parseFloat(url.searchParams.get('originLng') || '');
    const destLat = parseFloat(url.searchParams.get('destLat') || '');
    const destLng = parseFloat(url.searchParams.get('destLng') || '');
    const originText = (url.searchParams.get('originText') || 'Chennai').trim();
    const destText = (url.searchParams.get('destText') || '').trim();

    const dest =
      Number.isFinite(destLat) && Number.isFinite(destLng)
        ? { text: destText || 'Destination', lat: destLat, lng: destLng }
        : destText
          ? { text: destText }
          : null;

    if (!dest) {
      return json({ error: 'Destination is required' }, 400);
    }

    if (isAirportLoop) {
      const direction = url.searchParams.get('direction') === 'to_airport' ? 'to_airport' : 'from_airport';
      const loop = await computeGoogleAirportLoop({
        airportCoords: MAA_AIRPORT_COORDS,
        dest,
        direction,
        apiKey,
      });
      return json(loop, 200);
    }

    const origin =
      Number.isFinite(originLat) && Number.isFinite(originLng)
        ? { text: originText, lat: originLat, lng: originLng }
        : { text: originText };

    const result = await computeGoogleRoute({
      origin,
      stops: [dest],
      tripType: 'oneway',
      apiKey,
    });

    return json(result, 200);
  } catch (err: any) {
    return json({ error: err?.message || 'Google Routes calculation failed' }, 502);
  }
};
