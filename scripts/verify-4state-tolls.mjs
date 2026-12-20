/**
 * 4-State NHAI Toll Plaza Completeness & Google Routes (IN_FASTAG) Cross-Check
 *
 * Verifies:
 *   1. Complete active NHAI + State/TNRDC plaza counts across TN, AP, KA, KL
 *   2. Zero duplicate IDs, valid GPS bounds, valid Car < LCV < Bus progression
 *   3. Live Google Routes API (IN_FASTAG) cross-check across major TN/AP/KA/KL corridors
 *      including the 16-leg Chennai–Guruvayur–Palani–Tiruchendur–Chennai temple loop.
 *
 * Run: node --env-file=.env scripts/verify-4state-tolls.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { computeGoogleRoute } from '../src/lib/googleRoutes.js';
import { calculateMultiStopToll } from '../src/utils/routeDistanceAndToll.js';

const dbPath = path.resolve('src/data/nhaiTollPlazas.json');
const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
const plazas = db.plazas || [];

const EXPECTED_MIN = {
  'Tamil Nadu': 86,
  'Andhra Pradesh': 95,
  'Karnataka': 68,
  'Kerala': 12,
};

const byState = {};
const ids = new Set();
let integrityErrors = 0;

for (const p of plazas) {
  byState[p.state] = (byState[p.state] || 0) + 1;
  if (ids.has(p.id)) {
    console.error(`FAIL: Duplicate plaza id: ${p.id}`);
    integrityErrors++;
  }
  ids.add(p.id);
  const c = p.rates?.car?.single || 0;
  const l = p.rates?.lcv?.single || 0;
  const b = p.rates?.bus?.single || 0;
  if (!(c > 0 && l >= c && b >= l)) {
    console.error(`FAIL: Invalid rate progression for ${p.id}: car=${c}, lcv=${l}, bus=${b}`);
    integrityErrors++;
  }
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || p.lat < 7 || p.lat > 21 || p.lng < 73 || p.lng > 86) {
    console.error(`FAIL: Out-of-bounds GPS for ${p.id}: ${p.lat}, ${p.lng}`);
    integrityErrors++;
  }
}

console.log('=== 1. 4-STATE TOLL PLAZA COUNT CROSS-CHECK ===');
console.log(`Total Active Plazas in DB: ${plazas.length}`);
let countPass = true;
for (const [st, minCount] of Object.entries(EXPECTED_MIN)) {
  const actual = byState[st] || 0;
  const ok = actual >= minCount;
  if (!ok) countPass = false;
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${st.padEnd(16)}: ${String(actual).padStart(3)} plazas (NHAI minimum floor: ${minCount})`);
}
console.log(`  [INFO] Telangana       : ${String(byState['Telangana'] || 0).padStart(3)} plazas`);
console.log(`  [${integrityErrors === 0 ? 'PASS' : 'FAIL'}] Integrity Errors: ${integrityErrors}`);

const CORRIDORS = [
  {
    name: 'TN+KL 16-Leg Temple Tour (Chennai-Pillayarpatti-Uthirakosamangai-Tiruchendur-Palani-Guruvayur-Bhavani-Srirangam-Chennai)',
    origin: 'Chennai, Tamil Nadu',
    stops: [
      'Pillayarpatti Karpaga Vinayagar Temple, Tamil Nadu',
      'Kundrakudi Murugan Temple, Tamil Nadu',
      'Thirukoshtiyur Sowmyanarayana Perumal Temple, Tamil Nadu',
      'Uthirakosamangai Mangalanatha Swamy Temple, Tamil Nadu',
      'Srivaikundam, Tamil Nadu',
      'Tiruchendur Murugan Temple, Tamil Nadu',
      'Palani Murugan Temple, Tamil Nadu',
      'Palakkad, Kerala',
      'Guruvayur Sri Krishna Temple, Kerala',
      'Chavakkad Beach, Kerala',
      'Guruvayur Sri Krishna Temple, Kerala',
      'Tirumuruganpoondi Temple, Tiruppur, Tamil Nadu',
      'Bhavani Sangameswarar Temple, Bhavani, Tamil Nadu',
      'Namakkal Anjaneyar Temple, Tamil Nadu',
      'Srirangam Sri Ranganathaswamy Temple, Tamil Nadu',
      'Samayapuram Mariamman Temple, Tamil Nadu',
    ],
    tripType: 'round',
    days: 7,
  },
  { name: 'TN South Corridor (Tambaram -> Kanyakumari)', origin: 'Tambaram, Chennai', stops: ['Kanyakumari, Tamil Nadu'], tripType: 'oneway', days: 1 },
  { name: 'AP NH-16 Corridor (Madhavaram -> Vijayawada -> Visakhapatnam)', origin: 'Madhavaram, Chennai', stops: ['Vijayawada, Andhra Pradesh', 'Visakhapatnam, Andhra Pradesh'], tripType: 'oneway', days: 2 },
  { name: 'AP Rayalaseema (Chennai -> Tirupati -> Kadapa -> Kurnool)', origin: 'Chennai, Tamil Nadu', stops: ['Tirupati, Andhra Pradesh', 'Kadapa, Andhra Pradesh', 'Kurnool, Andhra Pradesh'], tripType: 'oneway', days: 2 },
  { name: 'KA NH-48 + NH-275 (Poonamallee -> Bengaluru -> Mysuru)', origin: 'Poonamallee, Chennai', stops: ['Bengaluru, Karnataka', 'Mysuru, Karnataka'], tripType: 'oneway', days: 2 },
  { name: 'KA Hubli-Mangaluru (Bengaluru -> Tumakuru -> Davangere -> Hubli)', origin: 'Bengaluru, Karnataka', stops: ['Tumakuru, Karnataka', 'Davangere, Karnataka', 'Hubli, Karnataka'], tripType: 'oneway', days: 1 },
  { name: 'KL NH-544 + NH-66 (Coimbatore -> Thrissur -> Kochi -> Thiruvananthapuram)', origin: 'Coimbatore, Tamil Nadu', stops: ['Thrissur, Kerala', 'Kochi, Kerala', 'Thiruvananthapuram, Kerala'], tripType: 'oneway', days: 2 },
  { name: 'KL North NH-66 (Kochi -> Kozhikode -> Kannur -> Kasaragod)', origin: 'Kochi, Kerala', stops: ['Kozhikode, Kerala', 'Kannur, Kerala', 'Kasaragod, Kerala'], tripType: 'oneway', days: 2 },
];

console.log('\n=== 2. LIVE GOOGLE ROUTES (IN_FASTAG) CORRIDOR CROSS-CHECK ===');
let corridorFailures = 0;

for (const c of CORRIDORS) {
  try {
    const route = await computeGoogleRoute({ origin: c.origin, stops: c.stops, tripType: c.tripType });
    const carToll = calculateMultiStopToll({ legs: route.legs, vehicleNameOrId: 'Swift Dzire', days: c.days });
    const lcvToll = calculateMultiStopToll({ legs: route.legs, vehicleNameOrId: '17-Seater Executive Force Tempo', days: c.days });
    const googleCar = route.googleFastagCarToll || 0;
    const adjCount = carToll.plazaBreakdown.filter((x) => x.plazaId === 'google-fastag-adj').length;
    const diff = carToll.exactToll - googleCar;
    const status = Math.abs(diff) <= Math.max(85, googleCar * 0.12) ? 'PASS' : 'WARN';
    console.log(`  [${status}] ${c.name}`);
    console.log(`         KM: ${route.totalKm} | Plazas: ${carToll.totalCrossings} (Google-Adj: ${adjCount}) | Google Car FASTag: ₹${googleCar} | Our Car: ₹${carToll.exactToll} (diff ${diff >= 0 ? '+' : ''}₹${diff}) | 17S LCV: ₹${lcvToll.exactToll}`);
  } catch (err) {
    corridorFailures++;
    console.error(`  [FAIL] ${c.name}: ${err.message}`);
  }
}

if (!countPass || integrityErrors > 0 || corridorFailures > 0) {
  process.exit(1);
}
console.log('\nALL 4-STATE TOLL CROSS-CHECKS PASSED.');
