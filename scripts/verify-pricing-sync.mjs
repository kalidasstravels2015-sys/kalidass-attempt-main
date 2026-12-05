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

// 1. Verify Mahabalipuram (250km cars / 300km tempo) & Kanchipuram (250km cars / 300km tempo)
const shortTourExpectations = [
  { slug: 'mahabalipuram-ecr-temple-route', expectedKm: 250, expectedSedan: 4075, expectedTempo: 8255 },
  { slug: 'kanchipuram-temple-trip', expectedKm: 250, expectedSedan: 4075, expectedTempo: 8255 },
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

// 4. Verify chatgpt-product-catalog.csv sync & Rule 11 compliance
const csvPath = path.join(root, 'chatgpt-product-catalog.csv');
if (fs.existsSync(csvPath)) {
  const csvLines = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).filter(Boolean);
  const csv = csvLines.join('\n');
  if (csv.includes('KT-TOUR-KANCHIPURAM-TEMPLE-TRIP-DZIRE-1D') && !csv.includes('4075.00 INR')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Kanchipuram 1D Dzire not updated to 4075.00 INR');
    failures++;
  }
  if (!csv.includes('KT-FLEET-OUTSTATION-KIA-CARENS')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Missing Kia Carens outstation SKU');
    failures++;
  }
  if (!csv.includes('KT-WEDDING-VINTAGE-CONVERTIBLE-4H')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Missing Vintage Luxury Wedding Cars SKUs');
    failures++;
  }
  for (const line of csvLines) {
    const sku = line.split(',')[0] || '';
    if (/TEMPO|URBANIA|MINI-BUS/i.test(sku)) {
      if (line.includes('₹500 advance')) {
        console.error(`RULE 11 VIOLATION [chatgpt-product-catalog.csv]: Tempo/Urbania/MiniBus has ₹500 advance -> ${sku}`);
        failures++;
      }
      if (/^KT-(?:ROUTE-[A-Z0-9-]+-OW|MAA-DROP)-/i.test(sku) || (sku.startsWith('KT-FLEET-OUTSTATION-') && /One-Way Drop/i.test(line))) {
        console.error(`RULE 11 VIOLATION [chatgpt-product-catalog.csv]: Tempo/Urbania/MiniBus has One-Way Drop -> ${sku}`);
        failures++;
      }
    }
  }
}

// 5. Verify LLM / AI / OpenAPI discovery files
const discoveryChecks = [
  { file: 'public/ai.txt', mustInclude: ['Kia Carens', '₹19/km', '₹2,000'] },
  { file: 'public/llms.txt', mustInclude: ['Kia Carens', '₹19/km', 'Vintage'], mustExclude: ['undefined.'] },
  { file: 'public/.well-known/llms.txt', mustInclude: ['Kia Carens', '₹19/km', 'Vintage'], mustExclude: ['undefined.'] },
  { file: 'public/llms-full.txt', mustInclude: ['Kia Carens', '₹19/km', 'Vintage'] },
  { file: 'public/openapi.json', mustInclude: ['Kia Carens', 'one_way_eligible', 'Vintage'] },
];
for (const chk of discoveryChecks) {
  const p = path.join(root, chk.file);
  if (!fs.existsSync(p)) {
    console.error(`MISSING [${chk.file}]`);
    failures++;
    continue;
  }
  const content = fs.readFileSync(p, 'utf8');
  for (const token of chk.mustInclude || []) {
    if (!content.includes(token)) {
      console.error(`MISMATCH [${chk.file}]: missing '${token}'`);
      failures++;
    }
  }
  for (const bad of chk.mustExclude || []) {
    if (content.includes(bad)) {
      console.error(`STALE TOKEN [${chk.file}]: found '${bad}'`);
      failures++;
    }
  }
}

// 6. Verify AI assistant endpoints (functions/api/ai-chat.js & src/pages/api/ai-chat.ts)
const aiJs = fs.readFileSync(path.join(root, 'functions/api/ai-chat.js'), 'utf8');
const aiTs = fs.readFileSync(path.join(root, 'src/pages/api/ai-chat.ts'), 'utf8');
for (const [label, src] of [['functions/api/ai-chat.js', aiJs], ['src/pages/api/ai-chat.ts', aiTs]]) {
  if (!src.includes('Kia Carens') || !src.includes('₹19/km')) {
    console.error(`MISMATCH [${label}]: missing Kia Carens ₹19/km`);
    failures++;
  }
  if (!src.includes('Vintage') || !src.includes('18,000')) {
    console.error(`MISMATCH [${label}]: missing Vintage Luxury Wedding Cars`);
    failures++;
  }
  if (!src.includes('8,400')) {
    console.error(`MISMATCH [${label}]: Tempo 12S 12hr/120km should be ₹8,400`);
    failures++;
  }
}
if (aiJs.includes('Driver Bata ₹400') || aiJs.includes('driver bata ₹400') || aiJs.includes('4 hrs / 40 km: ₹1,350')) {
  console.error('STALE RATE [functions/api/ai-chat.js]: found old ₹400 bata or ₹1,350 local rate');
  failures++;
}

if (failures > 0) {
  console.error(`\nVerification FAILED with ${failures} mismatch(es).`);
  process.exit(1);
}
console.log('ALL PRICING & SYNC CHECKS PASSED (0 conflicts).');
