import fs from 'fs';
import path from 'path';
import { computeOutstationRoundTripEstimate } from '../src/utils/outstationFareHelper.js';

const root = process.cwd();
const tc = JSON.parse(fs.readFileSync(path.join(root, 'src/data/tariff_config.json'), 'utf8'));
const sd = JSON.parse(fs.readFileSync(path.join(root, 'src/data/serviceDetails.json'), 'utf8'));

let failures = 0;
function assertEq(label, actual, expected) {
  if (actual !== expected) {
    console.error(`MISMATCH [${label}]: got ${actual}, expected ${expected}`);
    failures++;
  }
}

// 1. Verify Mahabalipuram & Kanchipuram 200km cars / 300km tempo
for (const slug of ['mahabalipuram-ecr-temple-route', 'kanchipuram-temple-trip']) {
  const s = sd.find((x) => x.slug === slug);
  const estSedan = computeOutstationRoundTripEstimate({ destinationText: slug.replace(/-/g, ' '), vehicleKey: 'sedan', tariffConfig: tc });
  const estTempo = computeOutstationRoundTripEstimate({ destinationText: slug.replace(/-/g, ' '), vehicleKey: 'tempo', tariffConfig: tc });
  assertEq(`${slug} sedan km`, estSedan.billedKm, 200);
  assertEq(`${slug} sedan fare`, estSedan.totalFare, 3375);
  assertEq(`${slug} tempo km`, estTempo.billedKm, 300);
  assertEq(`${slug} tempo fare`, estTempo.totalFare, 8255);
  const sedanRow = s.tariff.rows.find((r) => /sedan|dzire/i.test(r[0]));
  const jsonPrice = parseInt((sedanRow[2] || '').replace(/[^0-9]/g, ''), 10);
  assertEq(`${slug} JSON sedan`, jsonPrice, estSedan.totalFare);
}

// 2. Verify Telangana (TS) permit on Hyderabad
const hyd = computeOutstationRoundTripEstimate({ destinationText: 'hyderabad', vehicleKey: 'sedan', tariffConfig: tc });
assertEq('hyderabad statePermit', hyd.statePermit, 500);
assertEq('hyderabad totalFare', hyd.totalFare, 20300);

// 3. Verify Rameswaram 2-day alignment
const ram = computeOutstationRoundTripEstimate({ destinationText: 'rameswaram', vehicleKey: 'sedan', tariffConfig: tc });
assertEq('rameswaram days', ram.days, 2);
assertEq('rameswaram totalFare', ram.totalFare, 18082);

// 4. Verify chatgpt-product-catalog.csv has no stale Kanchipuram 3500 (if present locally)
const csvPath = path.join(root, 'chatgpt-product-catalog.csv');
if (fs.existsSync(csvPath)) {
  const csv = fs.readFileSync(csvPath, 'utf8');
  if (csv.includes('KT-TOUR-KANCHIPURAM-TEMPLE-TRIP-DZIRE-1D') && !csv.includes('3375.00 INR')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Kanchipuram 1D Dzire not updated to 3375.00 INR');
    failures++;
  }
}

if (failures > 0) {
  console.error(`\nVerification FAILED with ${failures} mismatch(es).`);
  process.exit(1);
}
console.log('ALL PRICING & SYNC CHECKS PASSED (0 conflicts).');
