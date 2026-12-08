import type { APIRoute } from 'astro';
import nhaiTollData from '../../data/nhaiTollPlazas.json';
import {
  evaluateOsrmCandidates,
  detectHillFromRouteCoords,
  resolveCanonicalCityCoords,
  pickBestNominatimCandidate,
} from '../../utils/routeDistanceAndToll.js';

export const prerender = false;

interface Coords {
  lat: number;
  lng: number;
}

interface RouteAlternative {
  routeLabel: string;
  oneWayKm: number;
  durationMinutes: number;
  plazaCount: number;
  plazaNames: string[];
  crossesStates: string[];
  entryCheckpost: string | null;
}

interface RouteResult {
  oneWayKm: number;
  durationMinutes: number;
  plazas: typeof nhaiTollData.plazas;
  verified: boolean;
  source: string;
  routeLabel?: string;
  crossesStates?: string[];
  entryCheckpost?: string | null;
  destCoords?: Coords | null;
  isHillStation?: boolean;
  hillElevationM?: number | null;
  hillClimbM?: number | null;
  alternatives?: RouteAlternative[];
}

const routeCache = new Map<string, RouteResult>();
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
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'KalidassTravelsBooking/1.0 (https://kalidasstravels.in)' },
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat?: string; lon?: string; type?: string; addresstype?: string }>;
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
): Promise<RouteResult> {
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

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson&alternatives=true`;
    const osrmRes = await fetch(osrmUrl, { signal: controller.signal });
    clearTimeout(timer);

    if (osrmRes.ok) {
      const osrmData = (await osrmRes.json()) as {
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: number[][] };
        }>;
      };
      const result = evaluateOsrmCandidates(osrmData?.routes || []) as (RouteResult & { bestCoordinates?: number[][] }) | null;
      if (result) {
        const hillMeta = await detectHillFromRouteCoords(result.bestCoordinates);
        const { bestCoordinates: _omit, ...cleanResult } = result;
        const enriched: RouteResult = { ...cleanResult, ...hillMeta, destCoords: dest };
        routeCache.set(cacheKey, enriched);
        return enriched;
      }
    }
  } catch {
    // Fall through to unresolved response
  }

  return { oneWayKm: 0, durationMinutes: 0, plazas: [], verified: false, source: 'fallback' };
}

export const GET: APIRoute = async ({ url }) => {
  const originLatParam = Number(url.searchParams.get('originLat'));
  const originLngParam = Number(url.searchParams.get('originLng'));
  const destLatParam = Number(url.searchParams.get('destLat'));
  const destLngParam = Number(url.searchParams.get('destLng'));
  const originText = (url.searchParams.get('originText') || 'Chennai').trim();
  const destText = (url.searchParams.get('destText') || '').trim();

  const origin: Coords | null =
    Number.isFinite(originLatParam) && Number.isFinite(originLngParam) && originLatParam !== 0
      ? { lat: originLatParam, lng: originLngParam }
      : null;

  const dest: Coords | null =
    Number.isFinite(destLatParam) && Number.isFinite(destLngParam) && destLatParam !== 0
      ? { lat: destLatParam, lng: destLngParam }
      : null;

  const result = await resolveRouteServerSide(originText, destText, origin, dest);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (result.oneWayKm > 0) {
    headers['Cache-Control'] = 'public, max-age=3600';
  }
  return new Response(JSON.stringify(result), { status: 200, headers });
};
