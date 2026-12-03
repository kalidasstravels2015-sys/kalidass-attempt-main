import type { APIRoute } from 'astro';
import nhaiTollData from '../../data/nhaiTollPlazas.json';

export const prerender = false;

interface Coords {
  lat: number;
  lng: number;
}

interface RouteResult {
  oneWayKm: number;
  durationMinutes: number;
  plazas: typeof nhaiTollData.plazas;
  verified: boolean;
  source: string;
}

const routeCache = new Map<string, RouteResult>();
const geocodeCache = new Map<string, Coords | null>();

const PLAZAS = nhaiTollData?.plazas || [];
const MATCH_RADIUS_METERS = 650;

/**
 * Returns approximate distance in meters from point P to segment AB using
 * equirectangular projection (accurate to <1% for short distances).
 */
function pointToSegmentDistanceMeters(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const cosLat = Math.cos((pLat * Math.PI) / 180);
  const mPerDegLat = 111132;
  const mPerDegLng = 111320 * cosLat;

  const px = (pLng - aLng) * mPerDegLng;
  const py = (pLat - aLat) * mPerDegLat;
  const bx = (bLng - aLng) * mPerDegLng;
  const by = (bLat - aLat) * mPerDegLat;

  const lenSq = bx * bx + by * by;
  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, (px * bx + py * by) / lenSq));
  }
  const dx = px - t * bx;
  const dy = py - t * by;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Finds all NHAI plazas within MATCH_RADIUS_METERS of the OSRM route geometry,
 * ordered by their position along the driving path.
 */
function matchPlazasAlongRoute(coordinates: number[][]): typeof nhaiTollData.plazas {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return [];

  const matched: Array<{ plaza: (typeof PLAZAS)[number]; segmentIndex: number }> = [];

  for (const plaza of PLAZAS) {
    let minDist = Infinity;
    let bestIdx = -1;

    for (let i = 0; i < coordinates.length - 1; i++) {
      const [aLng, aLat] = coordinates[i];
      const [bLng, bLat] = coordinates[i + 1];

      // Fast bounding-box pre-filter (~0.02 deg ≈ 2.2 km)
      const minLat = Math.min(aLat, bLat) - 0.02;
      const maxLat = Math.max(aLat, bLat) + 0.02;
      const minLng = Math.min(aLng, bLng) - 0.02;
      const maxLng = Math.max(aLng, bLng) + 0.02;
      if (plaza.lat < minLat || plaza.lat > maxLat || plaza.lng < minLng || plaza.lng > maxLng) {
        continue;
      }

      const d = pointToSegmentDistanceMeters(plaza.lat, plaza.lng, aLat, aLng, bLat, bLng);
      if (d < minDist) {
        minDist = d;
        bestIdx = i;
      }
    }

    if (minDist <= MATCH_RADIUS_METERS && bestIdx >= 0) {
      matched.push({ plaza, segmentIndex: bestIdx });
    }
  }

  matched.sort((a, b) => a.segmentIndex - b.segmentIndex);
  return matched.map((m) => m.plaza);
}

async function geocodePlace(query: string): Promise<Coords | null> {
  const clean = query.trim();
  if (!clean) return null;

  const cacheKey = clean.toLowerCase();
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey) ?? null;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'KalidassTravelsBooking/1.0 (https://kalidasstravels.in)' },
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    if (Array.isArray(data) && data[0]?.lat && data[0]?.lon) {
      const coords = { lat: Number(data[0].lat), lng: Number(data[0].lon) };
      if (Number.isFinite(coords.lat) && Number.isFinite(coords.lng)) {
        geocodeCache.set(cacheKey, coords);
        return coords;
      }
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
    origin = await geocodePlace(originText);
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
      const candidates = (osrmData?.routes || []).filter((r) => Number(r?.distance) > 0);
      if (candidates.length > 0) {
        const evaluated = candidates.map((candidate) => {
          const coords = candidate.geometry?.coordinates || [];
          const plazas = matchPlazasAlongRoute(coords);
          const tollScore = plazas.reduce(
            (sum, p) => sum + (Number(p?.rates?.lcv?.single) || Number(p?.rates?.car?.single) || 0),
            0
          );
          return {
            plazas,
            tollScore,
            duration: Number(candidate.duration || Infinity),
            distance: Number(candidate.distance || Infinity),
          };
        });

        evaluated.sort((a, b) => {
          if (b.tollScore !== a.tollScore) return b.tollScore - a.tollScore;
          if (b.plazas.length !== a.plazas.length) return b.plazas.length - a.plazas.length;
          return a.duration - b.duration;
        });

        const best = evaluated[0];
        const result: RouteResult = {
          oneWayKm: Math.round(best.distance / 1000),
          durationMinutes: Math.round(best.duration / 60),
          plazas: best.plazas,
          verified: best.plazas.length > 0,
          source: 'osrm',
        };
        routeCache.set(cacheKey, result);
        return result;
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
