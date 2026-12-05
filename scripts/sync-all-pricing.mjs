import fs from 'fs';
import path from 'path';
import { computeOutstationRoundTripEstimate } from '../src/utils/outstationFareHelper.js';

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
    if (s.slug === 'mahabalipuram-ecr-temple-route' && typeof row[3] === 'string') {
      row[3] = row[3].replace(/8 Hrs \/ 120 km round trip/gi, '8 Hrs / 200 km round trip');
    }
  }

  if (sedanEst) {
    if (s.slug === 'mahabalipuram-ecr-temple-route') {
      s.duration = 'Full Day – 8 Hours / 200 KM Round Trip';
      s.overview = `Full-day Chennai to Mahabalipuram round-trip cab via ECR (200 km package). Covers Shore Temple, Five Rathas, Arjuna's Penance, Krishna's Butter Ball, and Kovalam Beach. All-inclusive Sedan estimate starts at ${fmt(sedanEst.totalFare)} (base fare, tolls & driver bata included).`;
      s.metaDescription = `One-day Chennai to Mahabalipuram cab tour via ECR (200 km). Covers Shore Temple, Five Rathas & Kovalam Beach. All-inclusive AC Sedan from ${fmt(sedanEst.totalFare)}.`;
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
fs.writeFileSync(sdPath, JSON.stringify(serviceDetails, null, 2) + '\n', 'utf8');

// 2. Sync chatgpt-product-catalog.csv (KT-TOUR-*, Tempo/Urbania policy, & Vintage Wedding Cars)
const VEH_CSV_MAP = {
  DZIRE: 'sedan',
  ERTIGA: 'ertiga',
  CARENS: 'carens',
  INNOVA: 'innova',
  CRYSTA: 'crysta',
  TEMPO12: 'tempo',
  TEMPO17: '17-seater',
};

const VINTAGE_WEDDING_CSV_ROWS = [
  'KT-WEDDING-VINTAGE-CONVERTIBLE-4H,KT-GRP-WEDDING-LUXURY,Classic 1950s-60s Vintage Open-Top Convertible (4 Hrs / 40 Km) – Chennai,"Rent a Royal White Classic 1950s-60s Vintage Open-Top Convertible with uniformed chauffeur in Chennai for weddings, baraat, and film shoots. 4 Hrs / 40 Km package at ₹18,000 (Extra: ₹2,500/hr, ₹250/km). 30-min early venue staging & paint-safe floral mounts. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/og/vintage-luxury-wedding-cars.jpg,18000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-VINTAGE-CONVERTIBLE-8H,KT-GRP-WEDDING-LUXURY,Classic 1950s-60s Vintage Open-Top Convertible (8 Hrs / 80 Km) – Chennai,"Rent a Royal White Classic 1950s-60s Vintage Open-Top Convertible with uniformed chauffeur in Chennai for full-day weddings and shoots. 8 Hrs / 80 Km package at ₹28,000 (Extra: ₹2,500/hr, ₹250/km). 30-min early venue staging & paint-safe floral mounts. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/og/vintage-luxury-wedding-cars.jpg,28000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-AUDI-A3-CABRIOLET-4H,KT-GRP-WEDDING-LUXURY,Audi A3 Cabriolet Open-Top Convertible (4 Hrs / 40 Km) – Chennai,"Book chauffeur-driven Audi A3 Cabriolet open-top luxury wedding convertible in Chennai. 4 Hrs / 40 Km package at ₹22,000 (Extra: ₹2,800/hr, ₹220/km). Ideal for bridal entry, reception & pre-wedding shoots. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/og/vintage-luxury-wedding-cars.jpg,22000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-AUDI-A3-CABRIOLET-8H,KT-GRP-WEDDING-LUXURY,Audi A3 Cabriolet Open-Top Convertible (8 Hrs / 80 Km) – Chennai,"Book chauffeur-driven Audi A3 Cabriolet open-top luxury wedding convertible in Chennai. 8 Hrs / 80 Km package at ₹32,000 (Extra: ₹2,800/hr, ₹220/km). Ideal for full-day wedding & reception. Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/og/vintage-luxury-wedding-cars.jpg,32000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-FLAGSHIP-LUXURY-4H,KT-GRP-WEDDING-LUXURY,Mercedes S-Class / BMW 7 Series VIP Wedding Sedan (4 Hrs / 40 Km) – Chennai,"Chauffeur-driven Mercedes-Benz S-Class / BMW 7 Series flagship luxury sedan for VIP weddings & corporate events in Chennai. 4 Hrs / 40 Km package at ₹28,000 (Extra: ₹3,500/hr, ₹280/km). Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/og/vintage-luxury-wedding-cars.jpg,28000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-FLAGSHIP-LUXURY-8H,KT-GRP-WEDDING-LUXURY,Mercedes S-Class / BMW 7 Series VIP Wedding Sedan (8 Hrs / 80 Km) – Chennai,"Chauffeur-driven Mercedes-Benz S-Class / BMW 7 Series flagship luxury sedan for full-day VIP weddings in Chennai. 8 Hrs / 80 Km package at ₹42,000 (Extra: ₹3,500/hr, ₹280/km). Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/og/vintage-luxury-wedding-cars.jpg,42000.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-CREW-CONVOY-4H,KT-GRP-WEDDING-LUXURY,Wedding & Shoot Crew Convoy Force Urbania / Crysta (4 Hrs / 40 Km) – Chennai,"Chauffeur-driven Force Urbania / Innova Crysta convoy for wedding guests & film shoot crews in Chennai. 4 Hrs / 40 Km package at ₹6,500 (Extra: ₹900/hr, ₹38/km). Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/og/vintage-luxury-wedding-cars.jpg,6500.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
  'KT-WEDDING-CREW-CONVOY-8H,KT-GRP-WEDDING-LUXURY,Wedding & Shoot Crew Convoy Force Urbania / Crysta (8 Hrs / 80 Km) – Chennai,"Chauffeur-driven Force Urbania / Innova Crysta convoy for wedding guests & film shoot crews in Chennai. 8 Hrs / 80 Km package at ₹11,400 (Extra: ₹900/hr, ₹38/km). Reserve with ₹2,000 advance via Call/WhatsApp +91 89395 39211.",https://kalidasstravels.in/services/vintage-luxury-wedding-cars/,Kalidass Travels,https://kalidasstravels.in/og/vintage-luxury-wedding-cars.jpg,11400.00 INR,in_stock,Kalidass Travels,https://kalidasstravels.in,https://kalidasstravels.in/terms/,IN,IN,true,false,true',
];

if (fs.existsSync(csvPath)) {
  const csvLines = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
  let csvUpdated = 0;
  const nonWeddingLines = csvLines.filter(
    (l) =>
      !l.startsWith('KT-WEDDING-') &&
      !/^KT-(?:ROUTE-[A-Z0-9-]+-OW|MAA-DROP)-[A-Z0-9-]*(?:TEMPO|URBANIA|MINI-BUS)/i.test(l)
  );
  const newCsvLines = nonWeddingLines.map((line) => {
    let updated = line;

    // Enforce Rule 11 on Tempo Traveller, Force Urbania, and Mini Bus rows
    if (/TEMPO|URBANIA|MINI-BUS/i.test(updated)) {
      updated = updated.replace(/₹500 advance/g, '₹2,000 advance');
      updated = updated.replace(/, ₹\d+\/km One-Way Drop \(/g, ' (Round Trip Only; ');
    }

    if (!updated.startsWith('KT-TOUR-')) return updated;
    const m = updated.match(/^KT-TOUR-([A-Z0-9-]+)-([A-Z0-9]+)-(\d+)D,/);
    if (!m) return updated;
    const slugGuess = m[1].toLowerCase();
    const vehKey = VEH_CSV_MAP[m[2]] || 'sedan';
    const days = parseInt(m[3], 10) || 1;
    const est = getEst(slugGuess.replace(/-/g, ' '), vehKey, days);
    if (!est) return updated;

    updated = updated.replace(/,\d+\.00 INR,in_stock,/, `,${est.totalFare}.00 INR,in_stock,`);
    updated = updated.replace(
      /Package Fare: ₹[\d,]+ \((?:Vehicle & Fuel|Base & Tolls\/Permit): ₹[\d,]+ \+ Driver Bata: ₹[\d,]+\)/,
      `Package Fare: ${fmt(est.totalFare)} (Base & Tolls/Permit: ${fmt(est.totalFare - est.driverBata)} + Driver Bata: ${fmt(est.driverBata)})`
    );
    csvUpdated++;
    return updated;
  });
  newCsvLines.push(...VINTAGE_WEDDING_CSV_ROWS);
  fs.writeFileSync(csvPath, newCsvLines.join('\n') + '\n', 'utf8');
  console.log(`Synced serviceDetails.json (${sdUpdated} services) & chatgpt-product-catalog.csv (${csvUpdated} tour rows + ${VINTAGE_WEDDING_CSV_ROWS.length} wedding rows).`);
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
    [/(- Pricing: )Sedan from ₹3,500 \| SUV from ₹4,500 \| Innova from ₹5,500[^\n]*/g, `$1${pkgSummaryLine('mahabalipuram', 1)} (200 km cars / 300 km Tempo, all-inclusive with tolls & driver bata).`],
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
  txt = txt.replace(/Mahabalipuram[^.\n]*₹3,500/g, `Mahabalipuram ECR Tour (200 km, all-inclusive from ${fmt(getEst('mahabalipuram', 'sedan', 1).totalFare)})`);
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
