/**
 * Automated Geospatial, NHAI Toll Plaza, Permit, Hill Surcharge & Multi-Stop Audit
 * Run: node scripts/audit-routes-and-tolls.mjs
 */
import fs from 'fs';
import {
  KNOWN_DESTINATIONS,
  resolveCanonicalCityCoords,
  resolveExactRouteDistance,
  resolveMultiStopRoute,
  calculateExactRouteToll,
  calculateMultiStopToll,
  getNhaiTollClass,
} from '../src/utils/routeDistanceAndToll.js';
import {
  getHillChargeForRoute,
  getMultiStatePermitBreakdown,
} from '../src/utils/masterTariff.js';
import { computeOutstationRoundTripEstimate } from '../src/utils/outstationFareHelper.js';
import { isVehicleEligibleForOneWay } from '../src/utils/vehicleEligibility.js';

const tariffConfig = JSON.parse(fs.readFileSync('src/data/tariff_config.json', 'utf8'));
const nhaiPlazas = JSON.parse(fs.readFileSync('src/data/nhaiTollPlazas.json', 'utf8')).plazas;

let failures = 0;
const fail = (msg) => {
  failures++;
  console.error(`  [FAIL] ${msg}`);
};
const pass = (msg) => console.log(`  [PASS] ${msg}`);

function ptSegDist(pLat, pLng, aLat, aLng, bLat, bLng) {
  const cosLat = Math.cos((pLat * Math.PI) / 180);
  const px = (pLng - aLng) * 111320 * cosLat;
  const py = (pLat - aLat) * 111132;
  const bx = (bLng - aLng) * 111320 * cosLat;
  const by = (bLat - aLat) * 111132;
  const lenSq = bx * bx + by * by;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (px * bx + py * by) / lenSq)) : 0;
  return Math.hypot(px - t * bx, py - t * by);
}

// ─── 1. AUDIT ALL CANONICAL DESTINATION COORDINATES ─────────────────────────
console.log('\n=== 1. CANONICAL GEOCODING AUDIT (ALL KNOWN_DESTINATIONS) ===');
let missingCanonical = [];
for (const key of Object.keys(KNOWN_DESTINATIONS)) {
  const coords = resolveCanonicalCityCoords(key);
  if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) {
    missingCanonical.push(key);
  }
}
if (missingCanonical.length > 0) {
  fail(`Missing canonical coords for KNOWN_DESTINATIONS: ${missingCanonical.join(', ')}`);
} else {
  pass(`All ${Object.keys(KNOWN_DESTINATIONS).length} KNOWN_DESTINATIONS keys resolve canonically without state-centroid fallback.`);
}
const pondyCoords = resolveCanonicalCityCoords('Pondicherry');
if (!pondyCoords || pondyCoords.lat < 11.8 || pondyCoords.lat > 12.1) {
  fail(`Pondicherry resolved to wrong lat/lng: ${JSON.stringify(pondyCoords)}`);
} else {
  pass(`Pondicherry resolves to Puducherry City (${pondyCoords.lat}, ${pondyCoords.lng}), not Karaikal.`);
}

// ─── 2. AUDIT ALL NHAI TOLL PLAZAS AGAINST LIVE OSRM CORRIDORS ──────────────
console.log(`\n=== 2. NHAI TOLL PLAZA CENTERLINE AUDIT (${nhaiPlazas.length} PLAZAS) ===`);
const corridors = [
  ['NH48', [80.2707, 13.0827], [79.1325, 12.9165], [78.6177, 12.6819], [78.2137, 12.5186], [77.8253, 12.7409], [77.5946, 12.9716]],
  ['NH275', [77.5946, 12.9716], [77.2812, 12.7150], [76.6946, 12.4084], [76.6394, 12.2958]],
  ['NH44-North', [77.5946, 12.9716], [77.6371, 13.1994], [77.7916, 13.7845], [77.6006, 14.6819]],
  ['NH75', [80.2707, 13.0827], [78.3956, 13.1642], [77.7981, 13.0707], [77.5946, 12.9716]],
  ['NH32', [80.2707, 13.0827], [79.4861, 11.9401]],
  ['NH38/44-South', [79.4861, 11.9401], [78.7047, 10.7905], [78.1198, 9.9252], [77.7567, 8.7139], [77.5385, 8.0883]],
  ['NH79', [79.2914, 11.6904], [78.6006, 11.5964], [78.1460, 11.6643]],
  ['NH544-Salem-Coimbatore', [78.1460, 11.6643], [77.9255, 11.4914], [76.9558, 11.0168]],
  ['NH544-Coimbatore-Kochi', [76.9558, 11.0168], [76.2675, 10.4260], [76.3085, 10.0261]],
  ['NH66-Kochi', [76.3085, 10.0261], [76.3045, 9.8650]],
  ['NH16/65', [80.2707, 13.0827], [79.9865, 14.4426], [80.0499, 15.5057], [80.6480, 16.5062], [79.6239, 17.1314], [78.4867, 17.3850]],
  ['NH716', [80.2707, 13.0827], [79.9089, 13.1431], [79.6169, 13.1753], [79.4192, 13.6288]],
  ['NH140', [79.1325, 12.9165], [79.4192, 13.6288]],
  ['ECR', [80.2707, 13.0827], [80.2462, 12.8793], [80.1927, 12.6269], [79.8306, 11.9341]],
  ['NH66-Pondy', [79.6552, 12.2300], [79.8306, 11.9341]],
  ['NH77', [79.6552, 12.2300], [79.0747, 12.2253], [78.5380, 12.2680], [78.2137, 12.5186]],
  ['NH87', [78.1198, 9.9252], [78.5900, 9.5450], [79.3129, 9.2876]],
  ['NH83/44-Kodai', [78.7047, 10.7905], [77.9803, 10.3624], [77.9218, 10.1759], [78.1198, 9.9252]],
  ['NH83-Thanjavur', [78.7047, 10.7905], [79.1378, 10.7870]],
  ['NH81-Karur', [78.7047, 10.7905], [78.0766, 10.9601]],
  ['NH44-Salem-Karur', [78.2137, 12.5186], [78.1460, 11.6643], [78.0766, 10.9601], [77.9803, 10.3624]],
  ['Chennai-Bypass', [80.1195, 12.9229], [80.1624, 13.0524], [80.1818, 13.1366], [80.1694, 13.2170]],
  ['Chennai-ORR', [80.0802, 12.9301], [80.0744, 13.0656], [80.1500, 13.2400]],
];

const corridorCoords = [];
for (const [name, ...pts] of corridors) {
  const str = pts.map((p) => `${p[0]},${p[1]}`).join(';');
  const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${str}?overview=full&geometries=geojson`);
  if (res.ok) {
    const json = await res.json();
    if (json.routes?.[0]?.geometry?.coordinates) {
      corridorCoords.push({ name, coords: json.routes[0].geometry.coordinates });
    }
  }
}

let offRoadCount = 0;
for (const p of nhaiPlazas) {
  let bestD = Infinity;
  for (const c of corridorCoords) {
    for (let i = 0; i < c.coords.length - 1; i++) {
      const [aLng, aLat] = c.coords[i];
      const [bLng, bLat] = c.coords[i + 1];
      if (Math.abs(p.lat - aLat) > 0.1 && Math.abs(p.lat - bLat) > 0.1) continue;
      if (Math.abs(p.lng - aLng) > 0.1 && Math.abs(p.lng - bLng) > 0.1) continue;
      const d = ptSegDist(p.lat, p.lng, aLat, aLng, bLat, bLng);
      if (d < bestD) bestD = d;
    }
  }
  if (bestD > 350) {
    offRoadCount++;
    fail(`Plaza "${p.id}" (${p.name}, ${p.highway}) is ${Math.round(bestD)} m off OSRM highway centerline (>350 m)`);
  }
}
if (offRoadCount === 0) {
  pass(`All ${nhaiPlazas.length} NHAI toll plazas lie within <= 350 m of verified OSRM highway centerlines.`);
}

// ─── 3. SINGLE-CITY OUTSTATION TRIPS (11 ROUTES / 12 CASES) ───────────────────
console.log('\n=== 3. SINGLE-CITY OUTSTATION TRIP MATRIX ===');
const singleCases = [
  { dest: 'Tirupati', days: 1, minKm: 120, maxKm: 155, expectStates: ['AP'], expectHill: false, expectCheckpost: /Renigunta|Tirupati/i },
  { dest: 'Tirupati', days: 2, minKm: 120, maxKm: 155, expectStates: ['AP'], expectHill: false, expectCheckpost: /Renigunta|Tirupati/i },
  { dest: 'Pondicherry', days: 1, minKm: 135, maxKm: 170, expectStates: ['PY'], expectHill: false, expectCheckpost: /Kalapet|ECR|Gorimedu/i },
  { dest: 'Kanchipuram', days: 1, minKm: 65, maxKm: 90, expectStates: [], expectHill: false },
  { dest: 'Mahabalipuram', days: 1, minKm: 45, maxKm: 70, expectStates: [], expectHill: false },
  { dest: 'Vellore Golden Temple', days: 1, minKm: 125, maxKm: 160, expectStates: [], expectHill: false },
  { dest: 'Thiruvannamalai', days: 1, minKm: 175, maxKm: 215, expectStates: [], expectHill: false },
  { dest: 'Bangalore', days: 2, minKm: 320, maxKm: 375, expectStates: ['KA'], expectHill: false, expectCheckpost: /Attibele|Hosur/i },
  { dest: 'Yelagiri Hills', days: 2, minKm: 210, maxKm: 255, expectStates: [], expectHill: true },
  { dest: 'Ooty', days: 3, minKm: 520, maxKm: 590, expectStates: [], expectHill: true },
  { dest: 'Kodaikanal', days: 3, minKm: 495, maxKm: 565, expectStates: [], expectHill: true },
  { dest: 'Rameswaram', days: 3, minKm: 525, maxKm: 595, expectStates: [], expectHill: false },
  { dest: 'Kumbakonam', days: 2, minKm: 280, maxKm: 340, expectStates: [], expectHill: false },
];

for (const tc of singleCases) {
  const r = await resolveExactRouteDistance({ originText: 'Chennai', destText: tc.dest });
  const toll = calculateExactRouteToll({
    plazas: r.plazas,
    verified: r.verified,
    destinationText: tc.dest,
    originText: 'Chennai',
    vehicleNameOrId: 'Swift Dzire',
    tripType: 'round',
    days: tc.days,
    durationHours: tc.days * 24,
  });
  const hill = getHillChargeForRoute(tc.dest, 'Swift Dzire', tariffConfig, r.destCoords, r);
  const permit = getMultiStatePermitBreakdown(r.crossesStates || [], 'sedan', tc.days, tariffConfig);
  const okKm = r.oneWayKm >= tc.minKm && r.oneWayKm <= tc.maxKm;
  const okToll = toll.verified && toll.exactToll > 0;
  const okStates = tc.expectStates.every((st) => (r.crossesStates || []).includes(st));
  const okHill = Boolean(hill.isHillStation) === tc.expectHill;
  const okCp = !tc.expectCheckpost || tc.expectCheckpost.test(r.entryCheckpost || '');

  if (okKm && okToll && okStates && okHill && okCp) {
    pass(`${tc.dest} (${tc.days}d): ${r.oneWayKm} km | Toll ₹${toll.exactToll} (${toll.plazaCount}p) | Permit ₹${permit?.totalPermit || 0} | Hill ₹${hill.hillCharge} | CP: ${r.entryCheckpost || '-'}`);
  } else {
    fail(`${tc.dest} (${tc.days}d): km=${r.oneWayKm} (ok=${okKm}), toll=₹${toll.exactToll} (ok=${okToll}), states=${JSON.stringify(r.crossesStates)} (ok=${okStates}), hill=${hill.isHillStation} (ok=${okHill}), cp=${r.entryCheckpost} (ok=${okCp})`);
  }
}

// ─── 4. MULTI-STOP LOOPS (6 REAL SOUTH INDIAN TOURS) ────────────────────────
console.log('\n=== 4. MULTI-STOP / MULTI-CITY LOOP MATRIX ===');
// Legs genuinely on rural state/forest roads with 0 NHAI plazas are explicitly allowlisted
const GENUINE_TOLL_FREE_LEGS = new Set([
  'kanchipuram->thiruvannamalai', // SH-116 Vandavasi-Chetpet state highway
  'mysore->ooty',                 // Bandipur / Mudumalai forest road (NH-766/SH-67)
  'tirupati->srikalahasti',       // 39 km short NH-71 connector
]);

const multiCases = [
  { label: 'Tirupati -> Pondicherry', stops: ['Tirupati', 'Pondicherry'], days: 2, minKm: 490, maxKm: 580, expectStates: ['AP', 'PY'], expectHill: false },
  { label: 'Pondicherry -> Tirupati', stops: ['Pondicherry', 'Tirupati'], days: 2, minKm: 490, maxKm: 580, expectStates: ['PY', 'AP'], expectHill: false },
  { label: 'Kanchipuram -> Thiruvannamalai -> Pondicherry', stops: ['Kanchipuram', 'Thiruvannamalai', 'Pondicherry'], days: 2, minKm: 430, maxKm: 520, expectStates: ['PY'], expectHill: false },
  { label: 'Vellore -> Tirupati -> Srikalahasti', stops: ['Vellore', 'Tirupati', 'Srikalahasti'], days: 2, minKm: 375, maxKm: 460, expectStates: ['AP'], expectHill: false },
  { label: 'Bangalore -> Mysore -> Ooty', stops: ['Bangalore', 'Mysore', 'Ooty'], days: 4, minKm: 1120, maxKm: 1320, expectStates: ['KA'], forbidStates: ['AP'], expectHill: true },
  { label: 'Trichy -> Madurai -> Rameswaram -> Kanyakumari', stops: ['Trichy', 'Madurai', 'Rameswaram', 'Kanyakumari'], days: 5, minKm: 1580, maxKm: 1820, expectStates: [], expectHill: false },
];

for (const mc of multiCases) {
  const r = await resolveMultiStopRoute({
    originText: 'Chennai, Tamil Nadu',
    stops: mc.stops.map((t) => ({ text: t })),
    tripType: 'round',
  });
  if (!r || !r.totalKm || !Array.isArray(r.legs) || r.legs.length !== mc.stops.length + 1) {
    fail(`${mc.label}: failed to resolve multi-stop route (totalKm=${r?.totalKm}, legs=${r?.legs?.length})`);
    continue;
  }
  const toll = calculateMultiStopToll({ legs: r.legs, vehicleNameOrId: 'Swift Dzire', days: mc.days });
  const hill = getHillChargeForRoute(mc.stops.join(' '), 'Swift Dzire', tariffConfig, null, r);
  const permit = getMultiStatePermitBreakdown(r.crossesStates || [], 'sedan', mc.days, tariffConfig);

  const okKm = r.totalKm >= mc.minKm && r.totalKm <= mc.maxKm;
  const okStates =
    mc.expectStates.every((st) => (r.crossesStates || []).includes(st)) &&
    (mc.forbidStates || []).every((st) => !(r.crossesStates || []).includes(st));
  const okHill = Boolean(hill.isHillStation) === mc.expectHill;
  const badZeroTollLegs = toll.legBreakdowns.filter((l) => {
    const legKey = `${l.fromShort.toLowerCase()}->${l.toShort.toLowerCase()}`;
    return l.km > 80 && l.legToll === 0 && !GENUINE_TOLL_FREE_LEGS.has(legKey);
  });

  if (okKm && okStates && okHill && badZeroTollLegs.length === 0 && toll.exactToll > 0) {
    pass(`${mc.label}: ${r.totalKm} km | Toll ₹${toll.exactToll} (${toll.totalCrossings} crossings) | States ${JSON.stringify(r.crossesStates)} (Permit ₹${permit?.totalPermit || 0}) | Hill ₹${hill.hillCharge}`);
  } else {
    fail(`${mc.label}: totalKm=${r.totalKm} (ok=${okKm}), states=${JSON.stringify(r.crossesStates)} (ok=${okStates}), hill=${hill.isHillStation} (ok=${okHill}), zeroTollLegs=${badZeroTollLegs.map((l) => `${l.fromShort}->${l.toShort}(${l.km}km)`).join(',')}`);
  }
  for (const l of toll.legBreakdowns) {
    console.log(`      Leg ${l.legIndex + 1}: ${l.fromShort} -> ${l.toShort} | ${l.km} km | ₹${l.legToll} | ${l.plazas.map((p) => `${p.name} ₹${p.applied}`).join(', ') || 'No NHAI Plazas'}`);
  }
}

// ─── 5. VEHICLE CLASSES & RULES.MD INVARIANTS ───────────────────────────────
console.log('\n=== 5. VEHICLE CLASS TOLL, MIN-KM, HILL & ONE-WAY ELIGIBILITY AUDIT ===');
const sedanEst = computeOutstationRoundTripEstimate({ destinationText: 'Ooty', vehicleKey: 'sedan', days: 3, tariffConfig });
const crystaEst = computeOutstationRoundTripEstimate({ destinationText: 'Ooty', vehicleKey: 'crysta', days: 3, tariffConfig });
const tempo12Est = computeOutstationRoundTripEstimate({ destinationText: 'Ooty', vehicleKey: '12-seater', days: 3, tariffConfig });
const tempo17Est = computeOutstationRoundTripEstimate({ destinationText: 'Ooty', vehicleKey: '17-seater', days: 3, tariffConfig });

if (getNhaiTollClass('Swift Dzire').key === 'car' && getNhaiTollClass('Innova Crysta').key === 'car') {
  pass('Sedan & Innova Crysta map to NHAI Class 1 (car).');
} else {
  fail('Sedan/Innova Crysta toll class mismatch.');
}
if (getNhaiTollClass('12-Seater Luxury Force Tempo').key === 'lcv' && getNhaiTollClass('17-Seater Executive Force Tempo').key === 'lcv') {
  pass('Tempo Traveller 12S & 17S map to NHAI Class 4 (lcv).');
} else {
  fail('Tempo Traveller toll class mismatch.');
}
const expectedTempoHill = Number(tariffConfig.hill_charges?.rates?.tempo || 1000);
const expectedCoachHill = Number(tariffConfig.hill_charges?.rates?.coach || 1500);
if (tempo12Est.includedToll > sedanEst.includedToll && tempo12Est.hillCharge === expectedTempoHill && tempo17Est.hillCharge === expectedCoachHill) {
  pass(`Tempo Traveller Ooty 3d: LCV Toll ₹${tempo12Est.includedToll} > Car ₹${sedanEst.includedToll}, Hill Surcharge 12S ₹${tempo12Est.hillCharge} / 17S ₹${tempo17Est.hillCharge} (matches tariff_config.json).`);
} else {
  fail(`Tempo Traveller Ooty check failed: tempo12=${JSON.stringify(tempo12Est)}, tempo17=${JSON.stringify(tempo17Est)}`);
}
const kanchiCrysta = computeOutstationRoundTripEstimate({ destinationText: 'Kanchipuram', vehicleKey: 'crysta', days: 1, tariffConfig });
const kanchiTempo12 = computeOutstationRoundTripEstimate({ destinationText: 'Kanchipuram', vehicleKey: '12-seater', days: 1, tariffConfig });
const kanchiSedan = computeOutstationRoundTripEstimate({ destinationText: 'Kanchipuram', vehicleKey: 'sedan', days: 1, tariffConfig });
const expectedCrystaMin = Number(tariffConfig.vehicles?.['Innova Crysta']?.min_km_per_day || 250);
if (kanchiSedan.billedKm === 250 && kanchiCrysta.billedKm === expectedCrystaMin && kanchiTempo12.billedKm === 300) {
  pass(`Minimum daily billing verified on short trip (Kanchipuram 1d): Sedan ${kanchiSedan.billedKm} km, Crysta ${kanchiCrysta.billedKm} km, Tempo 12S ${kanchiTempo12.billedKm} km.`);
} else {
  fail(`Min daily km mismatch: Sedan=${kanchiSedan.billedKm}, Crysta=${kanchiCrysta.billedKm}, Tempo12=${kanchiTempo12.billedKm}`);
}
if (
  isVehicleEligibleForOneWay('Swift Dzire', { seats: '4+1', category: 'sedan' }) === true &&
  isVehicleEligibleForOneWay('Innova Crysta', { seats: '7+1', category: 'muv' }) === true &&
  isVehicleEligibleForOneWay('12-Seater Luxury Force Tempo', { seats: '12+1', category: 'tempo' }) === false &&
  isVehicleEligibleForOneWay('17-Seater Executive Force Tempo', { seats: '17+1', category: 'coach' }) === false
) {
  pass('One-Way Drop eligibility enforces <=7 seats (Cars allowed, Tempo 12S/17S strictly blocked).');
} else {
  fail('One-Way Drop eligibility violated.');
}

console.log(`\n=== AUDIT SUMMARY: ${failures === 0 ? 'ALL CHECKS PASSED (0 FAILURES)' : `${failures} FAILURE(S)`} ===`);
process.exit(failures === 0 ? 0 : 1);
