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

// 1. Verify Mahabalipuram (200km cars / 300km tempo) & Kanchipuram (250km cars / 300km tempo)
const shortTourExpectations = [
  { slug: 'mahabalipuram-ecr-temple-route', expectedKm: 200, expectedSedan: 3375, expectedTempo: 8255 },
  { slug: 'kanchipuram-temple-trip', expectedKm: 250, expectedSedan: 4155, expectedTempo: 8380 },
];
for (const { slug, expectedKm, expectedSedan, expectedTempo } of shortTourExpectations) {
  const s = sd.find((x) => x.slug === slug);
  const estSedan = computeOutstationRoundTripEstimate({ destinationText: slug.replace(/-/g, ' '), vehicleKey: 'sedan', tariffConfig: tc });
  const estTempo = computeOutstationRoundTripEstimate({ destinationText: slug.replace(/-/g, ' '), vehicleKey: 'tempo', tariffConfig: tc });
  assertEq(`${slug} sedan km`, estSedan.billedKm, expectedKm);
  assertEq(`${slug} sedan fare`, estSedan.totalFare, expectedSedan);
  assertEq(`${slug} tempo km`, estTempo.billedKm, 300);
  assertEq(`${slug} tempo fare`, estTempo.totalFare, expectedTempo);
  const sedanRow = s.tariff.rows.find((r) => /sedan|dzire/i.test(r[0]));
  const jsonPrice = parseInt((sedanRow[2] || '').replace(/[^0-9]/g, ''), 10);
  assertEq(`${slug} JSON sedan`, jsonPrice, estSedan.totalFare);
}

// 2. Verify Telangana (TS) permit on Hyderabad
const hyd = computeOutstationRoundTripEstimate({ destinationText: 'hyderabad', vehicleKey: 'sedan', tariffConfig: tc });
assertEq('hyderabad statePermit', hyd.statePermit, 500);
assertEq('hyderabad totalFare', hyd.totalFare, 21750);

// 3. Verify Rameswaram 2-day alignment
const ram = computeOutstationRoundTripEstimate({ destinationText: 'rameswaram', vehicleKey: 'sedan', tariffConfig: tc });
assertEq('rameswaram days', ram.days, 2);
assertEq('rameswaram totalFare', ram.totalFare, 18082);

// 4. Verify chatgpt-product-catalog.csv has updated Kanchipuram 4075 (if present locally)
const csvPath = path.join(root, 'chatgpt-product-catalog.csv');
if (fs.existsSync(csvPath)) {
  const csv = fs.readFileSync(csvPath, 'utf8');
  if (csv.includes('KT-TOUR-KANCHIPURAM-TEMPLE-TRIP-DZIRE-1D') && !csv.includes('4155.00 INR')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Kanchipuram 1D Dzire not updated to 4155.00 INR');
    failures++;
  }
}

if (failures > 0) {
  console.error(`\nVerification FAILED with ${failures} mismatch(es).`);
  process.exit(1);
}
console.log('ALL PRICING & SYNC CHECKS PASSED (0 conflicts).');
