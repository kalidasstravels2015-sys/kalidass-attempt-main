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
  { slug: 'mahabalipuram-ecr-temple-route', expectedKm: 250, expectedSedan: 4075, expectedTempo: 8075 },
  { slug: 'kanchipuram-temple-trip', expectedKm: 250, expectedSedan: 4075, expectedTempo: 8075 },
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

// 2. Verify Telangana (TS) permit on Hyderabad (multi-day: includes est. tolls in estimate)
const hyd = computeOutstationRoundTripEstimate({ destinationText: 'hyderabad', vehicleKey: 'sedan', tariffConfig: tc });
assertEq('hyderabad statePermit', hyd.statePermit, 500);
assertEq('hyderabad totalFare', hyd.totalFare, 21760);

// 3. Verify Rameswaram 2-day alignment (includes est. tolls in estimate)
const ram = computeOutstationRoundTripEstimate({ destinationText: 'rameswaram', vehicleKey: 'sedan', tariffConfig: tc });
assertEq('rameswaram days', ram.days, 2);
assertEq('rameswaram totalFare', ram.totalFare, 18182);

// 4. Verify chatgpt-product-catalog.csv sync & Rule 11 compliance
function parseCsvLine(line) {
  const fields = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

const csvPath = path.join(root, 'chatgpt-product-catalog.csv');
if (fs.existsSync(csvPath)) {
  const csvLines = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).filter(Boolean);
  const csv = csvLines.join('\n');
  const expectedCols = parseCsvLine(csvLines[0]).length;
  const sdBySlug = new Map(sd.map((x) => [x.slug, x]));

  if (csv.includes('KT-TOUR-KANCHIPURAM-TEMPLE-TRIP-DZIRE-1D') && !csv.includes('4075.00 INR')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Kanchipuram 1D Dzire not updated to 4075.00 INR');
    failures++;
  }
  if (!csv.includes('KT-FLEET-OUTSTATION-KIA-CARENS')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Missing Kia Carens outstation SKU');
    failures++;
  }
  if (!csv.includes('KT-FLEET-OUTSTATION-INNOVA-HYCROSS')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Missing Innova Hycross outstation SKU');
    failures++;
  }
  if (!csv.includes('KT-WEDDING-VINTAGE-CONVERTIBLE-6H')) {
    console.error('MISMATCH [chatgpt-product-catalog.csv]: Missing Vintage Luxury Wedding Cars SKUs');
    failures++;
  }
  if (csv.includes('undefined') || JSON.stringify(sd).includes('₹undefined')) {
    console.error('STALE/BROKEN TOKEN: Found "undefined" in chatgpt-product-catalog.csv or serviceDetails.json');
    failures++;
  }
  for (const cargoSku of [
    'KT-CARGO-BADA-DOST-LOCAL-SHIFTING',
    'KT-CARGO-BADA-DOST-HALF-DAY',
    'KT-CARGO-BADA-DOST-FULL-DAY',
    'KT-CARGO-BADA-DOST-OUTSTATION',
    'KT-CARGO-BADA-DOST-MONTHLY-B2B',
  ]) {
    if (!csv.includes(cargoSku)) {
      console.error(`MISMATCH [chatgpt-product-catalog.csv]: Missing Bada Dost Cargo SKU -> ${cargoSku}`);
      failures++;
    }
  }

  for (let i = 1; i < csvLines.length; i++) {
    const line = csvLines[i];
    const fields = parseCsvLine(line);
    const sku = fields[0] || '';
    if (fields.length !== expectedCols) {
      console.error(`CSV FORMAT ERROR [chatgpt-product-catalog.csv]: line ${i + 1} (${sku}) has ${fields.length} cols, expected ${expectedCols}`);
      failures++;
      continue;
    }

    // Verify image_url points to a real file in public/
    const imgUrl = fields[6] || '';
    try {
      const imgPath = new URL(imgUrl).pathname;
      if (!fs.existsSync(path.join(root, 'public', imgPath))) {
        console.error(`BROKEN IMAGE [chatgpt-product-catalog.csv]: ${sku} -> ${imgUrl} not found in public/`);
        failures++;
      }
    } catch {
      console.error(`INVALID IMAGE URL [chatgpt-product-catalog.csv]: ${sku} -> ${imgUrl}`);
      failures++;
    }

    if (sku.startsWith('KT-SVC-MAHABALIPURAM-') && (fields[3] || '').includes('200 km package')) {
      console.error(`STALE COPY [chatgpt-product-catalog.csv]: ${sku} still references 200 km package`);
      failures++;
    }

    if (/TEMPO|URBANIA|MINI-BUS/i.test(sku)) {
      if (line.includes('₹2,000 advance')) {
        console.error(`RULE 11 VIOLATION [chatgpt-product-catalog.csv]: Tempo/Urbania/MiniBus has stale ₹2,000 advance (must be ₹1,000) -> ${sku}`);
        failures++;
      }
      if (/^KT-(?:ROUTE-[A-Z0-9-]+-OW|MAA-DROP)-/i.test(sku) || (sku.startsWith('KT-FLEET-OUTSTATION-') && /One-Way Drop/i.test(line))) {
        console.error(`RULE 11 VIOLATION [chatgpt-product-catalog.csv]: Tempo/Urbania/MiniBus has One-Way Drop -> ${sku}`);
        failures++;
      }
    }

    // Verify KT-SVC-* parity with serviceDetails.json
    if (sku.startsWith('KT-SVC-') && !sku.startsWith('KT-SVC-YELAGIRI-HILLS-WEEKEND-')) {
      const urlMatch = (fields[4] || '').match(/https:\/\/kalidasstravels\.in\/services\/([^/]+)\//);
      const s = urlMatch ? sdBySlug.get(urlMatch[1]) : null;
      if (s?.tariff?.rows) {
        const rest = sku.replace(`KT-SVC-${urlMatch[1].toUpperCase()}-`, '');
        const idxMatch = rest.match(/^(\d+)-/);
        const row = idxMatch ? s.tariff.rows[parseInt(idxMatch[1], 10) - 1] : null;
        if (row) {
          const headers = s.tariff.headers || [];
          const totalIdx = headers.findIndex(
            (h) => /total\s*cost|flat\s*cost|package\s*cost|package\s*tariff|round-trip\s*cost|charges|rate/i.test(h) && !/rate\/km/i.test(h)
          );
          let pIdx = totalIdx;
          if (pIdx === -1) {
            row.forEach((cell, idx) => {
              if (idx > 0 && typeof cell === 'string' && cell.trim().startsWith('₹')) pIdx = idx;
            });
          }
          const cell = pIdx !== -1 ? String(row[pIdx] || '').trim() : '';
          const m = cell.match(/^₹([\d,]+)$/);
          if (m) {
            const expectedPrice = `${parseInt(m[1].replace(/,/g, ''), 10)}.00 INR`;
            if (fields[7] !== expectedPrice) {
              console.error(`MISMATCH [chatgpt-product-catalog.csv]: ${sku} price is ${fields[7]}, expected ${expectedPrice}`);
              failures++;
            }
          }
        }
      }
    }

    // Verify KT-ROUTE-*-RT-* parity with computed 2-day RT estimates
    if (/^KT-ROUTE-(?:BLR|MADURAI)-RT-/.test(sku)) {
      const dest = sku.startsWith('KT-ROUTE-BLR-') ? 'Bangalore' : 'Madurai';
      const lower = sku.toLowerCase();
      const vehKey = lower.includes('tempo') ? 'tempo' : lower.includes('crysta') ? 'crysta' : lower.includes('innova') ? 'innova' : lower.includes('ertiga') ? 'ertiga' : 'sedan';
      const est = computeOutstationRoundTripEstimate({ destinationText: dest, vehicleKey: vehKey, days: 2, tariffConfig: tc });
      if (est && fields[7] !== `${est.totalFare}.00 INR`) {
        console.error(`MISMATCH [chatgpt-product-catalog.csv]: ${sku} price is ${fields[7]}, expected ${est.totalFare}.00 INR`);
        failures++;
      }
    }
  }
}

// 5. Verify LLM / AI / OpenAPI discovery files
const discoveryChecks = [
  { file: 'public/ai.txt', mustInclude: ['Kia Carens', '₹19/km', 'Innova Hycross', '₹24/km', '₹500', 'Bada Dost', '/mini-truck-rental-chennai/'], mustExclude: ['live flight radar', 'live radar'] },
  { file: 'public/llms.txt', mustInclude: ['Kia Carens', '₹19/km', 'Innova Hycross', '₹24 / km', 'Vintage', 'Bada Dost', '/mini-truck-rental-chennai/', 'saravn.appu@okhdfcbank'], mustExclude: ['undefined.', '(undefined)', 'From ₹2,400', '₹42 / km', 'live flight radar', 'Live flight radar'] },
  { file: 'public/.well-known/llms.txt', mustInclude: ['Kia Carens', '₹19/km', 'Innova Hycross', '₹24 / km', 'Vintage', 'Bada Dost', '/mini-truck-rental-chennai/', 'saravn.appu@okhdfcbank'], mustExclude: ['undefined.', '(undefined)', 'From ₹2,400', '₹42 / km', 'live flight radar', 'Live flight radar'] },
  { file: 'public/llms-full.txt', mustInclude: ['Kia Carens', '₹19/km', 'Innova Hycross', '₹24 / km', 'Vintage', 'Bada Dost', '/mini-truck-rental-chennai/'], mustExclude: ['(undefined)', 'from ₹2,400', 'live flight radar', 'Live flight radar', 'live radar'] },
  { file: 'public/openapi.json', mustInclude: ['Kia Carens', 'Innova Hycross', 'one_way_eligible', 'Vintage', 'Bada Dost', 'cargo_fleet', '/api/quote-summary.json', '/api/search-index.json'] },
  { file: 'src/pages/api/fleet.json.ts', mustInclude: ['specialty_wedding_fleet', 'cargo_fleet', 'Bada Dost'] },
  { file: 'src/pages/api/routes.json.ts', mustInclude: ['vintage-luxury-wedding-cars', 'Bada Dost'] },
  { file: 'src/data/serviceDetails.json', mustInclude: ['chennai-to-yelagiri-hills'] },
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
  if (!src.includes('Vintage') || !src.includes('30,000')) {
    console.error(`MISMATCH [${label}]: missing Vintage Luxury Wedding Cars (₹30,000)`);
    failures++;
  }
  if (!src.includes('Bada Dost') || !src.includes('/mini-truck-rental-chennai/')) {
    console.error(`MISMATCH [${label}]: missing Bada Dost i4 Cargo`);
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

// 7. Verify Airport Garage-Loop Pricing (zero loss on Medavakkam -> MAA -> Drop -> Medavakkam)
const airportPageSrc = fs.readFileSync(path.join(root, 'src/pages/services/chennai-airport-taxi.astro'), 'utf8');
if (airportPageSrc.includes('₹650') || airportPageSrc.includes('Airport Parking & Tolls Inc.')) {
  console.error('STALE RATE [chennai-airport-taxi.astro]: found old ₹650 or misleading Tolls Inc copy');
  failures++;
}

// 8. Verify Option A route parity, 10-vehicle fleet coverage, structured travelGuide & anti-scary toll copy
const optionAChecks = [
  ['tirupati-package', 'tirupati', 'sedan', 4795],
  ['thiruvannamalai-girivalam-trip', 'thiruvannamalai', 'sedan', 6280],
  ['chidambaram-temple-trip', 'chidambaram', 'sedan', 7442],
  ['vellore-golden-temple', 'vellore', 'sedan', 4565],
  ['navagraha-tour', 'navagraha', 'sedan', 10420],
  ['sabarimala-trip', 'sabarimala', 'ertiga', 28388],
  ['tiruchendur-temple-tour', 'tiruchendur', 'sedan', 20544],
  ['madurai-meenakshi-temple-tour', 'madurai meenakshi', 'sedan', 15476],
  ['chennai-to-munnar', 'munnar', 'sedan', 20187],
  ['chennai-to-coorg', 'coorg', 'sedan', 20571],
];
for (const [slug, dest, veh, expectedTotal] of optionAChecks) {
  const s = sd.find((x) => x.slug === slug);
  if (!s) {
    console.error(`MISSING SLUG [serviceDetails.json]: ${slug}`);
    failures++;
    continue;
  }
  const est = computeOutstationRoundTripEstimate({ destinationText: dest, vehicleKey: veh, tariffConfig: tc });
  assertEq(`${slug} option-A est`, est?.totalFare, expectedTotal);
  const priceIdx = s.slug === 'yercaud-hills-weekend' || s.slug === 'pondicherry-one-day-trip' || /ooty|kodaikanal|mysore|trichy/.test(s.slug)
    ? s.tariff.rows[0].length - 1
    : 2;
  const jsonPrice = parseInt(String(s.tariff.rows[0][priceIdx] || '').replace(/[^0-9]/g, ''), 10);
  assertEq(`${slug} JSON row0 (${veh})`, jsonPrice, expectedTotal);
  assertEq(`${slug} fleet rows`, s.tariff.rows.length, 10);
  const badExcl = (s.excludes || []).filter((x) => /toll/i.test(x));
  if (badExcl.length > 0) {
    console.error(`CONTRADICTION [${slug}]: excludes mentions toll while BookingEngine includes tolls -> ${badExcl.join('; ')}`);
    failures++;
  }
}

for (const s of sd) {
  if (!s.travelGuide || typeof s.travelGuide !== 'object') {
    console.error(`MISSING STRUCTURED travelGuide [${s.slug}]`);
    failures++;
  }
}

for (const checkFile of [
  'src/components/BookingEngine.jsx',
  'src/pages/services/[slug].astro',
  'src/data/serviceDetails.json',
  'public/llms.txt',
  'public/llms-full.txt',
]) {
  const txt = fs.readFileSync(path.join(root, checkFile), 'utf8');
  if (/toll diff\./i.test(txt)) {
    console.error(`SCARY COPY [${checkFile}]: found "toll diff."`);
    failures++;
  }
  if (/100% Included In Total Fare/i.test(txt)) {
    console.error(`OVERCLAIM [${checkFile}]: found "100% Included In Total Fare"`);
    failures++;
  }
}

const llmsMain = fs.readFileSync(path.join(root, 'public/llms.txt'), 'utf8');
if (!llmsMain.includes('₹4,795') || !llmsMain.includes('₹20,187') || /Tirupati[^.\n]*₹6,000/.test(llmsMain)) {
  console.error('STALE PRICING [public/llms.txt]: Tirupati or Munnar not synced to Option A');
  failures++;
}

// 9. Verify Meta AI / WhatsApp Business AI KB, Meta Commerce CSV & Meta crawlers
const metaCsvPath = path.join(root, 'meta-product-catalog.csv');
if (fs.existsSync(csvPath) && !fs.existsSync(metaCsvPath)) {
  console.error('MISSING [meta-product-catalog.csv]: run npm run sync:pricing');
  failures++;
} else if (fs.existsSync(metaCsvPath)) {
  const metaLines = fs.readFileSync(metaCsvPath, 'utf8').trim().split(/\r?\n/);
  const gptLines = fs.existsSync(csvPath) ? fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/) : [];
  if (metaLines[0] !== 'id,title,description,availability,condition,price,link,image_link,brand,google_product_category,item_group_id') {
    console.error('SCHEMA ERROR [meta-product-catalog.csv]: invalid Meta Commerce header');
    failures++;
  }
  if (gptLines.length > 0 && metaLines.length !== gptLines.length) {
    console.error(`ROW COUNT MISMATCH [meta-product-catalog.csv]: ${metaLines.length} vs chatgpt-product-catalog.csv ${gptLines.length}`);
    failures++;
  }
  if (metaLines.some((l, idx) => idx > 0 && l.includes(',in_stock,'))) {
    console.error('META FORMAT ERROR [meta-product-catalog.csv]: availability must be "in stock", not "in_stock"');
    failures++;
  }
}

// 9b. Verify public/ hosted CSV feed mirrors match repo-root CSVs byte-for-byte
for (const feedFile of ['chatgpt-product-catalog.csv', 'meta-product-catalog.csv']) {
  const srcFeed = path.join(root, feedFile);
  const pubFeed = path.join(root, 'public', feedFile);
  if (fs.existsSync(srcFeed)) {
    if (!fs.existsSync(pubFeed)) {
      console.error(`MISSING [public/${feedFile}]: run npm run sync:pricing`);
      failures++;
    } else if (fs.readFileSync(srcFeed, 'utf8') !== fs.readFileSync(pubFeed, 'utf8')) {
      console.error(`DRIFT [public/${feedFile}]: out of sync with ${feedFile}; run npm run sync:pricing`);
      failures++;
    }
  }
}

const metaChecks = [
  { file: 'public/robots.txt', mustInclude: ['Meta-WebIndexer', 'Meta-ExternalAgent', 'Meta-ExternalFetcher', 'FacebookBot', 'facebookexternalhit'] },
  { file: 'docs/meta-ai-business-sync.md', mustInclude: ['Kia Carens', '₹1,170', 'saravn.appu@okhdfcbank', '33COVPM0531D1Z4', 'meta-product-catalog.csv'], mustExclude: ['Established 2015', '₹650'] },
  { file: 'docs/whatsapp-meta-ai-kb/01_Company_Profile_and_Services.txt', mustInclude: ['Established: 2021', 'Medavakkam, Chennai - 600100', '33COVPM0531D1Z4', 'Bada Dost', 'Kerala'], mustExclude: ['Established 2015'] },
  { file: 'docs/whatsapp-meta-ai-kb/02_Master_Tariff_and_Rate_Card.txt', mustInclude: ['Kia Carens', 'Round Trip ONLY', '₹1,170', 'Bada Dost', 'Vintage'], mustExclude: ['₹26/km | 300 km', '₹42/km', 'Sedan ₹650', 'Airport drop from ₹650'] },
  { file: 'docs/whatsapp-meta-ai-kb/03_Booking_Advance_and_Payment_Rules.txt', mustInclude: ['saravn.appu@okhdfcbank', 'Razorpay', '6+ hours', '33COVPM0531D1Z4'] },
];
for (const chk of metaChecks) {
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

if (failures > 0) {
  console.error(`\nVerification FAILED with ${failures} mismatch(es).`);
  process.exit(1);
}
console.log('ALL PRICING & SYNC CHECKS PASSED (0 conflicts).');
