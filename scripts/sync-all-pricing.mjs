import fs from 'fs';
import path from 'path';
import { computeOutstationRoundTripEstimate } from '../src/utils/outstationFareHelper.js';
import { calculateAirportTransferFare } from '../src/utils/airportTransferFare.js';

const root = process.cwd();
const tcPath = path.join(root, 'src/data/tariff_config.json');
const sdPath = path.join(root, 'src/data/serviceDetails.json');
const csvPath = path.join(root, 'chatgpt-product-catalog.csv');

const tariffConfig = JSON.parse(fs.readFileSync(tcPath, 'utf8'));
const serviceDetails = JSON.parse(fs.readFileSync(sdPath, 'utf8'));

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
  'yercaud-hills-weekend', 'mahabalipuram-ecr-temple-route', 'chennai-to-bangalore-taxi',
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
      ? `, ${sedanEst.stateCode} interstate permit (${fmt(sedanEst.statePermit)})`
      : '';
    s.tariff.note = `All-inclusive Booking Engine estimate for ${sedanEst.days}-Day (${sedanEst.billedKm.toLocaleString('en-IN')} km) round trip: covers base fare, driver bata (${fmt(sedanEst.driverBata)}), verified FASTag tolls (${fmt(sedanEst.includedToll)})${permitTxt}. Monument parking & extra km beyond package limit at actuals.`;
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
            ? `Our fixed airport transfer fare is ${fmt(sedanFare)} for an AC Sedan (Dzire / Etios), ${fmt(ertigaFare)} for a Maruti Ertiga SUV, ${fmt(innovaFare)} for a Toyota Innova, ${fmt(crystaFare)} for an Innova Crysta, and ${fmt(tempoFare)} for a 12-seater Tempo Traveller with zero surge pricing. Airport parking & tolls are extra at actuals.`
            : `Our fixed airport transfer fare is ${fmt(sedanFare)} for an AC Sedan (Swift Dzire / Etios), ${fmt(ertigaFare)} for a Maruti Ertiga SUV, ${fmt(innovaFare)} for a Toyota Innova, ${fmt(crystaFare)} for an Innova Crysta, and ${fmt(tempoFare)} for a 12-seater Tempo Traveller. All fares are fixed with zero surge pricing; airport parking & tolls are extra at actuals.`;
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

const VINTAGE_WEDDING_CSV_ROWS = [
  'KT-WEDDING-VINTAGE-CONVERTIBLE-4H,KT-GRP-WEDDING-LUXURY,Classic 1950s-60s Vintage Open-Top Convertible (4 Hrs / 40 Km) – Chennai,"Rent a Royal White Classic 1950s-60s Vintage Open-Top Convertible with uniformed chauffeur in Chennai for weddings, baraat, and film shoots. 4 Hrs / 40 Km package at ₹18,000 (Extra: ₹2,500/hr, ₹250/km). 30-min early venue staging & paint-safe floral mounts. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/images/vintage/royal-white-vintage-wedding-car.webp,18000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-VINTAGE-CONVERTIBLE-8H,KT-GRP-WEDDING-LUXURY,Classic 1950s-60s Vintage Open-Top Convertible (8 Hrs / 80 Km) – Chennai,"Rent a Royal White Classic 1950s-60s Vintage Open-Top Convertible with uniformed chauffeur in Chennai for full-day weddings and shoots. 8 Hrs / 80 Km package at ₹28,000 (Extra: ₹2,500/hr, ₹250/km). 30-min early venue staging & paint-safe floral mounts. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/images/vintage/royal-white-vintage-wedding-car.webp,28000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-AUDI-A3-CABRIOLET-4H,KT-GRP-WEDDING-LUXURY,Audi A3 Cabriolet Open-Top Convertible (4 Hrs / 40 Km) – Chennai,"Book chauffeur-driven Audi A3 Cabriolet open-top luxury wedding convertible in Chennai. 4 Hrs / 40 Km package at ₹22,000 (Extra: ₹2,800/hr, ₹220/km). Ideal for bridal entry, reception & pre-wedding shoots. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/images/vintage/audi-cabriolet-wedding.webp,22000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-AUDI-A3-CABRIOLET-8H,KT-GRP-WEDDING-LUXURY,Audi A3 Cabriolet Open-Top Convertible (8 Hrs / 80 Km) – Chennai,"Book chauffeur-driven Audi A3 Cabriolet open-top luxury wedding convertible in Chennai. 8 Hrs / 80 Km package at ₹32,000 (Extra: ₹2,800/hr, ₹220/km). Ideal for full-day wedding & reception. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/images/vintage/audi-cabriolet-wedding.webp,32000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-FLAGSHIP-LUXURY-4H,KT-GRP-WEDDING-LUXURY,Mercedes S-Class / BMW 7 Series VIP Wedding Sedan (4 Hrs / 40 Km) – Chennai,"Chauffeur-driven Mercedes-Benz S-Class / BMW 7 Series flagship luxury sedan for VIP weddings & corporate events in Chennai. 4 Hrs / 40 Km package at ₹28,000 (Extra: ₹3,500/hr, ₹280/km). Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/images/vintage/luxury-sedan-wedding.webp,28000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-FLAGSHIP-LUXURY-8H,KT-GRP-WEDDING-LUXURY,Mercedes S-Class / BMW 7 Series VIP Wedding Sedan (8 Hrs / 80 Km) – Chennai,"Chauffeur-driven Mercedes-Benz S-Class / BMW 7 Series flagship luxury sedan for full-day VIP weddings in Chennai. 8 Hrs / 80 Km package at ₹42,000 (Extra: ₹3,500/hr, ₹280/km). Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/images/vintage/luxury-sedan-wedding.webp,42000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-CREW-CONVOY-4H,KT-GRP-WEDDING-LUXURY,Wedding & Shoot Crew Convoy Force Urbania / Crysta (4 Hrs / 40 Km) – Chennai,"Chauffeur-driven Force Urbania / Innova Crysta convoy for wedding guests & film shoot crews in Chennai. 4 Hrs / 40 Km package at ₹6,500 (Extra: ₹900/hr, ₹38/km). Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/images/vintage/vintage-convertible-fleet.webp,6500.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-CREW-CONVOY-8H,KT-GRP-WEDDING-LUXURY,Wedding & Shoot Crew Convoy Force Urbania / Crysta (8 Hrs / 80 Km) – Chennai,"Chauffeur-driven Force Urbania / Innova Crysta convoy for wedding guests & film shoot crews in Chennai. 8 Hrs / 80 Km package at ₹11,400 (Extra: ₹900/hr, ₹38/km). Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/images/vintage/vintage-convertible-fleet.webp,11400.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
];

const CARGO_BADA_DOST_CSV_ROWS = [
  'KT-CARGO-BADA-DOST-LOCAL-SHIFTING,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Chennai Local Shifting,"Rent a 9.8 ft × 5.7 ft Ashok Leyland Bada Dost i4 open-body mini truck (1,860 kg payload) in Chennai for 1 BHK/2 BHK home shifting, furniture, appliances, and single-item pickups. Chennai local point-to-point fares start at ₹1,500 (typical ₹1,500–₹2,800; optional 2–3 helpers). Thick waterproof rain cover & strong ropes included free; allowed on all Chennai city roads all day. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,1500.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-CARGO-BADA-DOST-HALF-DAY,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Half-Day Rental (4–5 Hrs / 40 km),"Chennai half-day open-body mini truck rental with driver: 9.8 ft Ashok Leyland Bada Dost i4 (1,860 kg payload) for 4–5 Hours / 40 km starting at ₹2,200. Ideal for Koyambedu, Parrys, T. Nagar & Ambattur multi-stop market rounds and shop deliveries with zero daytime truck ban. Waterproof rain cover & ropes included. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/?mode=day,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,2200.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-CARGO-BADA-DOST-FULL-DAY,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Full-Day Rental (8–10 Hrs / 100 km),"Chennai full-day open-body mini truck rental with driver: 9.8 ft × 5.7 ft Ashok Leyland Bada Dost i4 (1,860 kg payload) for 8–10 Hours / 100 km starting at ₹3,000 (₹3,000–₹4,000/day) with unlimited Chennai stops. Carries 8×4 ft plywood flat, glass sheets, hardware, tiles, catering vessels & event gear with daytime city road access. Proper GST bill available. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/?mode=day,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,3000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-CARGO-BADA-DOST-OUTSTATION,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Outstation Shifting & Bike Transport (₹22/km),"Dedicated full-truck outstation goods & upright bike/scooter shifting from Chennai to Bengaluru, Coimbatore, Madurai, Trichy & Pondicherry in a 9.8 ft Ashok Leyland Bada Dost i4 open-body carrier (1,860 kg payload). Official Tariff: ₹22/km (Min 250 km/day) + ₹800/day driver bata; 1-Day 250 km minimum starts at ₹6,300 (truck ₹5,500 + bata ₹800; FASTag tolls at actuals). Rain cover & ropes included. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/?mode=trip&load=outstation,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,6300.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-CARGO-BADA-DOST-MONTHLY-B2B,KT-GRP-CARGO-BADA-DOST,Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) – Monthly B2B Dedicated Contract,"Monthly dedicated 9.8 ft × 5.7 ft Ashok Leyland Bada Dost i4 open-body mini truck with driver for factories, solar/EPC sites, film shoots, and warehouses across Ambattur, Sriperumbudur, Oragadam, Guindy, Hosur & Sri City. Contracts start at ₹75,000/month (₹75k–₹2.5L/mo by mileage). Easy crane/forklift top loading up to 1,860 kg with GST bills & signed delivery proof. Enquire via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/mini-truck-rental-chennai/?mode=b2b,Kalidass Travels,https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp,75000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
];

const sdBySlug = new Map(serviceDetails.map((s) => [s.slug, s]));
const blrSedanRt = getEst('Bangalore', 'sedan', 2);
const maduraiSedanRt = getEst('Madurai', 'sedan', 2);

if (fs.existsSync(csvPath)) {
  const csvLines = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
  let tourUpdated = 0;
  let svcUpdated = 0;
  let routeUpdated = 0;
  const nonAppendedLines = csvLines.filter(
    (l) =>
      !l.startsWith('KT-WEDDING-') &&
      !l.startsWith('KT-CARGO-') &&
      !/^KT-(?:ROUTE-[A-Z0-9-]+-OW|MAA-DROP)-[A-Z0-9-]*(?:TEMPO|URBANIA|MINI-BUS)/i.test(l)
  );
  const newCsvLines = nonAppendedLines.map((line, lineIdx) => {
    if (lineIdx === 0) return line;
    const fields = parseCsvLine(line);
    if (fields.length < 17) return line;
    const sku = fields[0];
    let desc = fields[3];
    const url = fields[4];

    // Enforce Rule 11 on Tempo Traveller, Force Urbania, and Mini Bus rows (flat ₹500 advance across all vehicles; Round Trip Only)
    if (/TEMPO|URBANIA|MINI-BUS/i.test(sku) || /TEMPO|URBANIA|MINI-BUS/i.test(fields[2])) {
      desc = desc.replace(/₹2,000 advance/g, '₹500 advance');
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
          tourUpdated++;
        }
      }
      return serializeCsvLine(fields);
    }

    // 2b. Sync KT-SVC-YELAGIRI-HILLS-WEEKEND-* (dedicated Astro page /services/chennai-to-yelagiri-hills/)
    if (sku.startsWith('KT-SVC-YELAGIRI-HILLS-WEEKEND-')) {
      const vehKey = inferVehKeyFromText(sku);
      const est = getEst('Yelagiri Hills', vehKey, 2);
      if (est) {
        fields[7] = `${est.totalFare}.00 INR`;
        const vehLabel = fields[2].split('–').pop().trim();
        const tollHill = est.includedToll + (est.hillCharge || 0);
        fields[3] = fields[3].replace(
          /Official Tariff Breakdown:[^.]+\./,
          `Official Tariff Breakdown: Vehicle: ${vehLabel} • Rate/km: ₹${est.ratePerKm}/km • Driver Bata (2 Days): ${fmt(est.driverBata)} • Toll & Hill Fee: ${fmt(tollHill)} • Total Cost: ${fmt(est.totalFare)} (${est.billedKm} km all-inclusive).`
        );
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
                    `FASTag Tolls ${fmt(est.includedToll)}`,
                    ...(est.statePermit ? [`${est.stateCode} Permit ${fmt(est.statePermit)}`] : []),
                    ...(est.hillCharge ? [`Hill Fee ${fmt(est.hillCharge)}`] : []),
                  ].join(', ');
                  breakdownStr += ` (All-inclusive ${est.days}-Day / ${est.billedKm.toLocaleString('en-IN')} km estimate including ${extras})`;
                }

                const advAmt = '₹500';
                const prefixIdx = fields[3].indexOf('Official Tariff Breakdown:');
                const leadPrefix = prefixIdx !== -1 ? fields[3].slice(0, prefixIdx).trim() : `${fields[2]}.`;
                const overviewClean = String(s.overview || '')
                  .trim()
                  .replace(/\s+/g, ' ')
                  .replace(/\bDevotees\b/g, 'Passengers')
                  .replace(/\bdevotees\b/g, 'passengers');
                const overviewWithDot = overviewClean.endsWith('.') ? overviewClean : `${overviewClean}.`;
                fields[3] = `${leadPrefix} ${breakdownStr}. ${overviewWithDot} Book instantly with ${advAmt} advance via Call/WhatsApp +91 89395 39211.`;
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
            `FASTag Tolls ${fmt(est.includedToll)}`,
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
          routeUpdated++;
        }
      }
      return serializeCsvLine(fields);
    }

    return serializeCsvLine(fields);
  });
  newCsvLines.push(...VINTAGE_WEDDING_CSV_ROWS, ...CARGO_BADA_DOST_CSV_ROWS);
  fs.writeFileSync(csvPath, newCsvLines.join('\n') + '\n', 'utf8');
  console.log(
    `Synced serviceDetails.json (${sdUpdated} services) & chatgpt-product-catalog.csv (${tourUpdated} tour + ${svcUpdated} svc + ${routeUpdated} route + ${VINTAGE_WEDDING_CSV_ROWS.length} wedding + ${CARGO_BADA_DOST_CSV_ROWS.length} cargo rows).`
  );
}

// 3. Sync public/llms-full.txt, public/llms.txt, public/.well-known/llms.txt, public/ai.txt
const pkgSummaryLine = (dest, days) => {
  const s = getEst(dest, 'sedan', days);
  const e = getEst(dest, 'ertiga', days);
  const i = getEst(dest, 'innova', days);
  const c = getEst(dest, 'crysta', days);
  const t = getEst(dest, 'tempo', days);
  if (!s) return '';
  return `Sedan ${fmt(s.totalFare)} | Ertiga ${fmt(e.totalFare)} | Innova ${fmt(i.totalFare)} | Innova Crysta ${fmt(c.totalFare)} | Tempo ${fmt(t.totalFare)}`;
};

const llmsFullPath = path.join(root, 'public/llms-full.txt');
if (fs.existsSync(llmsFullPath)) {
  let txt = fs.readFileSync(llmsFullPath, 'utf8');
  const replacements = [
    [/(- Pricing: )Sedan ₹12,000 \| Ertiga ₹14,800 \| Innova ₹16,500 \| Innova Crysta ₹19,800 \| Tempo ₹24,500[^\n]*/g, `$1${pkgSummaryLine('navagraha', 2)} (All-inclusive 2-day estimate with tolls & driver bata).`],
    [/(- Pricing: )Sedan ₹6,500 \| Ertiga ₹7,900 \| Innova ₹9,300 \| Innova Crysta ₹11,100 \| Tempo ₹13,500[^\n]*/g, `$1${pkgSummaryLine('thiruvannamalai', 1)} (All-inclusive 1-day estimate with tolls & driver bata).`],
    [/(- Pricing: )Ertiga ₹26,500 \| Innova ₹29,500 \| Innova Crysta ₹34,500 \| Tempo ₹42,000[^\n]*/g, `$1Ertiga ${fmt(getEst('sabarimala', 'ertiga', 3).totalFare)} | Innova ${fmt(getEst('sabarimala', 'innova', 3).totalFare)} | Innova Crysta ${fmt(getEst('sabarimala', 'crysta', 3).totalFare)} | Tempo ${fmt(getEst('sabarimala', 'tempo', 3).totalFare)} (All-inclusive 3-day estimate with Kerala permit, tolls & bata).`],
    [/(- Pricing: )Sedan ₹18,500 \| Ertiga ₹22,500 \| Innova ₹25,000 \| Innova Crysta ₹30,000 \| Tempo ₹35,000[^\n]*/g, `$1${pkgSummaryLine('rameswaram', 2)} (All-inclusive 2-day estimate with tolls & driver bata).`],
    [/(- Pricing: )2-Day Express: Sedan ₹19,500[^\n]*/g, `$12-Day Estimate: ${pkgSummaryLine('tiruchendur', 2)} (All-inclusive with tolls & driver bata).`],
    [/(- Pricing: )Sedan ₹(?:3,500|3,375|4,075) \| Ertiga ₹(?:4,500|3,975|4,825) \| Innova ₹(?:5,500|4,675|5,675) \| Innova Crysta ₹(?:6,800|5,175|6,275) \| Tempo ₹(?:8,500|8,255)[^\n]*/g, `$1${pkgSummaryLine('kanchipuram', 1)} (250 km cars / 300 km Tempo, all-inclusive with tolls & driver bata).`],
    [/(- Pricing: )Sedan ₹7,400 \| Ertiga ₹9,200 \| Innova ₹11,000 \| Innova Crysta ₹13,500 \| Tempo ₹16,500[^\n]*/g, `$1${pkgSummaryLine('chidambaram', 1)} (All-inclusive 1-day estimate with tolls & driver bata).`],
    [/(- Pricing: )Sedan ₹4,800 \| Ertiga ₹6,000 \| Innova ₹7,200 \| Innova Crysta ₹8,800 \| Tempo ₹10,500[^\n]*/g, `$1${pkgSummaryLine('vellore', 1)} (All-inclusive 1-day estimate with tolls & driver bata).`],
    [/(- Pricing: )Sedan from ₹3,500 \| SUV from ₹4,500 \| Innova from ₹5,500[^\n]*/g, `$1${pkgSummaryLine('mahabalipuram', 1)} (250 km cars / 300 km Tempo, all-inclusive with tolls & driver bata).`],
    [/(- Pricing: )1-Day Round Trip from ₹2,400[^\n]*/g, `$1${pkgSummaryLine('mahabalipuram', 1)} (250 km cars / 300 km Tempo, all-inclusive with tolls & driver bata).`],
  ];
  for (const [re, rep] of replacements) {
    txt = txt.replace(re, rep);
  }
  fs.writeFileSync(llmsFullPath, txt, 'utf8');
  console.log('Synced public/llms-full.txt');
}

for (const rel of ['public/llms.txt', 'public/.well-known/llms.txt']) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) continue;
  let txt = fs.readFileSync(p, 'utf8');
  txt = txt.replace(/Kanchipuram[^\n]*₹(?:3,500|3,375)[^\n]*/g, `Kanchipuram Temple Tour (250 km, all-inclusive from ${fmt(getEst('kanchipuram', 'sedan', 1).totalFare)}).`);
  txt = txt.replace(/Mahabalipuram[^.\n]*₹(?:3,500|2,400)[^.\n]*/g, `Mahabalipuram ECR Tour (250 km, all-inclusive from ${fmt(getEst('mahabalipuram', 'sedan', 1).totalFare)})`);
  fs.writeFileSync(p, txt, 'utf8');
  console.log(`Synced ${rel}`);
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
