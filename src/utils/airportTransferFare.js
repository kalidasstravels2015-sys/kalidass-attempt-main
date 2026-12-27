import baseTariffConfig from '../data/tariffConfig.generated.js';
import { getStatePermitBreakdown, detectDestinationStateCode } from './masterTariff.js';
import { isVehicleEligibleForOneWay } from './vehicleEligibility.js';

export const MEDAVAKKAM_GARAGE_COORDS = {
  lat: 12.9230328,
  lng: 80.1840192,
  name: 'United Colony, BHEL Nagar, Medavakkam, Chennai',
};

export const MAA_AIRPORT_COORDS = {
  lat: 12.9941,
  lng: 80.1709,
  name: 'Chennai International Airport (MAA)',
};

export const DEFAULT_LEG1_GARAGE_TO_MAA_KM = 16;
export const CITY_AIRPORT_MAX_PASSENGER_KM = 50;
export const CITY_AIRPORT_BASE_KM = 15;
export const CITY_AIRPORT_BASE_LOOP_KM = 40; // Legacy export kept for backwards compatibility
export const MAA_AIRPORT_GEOFENCE_KM = 1.8;
export const CHENNAI_AIRPORT_CITY_RADIUS_KM = 45;
export const OFFICIAL_MAA_MLCP_URL = 'https://chennaiinternationalairport.com/mlcp';

export const DEFAULT_MLCP_PARKING_BY_CATEGORY = {
  sedan: 220,
  suv: 220,
  muv: 220,
  tempo: 345,
  coach: 695,
};

export const CHENNAI_AIRPORT_TERMINALS = {
  T1: {
    code: 'T1',
    shortLabel: 'T1 Domestic',
    fullLabel: 'Terminal 1 (Domestic)',
    pickupCue: 'Cab parked in MLCP (arrival plaza is for app taxis only). Call/WhatsApp driver after bags — meets & greets you at T1 arrival exit gate, helps with luggage + free airport shuttle to MLCP & dispatch',
  },
  T4: {
    code: 'T4',
    shortLabel: 'T4 Domestic',
    fullLabel: 'Terminal 4 (Domestic)',
    pickupCue: 'Cab parked in MLCP (arrival plaza is for app taxis only). Call/WhatsApp driver after bags — meets & greets you at T4 arrival exit gate, helps with luggage + free airport shuttle to MLCP & dispatch',
  },
  T2: {
    code: 'T2',
    shortLabel: 'T2 Intl',
    fullLabel: 'Terminal 2 (International)',
    pickupCue: 'Cab parked in MLCP (arrival plaza is for app taxis only). Call/WhatsApp driver after bags — meets & greets you at T2 arrival exit gate, helps with luggage + free airport shuttle to MLCP & dispatch',
  },
};

const INTERNATIONAL_ONLY_AIRLINES = new Set([
  'EK', 'SQ', 'QR', 'EY', 'BA', 'LH', 'MH', 'TG', 'UL', 'FZ',
  'G9', 'WY', 'KU', 'SV', 'GF', 'OV', 'AK', 'FD', 'TR', 'OD',
  '8D', 'ET', 'CX', 'AF', 'KL', 'J9', 'XY', 'BG', 'BS', 'NL',
  '3L', 'BI', 'GA', 'KQ', 'MS', 'PK', 'RJ', 'TK', 'VS',
]);

const DOMESTIC_ONLY_AIRLINES = new Set(['QP', 'SG', '9I', 'S5', 'I5']);

/**
 * Resolves official AAI Chennai Airport (MAA) Airport Parking / FASTag default pass-through.
 * Source: https://chennaiinternationalairport.com/mlcp
 * Commercial Cars/SUVs/MUVs (1–2h MLCP ₹175 + ₹45 commercial pickup entry): ₹220 | Tempo <16S: ₹345 | Coach >16S: ₹695
 * Settled strictly at actual AAI / FASTag receipt (Pickup only; ₹0 on Drop).
 */
export function getOfficialAirportParking(vehicleKey = 'Swift Dzire', tariffConfig = baseTariffConfig) {
  const category = getAirportVehicleCategory(vehicleKey);
  const mlcpCfg = tariffConfig?.airport_tariffs?.mlcp_parking || baseTariffConfig.airport_tariffs?.mlcp_parking || {};
  const amount = Number(mlcpCfg?.estimated_by_category?.[category]) || DEFAULT_MLCP_PARKING_BY_CATEGORY[category] || 220;
  return {
    amount,
    category,
    slabLabel: mlcpCfg?.defaultSlabLabel || 'FASTag / MLCP est.',
    sourceUrl: mlcpCfg?.sourceUrl || OFFICIAL_MAA_MLCP_URL,
    authority: mlcpCfg?.authority || 'Airports Authority of India (AAI) — Chennai International Airport (MAA)',
  };
}

/**
 * Local airline-prefix lookup for Chennai International Airport (MAA) arrival terminals.
 * Returns null when flight number is blank or does not contain a valid 2-char carrier code.
 */
export function detectChennaiAirportTerminal(flightInput = '') {
  const clean = String(flightInput || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 3) return null;
  const match = clean.match(/^([A-Z0-9]{2})(\d{1,4})/);
  if (!match) return null;
  const [, carrier, numStr] = match;
  const flightNum = parseInt(numStr, 10);

  if (INTERNATIONAL_ONLY_AIRLINES.has(carrier)) {
    return { ...CHENNAI_AIRPORT_TERMINALS.T2, carrier, flightCode: clean, confidence: 'exact' };
  }
  if (DOMESTIC_ONLY_AIRLINES.has(carrier)) {
    return { ...CHENNAI_AIRPORT_TERMINALS.T1, carrier, flightCode: clean, confidence: 'exact' };
  }
  if (carrier === 'AI') {
    // AI 1xx–3xx are frequently international (T2); AI 4xx–9xx and merged AI 2xxx operate domestic at T4.
    const term = flightNum >= 100 && flightNum <= 399
      ? CHENNAI_AIRPORT_TERMINALS.T2
      : CHENNAI_AIRPORT_TERMINALS.T4;
    return { ...term, carrier, flightCode: clean, confidence: 'likely' };
  }
  if (carrier === '6E' || carrier === 'IX') {
    const term = (carrier === '6E' && flightNum >= 1000 && flightNum <= 1999)
      ? CHENNAI_AIRPORT_TERMINALS.T2
      : CHENNAI_AIRPORT_TERMINALS.T1;
    return { ...term, carrier, flightCode: clean, confidence: 'likely' };
  }
  return null;
}

/**
 * Verified coordinates for common Chennai neighborhoods & airport corridors so
 * quick-chips and offline/typed lookups resolve exact 3-leg Medavakkam garage
 * loop distances instantaneously without falling back to a flat loss-leader.
 */
export const KNOWN_CHENNAI_AIRPORT_PLACES = {
  // South Chennai / Medavakkam belt
  medavakkam: { label: 'Medavakkam', lat: 12.9230328, lng: 80.1840192, passengerKm: 16, returnToGarageKm: 2 },
  sithalapakkam: { label: 'Sithalapakkam', lat: 12.8825, lng: 80.1846, passengerKm: 20, returnToGarageKm: 4 },
  pallikaranai: { label: 'Pallikaranai', lat: 12.9349, lng: 80.2137, passengerKm: 14, returnToGarageKm: 4 },
  madipakkam: { label: 'Madipakkam', lat: 12.9647, lng: 80.1961, passengerKm: 9, returnToGarageKm: 7 },
  keelkattalai: { label: 'Keelkattalai', lat: 12.9554, lng: 80.1869, passengerKm: 8, returnToGarageKm: 6 },
  kovilambakkam: { label: 'Kovilambakkam', lat: 12.9408, lng: 80.1852, passengerKm: 11, returnToGarageKm: 4 },
  nanmangalam: { label: 'Nanmangalam', lat: 12.9367, lng: 80.1743, passengerKm: 10, returnToGarageKm: 4 },
  velachery: { label: 'Velachery', lat: 12.9815, lng: 80.218, passengerKm: 11, returnToGarageKm: 10 },
  guindy: { label: 'Guindy', lat: 13.0067, lng: 80.2206, passengerKm: 8, returnToGarageKm: 13 },
  pallavaram: { label: 'Pallavaram', lat: 12.9675, lng: 80.1491, passengerKm: 4, returnToGarageKm: 12 },
  chromepet: { label: 'Chromepet', lat: 12.9516, lng: 80.1462, passengerKm: 7, returnToGarageKm: 11 },
  tambaram: { label: 'Tambaram', lat: 12.9249, lng: 80.1, passengerKm: 11, returnToGarageKm: 12 },
  selaiyur: { label: 'Selaiyur', lat: 12.9182, lng: 80.1445, passengerKm: 13, returnToGarageKm: 7 },
  'camp road': { label: 'Camp Road, Selaiyur', lat: 12.9222, lng: 80.1468, passengerKm: 12, returnToGarageKm: 7 },
  alandur: { label: 'Alandur', lat: 12.9975, lng: 80.2006, passengerKm: 5, returnToGarageKm: 12 },
  meenambakkam: { label: 'Meenambakkam', lat: 12.9875, lng: 80.1753, passengerKm: 3, returnToGarageKm: 14 },
  perungalathur: { label: 'Perungalathur', lat: 12.9048, lng: 80.0889, passengerKm: 15, returnToGarageKm: 15 },
  vandalur: { label: 'Vandalur', lat: 12.8913, lng: 80.081, passengerKm: 18, returnToGarageKm: 16 },
  urapakkam: { label: 'Urapakkam', lat: 12.8674, lng: 80.0699, passengerKm: 21, returnToGarageKm: 19 },
  guduvanchery: { label: 'Guduvanchery', lat: 12.8439, lng: 80.0597, passengerKm: 24, returnToGarageKm: 20 },
  potheri: { label: 'Potheri / SRM', lat: 12.823, lng: 80.0444, passengerKm: 28, returnToGarageKm: 24 },
  chengalpattu: { label: 'Chengalpattu', lat: 12.6918, lng: 79.976, passengerKm: 45, returnToGarageKm: 36 },

  // Central Chennai
  't. nagar': { label: 'T. Nagar', lat: 13.0418, lng: 80.2341, passengerKm: 14, returnToGarageKm: 19 },
  't nagar': { label: 'T. Nagar', lat: 13.0418, lng: 80.2341, passengerKm: 14, returnToGarageKm: 19 },
  adyar: { label: 'Adyar', lat: 13.0012, lng: 80.2565, passengerKm: 14, returnToGarageKm: 16 },
  'besant nagar': { label: 'Besant Nagar', lat: 13.0003, lng: 80.2667, passengerKm: 16, returnToGarageKm: 17 },
  thiruvanmiyur: { label: 'Thiruvanmiyur', lat: 12.983, lng: 80.2594, passengerKm: 16, returnToGarageKm: 14 },
  mylapore: { label: 'Mylapore', lat: 13.0368, lng: 80.2676, passengerKm: 17, returnToGarageKm: 20 },
  alwarpet: { label: 'Alwarpet', lat: 13.0335, lng: 80.2531, passengerKm: 15, returnToGarageKm: 19 },
  teynampet: { label: 'Teynampet', lat: 13.0405, lng: 80.2503, passengerKm: 15, returnToGarageKm: 19 },
  nungambakkam: { label: 'Nungambakkam', lat: 13.0569, lng: 80.2425, passengerKm: 16, returnToGarageKm: 21 },
  kodambakkam: { label: 'Kodambakkam', lat: 13.0521, lng: 80.2255, passengerKm: 14, returnToGarageKm: 20 },
  vadapalani: { label: 'Vadapalani', lat: 13.05, lng: 80.2121, passengerKm: 13, returnToGarageKm: 20 },
  'ashok nagar': { label: 'Ashok Nagar', lat: 13.0373, lng: 80.2123, passengerKm: 11, returnToGarageKm: 18 },
  'kk nagar': { label: 'K.K. Nagar', lat: 13.041, lng: 80.1994, passengerKm: 11, returnToGarageKm: 18 },
  'k.k. nagar': { label: 'K.K. Nagar', lat: 13.041, lng: 80.1994, passengerKm: 11, returnToGarageKm: 18 },
  saidapet: { label: 'Saidapet', lat: 13.0213, lng: 80.2231, passengerKm: 11, returnToGarageKm: 16 },
  egmore: { label: 'Egmore', lat: 13.0732, lng: 80.2609, passengerKm: 19, returnToGarageKm: 24 },
  central: { label: 'Chennai Central', lat: 13.0827, lng: 80.2707, passengerKm: 21, returnToGarageKm: 25 },
  triplicane: { label: 'Triplicane', lat: 13.0588, lng: 80.2756, passengerKm: 19, returnToGarageKm: 23 },
  royapettah: { label: 'Royapettah', lat: 13.0543, lng: 80.2641, passengerKm: 18, returnToGarageKm: 22 },
  kilpauk: { label: 'Kilpauk', lat: 13.0818, lng: 80.2421, passengerKm: 19, returnToGarageKm: 24 },
  koyambedu: { label: 'Koyambedu', lat: 13.0694, lng: 80.1948, passengerKm: 16, returnToGarageKm: 23 },

  // OMR IT Corridor
  perungudi: { label: 'Perungudi (OMR)', lat: 12.9654, lng: 80.2461, passengerKm: 16, returnToGarageKm: 10 },
  thoraipakkam: { label: 'Thoraipakkam (OMR)', lat: 12.9399, lng: 80.2367, passengerKm: 17, returnToGarageKm: 8 },
  karapakkam: { label: 'Karapakkam (OMR)', lat: 12.9195, lng: 80.2297, passengerKm: 19, returnToGarageKm: 6 },
  sholinganallur: { label: 'Sholinganallur (OMR)', lat: 12.901, lng: 80.2279, passengerKm: 21, returnToGarageKm: 6 },
  semmancheri: { label: 'Semmancheri (OMR)', lat: 12.8669, lng: 80.2254, passengerKm: 25, returnToGarageKm: 10 },
  navalur: { label: 'Navalur (OMR)', lat: 12.8459, lng: 80.2265, passengerKm: 28, returnToGarageKm: 12 },
  siruseri: { label: 'Siruseri SIPCOT (OMR)', lat: 12.8266, lng: 80.2209, passengerKm: 31, returnToGarageKm: 15 },
  kelambakkam: { label: 'Kelambakkam', lat: 12.7897, lng: 80.2215, passengerKm: 35, returnToGarageKm: 19 },
  omr: { label: 'OMR IT Corridor', lat: 12.9399, lng: 80.2367, passengerKm: 20, returnToGarageKm: 10 },

  // ECR Coastal
  palavakkam: { label: 'Palavakkam (ECR)', lat: 12.9609, lng: 80.2586, passengerKm: 18, returnToGarageKm: 12 },
  neelankarai: { label: 'Neelankarai (ECR)', lat: 12.9489, lng: 80.2596, passengerKm: 20, returnToGarageKm: 11 },
  injambakkam: { label: 'Injambakkam (ECR)', lat: 12.9205, lng: 80.2509, passengerKm: 23, returnToGarageKm: 10 },
  akkarai: { label: 'Akkarai (ECR)', lat: 12.9016, lng: 80.2496, passengerKm: 25, returnToGarageKm: 10 },
  kanathur: { label: 'Kanathur (ECR)', lat: 12.8626, lng: 80.2449, passengerKm: 30, returnToGarageKm: 15 },
  muttukadu: { label: 'Muttukadu (ECR)', lat: 12.827, lng: 80.2414, passengerKm: 34, returnToGarageKm: 19 },
  kovalam: { label: 'Kovalam (ECR)', lat: 12.7903, lng: 80.2504, passengerKm: 39, returnToGarageKm: 23 },
  ecr: { label: 'ECR Coastal', lat: 12.9016, lng: 80.2496, passengerKm: 28, returnToGarageKm: 14 },

  // North & West Chennai
  'anna nagar': { label: 'Anna Nagar', lat: 13.085, lng: 80.2101, passengerKm: 20, returnToGarageKm: 26 },
  mogappair: { label: 'Mogappair', lat: 13.0837, lng: 80.175, passengerKm: 20, returnToGarageKm: 27 },
  porur: { label: 'Porur', lat: 13.0382, lng: 80.1565, passengerKm: 12, returnToGarageKm: 20 },
  ramapuram: { label: 'Ramapuram', lat: 13.0317, lng: 80.1817, passengerKm: 9, returnToGarageKm: 17 },
  manapakkam: { label: 'Manapakkam', lat: 13.0189, lng: 80.1743, passengerKm: 7, returnToGarageKm: 16 },
  poonamallee: { label: 'Poonamallee', lat: 13.0473, lng: 80.0945, passengerKm: 19, returnToGarageKm: 27 },
  ambattur: { label: 'Ambattur', lat: 13.1143, lng: 80.1548, passengerKm: 28, returnToGarageKm: 35 },
  avadi: { label: 'Avadi', lat: 13.1067, lng: 80.097, passengerKm: 32, returnToGarageKm: 39 },
  kolathur: { label: 'Kolathur', lat: 13.124, lng: 80.2121, passengerKm: 25, returnToGarageKm: 31 },
  perambur: { label: 'Perambur', lat: 13.1188, lng: 80.2332, passengerKm: 24, returnToGarageKm: 30 },
  madhavaram: { label: 'Madhavaram', lat: 13.1488, lng: 80.2306, passengerKm: 29, returnToGarageKm: 35 },
  'red hills': { label: 'Red Hills', lat: 13.1865, lng: 80.1999, passengerKm: 34, returnToGarageKm: 40 },
  redhills: { label: 'Red Hills', lat: 13.1865, lng: 80.1999, passengerKm: 34, returnToGarageKm: 40 },
  puzhal: { label: 'Puzhal', lat: 13.1585, lng: 80.2037, passengerKm: 30, returnToGarageKm: 36 },
  sriperumbudur: { label: 'Sriperumbudur SIPCOT', lat: 12.9675, lng: 79.9419, passengerKm: 36, returnToGarageKm: 42 },
  oragadam: { label: 'Oragadam SIPCOT', lat: 12.8278, lng: 79.9614, passengerKm: 38, returnToGarageKm: 35 },
};

const DEFAULT_CITY_SLABS = {
  'Swift Dzire': { base_fare: 950, extra_km_rate: 28, advance: 500 },
  'Toyota Etios': { base_fare: 950, extra_km_rate: 28, advance: 500 },
  'Maruti Ertiga': { base_fare: 1400, extra_km_rate: 34, advance: 500 },
  'Kia Carens': { base_fare: 1500, extra_km_rate: 36, advance: 500 },
  Innova: { base_fare: 1750, extra_km_rate: 38, advance: 500 },
  'Innova Crysta': { base_fare: 2000, extra_km_rate: 44, advance: 500 },
  'Innova Hycross': { base_fare: 2300, extra_km_rate: 48, advance: 500 },
  'Tempo Traveller': { base_fare: 2800, extra_km_rate: 48, advance: 1000 },
  '12-Seater Luxury Force Tempo': { base_fare: 2800, extra_km_rate: 48, advance: 1000 },
  '14-Seater Executive Force Tempo': { base_fare: 3000, extra_km_rate: 50, advance: 1000 },
  '17-Seater Executive Force Tempo': { base_fare: 3200, extra_km_rate: 54, advance: 1000 },
  '20-Seater Grand Force Tempo': { base_fare: 3600, extra_km_rate: 60, advance: 1000 },
  '26-Seater Mini Bus / Force Tempo': { base_fare: 4400, extra_km_rate: 72, advance: 1000 },
  'Force Urbania': { base_fare: 4800, extra_km_rate: 76, advance: 1000 },
  'Force Urbania VIP Luxury': { base_fare: 4800, extra_km_rate: 76, advance: 1000 },
};

function haversineKmInternal(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const CHENNAI_AIRPORT_TEXT_RE =
  /\b(chennai\s+(international\s+)?airport|meenambakkam\s*airport|maa\s+airport|t1\s+domestic|t2\s+intl|t4\s+domestic|aerohub|airport\s+terminal)\b/i;

/**
 * Detects whether a pickup/drop location is inside Chennai International Airport (MAA).
 * When pinpoint coordinates exist, uses a strict GPS geofence (<= 1.8 km from MAA)
 * so reverse-geocoded "Airport Rd, Tirusulam" pins match while residential Meenambakkam homes outside the campus do not.
 */
export function isPointNearChennaiAirport(coords = null, text = '') {
  const lat = Number(coords?.lat);
  const lng = Number(coords?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) > 0.1 && Math.abs(lng) > 0.1) {
    return haversineKmInternal(lat, lng, MAA_AIRPORT_COORDS.lat, MAA_AIRPORT_COORDS.lng) <= MAA_AIRPORT_GEOFENCE_KM;
  }
  const clean = String(text || '').trim();
  if (!clean) return false;
  return CHENNAI_AIRPORT_TEXT_RE.test(clean) || /\bmeenambakkam\b/i.test(clean);
}

/**
 * Checks whether coordinates fall within the Chennai Airport city transfer radius (~45 km straight-line).
 */
export function isPointWithinChennaiAirportCityRadius(coords = null) {
  const lat = Number(coords?.lat);
  const lng = Number(coords?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) <= 0.1 || Math.abs(lng) <= 0.1) {
    return false;
  }
  return haversineKmInternal(lat, lng, MAA_AIRPORT_COORDS.lat, MAA_AIRPORT_COORDS.lng) <= CHENNAI_AIRPORT_CITY_RADIUS_KM;
}

export function estimateShortRoadKm(originCoords, destCoords) {
  if (
    !originCoords || !destCoords ||
    !Number.isFinite(Number(originCoords.lat)) || !Number.isFinite(Number(originCoords.lng)) ||
    !Number.isFinite(Number(destCoords.lat)) || !Number.isFinite(Number(destCoords.lng))
  ) {
    return null;
  }
  const straight = haversineKmInternal(
    Number(originCoords.lat),
    Number(originCoords.lng),
    Number(destCoords.lat),
    Number(destCoords.lng)
  );
  return Math.max(2, Math.round(straight * 1.28));
}

export function roundToNearest50(amount) {
  return Math.round((Number(amount) || 0) / 50) * 50;
}

export function normalizeAirportVehicleKey(vehicleInput = 'Swift Dzire') {
  const raw = String(vehicleInput || '').trim();
  const norm = raw.toLowerCase();
  if (norm.includes('urbania')) return 'Force Urbania VIP Luxury';
  if (norm.includes('26') || norm.includes('mini bus')) return '26-Seater Mini Bus / Force Tempo';
  if (norm.includes('20')) return '20-Seater Grand Force Tempo';
  if (norm.includes('17')) return '17-Seater Executive Force Tempo';
  if (norm.includes('14')) return '14-Seater Executive Force Tempo';
  if (norm.includes('tempo') || norm.includes('12-seater') || norm.includes('traveller')) return 'Tempo Traveller';
  if (norm.includes('hycross')) return 'Innova Hycross';
  if (norm.includes('crysta')) return 'Innova Crysta';
  if (norm.includes('innova')) return 'Innova';
  if (norm.includes('carens') || norm.includes('kia')) return 'Kia Carens';
  if (norm.includes('ertiga') || norm.includes('xl6')) return 'Maruti Ertiga';
  return 'Swift Dzire';
}

export function getAirportVehicleCategory(vehicleKey) {
  const norm = normalizeAirportVehicleKey(vehicleKey).toLowerCase();
  if (norm.includes('urbania') || norm.includes('17') || norm.includes('20') || norm.includes('26')) return 'coach';
  if (norm.includes('tempo') || norm.includes('14')) return 'tempo';
  if (norm.includes('innova') || norm.includes('crysta') || norm.includes('hycross')) return 'muv';
  if (norm.includes('ertiga') || norm.includes('carens')) return 'suv';
  return 'sedan';
}

export function matchKnownChennaiAirportPlace(destText = '') {
  const clean = String(destText || '').toLowerCase().trim();
  if (!clean) return null;
  const keys = Object.keys(KNOWN_CHENNAI_AIRPORT_PLACES).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (clean.includes(key)) {
      const p = KNOWN_CHENNAI_AIRPORT_PLACES[key];
      const leg1 = DEFAULT_LEG1_GARAGE_TO_MAA_KM;
      return {
        key,
        ...p,
        leg1GarageToAirportKm: leg1,
        totalGarageLoopKm: leg1 + p.passengerKm + p.returnToGarageKm,
        coords: { lat: p.lat, lng: p.lng },
      };
    }
  }
  return null;
}

/**
 * Resolves the 3-leg Medavakkam garage loop km:
 *   Leg 1: Medavakkam Registered Office -> Chennai Airport (MAA)
 *   Leg 2: Chennai Airport (MAA) -> Customer Drop (passengerKm)
 *   Leg 3: Customer Drop -> Medavakkam Registered Office
 */
export function resolveGarageLoopMetrics({
  destText = '',
  destCoords = null,
  passengerKm = null,
  leg1GarageToAirportKm = null,
  returnToGarageKm = null,
  totalGarageLoopKm = null,
  tariffConfig = baseTariffConfig,
} = {}) {
  const airportCfg = tariffConfig?.airport_tariffs || baseTariffConfig.airport_tariffs || {};
  const leg1 = Number(leg1GarageToAirportKm) > 0
    ? Math.round(Number(leg1GarageToAirportKm))
    : (Number(airportCfg?.garage_origin?.leg1_to_maa_km) || DEFAULT_LEG1_GARAGE_TO_MAA_KM);

  const garageCoords = airportCfg?.garage_origin?.lat && airportCfg?.garage_origin?.lng
    ? { lat: airportCfg.garage_origin.lat, lng: airportCfg.garage_origin.lng }
    : MEDAVAKKAM_GARAGE_COORDS;

  const maaCoords = airportCfg?.maa_airport?.lat && airportCfg?.maa_airport?.lng
    ? { lat: airportCfg.maa_airport.lat, lng: airportCfg.maa_airport.lng }
    : MAA_AIRPORT_COORDS;

  // 1. Exact 3-leg OSRM loop already provided
  if (Number(totalGarageLoopKm) > 0 && Number(passengerKm) > 0) {
    const pKm = Math.round(Number(passengerKm));
    const retKm = Number(returnToGarageKm) > 0
      ? Math.round(Number(returnToGarageKm))
      : Math.max(2, Math.round(Number(totalGarageLoopKm) - leg1 - pKm));
    return {
      resolved: true,
      leg1GarageToAirportKm: leg1,
      passengerKm: pKm,
      returnToGarageKm: retKm,
      totalGarageLoopKm: Math.round(Number(totalGarageLoopKm)),
      source: 'osrm-loop',
    };
  }

  // 2. Coordinates exist (Google Places or Nominatim)
  if (destCoords && Number.isFinite(Number(destCoords.lat)) && Number.isFinite(Number(destCoords.lng))) {
    const pKm = Number(passengerKm) > 0
      ? Math.round(Number(passengerKm))
      : estimateShortRoadKm(maaCoords, destCoords);
    const retKm = Number(returnToGarageKm) > 0
      ? Math.round(Number(returnToGarageKm))
      : estimateShortRoadKm(destCoords, garageCoords);
    if (pKm && retKm) {
      return {
        resolved: true,
        leg1GarageToAirportKm: leg1,
        passengerKm: pKm,
        returnToGarageKm: retKm,
        totalGarageLoopKm: leg1 + pKm + retKm,
        source: 'coords-loop',
      };
    }
  }

  // 3. Explicit passengerKm provided (e.g., Google Routes API point-to-point distance or tariff table row)
  if (Number(passengerKm) > 0) {
    const pKm = Math.round(Number(passengerKm));
    const knownCityPlace = matchKnownChennaiAirportPlace(destText);
    return {
      resolved: true,
      leg1GarageToAirportKm: 0,
      passengerKm: pKm,
      returnToGarageKm: pKm,
      totalGarageLoopKm: pKm * 2,
      destCoords: knownCityPlace?.coords || null,
      source: 'point-to-point',
    };
  }

  // 4. Known Chennai neighborhood lookup (fast local coords & passenger km when no live route km is given)
  const knownCityPlace = matchKnownChennaiAirportPlace(destText);
  if (knownCityPlace) {
    return {
      resolved: true,
      leg1GarageToAirportKm: 0,
      passengerKm: knownCityPlace.passengerKm,
      returnToGarageKm: knownCityPlace.passengerKm,
      totalGarageLoopKm: knownCityPlace.passengerKm * 2,
      destCoords: knownCityPlace.coords,
      source: 'known-city',
    };
  }

  // 5. Unrecognized / un-geocodable text — NEVER fabricate a cheap fallback fare
  return {
    resolved: false,
    leg1GarageToAirportKm: leg1,
    passengerKm: null,
    returnToGarageKm: null,
    totalGarageLoopKm: null,
    source: 'unresolved',
  };
}

/**
 * Single Master Point-to-Point Airport Transfer Calculator.
 *
 * Band 1 (passengerKm <= 50 km — Chennai City & Suburb Airport Pickup/Drop):
 *   Fare = roundToNearest50(base_fare + max(0, passengerKm - 15) * extra_km_rate)
 *   + verifiedTolls + airportParking (Pickup ONLY; ₹0 on Drop) + optional 5% GST
 *
 * Band 2 (passengerKm > 50 km — Highway Airport Transfer, Point-to-Point Round-Trip):
 *   billedKm = max(passengerKm * 2, isLarge ? min_km_per_day (300/350) : 130)
 *   Fare = billedKm * round_trip_rate + driver_bata + verifiedBothWayTolls + statePermit + hillCharge + airportParking (Pickup ONLY)
 *   No night charges.
 */
export function calculateAirportTransferFare({
  vehicleKey = 'Swift Dzire',
  destText = '',
  destCoords = null,
  passengerKm = null,
  leg1GarageToAirportKm = null,
  returnToGarageKm = null,
  totalGarageLoopKm = null,
  tollResult = null,
  stateCode = null,
  hillCharge = 0,
  isHillStation = false,
  needGst = false,
  includeAirportParking = true,
  tariffConfig = baseTariffConfig,
} = {}) {
  const normKey = normalizeAirportVehicleKey(vehicleKey);
  const category = getAirportVehicleCategory(normKey);
  const isLarge = !isVehicleEligibleForOneWay(normKey, { category });

  const cfg = tariffConfig || baseTariffConfig;
  const airportCfg = cfg.airport_tariffs || baseTariffConfig.airport_tariffs || {};
  const cityMaxKm = Number(airportCfg.city_max_passenger_km) || CITY_AIRPORT_MAX_PASSENGER_KM;
  const baseKm = Number(airportCfg.base_km) || CITY_AIRPORT_BASE_KM;
  const parkingInfo = getOfficialAirportParking(normKey, cfg);
  const airportParking = includeAirportParking ? parkingInfo.amount : 0;

  const vConfig =
    cfg.tempo_fleet?.[normKey] ||
    cfg.vehicles?.[normKey] ||
    baseTariffConfig.vehicles?.[normKey] ||
    baseTariffConfig.vehicles['Swift Dzire'];

  const slab =
    airportCfg.city_vehicle_slabs?.[normKey] ||
    DEFAULT_CITY_SLABS[normKey] ||
    DEFAULT_CITY_SLABS['Swift Dzire'];

  const extraKmRate = Number(slab.extra_km_rate || DEFAULT_CITY_SLABS[normKey]?.extra_km_rate || 28);
  const advance = isLarge ? 1000 : (Number(slab.advance) || 500);

  const loop = resolveGarageLoopMetrics({
    destText,
    destCoords,
    passengerKm,
    leg1GarageToAirportKm,
    returnToGarageKm,
    totalGarageLoopKm,
    tariffConfig: cfg,
  });

  if (!loop.resolved) {
    return {
      resolved: false,
      band: 'unresolved',
      vehicleKey: normKey,
      category,
      isLarge,
      advance,
      totalFare: 0,
      baseSubtotal: 0,
      taxableAmount: 0,
      gstAmount: 0,
    };
  }

  const isHighwayTransfer = loop.passengerKm > cityMaxKm;

  if (!isHighwayTransfer) {
    // ── BAND 1: Chennai City & Suburb Airport Transfer (≤ 50 km point-to-point MAA ↔ Pinpoint) ──
    const extraKm = Math.max(0, loop.passengerKm - baseKm);
    const rawFare = Number(slab.base_fare) + extraKm * extraKmRate;
    const fare = roundToNearest50(rawFare);
    const includedToll = tollResult?.verified ? Number(tollResult.exactToll) || 0 : 0;
    // Airport MLCP parking is an official AAI zero-markup pass-through on Pickup only (excluded from 5% GST taxableAmount)
    const baseSubtotal = fare + includedToll + airportParking;
    const taxableAmount = fare + includedToll;
    const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
    const totalFare = baseSubtotal + gstAmount;

    return {
      resolved: true,
      band: 'city',
      isHighwayTransfer: false,
      vehicleKey: normKey,
      category,
      isLarge,
      leg1GarageToAirportKm: 0,
      passengerKm: loop.passengerKm,
      returnToGarageKm: 0,
      totalGarageLoopKm: loop.passengerKm * 2,
      baseKm,
      baseLoopKm: baseKm,
      extraKm,
      extraLoopKm: extraKm,
      billedKm: loop.passengerKm,
      kmCost: fare,
      ratePerKm: null,
      extraKmRate,
      driverBata: 0,
      includedToll,
      tollResult: includedToll > 0 ? tollResult : null,
      airportParking,
      airportParkingLabel: parkingInfo.slabLabel,
      airportParkingSourceUrl: parkingInfo.sourceUrl,
      hillCharge: 0,
      isHillStation: false,
      isInterstate: false,
      stateCode: 'TN',
      statePermit: 0,
      permitBreakdown: null,
      baseSubtotal,
      taxableAmount,
      gstAmount,
      totalFare,
      advance,
      netBalance: Math.max(0, totalFare - advance),
      loopSource: loop.source,
    };
  }

  // ── BAND 2: Highway Airport Transfer (> 50 km passenger leg — Point-to-Point Round-Trip) ──
  const minLoopKm = isLarge ? (Number(vConfig.min_km_per_day) || 300) : 130;
  const roundTripKm = loop.passengerKm * 2;
  const billedKm = Math.max(roundTripKm, minLoopKm);
  const remainingKm = Math.max(0, billedKm - minLoopKm);
  const ratePerKm = Number(vConfig.round_trip_rate) || 14;
  const minPackageCost = minLoopKm * ratePerKm;
  const remainingKmCost = remainingKm * ratePerKm;
  const kmCost = minPackageCost + remainingKmCost;
  const driverBata = Number(vConfig.driver_bata) || (isLarge ? 800 : 500);

  const includedToll = tollResult?.verified ? Number(tollResult.exactToll) || 0 : 0;
  const effectiveStateCode = stateCode || detectDestinationStateCode(destText || '', cfg) || 'TN';
  const isInterstate = Boolean(effectiveStateCode && effectiveStateCode !== 'TN');
  const permitBreakdown = isInterstate
    ? getStatePermitBreakdown(effectiveStateCode, category, 1, cfg)
    : null;
  const statePermit = permitBreakdown?.statePermit || 0;
  const safeHillCharge = Number(hillCharge) || 0;

  // Airport MLCP parking & statutory state permits are pass-throughs (excluded from 5% GST taxableAmount)
  const baseSubtotal = kmCost + driverBata + statePermit + includedToll + safeHillCharge + airportParking;
  const taxableAmount = kmCost + driverBata + includedToll + safeHillCharge;
  const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
  const totalFare = baseSubtotal + gstAmount;

  return {
    resolved: true,
    band: 'highway',
    isHighwayTransfer: true,
    vehicleKey: normKey,
    category,
    isLarge,
    leg1GarageToAirportKm: 0,
    passengerKm: loop.passengerKm,
    returnToGarageKm: loop.passengerKm,
    totalGarageLoopKm: roundTripKm,
    minPackageKm: minLoopKm,
    remainingKm,
    minPackageCost,
    remainingKmCost,
    billedKm,
    kmCost,
    ratePerKm,
    extraKmRate: ratePerKm,
    driverBata,
    includedToll,
    tollResult,
    airportParking,
    airportParkingLabel: parkingInfo.slabLabel,
    airportParkingSourceUrl: parkingInfo.sourceUrl,
    hillCharge: safeHillCharge,
    isHillStation: Boolean(isHillStation),
    isInterstate,
    stateCode: effectiveStateCode,
    statePermit,
    permitBreakdown,
    baseSubtotal,
    taxableAmount,
    gstAmount,
    totalFare,
    advance,
    netBalance: Math.max(0, totalFare - advance),
    loopSource: loop.source,
  };
}
