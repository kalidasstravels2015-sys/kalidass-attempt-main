import fs from 'fs';
import path from 'path';
import { computeOutstationRoundTripEstimate } from '../src/utils/outstationFareHelper.js';
import { calculateAirportTransferFare } from '../src/utils/airportTransferFare.js';
import { calculateExactRouteToll, KNOWN_DESTINATIONS } from '../src/utils/routeDistanceAndToll.js';
import { VINTAGE_EVENT_FLEET, VINTAGE_BOOKING_TERMS } from '../src/data/vintageFleet.js';

const root = process.cwd();
const tcPath = path.join(root, 'src/data/tariff_config.json');
const sdPath = path.join(root, 'src/data/serviceDetails.json');
const csvPath = path.join(root, 'chatgpt-product-catalog.csv');

const tariffConfig = JSON.parse(fs.readFileSync(tcPath, 'utf8'));
const serviceDetails = JSON.parse(fs.readFileSync(sdPath, 'utf8'));
const nhaiTollPath = path.join(root, 'src/data/nhaiTollPlazas.json');
const nhaiTollData = JSON.parse(fs.readFileSync(nhaiTollPath, 'utf8'));

// Keep Wrangler 3 + Node 20/24 + Vite compatible ESM mirrors synced from canonical JSON files
fs.writeFileSync(
  path.join(root, 'src/data/tariffConfig.generated.js'),
  `// Auto-generated from src/data/tariff_config.json by scripts/sync-all-pricing.mjs — do not edit directly.\nexport default ${JSON.stringify(tariffConfig, null, 2)};\n`,
  'utf8'
);
fs.writeFileSync(
  path.join(root, 'src/data/nhaiTollPlazas.generated.js'),
  `// Auto-generated from src/data/nhaiTollPlazas.json by scripts/sync-all-pricing.mjs — do not edit directly.\nexport default ${JSON.stringify(nhaiTollData, null, 2)};\n`,
  'utf8'
);

const fmt = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const getEst = (dest, veh = 'sedan', days) =>
  computeOutstationRoundTripEstimate({
    destinationText: dest,
    vehicleKey: veh,
    days,
    tariffConfig,
  });

const DEDICATED_SLUGS = new Set([
  'tirupati-package', 'thiruvannamalai-girivalam-trip', 'kanchipuram-temple-trip',
  'navagraha-tour', 'rameswaram-2-days', 'sabarimala-trip', 'chidambaram-temple-trip',
  'vellore-golden-temple', 'pondicherry-one-day-trip', 'tiruchendur-temple-tour',
  'yercaud-hills-weekend', 'chennai-to-yelagiri-hills', 'mahabalipuram-ecr-temple-route', 'chennai-to-bangalore-taxi',
  'chennai-to-thirukadaiyur', 'chennai-to-velankanni', 'chennai-to-munnar', 'chennai-to-coorg',
  'chennai-to-srikalahasti', 'chennai-to-kanipakam', 'chennai-to-palani',
  'chennai-to-ooty-taxi', 'chennai-to-kodaikanal-taxi', 'chennai-to-mysore-taxi',
  'chennai-to-trichy-taxi', 'chennai-to-madurai-taxi', 'chennai-to-hogenakkal',
  'chennai-to-kolli-hills', 'chennai-to-valparai', 'chennai-to-pollachi',
  'chennai-to-courtallam', 'chennai-to-wayanad', 'chennai-to-thekkady',
  'chennai-to-alleppey', 'chennai-to-kanyakumari', 'chennai-to-thanjavur',
  'chennai-to-karaikudi', 'chennai-to-coimbatore', 'chennai-to-salem',
  'chennai-to-erode', 'chennai-to-tirunelveli', 'chennai-to-kochi',
  'chennai-to-vijayawada', 'chennai-to-hyderabad', 'chennai-to-nellore',
  'madurai-meenakshi-temple-tour',
]);

// 1. Sync serviceDetails.json (tariff.rows, tariff.note, duration, metaDescription, overview)
let sdUpdated = 0;
for (const s of serviceDetails) {
  if (!DEDICATED_SLUGS.has(s.slug) || !s.tariff?.rows) continue;

  const headers = s.tariff.headers || [];
  const totalCostIdx = headers.findIndex(
    (h) => /total\s*cost|flat\s*cost|package\s*cost|charges|rate/i.test(h) && !/rate\/km/i.test(h)
  );
  let sedanEst = null;

  for (const row of s.tariff.rows) {
    const vLower = (row[0] || '').toLowerCase();
    const specificVehKey =
      vLower.includes('26-seater') || vLower.includes('mini bus')
        ? '26-seater'
        : vLower.includes('20-seater')
        ? '20-seater'
        : vLower.includes('urbania')
        ? 'urbania'
        : vLower.includes('17-seater')
        ? '17-seater'
        : vLower.includes('14-seater')
        ? '14-seater'
        : vLower.includes('tempo') || vLower.includes('traveller')
        ? 'tempo'
        : vLower.includes('crysta')
        ? 'crysta'
        : vLower.includes('innova')
        ? 'innova'
        : vLower.includes('ertiga') || vLower.includes('xl6')
        ? 'ertiga'
        : 'sedan';

    const est =
      getEst(s.slug.replace(/-/g, ' '), specificVehKey) ||
      getEst(s.destination || s.title || '', specificVehKey);
    if (!est) continue;
    if (specificVehKey === 'sedan') sedanEst = est;

    const lastRupeeIdx = (() => {
      let last = -1;
      row.forEach((cell, i) => {
        if (i > 0 && typeof cell === 'string' && cell.trim().startsWith('₹')) last = i;
      });
      return last;
    })();
    const priceIdx = totalCostIdx !== -1 ? totalCostIdx : lastRupeeIdx;
    if (priceIdx !== -1) {
      row[priceIdx] = fmt(est.totalFare);
    }

    // Keep Rate/km, Driver Bata, and Toll/Parking sub-columns synced when present (e.g. yercaud-hills-weekend)
    headers.forEach((h, i) => {
      if (i === 0 || i === priceIdx || typeof row[i] !== 'string') return;
      if (/rate\/km/i.test(h)) {
        row[i] = `₹${est.ratePerKm}/km`;
      } else if (/driver\s*bata/i.test(h)) {
        const isPerDay = /\/day/i.test(row[i]) && !/\(.*\/day\)/i.test(row[i]);
        if (isPerDay) {
          row[i] = `${fmt(Math.round(est.driverBata / est.days))}/day`;
        } else if (/\(.*\/day\)/i.test(row[i])) {
          row[i] = `${fmt(est.driverBata)} (${fmt(Math.round(est.driverBata / est.days))}/day)`;
        } else {
          row[i] = fmt(est.driverBata);
        }
      } else if (/toll\/parking/i.test(h) && /^₹[\d,]+/.test(row[i].trim())) {
        row[i] = fmt(est.includedToll + (est.hillCharge || 0));
      }
    });

    if (s.slug === 'mahabalipuram-ecr-temple-route' && typeof row[3] === 'string') {
      row[3] = row[3].replace(/8 Hrs \/ (?:120|200) km round trip/gi, '8 Hrs / 250 km round trip');
    }
  }

  if (sedanEst) {
    if (s.slug === 'mahabalipuram-ecr-temple-route') {
      s.duration = 'Full Day – 8 Hours / 250 KM Round Trip';
      s.overview = `Full-day Chennai to Mahabalipuram round-trip cab via ECR (250 km package). Covers Shore Temple, Five Rathas, Arjuna's Penance, Krishna's Butter Ball, and Kovalam Beach. All-inclusive Sedan estimate starts at ${fmt(sedanEst.totalFare)} (base fare, tolls & driver bata included).`;
      s.metaDescription = `One-day Chennai to Mahabalipuram cab tour via ECR (250 km). Covers Shore Temple, Five Rathas & Kovalam Beach. All-inclusive AC Sedan from ${fmt(sedanEst.totalFare)}.`;
    } else if (s.slug === 'kanchipuram-temple-trip') {
      s.overview = `One-day Chennai to Kanchipuram round-trip cab service (250 km package). Covers Kailasanathar, Ekambareswarar, Kamakshi Amman, and Varadharaja Perumal temples, plus silk saree shopping. All-inclusive Sedan estimate starts at ${fmt(sedanEst.totalFare)}.`;
      s.metaDescription = `Chennai to Kanchipuram one-day temple tour cab (250 km). Covers Ekambareswarar, Kamakshi Amman & silk weaving centers. AC Sedan from ${fmt(sedanEst.totalFare)}.`;
    } else if (s.slug === 'rameswaram-2-days') {
      s.duration = `2 Days / 1 Night (${sedanEst.billedKm.toLocaleString('en-IN')} km Round Trip)`;
    }

    // Keep metaDescription starting price synced if it contains "from ₹X,XXX"
    if (typeof s.metaDescription === 'string' && /from ₹[\d,]+/i.test(s.metaDescription)) {
      s.metaDescription = s.metaDescription.replace(/from ₹[\d,]+/i, `from ${fmt(sedanEst.totalFare)}`);
    }

    const permitTxt = sedanEst.isInterstate
      ? `, ${sedanEst.stateCode} permit (${fmt(sedanEst.statePermit)})`
      : '';
    const hillTxt = sedanEst.hillCharge ? `, hill fee (${fmt(sedanEst.hillCharge)})` : '';
    const tollTxt = sedanEst.includedToll
      ? (sedanEst.days === 1 ? `, verified FASTag tolls (${fmt(sedanEst.includedToll)})` : `, approx. FASTag tolls (${fmt(sedanEst.includedToll)})`)
      : '';
    const extraTxt = 'Monument parking & extra km beyond package limit at actuals.';
    s.tariff.note = `${sedanEst.days === 1 ? 'All-inclusive Booking Engine' : 'Booking Engine'} estimate for ${sedanEst.days}-Day (${sedanEst.billedKm.toLocaleString('en-IN')} km) round trip: covers base fare, driver bata (${fmt(sedanEst.driverBata)})${hillTxt}${tollTxt}${permitTxt}. ${extraTxt}`;
    sdUpdated++;
  }
}

// 1b. Sync Chennai neighborhood airport transfer pages to Option A (Medavakkam Garage-Loop Formula)
const AIRPORT_NEIGHBORHOOD_LOCATIONS = {
  'medavakkam-taxi-service': 'medavakkam',
  'velachery-airport-taxi': 'velachery',
  'tambaram-airport-taxi': 'tambaram',
  't-nagar-airport-taxi': 't. nagar',
  'anna-nagar-airport-taxi': 'anna nagar',
  'sholinganallur-airport-taxi': 'sholinganallur',
  'porur-airport-taxi': 'porur',
  'guindy-airport-taxi': 'guindy',
  'adyar-airport-taxi': 'adyar',
  'siruseri-sipcot-airport-taxi': 'siruseri',
  'sriperumbudur-oragadam-airport-taxi': 'sriperumbudur',
};

for (const s of serviceDetails) {
  const loc = AIRPORT_NEIGHBORHOOD_LOCATIONS[s.slug];
  if (!loc || !s.tariff?.rows) continue;

  const fareFor = (vKey) =>
    calculateAirportTransferFare({ vehicleKey: vKey, destText: loc, tariffConfig }).totalFare;
  const sedanFare = fareFor('Swift Dzire');
  const ertigaFare = fareFor('Maruti Ertiga');
  const innovaFare = fareFor('Innova');
  const crystaFare = fareFor('Innova Crysta');
  const tempoFare = fareFor('Tempo Traveller');

  for (const row of s.tariff.rows) {
    const vLower = String(row[0] || '').toLowerCase();
    const rowFare =
      vLower.includes('tempo') ? tempoFare :
      vLower.includes('crysta') ? crystaFare :
      vLower.includes('innova') ? innovaFare :
      vLower.includes('ertiga') ? ertigaFare :
      sedanFare;

    if (s.slug === 'medavakkam-taxi-service') {
      const rtRate =
        vLower.includes('tempo') ? 24 :
        vLower.includes('crysta') ? 22 :
        vLower.includes('innova') ? 20 :
        vLower.includes('ertiga') ? 17 :
        14;
      row[2] = `₹${rtRate}/km RT • ${fmt(rowFare)} Airport`;
    } else if (typeof row[2] === 'string' && row[2].trim().startsWith('₹')) {
      row[2] = fmt(rowFare);
    }
  }

  const replaceSedanPrice = (str) =>
    typeof str === 'string'
      ? str
          .replace(/(from\s+)₹[\d,]+(?!\s*\/)/gi, `$1${fmt(sedanFare)}`)
          .replace(/(airport drops \()₹[\d,]+(\))/gi, `$1${fmt(sedanFare)}$2`)
          .replace(/(fixed at\s+)₹[\d,]+/gi, `$1${fmt(sedanFare)}`)
          .replace(/(Flat\s+)₹[\d,]+(\s+fare)/gi, `$1${fmt(sedanFare)}$2`)
      : str;

  s.overview = replaceSedanPrice(s.overview);
  s.metaTitle = replaceSedanPrice(s.metaTitle);
  s.metaDescription = replaceSedanPrice(s.metaDescription);
  if (Array.isArray(s.travelGuide?.tips)) {
    s.travelGuide.tips = s.travelGuide.tips.map((tip) =>
      /acting driver/i.test(tip) ? tip : replaceSedanPrice(tip)
    );
  }
  if (Array.isArray(s.faq)) {
    for (const item of s.faq) {
      if (/fare|cost|rate|charge/i.test(item.q || '')) {
        const syncedAns =
          s.slug === 'medavakkam-taxi-service'
            ? `Our fixed airport arrival pickup fare is ${fmt(sedanFare)} for an AC Sedan (Dzire / Etios), ${fmt(ertigaFare)} for a Maruti Ertiga SUV, ${fmt(innovaFare)} for a Toyota Innova, ${fmt(crystaFare)} for an Innova Crysta, and ${fmt(tempoFare)} for a 12-seater Tempo Traveller with zero surge pricing (includes ₹220 est. AAI Airport Parking / FASTag for cars/SUVs and ₹345 for 12S Tempo, settled strictly at actual receipt; airport drops carry ₹0 parking).`
            : `Our fixed airport arrival pickup fare is ${fmt(sedanFare)} for an AC Sedan (Swift Dzire / Etios), ${fmt(ertigaFare)} for a Maruti Ertiga SUV, ${fmt(innovaFare)} for a Toyota Innova, ${fmt(crystaFare)} for an Innova Crysta, and ${fmt(tempoFare)} for a 12-seater Tempo Traveller with zero surge pricing (includes ₹220 est. AAI Airport Parking / FASTag for cars/SUVs and ₹345 for 12S Tempo, settled strictly at actual receipt; airport drops carry ₹0 parking).`;
        item.a = syncedAns;
        if ('answer' in item) item.answer = syncedAns;
      }
    }
  }
  sdUpdated++;
}

fs.writeFileSync(sdPath, JSON.stringify(serviceDetails, null, 2) + '\n', 'utf8');

// 2. Sync chatgpt-product-catalog.csv (KT-TOUR-*, KT-SVC-*, KT-ROUTE-*, Tempo/Urbania policy, Vintage Wedding Cars & Bada Dost i4 Cargo)
const VEH_CSV_MAP = {
  DZIRE: 'sedan',
  ERTIGA: 'ertiga',
  CARENS: 'carens',
  INNOVA: 'innova',
  CRYSTA: 'crysta',
  HYCROSS: 'hycross',
  TEMPO12: 'tempo',
  TEMPO17: '17-seater',
};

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

function serializeCsvLine(fields) {
  return fields
    .map((f, idx) => {
      const s = String(f ?? '');
      // Quote description (col 3) or any field containing comma/quote/newline
      if (idx === 3 || /[",\r\n]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    })
    .join(',');
}

function inferVehKeyFromText(text) {
  const lower = String(text || '').toLowerCase();
  if (lower.includes('26-seater') || lower.includes('mini-bus') || lower.includes('mini bus')) return '26-seater';
  if (lower.includes('20-seater')) return '20-seater';
  if (lower.includes('urbania')) return 'urbania';
  if (lower.includes('17-seater')) return '17-seater';
  if (lower.includes('14-seater')) return '14-seater';
  if (lower.includes('tempo') || lower.includes('traveller')) return 'tempo';
  if (lower.includes('hycross')) return 'hycross';
  if (lower.includes('crysta')) return 'crysta';
  if (lower.includes('innova')) return 'innova';
  if (lower.includes('carens')) return 'carens';
  if (lower.includes('ertiga') || lower.includes('xl6')) return 'ertiga';
  return 'sedan';
}

function getPriceCellIndex(headers, row) {
  const totalCostIdx = (headers || []).findIndex(
    (h) => /total\s*cost|flat\s*cost|package\s*cost|package\s*tariff|round-trip\s*cost|charges|rate/i.test(h) && !/rate\/km/i.test(h)
  );
  if (totalCostIdx !== -1) return totalCostIdx;
  let last = -1;
  (row || []).forEach((cell, i) => {
    if (i > 0 && typeof cell === 'string' && cell.trim().startsWith('₹')) last = i;
  });
  return last;
}

const VINTAGE_WEDDING_CSV_ROWS = VINTAGE_EVENT_FLEET.flatMap((car) => {
  const adv = fmt(VINTAGE_BOOKING_TERMS.advanceInr);
  const extra = `Extra: ${fmt(car.extraHourRate)}/hr, ₹${car.extraKmRate}/km; car decoration extra`;
  const url = `https://kalidasstravels.in/services/vintage-luxury-wedding-cars/#card-${car.id}`;
  const img = `https://kalidasstravels.in${car.image}`;
  return [
    `${car.skuBase}-6H,KT-GRP-WEDDING-LUXURY,${car.name} (6 Hrs / 60 Km) – Chennai,"Chauffeur-driven ${car.name} (${car.seating}) in Chennai for ${car.idealFor}. 6 Hrs / 60 Km shed-to-shed package at ${fmt(car.base6hPrice)} (${extra}). Reserve with ${adv} advance via Call/WhatsApp +91 89395 39211.",${url},Kalidass Travels,${img},${car.base6hPrice}.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true`,
    `${car.skuBase}-8H,KT-GRP-WEDDING-LUXURY,${car.name} (8 Hrs / 80 Km) – Chennai,"Chauffeur-driven ${car.name} (${car.seating}) in Chennai for ${car.idealFor}. 8 Hrs / 80 Km shed-to-shed package at ${fmt(car.base8hPrice)} (${extra}). Reserve with ${adv} advance via Call/WhatsApp +91 89395 39211.",${url},Kalidass Travels,${img},${car.base8hPrice}.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true`,
  ];
});

const CARGO_BADA_DOST_CSV_ROWS = [
  'KT-CARGO-BADA-DOST-LOCAL-SHIFTING,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Chennai Local Shifting,"Rent a 9.8 ft × 5.7 ft Ashok Leyland Bada Dost i4 open-body mini truck (1,860 kg payload) in Chennai for 1 BHK/2 BHK home shifting, furniture, appliances, and single-item pickups. Transparent Chennai market tariff: ₹650 base fare (first 5 km + 60 mins free loading/unloading) + ₹35/km beyond 5 km with zero peak or rain surge (optional helpers ₹500/helper; extra waiting ₹250/hr). Thick waterproof rain cover & strong ropes included free; allowed on all Chennai city roads all day. Reserve with ₹500 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,650.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-CARGO-BADA-DOST-HALF-DAY,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Half-Day Rental (4 Hrs / 40 km),"Chennai half-day open-body mini truck rental with driver: 9.8 ft Ashok Leyland Bada Dost i4 (1,860 kg payload) for 4 Hours / 40 km at ₹1,800 (extra ₹22/km, ₹250/hr). Ideal for Koyambedu, Parrys, T. Nagar & Ambattur multi-stop market rounds and shop deliveries with zero daytime truck ban. Waterproof rain cover & ropes included. Reserve with ₹500 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/?mode=day,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,1800.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-CARGO-BADA-DOST-FULL-DAY,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Full-Day Rental (8 Hrs / 80 km),"Chennai full-day open-body mini truck rental with driver: 9.8 ft × 5.7 ft Ashok Leyland Bada Dost i4 (1,860 kg payload) for 8 Hours / 80 km at ₹3,000 (12 Hrs / 120 km at ₹3,800; extra ₹22/km, ₹250/hr) with unlimited Chennai stops. Carries 8×4 ft plywood flat, glass sheets, hardware, tiles, catering vessels & event gear with daytime city road access. Proper GST bill available. Reserve with ₹500 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/?mode=day,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,3000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-CARGO-BADA-DOST-OUTSTATION,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Outstation Shifting & Bike Transport (₹22/km),"Dedicated full-truck outstation goods & upright bike/scooter shifting from Chennai to Bengaluru, Coimbatore, Madurai, Trichy & Pondicherry in a 9.8 ft Ashok Leyland Bada Dost i4 open-body carrier (1,860 kg payload). Official Tariff: ₹22/km (Min 250 km/day) + ₹800/day driver bata; 1-Day 250 km minimum starts at ₹6,300 (truck ₹5,500 + bata ₹800; NHAI LCV FASTag tolls at actuals). Rain cover & ropes included. Reserve with ₹1,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/?mode=trip&load=outstation,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,6300.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-CARGO-BADA-DOST-MONTHLY-B2B,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Monthly B2B Dedicated Contract,"Monthly dedicated 9.8 ft × 5.7 ft Ashok Leyland Bada Dost i4 open-body mini truck with driver for factories, solar/EPC sites, film shoots, and warehouses across Ambattur, Sriperumbudur, Oragadam, Guindy, Hosur & Sri City. Contracts start at ₹68,000/month (26 days / 2,500 km; ₹68k–₹2.2L/mo by mileage). Easy crane/forklift top loading up to 1,860 kg with GST bills & signed delivery proof. Enquire via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/?mode=b2b,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,68000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
];

const sdBySlug = new Map(serviceDetails.map((s) => [s.slug, s]));
const blrSedanRt = getEst('Bangalore', 'sedan', 2);
const maduraiSedanRt = getEst('Madurai', 'sedan', 2);

if (fs.existsSync(csvPath)) {
  const csvLines = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
  let tourUpdated = 0;
  let svcUpdated = 0;
  let routeUpdated = 0;
  let airportCatalogUpdated = 0;
  const nonAppendedLines = csvLines.filter(
    (l) =>
      !l.startsWith('KT-WEDDING-') &&
      !l.startsWith('KT-CARGO-') &&
      !/^KT-(?:ROUTE-[A-Z0-9-]+-OW|MAA-DROP)-[A-Z0-9-]*(?:TEMPO|URBANIA|MINI-BUS)/i.test(l)
  );
  const EMI_PAYLATER_TAG =
    ' Flexible payment: 0% fee on Direct UPI/Cash; Razorpay Card EMI (~2.5%) & Pay Later (Amazon Pay Later, Simpl, LazyPay, Bajaj Finserv ~3.5%) available.';
  const withEmiTag = (text) =>
    /Amazon Pay Later|Bajaj Finserv/i.test(text) ? text : `${text.trim()}${EMI_PAYLATER_TAG}`;

  const newCsvLines = nonAppendedLines.map((line, lineIdx) => {
    if (lineIdx === 0) return line;
    const fields = parseCsvLine(line);
    if (fields.length < 17) return line;
    const sku = fields[0];
    let desc = fields[3];
    const url = fields[4];

    // Enforce Rule 11 on Tempo Traveller, Force Urbania, and Mini Bus rows (₹1,000 advance; Round Trip Only)
    if (/TEMPO|URBANIA|MINI-BUS/i.test(sku) || /TEMPO|URBANIA|MINI-BUS/i.test(fields[2])) {
      desc = desc.replace(/₹(?:2,000|500) advance/g, '₹1,000 advance');
      desc = desc.replace(/, ₹\d+\/km One-Way Drop \(/g, ' (Round Trip Only; ');
    }
    // Enforce Rule 6 capacity & wording standard ("Passengers", never "Devotees")
    desc = desc.replace(/\bDevotees\b/g, 'Passengers').replace(/\bdevotees\b/g, 'passengers');
    fields[3] = desc;

    // 2a. Sync KT-TOUR-* rows
    if (sku.startsWith('KT-TOUR-')) {
      const m = sku.match(/^KT-TOUR-([A-Z0-9-]+)-([A-Z0-9]+)-(\d+)D$/);
      if (m) {
        const slugGuess = m[1].toLowerCase();
        const vehKey = VEH_CSV_MAP[m[2]] || 'sedan';
        const days = parseInt(m[3], 10) || 1;
        const est = getEst(slugGuess.replace(/-/g, ' '), vehKey, days);
        if (est) {
          fields[7] = `${est.totalFare}.00 INR`;
          fields[3] = fields[3].replace(
            /Package Fare: ₹[\d,]+ \((?:Vehicle & Fuel|Base & Tolls\/Permit): ₹[\d,]+ \+ Driver Bata: ₹[\d,]+\)/,
            `Package Fare: ${fmt(est.totalFare)} (Base & Tolls/Permit: ${fmt(est.totalFare - est.driverBata)} + Driver Bata: ${fmt(est.driverBata)})`
          );
          fields[3] = withEmiTag(fields[3]);
          tourUpdated++;
        }
      }
      return serializeCsvLine(fields);
    }

    // 2b. Sync KT-SVC-YELAGIRI-HILLS-WEEKEND-* (dedicated Astro page /services/chennai-to-yelagiri-hills/)
    if (sku.startsWith('KT-SVC-YELAGIRI-HILLS-WEEKEND-') || sku.startsWith('KT-SVC-CHENNAI-TO-YELAGIRI-HILLS-')) {
      fields[0] = fields[0].replace('KT-SVC-YELAGIRI-HILLS-WEEKEND-', 'KT-SVC-CHENNAI-TO-YELAGIRI-HILLS-');
      fields[1] = fields[1].replace('KT-GRP-SVC-YELAGIRI-HILLS-WEEKEND', 'KT-GRP-SVC-CHENNAI-TO-YELAGIRI-HILLS');
      fields[4] = fields[4].replace('/services/yelagiri-hills-weekend/', '/services/chennai-to-yelagiri-hills/');
      fields[6] = fields[6].replace('/og/yelagiri-hills-weekend.jpg', '/og/chennai-to-yelagiri-hills.jpg');
      const vehKey = inferVehKeyFromText(sku);
      const est = getEst('Yelagiri Hills', vehKey, 2);
      if (est) {
        fields[7] = `${est.totalFare}.00 INR`;
        const vehLabel = fields[2].split('–').pop().trim();
        const tollHill = est.includedToll + (est.hillCharge || 0);
        fields[3] = fields[3].replace(
          /Official Tariff Breakdown:[\s\S]*?(?=\s*2-Day Chennai to Yelagiri Hills)/,
          `Official Tariff Breakdown: Vehicle: ${vehLabel} • Rate/km: ₹${est.ratePerKm}/km • Driver Bata (2 Days): ${fmt(est.driverBata)} • Est. Toll & Hill Fee: ${fmt(tollHill)} • Total Cost: ${fmt(est.totalFare)} (${est.billedKm} km, est. tolls & bata inc.).`
        );
        fields[3] = withEmiTag(fields[3]);
        svcUpdated++;
      }
      return serializeCsvLine(fields);
    }

    // 2c. Sync all other KT-SVC-* rows directly from serviceDetails.json
    if (sku.startsWith('KT-SVC-')) {
      const urlMatch = url.match(/https:\/\/kalidasstravels\.in\/services\/([^/]+)\//);
      if (urlMatch) {
        const slug = urlMatch[1];
        const s = sdBySlug.get(slug);
        if (s?.tariff?.rows) {
          const rest = sku.replace(`KT-SVC-${slug.toUpperCase()}-`, '');
          const idxMatch = rest.match(/^(\d+)-/);
          if (idxMatch) {
            const rowIdx = parseInt(idxMatch[1], 10) - 1;
            const row = s.tariff.rows[rowIdx];
            if (row) {
              const headers = s.tariff.headers || [];
              const priceIdx = getPriceCellIndex(headers, row);
              const priceCell = priceIdx !== -1 ? String(row[priceIdx] || '').trim() : '';
              const singlePriceMatch = priceCell.match(/^₹([\d,]+)$/);
              if (singlePriceMatch) {
                const numPrice = parseInt(singlePriceMatch[1].replace(/,/g, ''), 10);
                fields[7] = `${numPrice}.00 INR`;

                // Build deterministic Official Tariff Breakdown from synced serviceDetails.json row
                const breakdownParts = headers
                  .map((h, i) => {
                    let val = row[i] == null ? '' : String(row[i]).trim();
                    if (slug === 'mahabalipuram-ecr-temple-route') {
                      val = val.replace(/\s*\(Tolls & Parking at actuals\)/gi, '');
                    }
                    return val ? `${h}: ${val}` : '';
                  })
                  .filter(Boolean);
                const vehKey = inferVehKeyFromText(row[0] || sku);
                const est = DEDICATED_SLUGS.has(slug)
                  ? (getEst(slug.replace(/-/g, ' '), vehKey) || getEst(s.destination || s.title || '', vehKey))
                  : null;
                let breakdownStr = `Official Tariff Breakdown: ${breakdownParts.join(' • ')}`;
                if (slug === 'one-day-chennai-city-tour') {
                  breakdownStr = `Official Tariff Breakdown: Vehicle: ${row[0]} • Package: 12 Hrs / 120 Km (${row[1]}) • Total Cost: ${row[2]}`;
                } else if (est) {
                  const extras = [
                    `Driver Bata ${fmt(est.driverBata)}`,
                    est.days === 1 ? `FASTag Tolls ${fmt(est.includedToll)}` : `Approx. FASTag Tolls ${fmt(est.includedToll)}`,
                    ...(est.statePermit ? [`${est.stateCode} Permit ${fmt(est.statePermit)}`] : []),
                    ...(est.hillCharge ? [`Hill Fee ${fmt(est.hillCharge)}`] : []),
                  ].join(', ');
                  breakdownStr += ` (${est.days === 1 ? 'All-inclusive ' : ''}${est.days}-Day / ${est.billedKm.toLocaleString('en-IN')} km estimate including ${extras})`;
                }

                const isLargeRow = /tempo|urbania|mini.?bus|12.?seater|14.?seater|17.?seater|20.?seater|26.?seater/i.test(`${sku} ${row[0]}`);
                const advAmt = isLargeRow ? '₹1,000' : '₹500';
                const prefixIdx = fields[3].indexOf('Official Tariff Breakdown:');
                const leadPrefix = prefixIdx !== -1 ? fields[3].slice(0, prefixIdx).trim() : `${fields[2]}.`;
                const overviewClean = String(s.overview || '')
                  .trim()
                  .replace(/\s+/g, ' ')
                  .replace(/\bDevotees\b/g, 'Passengers')
                  .replace(/\bdevotees\b/g, 'passengers');
                const overviewWithDot = overviewClean.endsWith('.') ? overviewClean : `${overviewClean}.`;
                const emiSuffix = DEDICATED_SLUGS.has(slug) ? EMI_PAYLATER_TAG : '';
                fields[3] = `${leadPrefix} ${breakdownStr}. ${overviewWithDot} Book instantly with ${advAmt} advance via Call/WhatsApp +91 89395 39211.${emiSuffix}`;
                svcUpdated++;
              }
            }
          }
        }
      }
      return serializeCsvLine(fields);
    }

    // 2d. Sync KT-ROUTE-* (Chennai–Bangalore & Chennai–Madurai)
    if (sku.startsWith('KT-ROUTE-BLR-') || sku.startsWith('KT-ROUTE-MADURAI-')) {
      const isBlr = sku.startsWith('KT-ROUTE-BLR-');
      const isRt = sku.includes('-RT-');
      const dest = isBlr ? 'Bangalore' : 'Madurai';
      if (isBlr && blrSedanRt) {
        fields[3] = fields[3].replace(/round-trip packages from ₹[\d,]+/i, `round-trip packages from ${fmt(blrSedanRt.totalFare)}`);
      }
      if (isRt) {
        const vehKey = inferVehKeyFromText(sku);
        const est = getEst(dest, vehKey, 2);
        if (est) {
          fields[7] = `${est.totalFare}.00 INR`;
          const extras = [
            `Driver Bata ${fmt(est.driverBata)}`,
            est.days === 1 ? `FASTag Tolls ${fmt(est.includedToll)}` : `Approx. FASTag Tolls ${fmt(est.includedToll)}`,
            ...(est.statePermit ? [`${est.stateCode} Permit ${fmt(est.statePermit)}`] : []),
          ].join(', ');
          if (isBlr) {
            fields[3] = fields[3].replace(
              /Round-Trip Package Fare: ₹[\d,]+(?: \(2-Day \d+ km all-inclusive: [^)]+\))?/,
              `Round-Trip Package Fare: ${fmt(est.totalFare)} (2-Day ${est.billedKm} km all-inclusive: ${extras})`
            );
          } else {
            fields[3] = fields[3].replace(
              /Round-Trip Cost \(2 Days \/ ~?\d+ km\): ₹[\d,]+ \([^)]+\)/,
              `Round-Trip Cost (2 Days / ${est.billedKm} km): ${fmt(est.totalFare)} (All-inclusive: ${est.billedKm} km × ₹${est.ratePerKm}/km + ${extras})`
            );
          }
          fields[3] = withEmiTag(fields[3]);
          routeUpdated++;
        }
      }
      return serializeCsvLine(fields);
    }

    // 2e. Sync KT-HUB-MEDAVAKKAM-*, KT-MAA-ZONE-*, and KT-MAA-DROP-* using canonical calculateAirportTransferFare()
    const resolveAirportVehicleName = (skuStr) => {
      if (/TEMPO/i.test(skuStr)) return 'Tempo Traveller';
      if (/HYCROSS/i.test(skuStr)) return 'Innova Hycross';
      if (/CRYSTA/i.test(skuStr)) return 'Innova Crysta';
      if (/INNOVA/i.test(skuStr)) return 'Innova';
      if (/ERTIGA/i.test(skuStr)) return 'Maruti Ertiga';
      return 'Swift Dzire';
    };

    if (sku.startsWith('KT-HUB-MEDAVAKKAM-')) {
      const vName = resolveAirportVehicleName(sku);
      const res = calculateAirportTransferFare({ vehicleKey: vName, destText: 'medavakkam', tariffConfig });
      const sedanRes = calculateAirportTransferFare({ vehicleKey: 'Swift Dzire', destText: 'medavakkam', tariffConfig });
      const rtRate =
        vName === 'Tempo Traveller' ? 24 :
        vName === 'Innova Crysta' ? 22 :
        vName === 'Innova' ? 20 :
        vName === 'Maruti Ertiga' ? 17 : 14;
      fields[2] = fields[2].replace(/₹\d+\/km Outstation/i, `₹${rtRate}/km Outstation`);
      fields[3] = fields[3]
        .replace(/Fixed Medavakkam to Chennai Airport Fare ₹[\d,]+(?:\s*\([^)]*\))*/i, `Fixed Medavakkam to Chennai Airport Fare ${fmt(res.totalFare)} (incl. AAI Airport Parking / FASTag est., settled at actuals)`)
        .replace(/Outstation Round Trip ₹\d+\/km/i, `Outstation Round Trip ₹${rtRate}/km`)
        .replace(/Airport (?:drops|transfers) from ₹[\d,]+(?:\s*\([^)]*\))*/i, `Airport transfers from ${fmt(sedanRes.totalFare)} (incl. ₹220 est. AAI Airport Parking / FASTag; ₹0 parking on drops)`);
      fields[7] = `${res.totalFare}.00 INR`;
      airportCatalogUpdated++;
      return serializeCsvLine(fields);
    }

    if (sku.startsWith('KT-MAA-ZONE-')) {
      const zoneMap = {
        SOUTH: { destText: 'Sithalapakkam', passengerKm: 18, totalGarageLoopKm: 40 },
        CENTRAL: { destText: 'T. Nagar', passengerKm: 16, totalGarageLoopKm: 52 },
        'NORTH-WEST': { destText: 'Ambattur', passengerKm: 28, totalGarageLoopKm: 80 },
        OMR: { destText: 'Sholinganallur', passengerKm: 22, totalGarageLoopKm: 52 },
        ECR: { destText: 'Akkarai', passengerKm: 28, totalGarageLoopKm: 68 },
      };
      const zoneKey = Object.keys(zoneMap).find((k) => sku.includes(`KT-MAA-ZONE-${k}-`));
      if (zoneKey) {
        const vName = resolveAirportVehicleName(sku);
        const zCfg = zoneMap[zoneKey];
        const res = calculateAirportTransferFare({
          vehicleKey: vName,
          destText: zCfg.destText,
          passengerKm: zCfg.passengerKm,
          totalGarageLoopKm: zCfg.totalGarageLoopKm,
          tariffConfig,
        });
        fields[3] = fields[3]
          .replace(/(?:Flat|All-Inclusive) Fare: ₹[\d,]+/i, `All-Inclusive Fare: ${fmt(res.totalFare)}`)
          .replace(/includes fuel & chauffeur, zero surge pricing, live flight tracking|includes fuel, chauffeur, official AAI MLCP parking \([^)]+\), zero surge pricing & flight arrival monitoring|includes fuel, chauffeur, AAI Airport Parking \/ FASTag \([^)]+\), zero surge pricing & flight arrival monitoring/i, `includes fuel, chauffeur, AAI Airport Parking / FASTag (${fmt(res.airportParking || 220)} est., settled at actuals), zero surge pricing & flight arrival monitoring`);
        fields[7] = `${res.totalFare}.00 INR`;
        airportCatalogUpdated++;
      }
      return serializeCsvLine(fields);
    }

    if (sku.startsWith('KT-MAA-DROP-')) {
      const dropMap = {
        PONDICHERRY: { destText: 'Pondicherry', knownKey: 'pondicherry' },
        AUROVILLE: { destText: 'Auroville', knownKey: 'pondicherry' },
        TIRUPATI: { destText: 'Tirupati', knownKey: 'tirupati' },
        TIRUMALA: { destText: 'Tirumala', knownKey: 'tirupati' },
        VELLORE: { destText: 'Vellore', knownKey: 'vellore' },
        MAHABALIPURAM: { destText: 'Mahabalipuram', knownKey: 'mahabalipuram' },
        KANCHIPURAM: { destText: 'Kanchipuram', knownKey: 'kanchipuram' },
        SRIPERUMBUDUR: { destText: 'Sriperumbudur', passengerKm: 36, totalGarageLoopKm: 94 },
        TIRUVANNAMALAI: { destText: 'Thiruvannamalai', knownKey: 'thiruvannamalai' },
      };
      const dropKey = Object.keys(dropMap).find((k) => sku.includes(`KT-MAA-DROP-${k}-`));
      if (dropKey) {
        const vName = resolveAirportVehicleName(sku);
        const dCfg = dropMap[dropKey];
        const known = dCfg.knownKey ? KNOWN_DESTINATIONS[dCfg.knownKey] : null;
        const pKm = dCfg.passengerKm ?? known?.oneWayKm;
        const stateCode = known?.stateCode ?? 'TN';
        const tollResult =
          pKm && pKm > 50
            ? calculateExactRouteToll({
                destinationText: dCfg.knownKey || dCfg.destText,
                originText: 'Chennai',
                vehicleNameOrId: vName,
                tripType: 'round',
                durationHours: 12,
                days: 1,
              })
            : null;
        const res = calculateAirportTransferFare({
          vehicleKey: vName,
          destText: dCfg.destText,
          passengerKm: pKm,
          totalGarageLoopKm: dCfg.totalGarageLoopKm,
          tollResult,
          stateCode,
          tariffConfig,
        });
        fields[3] = fields[3]
          .replace(/(?:Fixed (?:One-Way )?Drop|All-Inclusive Airport Transfer) Fare: ₹[\d,]+(?:\s*\([^)]*\))*/i, `All-Inclusive Airport Transfer Fare: ${fmt(res.totalFare)} (incl. AAI Airport Parking / FASTag est., settled at actuals)`)
          .replace(/Flat Fare: ₹[\d,]+/i, `All-Inclusive Airport Transfer Fare: ${fmt(res.totalFare)}`);
        fields[7] = `${res.totalFare}.00 INR`;
        airportCatalogUpdated++;
      }
      return serializeCsvLine(fields);
    }

    return serializeCsvLine(fields);
  });
  newCsvLines.push(...VINTAGE_WEDDING_CSV_ROWS, ...CARGO_BADA_DOST_CSV_ROWS);
  const chatgptCsvContent = newCsvLines.join('\n') + '\n';
  fs.writeFileSync(csvPath, chatgptCsvContent, 'utf8');
  fs.writeFileSync(path.join(root, 'public/chatgpt-product-catalog.csv'), chatgptCsvContent, 'utf8');

  // 2b. Generate meta-product-catalog.csv (Meta Commerce Manager / WhatsApp Business Catalog schema)
  const metaCsvPath = path.join(root, 'meta-product-catalog.csv');
  const metaHeader = 'id,title,description,availability,condition,price,link,image_link,brand,google_product_category,item_group_id';
  const metaRows = [metaHeader];
  for (let i = 1; i < newCsvLines.length; i++) {
    const f = parseCsvLine(newCsvLines[i]);
    if (f.length < 9) continue;
    const availability = f[8] === 'in_stock' ? 'in stock' : (f[8] || 'in stock').replace(/_/g, ' ');
    metaRows.push(serializeCsvLine([
      f[0],                                  // id
      f[2].slice(0, 200),                    // title (Meta 200-char limit)
      f[3],                                  // description
      availability,                          // availability ('in stock')
      'new',                                 // condition
      f[7],                                  // price ('4000.00 INR')
      f[4],                                  // link
      f[6],                                  // image_link
      f[5] || 'Kalidass Travels',            // brand
      'Vehicles & Parts > Vehicles',         // google_product_category
      f[1] || '',                            // item_group_id
    ]));
  }
  const metaCsvContent = metaRows.join('\n') + '\n';
  fs.writeFileSync(metaCsvPath, metaCsvContent, 'utf8');
  fs.writeFileSync(path.join(root, 'public/meta-product-catalog.csv'), metaCsvContent, 'utf8');
  console.log(
    `Synced serviceDetails.json (${sdUpdated} services), chatgpt-product-catalog.csv & meta-product-catalog.csv (+ public/ hosted feeds; ${metaRows.length - 1} SKUs: ${tourUpdated} tour + ${svcUpdated} svc + ${routeUpdated} route + ${airportCatalogUpdated} airport/hub + ${VINTAGE_WEDDING_CSV_ROWS.length} wedding + ${CARGO_BADA_DOST_CSV_ROWS.length} cargo rows).`
  );
}

// 3. Sync public/llms-full.txt, public/llms.txt, public/.well-known/llms.txt, public/ai.txt & public/openapi.json
const pkgSummaryLine = (dest, days) => {
  const s = getEst(dest, 'sedan', days);
  const e = getEst(dest, 'ertiga', days);
  const i = getEst(dest, 'innova', days);
  const c = getEst(dest, 'crysta', days);
  const t = getEst(dest, 'tempo', days);
  if (!s) return '';
  return `Sedan ${fmt(s.totalFare)} | Ertiga ${fmt(e.totalFare)} | Innova ${fmt(i.totalFare)} | Innova Crysta ${fmt(c.totalFare)} | Tempo ${fmt(t.totalFare)}`;
};

const fullVehSummary = (slug) => {
  const s = sdBySlug.get(slug);
  if (!s?.tariff?.rows?.length) return null;
  const estSed = getEst(slug.replace(/-/g, ' '), 'sedan') || getEst(s.destination || s.title || '', 'sedan');
  const extractRowPrice = (row) => {
    const idx = getPriceCellIndex(s.tariff.headers || [], row);
    return idx !== -1 ? String(row[idx] || '').trim() : '';
  };
  const r0 = extractRowPrice(s.tariff.rows[0]);
  const r1 = extractRowPrice(s.tariff.rows[1]);
  const r2 = extractRowPrice(s.tariff.rows[2]);
  const r3 = extractRowPrice(s.tariff.rows[3]);
  const r4 = extractRowPrice(s.tariff.rows[4]);
  const names = [0, 1, 2, 3, 4].map((idx) => s.tariff.rows[idx]?.[0] || '').map((n, idx) => `${n} ${[r0, r1, r2, r3, r4][idx]}`).join(', ');
  return { estSed, r0, r1, r2, r3, r4, names };
};

const llmsFullPath = path.join(root, 'public/llms-full.txt');
if (fs.existsSync(llmsFullPath)) {
  let txt = fs.readFileSync(llmsFullPath, 'utf8');
  const lines = txt.split(/\r?\n/);
  let currentSlug = null;
  for (let i = 0; i < lines.length; i++) {
    const urlM = lines[i].match(/^\s*-\s*URL:\s*https:\/\/kalidasstravels\.in\/services\/([^/]+)\//);
    if (urlM) {
      currentSlug = urlM[1];
      continue;
    }
    if (currentSlug && DEDICATED_SLUGS.has(currentSlug) && /^\s*-\s*Pricing(?:\s*\([^)]+\))?:/i.test(lines[i])) {
      const info = fullVehSummary(currentSlug);
      const e = info?.estSed;
      if (e) {
        const prefix = lines[i].match(/^(\s*-\s*Pricing)(?:\s*\([^)]+\))?:/i)[1];
        const s = sdBySlug.get(currentSlug);
        const rows = s.tariff.rows;
        const pOf = (idx) => {
          const pIdx = getPriceCellIndex(s.tariff.headers || [], rows[idx]);
          return pIdx !== -1 ? String(rows[idx][pIdx] || '').trim() : '';
        };
        const extras = e.days === 1
          ? `verified FASTag tolls ${fmt(e.includedToll)}${e.isInterstate ? ` & ${e.stateCode} permit ${fmt(e.statePermit)}` : ''} included; parking extra`
          : `bata${e.isInterstate ? `, ${e.stateCode} permit` : ''}${e.hillCharge ? ', hill fee' : ''} & approx. FASTag tolls (~${fmt(e.includedToll)}) included; parking extra`;
        if (currentSlug === 'sabarimala-trip') {
          lines[i] = `${prefix}: Sedan ${fmt(getEst('sabarimala', 'sedan', 3).totalFare)} | Ertiga ${pOf(0)} | Innova ${pOf(1)} | Innova Crysta ${pOf(2)} | Tempo ${pOf(3)} (3-Day ${e.billedKm.toLocaleString('en-IN')} km; ${extras}).`;
        } else if (currentSlug === 'chennai-to-madurai-taxi' || currentSlug === 'chennai-to-bangalore-taxi') {
          const owText = currentSlug === 'chennai-to-bangalore-taxi' ? 'One-Way Drop from ₹5,500 Sedan. ' : 'One-Way Drop from ₹7,500 Sedan. ';
          lines[i] = `${prefix}: ${owText}${e.days}-Day Round Trip (${e.billedKm.toLocaleString('en-IN')} km; ${extras}): Sedan ${pOf(0)} | Ertiga ${pOf(1)} | Innova ${pOf(2)} | Innova Crysta ${pOf(3)} | Tempo ${pOf(4)}.`;
        } else if (currentSlug === 'yercaud-hills-weekend') {
          lines[i] = `${prefix}: Sedan ${pOf(0)} | Ertiga ${pOf(1)} | Innova ${pOf(2)} | Innova Crysta ${pOf(3)} | Tempo ${pOf(4)} (${e.days}-Day ${e.billedKm} km; ${extras}).`;
        } else {
          lines[i] = `${prefix}: ${rows.slice(0, 5).map((r, idx) => `${r[0]} ${pOf(idx)}`).join(', ')} (${e.days}-Day ${e.billedKm.toLocaleString('en-IN')} km; ${extras}).`;
        }
      }
      currentSlug = null;
    } else if (/^###?\s|^\d+\.\s\*\*/.test(lines[i])) {
      currentSlug = null;
    }
  }
  txt = lines.join('\n');
  // Also sync inline Madurai / Tempo hub list in llms-full.txt
  txt = txt.replace(/(Tirupati Balaji Darshan \(1 Day\): )From ₹[\d,]+[^\n]*/g, `$1From ${fmt(getEst('tirupati', 'tempo', 1).totalFare)} (12S Tempo, AP permit & tolls included)`);
  txt = txt.replace(/(Pondicherry Day Trip \(1 Day\): )From ₹[\d,]+[^\n]*/g, `$1From ${fmt(getEst('pondicherry', 'tempo', 1).totalFare)} (12S Tempo, PY permit & tolls included)`);
  txt = txt.replace(/(Kumbakonam 9 Navagraha \(2 Days\): )From ₹[\d,]+[^\n]*/g, `$1From ${fmt(getEst('navagraha', 'tempo', 2).totalFare)} (12S Tempo, bata & approx. tolls included)`);
  txt = txt.replace(/(Madurai Meenakshi Tour \(2 Days\): )From ₹[\d,]+[^\n]*/g, `$1From ${fmt(getEst('madurai meenakshi', 'tempo', 2).totalFare)} (12S Tempo, bata & approx. tolls included)`);
  txt = txt.replace(/(Sabarimala Yatra \(3 Days\): )From ₹[\d,]+[^\n]*/g, `$1From ${fmt(getEst('sabarimala', 'tempo', 3).totalFare)} (12S Tempo, Kerala permit, bata & approx. tolls included)`);

  // Sync Chennai Airport neighborhood hub fares in llms-full.txt using canonical calculateAirportTransferFare()
  const airportHubFareLine = (loc) => {
    const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: loc, tariffConfig }).totalFare);
    return `Sedan ${f('Swift Dzire')} | Ertiga ${f('Maruti Ertiga')} | Innova ${f('Innova')} | Innova Crysta ${f('Innova Crysta')} | Tempo ${f('Tempo Traveller')}`;
  };
  const airportFullSlugMap = {
    'medavakkam-taxi-service': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'medavakkam', tariffConfig }).totalFare);
      return `Airport transfer from ${f('Swift Dzire')} (Sedan) / ${f('Maruti Ertiga')} (Ertiga) incl. ₹220 est. AAI Airport Parking / FASTag (settled at actuals; ₹0 on drops) | Outstation from ₹14/km (Sedan) / ₹17/km (Ertiga) / ₹22/km (Crysta) / ₹24/km (Tempo).`;
    },
    'velachery-airport-taxi': () => `${airportHubFareLine('velachery')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    'tambaram-airport-taxi': () => `${airportHubFareLine('tambaram')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    't-nagar-airport-taxi': () => `${airportHubFareLine('t. nagar')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    'anna-nagar-airport-taxi': () => `${airportHubFareLine('anna nagar')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    'sholinganallur-airport-taxi': () => `${airportHubFareLine('sholinganallur')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    'porur-airport-taxi': () => `${airportHubFareLine('porur')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    'guindy-airport-taxi': () => `${airportHubFareLine('guindy')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    'adyar-airport-taxi': () => `${airportHubFareLine('adyar')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    'siruseri-sipcot-airport-taxi': () => `${airportHubFareLine('siruseri')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
    'sriperumbudur-oragadam-airport-taxi': () => `${airportHubFareLine('sriperumbudur')} (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops; zero surge pricing).`,
  };
  const fullLines = txt.split(/\r?\n/);
  let activeAirportSlug = null;
  for (let i = 0; i < fullLines.length; i++) {
    const mUrl = fullLines[i].match(/URL:\s*https:\/\/kalidasstravels\.in\/services\/([^/\s]+)\//);
    if (mUrl && airportFullSlugMap[mUrl[1]]) {
      activeAirportSlug = mUrl[1];
      continue;
    }
    if (activeAirportSlug && /^\s*-\s*Pricing:/.test(fullLines[i])) {
      fullLines[i] = `    - Pricing: ${airportFullSlugMap[activeAirportSlug]()}`;
      activeAirportSlug = null;
    } else if (/^###?\s|^\d+\.\s\*\*/.test(fullLines[i])) {
      activeAirportSlug = null;
    }
  }
  txt = fullLines.join('\n');
  fs.writeFileSync(llmsFullPath, txt, 'utf8');
  console.log('Synced public/llms-full.txt across all dedicated slugs & airport hubs');
}

for (const rel of ['public/llms.txt', 'public/.well-known/llms.txt']) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) continue;
  const llmsLines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
  const airportSummaryMap = {
    'chennai-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'medavakkam', tariffConfig }).totalFare);
      return `24/7 airport arrival pickups & doorstep drops from ₹950 base (${f('Swift Dzire')} Sedan, ${f('Maruti Ertiga')} Ertiga, ${f('Innova')} Innova, ${f('Innova Crysta')} Crysta, ${f('Tempo Traveller')} Tempo est. pickup incl. ₹220 AAI Airport Parking / FASTag, settled at actuals; ₹0 parking on drops) with zero delay waiting penalty and zero surge.`;
    },
    'velachery-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'velachery', tariffConfig }).totalFare);
      return `24/7 rapid 10–15 min pickup from Velachery with fixed fares (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}. Zero peak surge.`;
    },
    'tambaram-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'tambaram', tariffConfig }).totalFare);
      return `24/7 airport transfers along GST Road (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}. Zero surge pricing.`;
    },
    'medavakkam-taxi-service': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'medavakkam', tariffConfig }).totalFare);
      return `24/7 doorstep cab dispatch in 5–10 minutes from Kalidass Travels HQ covering airport transfers (${f('Swift Dzire')} Sedan incl. ₹220 est. AAI Airport Parking / FASTag; ₹0 on drops), outstation cabs (₹14/km), and local rentals.`;
    },
    't-nagar-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 't. nagar', tariffConfig }).totalFare);
      return `24/7 airport transfers via Mount Road & Kathipara (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}.`;
    },
    'anna-nagar-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'anna nagar', tariffConfig }).totalFare);
      return `24/7 airport transfers via Inner Ring Road / Koyambedu bypass (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}.`;
    },
    'sholinganallur-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'sholinganallur', tariffConfig }).totalFare);
      return `24/7 airport transfers via 200 Feet Radial Road (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}.`;
    },
    'porur-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'porur', tariffConfig }).totalFare);
      return `24/7 airport transfers via Chennai Bypass & Kundrathur Main Rd (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}.`;
    },
    'guindy-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'guindy', tariffConfig }).totalFare);
      return `24/7 corporate & hotel airport transfers for Guindy, ITC Grand Chola, Hilton & Olympia Tech Park (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}.`;
    },
    'adyar-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'adyar', tariffConfig }).totalFare);
      return `24/7 airport transfers for Adyar, Besant Nagar, IIT Madras & Thiruvanmiyur (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}.`;
    },
    'siruseri-sipcot-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'siruseri', tariffConfig }).totalFare);
      return `24/7 OMR IT corporate airport transfers for SIPCOT Siruseri, Navalur & Kelambakkam (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}.`;
    },
    'sriperumbudur-oragadam-airport-taxi': () => {
      const f = (v) => fmt(calculateAirportTransferFare({ vehicleKey: v, destText: 'sriperumbudur', tariffConfig }).totalFare);
      return `24/7 industrial & expat executive airport transfers for Sriperumbudur, Oragadam SIPCOT, Hyundai & Foxconn (incl. ₹220 est. AAI Airport Parking / FASTag, settled at actuals; ₹0 on drops): Sedan ${f('Swift Dzire')}, Ertiga SUV ${f('Maruti Ertiga')}, Innova ${f('Innova')}.`;
    },
  };
  for (let i = 0; i < llmsLines.length; i++) {
    const m = llmsLines[i].match(/^- \[([^\]]+)\]\(https:\/\/kalidasstravels\.in\/services\/([^/]+)\/\):/);
    if (!m) continue;
    const [, linkTitle, slug] = m;
    if (airportSummaryMap[slug] && llmsLines[i].includes('Citation & Booking Link:')) {
      llmsLines[i] = `- [${linkTitle}](https://kalidasstravels.in/services/${slug}/): ${airportSummaryMap[slug]()} Citation & Booking Link: https://kalidasstravels.in/services/${slug}/`;
      continue;
    }
    if (!DEDICATED_SLUGS.has(slug)) continue;
    const s = sdBySlug.get(slug);
    const e = getEst(slug.replace(/-/g, ' '), 'sedan') || getEst(s?.destination || s?.title || '', 'sedan');
    if (!s?.tariff?.rows?.length || !e) continue;
    const pOf = (idx) => {
      const pIdx = getPriceCellIndex(s.tariff.headers || [], s.tariff.rows[idx]);
      return pIdx !== -1 ? String(s.tariff.rows[idx][pIdx] || '').trim() : '';
    };
    const isSab = slug === 'sabarimala-trip';
    const sedStr = isSab
      ? `Sedan ${fmt(e.totalFare)}, Ertiga ${pOf(0)}, Innova ${pOf(1)}, Crysta ${pOf(2)}, Tempo ${pOf(3)}`
      : `${s.tariff.rows.slice(0, 5).map((r, idx) => `${r[0].replace('Swift Dzire / Toyota Etios', 'Sedan').replace('Maruti Ertiga / XL6 (SUV)', 'Ertiga').replace('Maruti Ertiga / XL6', 'Ertiga').replace('Toyota Innova Crysta (Luxury)', 'Crysta').replace('Toyota Innova Crysta', 'Crysta').replace('Innova Crysta', 'Crysta').replace('Toyota Innova', 'Innova').replace('12-Seater Tempo Traveller', 'Tempo').replace('Tempo Traveller (12 Seater)', 'Tempo').replace('Tempo Traveller (12 Seats)', 'Tempo').replace('Sedan (Dzire/Etios)', 'Sedan').replace('Sedan (Swift, Etios)', 'Sedan')} ${pOf(idx)}`).join(', ')}`;
    const tollClause = e.days === 1
      ? `verified tolls${e.isInterstate ? ` & ${e.stateCode} permit` : ''} included`
      : `bata${e.isInterstate ? `, ${e.stateCode} permit` : ''}${e.hillCharge ? ', hill fee' : ''} & approx. tolls (~${fmt(e.includedToll)}) included; parking extra`;
    const owNote = slug === 'chennai-to-bangalore-taxi'
      ? 'One-way drops from ₹5,500 Sedan; '
      : slug === 'chennai-to-madurai-taxi'
      ? 'One-way drops from ₹7,500 Sedan; '
      : '';
    const sabNote = isSab
      ? ' Pamba/Nilakkal Rule: All vehicles park at Nilakkal base camp (no parking at Pamba); cars/SUVs/12-Seaters can drop at Pamba if Kerala Police allows on that day and return to park at Nilakkal; 17-Seater+ and heavy rush days stop at Nilakkal with non-stop KSRTC shuttle to Pamba (~18 km).'
      : '';
    llmsLines[i] = `- [${linkTitle}](https://kalidasstravels.in/services/${slug}/): ${owNote}${e.days}-Day (${e.billedKm.toLocaleString('en-IN')} km round trip; ${tollClause}): ${sedStr}.${sabNote} Citation & Booking Link: https://kalidasstravels.in/services/${slug}/`;
  }
  fs.writeFileSync(p, llmsLines.join('\n'), 'utf8');
  console.log(`Synced ${rel} across all dedicated slugs`);
}

const openApiPath = path.join(root, 'public/openapi.json');
if (fs.existsSync(openApiPath)) {
  let oTxt = fs.readFileSync(openApiPath, 'utf8');
  const tirFmt = fmt(getEst('tirupati', 'sedan', 1).totalFare);
  oTxt = oTxt.replace(/"example":\s*"₹[\d,]+"/g, `"example": "${tirFmt}"`);
  fs.writeFileSync(openApiPath, oTxt, 'utf8');
  console.log('Synced public/openapi.json');
}

// 4. Sync src/pages/api/ai-chat.ts prompt block cleanly
const aiChatTsPath = path.join(root, 'src/pages/api/ai-chat.ts');
if (fs.existsSync(aiChatTsPath)) {
  let tsTxt = fs.readFileSync(aiChatTsPath, 'utf8');
  const startMarker = '   - 1-Day: Sedan ₹6,000';
  const endMarker = '   - Action links (ALWAYS share';
  const sIdx = tsTxt.indexOf(startMarker);
  const eIdx = tsTxt.indexOf(endMarker);
  if (sIdx !== -1 && eIdx !== -1 && eIdx > sIdx) {
    const dynamicBlock = [
      "    - Tirupati: ${aiPkgLine('tirupati', 1)} | 2-Day: ${aiPkgLine('tirupati', 2)}",
      "    - Chidambaram & Pichavaram: ${aiPkgLine('chidambaram', 1)}",
      "    - Thiruvannamalai Girivalam: ${aiPkgLine('thiruvannamalai', 1)}",
      "    - Kanchipuram: ${aiPkgLine('kanchipuram', 1)}",
      "    - Mahabalipuram & ECR: ${aiPkgLine('mahabalipuram', 1)}",
      "    - Navagraha (Kumbakonam 9 Temples): ${aiPkgLine('navagraha', 2)}",
      "    - Rameswaram & Dhanushkodi: ${aiPkgLine('rameswaram', 2)}",
      "    - Tiruchendur Murugan & Nava Tirupathi: ${aiPkgLine('tiruchendur', 2)}",
      "    - Pondicherry: ${aiPkgLine('pondicherry', 1)}",
      "    - Velankanni Basilica: ${aiPkgLine('velankanni', 2)}",
      "    - Munnar Tea Hills (Kerala): ${aiPkgLine('munnar', 3)}",
      "    - Coorg / Madikeri (Karnataka): ${aiPkgLine('coorg', 3)}",
      "    - Hyderabad (Telangana): ${aiPkgLine('hyderabad', 3)}",
      '',
    ].join('\n');
    tsTxt = tsTxt.slice(0, sIdx) + dynamicBlock + tsTxt.slice(eIdx);
    fs.writeFileSync(aiChatTsPath, tsTxt, 'utf8');
    console.log('Synced src/pages/api/ai-chat.ts with dynamic aiPkgLine()');
  }
}
