/**
 * Automated Google Routes API (IN_FASTAG) Toll Validation Gate
 *
 * Cross-checks every canonical destination in KNOWN_DESTINATIONS against
 * Google Routes API v2 (`extraComputations: ["TOLLS"]`, `tollPasses: ["IN_FASTAG"]`)
 * so missing toll plazas or stale NHAI rates are caught immediately across ALL
 * South India corridors — not just routes visited manually.
 *
 * Run: node scripts/validate-tolls-google.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  KNOWN_DESTINATIONS,
  resolveCanonicalCityCoords,
  matchPlazasAlongRoute,
} from '../src/utils/routeDistanceAndToll.js';
import { decodeGooglePolyline } from '../src/lib/googleRoutes.js';

const root = process.cwd();
const envPath = path.join(root, '.env');
let apiKey = process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
if (!apiKey && fs.existsSync(envPath)) {
  const m = fs.readFileSync(envPath, 'utf8').match(/^GOOGLE_ROUTES_API_KEY\s*=\s*(.+)$/m);
  if (m) apiKey = m[1].replace(/["']/g, '').trim();
}
if (!apiKey) {
  console.error('ERROR: GOOGLE_ROUTES_API_KEY not found in environment or .env');
  process.exit(1);
}

const nhaiPlazas = JSON.parse(fs.readFileSync(path.join(root, 'src/data/nhaiTollPlazas.json'), 'utf8')).plazas;
const plazaById = new Map(nhaiPlazas.map((p) => [p.id, p]));

// Use Tambaram (NH-32 / GST Road gateway) for South/West/Delta routes and
// Koyambedu/Poonamallee (NH-48 / NH-16 gateway) for West-NH48 & North-NH16 routes
// so inner-city bypass tolls (Vanagaram ₹55) don't distort highway plaza checks.
const ORIGINS = {
  gst: { label: 'Tambaram (NH-32)', lat: 12.9249, lng: 80.1000 },
  nh48: { label: 'Poonamallee (NH-48)', lat: 13.0473, lng: 80.0945 },
  nh16: { label: 'Madhavaram (NH-16)', lat: 13.1488, lng: 80.2306 },
  ecr: { label: 'Thiruvanmiyur (ECR)', lat: 12.9830, lng: 80.2594 },
};

function pickOrigin(corridor = '') {
  if (corridor === 'ecr_short') return ORIGINS.ecr;
  if (corridor.startsWith('nh48')) return ORIGINS.nh48;
  if (corridor.startsWith('nh16')) return ORIGINS.nh16;
  return ORIGINS.gst;
}

const seen = new Set();
const dests = [];
for (const [key, info] of Object.entries(KNOWN_DESTINATIONS)) {
  if (seen.has(info.name)) continue;
  seen.add(info.name);
  const coords = resolveCanonicalCityCoords(key);
  if (coords) {
    dests.push({
      key,
      name: info.name,
      corridor: info.corridor || '',
      coords,
      plazaIds: info.plazaIds || [],
    });
  }
}

async function queryGoogleFastag(origin, destCoords) {
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'routes.distanceMeters,routes.description,routes.travelAdvisory.tollInfo,routes.polyline.encodedPolyline',
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
      destination: { location: { latLng: { latitude: destCoords.lat, longitude: destCoords.lng } } },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_UNAWARE',
      extraComputations: ['TOLLS'],
      routeModifiers: {
        vehicleInfo: { emissionType: 'GASOLINE' },
        tollPasses: ['IN_FASTAG'],
      },
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const route = data.routes?.[0];
  if (!route) return null;
  const priceObj = route.travelAdvisory?.tollInfo?.estimatedPrice?.[0];
  const googleToll = priceObj ? Number(priceObj.units || 0) : 0;
  const pts = decodeGooglePolyline(route.polyline?.encodedPolyline || '');
  const matched = matchPlazasAlongRoute(pts);
  return {
    km: Math.round((route.distanceMeters || 0) / 1000),
    googleToll,
    matchedIds: matched.map((p) => p.id),
    matchedCarSingle: matched.reduce((s, p) => s + (p.rates?.car?.single || 0), 0),
  };
}

const TOLERANCE_INR = 65; // Flag if catalog 1-way Car toll differs from Google IN_FASTAG by > ₹65 (a full plaza)
let passCount = 0;
let warnCount = 0;
const warnings = [];

console.log(`Validating ${dests.length} canonical destinations against Google Routes API (IN_FASTAG)...\n`);

for (const d of dests) {
  const origin = pickOrigin(d.corridor);
  try {
    const g = await queryGoogleFastag(origin, d.coords);
    if (!g) continue;
    const catalogCarSingle = d.plazaIds.reduce((s, id) => s + (plazaById.get(id)?.rates?.car?.single || 0), 0);
    const gap = g.googleToll - catalogCarSingle;
    if (Math.abs(gap) <= TOLERANCE_INR) {
      passCount++;
    } else {
      warnCount++;
      warnings.push({ key: d.key, origin: origin.label, google: g.googleToll, catalog: catalogCarSingle, poly: g.matchedCarSingle, gap });
    }
  } catch (err) {
    warnCount++;
    warnings.push({ key: d.key, error: err.message });
  }
}

console.log(`PASS (within ±₹${TOLERANCE_INR} of Google IN_FASTAG): ${passCount} / ${dests.length}`);
if (warnings.length > 0) {
  console.log(`\nDRIFT > ±₹${TOLERANCE_INR} (${warnings.length} routes — review alternate highway / rate revision):`);
  for (const w of warnings.sort((a, b) => Math.abs(b.gap || 0) - Math.abs(a.gap || 0))) {
    if (w.error) {
      console.log(`  [ERR]  ${w.key}: ${w.error}`);
    } else {
      console.log(`  [DIFF] ${w.key.padEnd(18)} | Google ₹${String(w.google).padEnd(4)} | Catalog ₹${String(w.catalog).padEnd(4)} | Polyline ₹${String(w.poly).padEnd(4)} | Gap ${w.gap >= 0 ? '+' : ''}₹${w.gap} (${w.origin})`);
    }
  }
}
