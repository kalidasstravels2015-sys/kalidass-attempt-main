import baseTariffConfig from '../data/tariffConfig.generated.js';
import {
  getMasterTariff,
  getVehiclePermitCategory,
  detectDestinationStateCode,
  getMultiStatePermitBreakdown,
  getHillChargeForRoute,
  getCityAirportFlatFareFromMaster,
} from './masterTariff.js';
import {
  matchKnownDestination,
  computeRoundTripPackageKm,
  resolveExactRouteDistance,
  resolveMultiStopRoute,
  calculateExactRouteToll,
  calculateMultiStopToll,
  isVehicleEligibleForOneWay,
  ONE_WAY_INELIGIBLE_MESSAGE,
  resolveCanonicalCityCoords,
  estimateRoadKmFromCoords,
  resolveEffectivePermitState,
  CANONICAL_CITY_COORDS,
} from './routeDistanceAndToll.js';
import {
  calculateAirportTransferFare,
  matchKnownChennaiAirportPlace,
  getOfficialAirportParking,
  MAA_AIRPORT_COORDS,
} from './airportTransferFare.js';

/**
 * Unified Deterministic Quote Engine — Kalidass Travels
 *
 * Single Source of Truth used by:
 *   1. Website Booking Engine (BookingEngine.jsx)
 *   2. Website AI Chat (src/pages/api/ai-chat.ts & functions/api/ai-chat.js)
 *   3. Admin AI Co-Pilot (src/pages/api/admin/copilot.ts & functions/api/admin/copilot.js)
 *   4. Admin Fast Quote Desk (FastQuoteDesk.jsx & src/lib/quoteAssistantEngine.ts)
 *   5. Operator Rate Calculator & Desk Phone Quote (DeskPhoneQuoteEngine.jsx & OperatorRateCalcWorkspace.jsx)
 *
 * Architecture Invariant:
 *   - LLMs ONLY extract structured intent JSON from messy text / screenshots / PDFs.
 *   - 100% of routing, km billing, driver bata, Parivahan state permits, hill/ghat charges,
 *     night driving charges, optional GST, advance, balance, and WhatsApp quote formatting
 *     execute deterministically here from src/data/tariff_config.json.
 */

export function getCommercialPolicies(tariffOverride = null) {
  const master = tariffOverride || getMasterTariff() || baseTariffConfig;
  const p = master.policies || baseTariffConfig.policies || {};
  return {
    advance: Number(p.advance) || 500,
    tempoAdvance: Number(p.tempo_advance) || 1000,
    upiId: p.upi_id || 'saravn.appu@okhdfcbank',
    upiAccountName: p.upi_account_name || 'Saravanan K',
    helpline: p.helpline || '+91 89395 39211',
    alternateHelpline: p.alternate_helpline || '+91 63819 39769',
    dispatchDesk: p.dispatch_desk || '+91 90923 03060',
    website: p.website || 'kalidasstravels.in',
    gstRate: Number(p.gst_rate ?? 0.05),
    gstin: p.gstin || '33COVPM0531D1Z4',
    nightDrivingCharge: Number(p.night_driving_charge) || 150,
    nightWindow: p.night_window || '10:00 PM to 5:00 AM',
    oneWayMaxSeats: Number(p.one_way_max_seats) || 7,
    multiDayTollsPolicy: p.multi_day_tolls_policy || 'extra_actuals',
    oneDayTollsPolicy: p.one_day_tolls_policy || 'included',
    freeCancelHours: Number(p.free_cancel_hours) || 6,
    calendarDayWindow: p.calendar_day_window || '00:00 to 23:59',
    driverAccommodationIncludedInBata: p.driver_accommodation_included_in_bata !== false,
  };
}

const VEHICLE_DISPLAY_NAMES = {
  'Swift Dzire': 'Swift Dzire AC',
  'Toyota Etios': 'Toyota Etios AC',
  'Maruti Ertiga': 'Maruti Ertiga AC',
  'Kia Carens': 'Kia Carens AC',
  'Innova': 'Toyota Innova AC',
  'Innova Crysta': 'Toyota Innova Crysta AC',
  'Tempo Traveller': '12-Seater Tempo Traveller AC',
  '12-Seater Luxury Force Tempo': '12-Seater Tempo Traveller AC',
  '14-Seater Executive Force Tempo': '14-Seater Tempo Traveller AC',
  '17-Seater Executive Force Tempo': '17-Seater Tempo Traveller AC',
  '20-Seater Grand Force Tempo': '20-Seater Grand Tempo AC',
  '26-Seater Mini Bus / Force Tempo': '26-Seater Mini Bus AC',
  'Force Urbania': 'Force Urbania AC',
  'Force Urbania VIP Luxury': 'Force Urbania AC',
};

const VEHICLE_MILEAGE = {
  sedan: 16.5,
  suv: 14.0,
  muv: 11.2,
  tempo: 7.5,
  coach: 6.5,
};

const DIESEL_PRICE_PER_LITRE = 93.5;

/**
 * Resolves any vehicle alias, engine key, or passenger count to a canonical tariff_config.json vehicle record.
 */
export function resolveVehicleConfig(vehicleInput = '', paxCount = null, tariffOverride = null) {
  const master = tariffOverride || getMasterTariff() || baseTariffConfig;
  const vehicles = master.vehicles || baseTariffConfig.vehicles || {};
  const tempoFleet = master.tempo_fleet || baseTariffConfig.tempo_fleet || {};
  const raw = String(vehicleInput || '').trim();
  const lower = raw.toLowerCase();

  let canonicalKey = '';

  if (raw && vehicles[raw]) {
    canonicalKey = raw;
  } else if (raw && tempoFleet[raw]) {
    canonicalKey = raw;
  } else if (lower) {
    if (lower.includes('urbania')) {
      canonicalKey = 'Force Urbania';
    } else if (lower.includes('26') || lower.includes('mini bus') || lower.includes('minibus') || lower.includes('bus')) {
      canonicalKey = '26-Seater Mini Bus / Force Tempo';
    } else if (lower.includes('20-seater') || lower.includes('20 seater') || lower.includes('20s') || lower.includes('18-seater') || lower.includes('18 seater') || lower.includes('18s') || lower.includes('19-seater') || lower.includes('19 seater')) {
      canonicalKey = '20-Seater Grand Force Tempo';
    } else if (lower.includes('17-seater') || lower.includes('17 seater') || lower.includes('17s') || lower.includes('tempo17')) {
      canonicalKey = '17-Seater Executive Force Tempo';
    } else if (lower.includes('14-seater') || lower.includes('14 seater') || lower.includes('14s')) {
      canonicalKey = '14-Seater Executive Force Tempo';
    } else if (lower.includes('12-seater') || lower.includes('12 seater') || lower.includes('12s') || lower.includes('tempo') || lower.includes('traveller')) {
      canonicalKey = 'Tempo Traveller';
    } else if (lower.includes('crysta')) {
      canonicalKey = 'Innova Crysta';
    } else if (lower.includes('innova') || lower.includes('hycross') || lower.includes('muv')) {
      canonicalKey = 'Innova';
    } else if (lower.includes('carens')) {
      canonicalKey = 'Kia Carens';
    } else if (lower.includes('ertiga') || lower.includes('xl6') || lower.includes('suv')) {
      canonicalKey = 'Maruti Ertiga';
    } else if (lower.includes('etios')) {
      canonicalKey = 'Toyota Etios';
    } else if (lower.includes('dzire') || lower.includes('sedan') || lower.includes('swift') || lower.includes('aura') || lower.includes('amaze')) {
      canonicalKey = 'Swift Dzire';
    }
  }

  if (!canonicalKey) {
    const pax = Number(paxCount) || 0;
    if (pax >= 21) canonicalKey = '26-Seater Mini Bus / Force Tempo';
    else if (pax >= 18) canonicalKey = '20-Seater Grand Force Tempo';
    else if (pax >= 15) canonicalKey = '17-Seater Executive Force Tempo';
    else if (pax >= 13) canonicalKey = '14-Seater Executive Force Tempo';
    else if (pax >= 8) canonicalKey = 'Tempo Traveller';
    else if (pax === 7) canonicalKey = 'Innova';
    else if (pax >= 5) canonicalKey = 'Maruti Ertiga';
    else canonicalKey = 'Swift Dzire';
  }

  const vConfig = vehicles[canonicalKey] || tempoFleet[canonicalKey] || vehicles['Swift Dzire'];
  const category = vConfig.category || getVehiclePermitCategory(canonicalKey);
  const oneWayEligible = isVehicleEligibleForOneWay(canonicalKey, vConfig);

  return {
    vehicleKey: canonicalKey,
    displayName: VEHICLE_DISPLAY_NAMES[canonicalKey] || `${canonicalKey} AC`,
    seats: vConfig.seats || '4+1',
    category,
    roundTripRate: Number(vConfig.round_trip_rate) || 14,
    oneWayRate: Number(vConfig.one_way_rate) || 16,
    minDailyKm: Number(vConfig.min_km_per_day) || (category === 'tempo' || category === 'coach' ? 300 : 250),
    minDropKm: Number(vConfig.min_drop_km) || 130,
    driverBata: Number(vConfig.driver_bata) || 500,
    extraKmRate: Number(vConfig.extra_km_rate || vConfig.round_trip_rate) || 15,
    extraHrRate: Number(vConfig.extra_hr_rate) || 150,
    localPackages: {
      4: Number(vConfig.local_4hr_pkg) || 1600,
      5: Number(vConfig.local_5hr_pkg) || 1800,
      8: Number(vConfig.local_8hr_pkg) || 2600,
      10: Number(vConfig.local_10hr_pkg) || 3100,
      12: Number(vConfig.local_12hr_pkg) || 3700,
    },
    oneWayEligible,
    rawConfig: vConfig,
  };
}

// Ordered list of known South India place keywords for deterministic stop extraction
const KNOWN_PLACE_PATTERNS = [
  { label: 'Chennai Airport', re: /\b(?:chennai\s+(?:international\s+)?airport|maa\s*airport|meenambakkam\s*airport)\b/gi },
  { label: 'Bangalore Airport', re: /\b(?:bangalore\s+(?:international\s+)?airport|bengaluru\s+(?:international\s+)?airport|kempegowda\s+(?:international\s+)?airport|blr\s*airport|kia\s*airport)\b/gi },
  { label: 'Puttaparthi', re: /\b(?:puttaparthi|prasanthi\s*nilayam)\b/gi },
  { label: 'Ooty', re: /\b(?:ooty|udhagamandalam)\b/gi },
  { label: 'Coonoor', re: /\bcoonoor\b/gi },
  { label: 'Kotagiri', re: /\bkotagiri\b/gi },
  { label: 'Kodaikanal', re: /\b(?:kodaikanal|kodai)\b/gi },
  { label: 'Yelagiri', re: /\b(?:yelagiri|elagiri)\b/gi },
  { label: 'Yercaud', re: /\byercaud\b/gi },
  { label: 'Kolli Hills', re: /\b(?:kolli\s*hills|kollihills|kolli\s*malai)\b/gi },
  { label: 'Hogenakkal', re: /\bhogenakkal\b/gi },
  { label: 'Tirumala', re: /\btirumala\b/gi },
  { label: 'Tirupati', re: /\b(?:tirupati|tirupathi)\b/gi },
  { label: 'Srikalahasti', re: /\b(?:srikalahasti|kalahasti)\b/gi },
  { label: 'Kanipakam', re: /\bkanipakam\b/gi },
  { label: 'Kona Falls', re: /\b(?:kona\s*falls|kailasakona|kone\s*falls)\b/gi },
  { label: 'Tada', re: /\btada\b/gi },
  { label: 'Pondicherry', re: /\b(?:pondicherry|puducherry|pondy)\b/gi },
  { label: 'Auroville', re: /\bauroville\b/gi },
  { label: 'Mahabalipuram', re: /\b(?:mahabalipuram|mamallapuram)\b/gi },
  { label: 'Kanchipuram', re: /\b(?:kanchipuram|kancheepuram|kanchi)\b/gi },
  { label: 'Vellore', re: /\bvellore\b/gi },
  { label: 'Thiruvannamalai', re: /\b(?:thiruvannamalai|tiruvannamalai)\b/gi },
  { label: 'Chidambaram', re: /\bchidambaram\b/gi },
  { label: 'Pichavaram', re: /\bpichavaram\b/gi },
  { label: 'Thirukadaiyur', re: /\bthirukadaiyur\b/gi },
  { label: 'Kumbakonam', re: /\b(?:kumbakonam|navagraha)\b/gi },
  { label: 'Thanjavur', re: /\b(?:thanjavur|tanjore)\b/gi },
  { label: 'Velankanni', re: /\bvelankanni\b/gi },
  { label: 'Trichy', re: /\b(?:trichy|tiruchirappalli)\b/gi },
  { label: 'Madurai', re: /\bmadurai\b/gi },
  { label: 'Palani', re: /\bpalani\b/gi },
  { label: 'Rameswaram', re: /\b(?:rameswaram|rameshwaram)\b/gi },
  { label: 'Tiruchendur', re: /\btiruchendur\b/gi },
  { label: 'Kanyakumari', re: /\bkanyakumari\b/gi },
  { label: 'Tirunelveli', re: /\btirunelveli\b/gi },
  { label: 'Courtallam', re: /\b(?:courtallam|kutralam)\b/gi },
  { label: 'Coimbatore', re: /\bcoimbatore\b/gi },
  { label: 'Salem', re: /\bsalem\b/gi },
  { label: 'Erode', re: /\berode\b/gi },
  { label: 'Valparai', re: /\bvalparai\b/gi },
  { label: 'Pollachi', re: /\bpollachi\b/gi },
  { label: 'Karaikudi', re: /\bkaraikudi\b/gi },
  { label: 'Hosur', re: /\bhosur\b/gi },
  { label: 'Bangalore', re: /\b(?:bangalore|bengaluru|blr)\b/gi },
  { label: 'Mysore', re: /\b(?:mysore|mysuru)\b/gi },
  { label: 'Coorg', re: /\b(?:coorg|madikeri)\b/gi },
  { label: 'Chikmagalur', re: /\bchikmagalur\b/gi },
  { label: 'Mangalore', re: /\b(?:mangalore|mangaluru)\b/gi },
  { label: 'Udupi', re: /\budupi\b/gi },
  { label: 'Munnar', re: /\bmunnar\b/gi },
  { label: 'Thekkady', re: /\bthekkady\b/gi },
  { label: 'Wayanad', re: /\bwayanad\b/gi },
  { label: 'Kochi', re: /\b(?:kochi|cochin|ernakulam)\b/gi },
  { label: 'Alleppey', re: /\b(?:alleppey|alappuzha)\b/gi },
  { label: 'Sabarimala', re: /\b(?:sabarimala|pamba|nilakkal)\b/gi },
  { label: 'Nellore', re: /\bnellore\b/gi },
  { label: 'Vijayawada', re: /\bvijayawada\b/gi },
  { label: 'Hyderabad', re: /\bhyderabad\b/gi },
  { label: 'Lepakshi', re: /\blepakshi\b/gi },
  { label: 'Mantralayam', re: /\bmantralayam\b/gi },
  { label: 'Srisailam', re: /\bsrisailam\b/gi },
  { label: 'Goa', re: /\bgoa\b/gi },
];

const CHENNAI_LOCALITY_PATTERNS = [
  'Chennai Airport', 'Medavakkam', 'Velachery', 'Tambaram', 'Chromepet', 'Pallavaram',
  'Guindy', 'T. Nagar', 'Adyar', 'Anna Nagar', 'Koyambedu', 'Porur', 'OMR', 'Sholinganallur',
  'Navalur', 'Siruseri', 'Perungudi', 'Thoraipakkam', 'Mylapore', 'Egmore', 'Chennai Central',
  'Ambattur', 'Avadi', 'Pozhichalur', 'Polichalur', 'Madipakkam', 'Nanganallur', 'Vadapalani',
  'Kodambakkam', 'Thiruvanmiyur', 'Neelankarai', 'ECR', 'Poonamallee', 'Perungalathur',
];

function extractOrderedPlacesFromText(text = '') {
  const raw = String(text || '');
  const hits = [];

  for (const entry of KNOWN_PLACE_PATTERNS) {
    entry.re.lastIndex = 0;
    let m;
    while ((m = entry.re.exec(raw)) !== null) {
      hits.push({
        label: entry.label,
        start: m.index,
        end: m.index + m[0].length,
      });
    }
  }

  // Sort by position, longer match first on same start (so "Bangalore Airport" wins over "Bangalore")
  hits.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));

  // Filter overlapping matches (e.g. "Bangalore" inside "Bangalore Airport")
  const nonOverlapping = [];
  for (const h of hits) {
    const overlaps = nonOverlapping.some((prev) => h.start < prev.end && h.end > prev.start);
    if (!overlaps) nonOverlapping.push(h);
  }

  // Collapse immediate consecutive duplicates and preserve sequence
  const ordered = [];
  for (const h of nonOverlapping) {
    if (ordered.length === 0 || ordered[ordered.length - 1] !== h.label) {
      ordered.push(h.label);
    }
  }

  // Remove duplicates while keeping first occurrence (except Bangalore Airport stays distinct from Bangalore)
  const unique = [];
  for (const p of ordered) {
    if (!unique.includes(p)) unique.push(p);
  }
  return unique;
}

/**
 * Deterministic parser for unstructured WhatsApp / email / web customer inquiries.
 * Safely separates seat class ("7-seater") from passenger count ("2-3 passengers"),
 * extracts multi-stop itineraries, duration in days, vehicles, night driving, and GST questions.
 */
export function parseInquiryTextLocally(rawText = '') {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  // 1. Phone number
  const phoneMatch = text.match(/(?:\+91[\s-]?)?([6-9]\d{9})/);
  const customerPhone = phoneMatch ? phoneMatch[1] : '';

  // 2. Passenger count — NEVER match "7-seater" / "12 seater" as passenger count!
  // Strip seater descriptions first so regex cannot misread "7-seater Innova" as 7 passengers.
  const textWithoutSeaters = lower.replace(/\b\d+\s*[-+]?\s*(?:seater|seaters|\+\s*1)\b/gi, ' ');
  let paxCount = null;
  let paxLabel = '';

  const paxRangeMatch =
    textWithoutSeaters.match(/(?:number\s+of\s+passengers?|passengers?|pax|members?|people|persons?|adults?|guests?)\s*[:=\-]?\s*(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})/i) ||
    textWithoutSeaters.match(/\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:passengers?|pax|members?|people|persons?|adults?|guests?)\b/i);

  if (paxRangeMatch) {
    const a = parseInt(paxRangeMatch[1], 10);
    const b = parseInt(paxRangeMatch[2], 10);
    paxCount = Math.max(a, b);
    paxLabel = `${Math.min(a, b)}-${Math.max(a, b)}`;
  } else {
    const paxSingleMatch =
      textWithoutSeaters.match(/(?:number\s+of\s+passengers?|no\.?\s*of\s+passengers?|passengers?|pax|members?|people|persons?|adults?|guests?)\s*[:=\-]?\s*(\d{1,2})\b/i) ||
      textWithoutSeaters.match(/\b(\d{1,2})\s*(?:passengers?|pax|members?|people|persons?|adults?|guests?)\b/i);
    if (paxSingleMatch) {
      paxCount = parseInt(paxSingleMatch[1], 10);
      paxLabel = String(paxCount);
    }
  }

  // 3. Trip Duration (Days) — handles "7-day", "7 days", "for 7 days", "2D/1N", "same day", "12 and 13"
  let days = null;
  const daysMatch =
    lower.match(/\b(\d{1,2})\s*[-]?\s*days?\b/i) ||
    lower.match(/\b(\d{1,2})\s*d\s*(?:\/|\s)\s*\d{1,2}\s*n\b/i) ||
    lower.match(/days?\s*[:=\-]\s*(\d{1,2})\b/i);
  if (daysMatch) {
    days = Math.max(1, Math.min(30, parseInt(daysMatch[1], 10)));
  } else if (/\b(?:same\s*day|one\s*day|single\s*day)\b/i.test(lower)) {
    days = 1;
  } else {
    // Check date range like "12 and 13" or "21 Nov to 23 Nov"
    const andDateMatch = lower.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+and\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
    const toDateMatch = lower.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)?[a-z]*\s+to\s+(\d{1,2})\s*(?:st|nd|rd|th)?/i);
    if (andDateMatch) {
      const d1 = parseInt(andDateMatch[1], 10);
      const d2 = parseInt(andDateMatch[2], 10);
      if (d2 >= d1 && d2 - d1 <= 15) days = d2 - d1 + 1;
    } else if (toDateMatch) {
      const d1 = parseInt(toDateMatch[1], 10);
      const d2 = parseInt(toDateMatch[2], 10);
      if (d2 >= d1 && d2 - d1 <= 20) days = d2 - d1 + 1;
    }
  }

  // 4. Vehicle detection (supports single vehicle or explicit "Innova or Innova Crysta" comparison)
  const vehicleKeys = [];
  const hasCrysta = /\bcrysta\b/i.test(lower);
  const hasPlainInnova = /\binnova\b(?!\s*crysta)/i.test(lower);

  if (hasPlainInnova) vehicleKeys.push('Innova');
  if (hasCrysta) vehicleKeys.push('Innova Crysta');
  if (/\burbania\b/i.test(lower)) vehicleKeys.push('Force Urbania');
  if (/\b(?:26[\s-]*seater|mini\s*bus|minibus)\b/i.test(lower)) vehicleKeys.push('26-Seater Mini Bus / Force Tempo');
  else if (/\b(?:20[\s-]*seater|18[\s-]*seater|19[\s-]*seater)\b/i.test(lower)) vehicleKeys.push('20-Seater Grand Force Tempo');
  else if (/\b(?:17[\s-]*seater)\b/i.test(lower)) vehicleKeys.push('17-Seater Executive Force Tempo');
  else if (/\b(?:14[\s-]*seater)\b/i.test(lower)) vehicleKeys.push('14-Seater Executive Force Tempo');
  else if (/\b(?:12[\s-]*seater|tempo|traveller)\b/i.test(lower)) vehicleKeys.push('Tempo Traveller');
  if (/\bcarens\b/i.test(lower)) vehicleKeys.push('Kia Carens');
  if (/\b(?:ertiga|xl6)\b/i.test(lower)) vehicleKeys.push('Maruti Ertiga');
  if (/\betios\b/i.test(lower)) vehicleKeys.push('Toyota Etios');
  if (/\b(?:dzire|sedan)\b/i.test(lower)) vehicleKeys.push('Swift Dzire');

  // If user asked "7-seater" without naming a car, default to Innova
  if (vehicleKeys.length === 0 && /\b7[\s-]*seater\b/i.test(lower)) {
    vehicleKeys.push('Innova');
  }

  // 5. Pickup & Multi-Stop Itinerary Extraction
  let pickup = 'Chennai';
  let mentionsAirportPickup = false;
  if (/\b(?:chennai\s+(?:international\s+)?airport|maa\s*airport|airport\s+pickup|pickup\s+(?:from|at)\s+(?:chennai\s+)?airport)\b/i.test(lower)) {
    pickup = 'Chennai Airport';
    mentionsAirportPickup = true;
  } else {
    for (const loc of CHENNAI_LOCALITY_PATTERNS) {
      const re = new RegExp(`\\b${loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(text)) {
        // Only treat as pickup if it appears near "pickup", "from", or at the beginning
        const m = text.match(re);
        if (m && (m.index < 90 || new RegExp(`(?:pickup|pick\\s*up|from)\\s*[:\\-]?\\s*[^\\n]{0,25}${loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text))) {
          pickup = loc;
          if (loc === 'Chennai Airport') mentionsAirportPickup = true;
          break;
        }
      }
    }
  }

  const orderedPlaces = extractOrderedPlacesFromText(text);
  // Remove pickup if it's Chennai Airport at index 0
  const stops = orderedPlaces.filter((p) => {
    if (p === 'Chennai Airport') return false;
    if (p.toLowerCase() === pickup.toLowerCase()) return false;
    return true;
  });

  // 6. Local Hourly Package vs Airport vs Outstation detection
  let localPackageHours = null;
  const localMatch = lower.match(/\b(4|5|8|10|12)\s*(?:hrs?|hours?)\s*(?:\/|\s)*\s*(?:40|50|80|100|120)?\s*(?:km)?\b/i);
  const isLocalOnly =
    stops.length === 0 &&
    (/\b(?:local|hourly|city\s+rental|within\s+chennai|chennai\s+local|shopping\s+in\s+chennai)\b/i.test(lower) || Boolean(localMatch));
  if (isLocalOnly && localMatch) {
    localPackageHours = parseInt(localMatch[1], 10);
  } else if (isLocalOnly) {
    localPackageHours = 8;
  }

  // Airport city transfer (only if no outstation stops)
  const airportCityPlace = stops.length === 0 && mentionsAirportPickup ? matchKnownChennaiAirportPlace(text) : null;
  const isAirportCityTransfer = Boolean(stops.length === 0 && (mentionsAirportPickup || /\b(?:airport\s+(?:drop|transfer|taxi))\b/i.test(lower)) && !isLocalOnly);

  // 7. Return / Round-Trip vs One-Way
  const mentionsReturn =
    /\b(?:round\s*trip|return\s+to\s+chennai|driver'?s?\s+return|two\s*way|both\s*way|up\s*and\s*down|rt\b)\b/i.test(lower) ||
    stops.length >= 2 ||
    (days !== null && days >= 2);
  const mentionsOneWay =
    !mentionsReturn &&
    /\b(?:one\s*way|one-way|drop\s*only|single\s*drop|drop\s+at)\b/i.test(lower);

  const tripType = isLocalOnly
    ? 'local'
    : isAirportCityTransfer
      ? 'airport'
      : mentionsOneWay
        ? 'oneway'
        : 'round';

  const tripCategory = isLocalOnly
    ? 'local'
    : isAirportCityTransfer
      ? 'airport'
      : 'outstation';

  // 8. Dates & Time
  let travelDates = '';
  const dateRangeMatch = text.match(/(\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s*(?:to|-|–)\s*\d{1,2}(?:st|nd|rd|th)?\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)?[a-z]*)?)/i);
  if (dateRangeMatch) {
    travelDates = dateRangeMatch[1].trim();
  }
  let pickupTime = '';
  const timeMatch = text.match(/\b(\d{1,2}(?::\d{2})?\s*(?:AM|PM))\b/i);
  if (timeMatch) {
    pickupTime = timeMatch[1].toUpperCase();
  }

  // 9. Special policies mentioned
  const mentionsNightDriving = /\b(?:night\s*(?:travell?ing|driving|drive|travel|duty|charges?)|after\s+10\s*pm|late\s+night)\b/i.test(lower);
  let nightDrivingNights = 0;
  const nightCountMatch = lower.match(/\b(\d{1,2})\s+nights?\s+(?:of\s+)?(?:night\s+)?(?:driving|travel)/i);
  if (nightCountMatch) {
    nightDrivingNights = parseInt(nightCountMatch[1], 10);
  }

  const mentionsGst = /\bgst\b/i.test(lower);
  const needGst = /\b(?:include\s+gst|with\s+(?:5%\s*)?gst|need\s+gst\s+invoice|gst\s+bill\s+required|add\s+gst)\b/i.test(lower);
  const mentionsLocalSightseeing = /\b(?:sightseeing|local\s+visits?|shopping|errands?)\b/i.test(lower);
  const mentionsLuggage = /\b(?:luggage|suitcases?|baggage)\b/i.test(lower);
  const mentionsDriverAccommodation = /\b(?:driver'?s?\s+accommodation|driver\s+stay|driver\s+room)\b/i.test(lower);
  const mentionsMinKmQuestion = /\b(?:minimum\s+(?:daily\s+)?(?:km|kilometres?|kilometers?)|how\s+.*minimum.*calculated)\b/i.test(lower);

  // 10. Custom agreed fare (e.g. "total is 10000", "agreed fare 4200")
  let customAgreedFare = null;
  const customFareMatch = lower.match(/(?:agreed\s*(?:fare|total|price)|total\s*(?:is|=)|amount\s*(?:is|=)|fixed\s*(?:at|fare))\s*(?:rs\.?|₹)?\s*([\d,]{3,7})/i);
  if (customFareMatch) {
    const num = parseInt(customFareMatch[1].replace(/,/g, ''), 10);
    if (num >= 400 && num <= 500000) customAgreedFare = num;
  }

  // 11. Is this a quotation request?
  const explicitQuoteAsk = /\b(?:quot(?:e|ation)|rate\s*(?:summary|card)?|fare\s*(?:estimate)?|how\s+much|price|cost|tariff\s+for|draft\s+quote|create\s+quot|ctreate\s+quot)\b/i.test(lower);
  const hasTripStructure = (stops.length > 0 || isLocalOnly || isAirportCityTransfer) && (days !== null || vehicleKeys.length > 0 || paxCount !== null || explicitQuoteAsk);
  const isQuoteRequest = Boolean(hasTripStructure || (explicitQuoteAsk && (stops.length > 0 || vehicleKeys.length > 0)));

  return {
    isQuoteRequest,
    tripCategory,
    tripType,
    pickup,
    stops,
    drop: stops.length > 0 ? stops[stops.length - 1] : '',
    returnToOrigin: tripType === 'round',
    days: days || (stops.length >= 3 ? Math.max(3, stops.length) : 1),
    explicitDaysProvided: days !== null,
    paxCount,
    paxLabel: paxLabel || (paxCount ? String(paxCount) : ''),
    vehicleKeys: vehicleKeys.length > 0 ? vehicleKeys : [resolveVehicleConfig('', paxCount).vehicleKey],
    explicitVehicleProvided: vehicleKeys.length > 0,
    localPackageHours,
    airportCityPlace: airportCityPlace?.label || '',
    travelDates,
    pickupTime,
    needGst,
    mentionsGst,
    mentionsNightDriving,
    nightDrivingNights,
    mentionsLocalSightseeing,
    mentionsLuggage,
    mentionsAirportPickup,
    mentionsDriverAccommodation,
    mentionsMinKmQuestion,
    customAgreedFare,
    customerPhone,
    customerName: '',
    rawText: text,
  };
}

/**
 * Computes an offline/fallback multi-stop loop distance using canonical coordinates & road factor
 * so quotes never fail even if public OSRM is unreachable or rate-limited.
 */
function computeOfflineMultiStopRoute(originText, stops = [], tripType = 'round') {
  const originCoords =
    resolveCanonicalCityCoords(originText) ||
    (String(originText || '').toLowerCase().includes('airport') ? MAA_AIRPORT_COORDS : CANONICAL_CITY_COORDS.chennai);

  const waypoints = [{ label: originText || 'Chennai', coords: originCoords }];
  for (const s of stops) {
    const label = typeof s === 'string' ? s : s.text;
    const coords = (typeof s === 'object' && s.coords) || resolveCanonicalCityCoords(label);
    if (label && coords) {
      waypoints.push({ label, coords });
    }
  }
  if (tripType === 'round' && waypoints.length >= 2) {
    waypoints.push({ label: originText || 'Chennai', coords: originCoords });
  }

  const legs = [];
  let totalKm = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const km = Math.max(10, estimateRoadKmFromCoords(a.coords, b.coords));
    totalKm += km;
    legs.push({
      from: a.label,
      to: b.label,
      km,
      durationMinutes: Math.round((km / 52) * 60),
      plazas: [],
      verified: false,
      source: 'canonical_estimate',
      toCoords: b.coords,
      crossesStates: [],
    });
  }

  const crossesStates = Array.from(
    new Set(
      stops
        .map((s) => detectDestinationStateCode(typeof s === 'string' ? s : s.text))
        .filter((c) => c && c !== 'TN')
    )
  );

  return {
    isMultiStop: legs.length >= 2,
    tripType,
    totalKm,
    legs,
    crossesStates,
    source: 'canonical_estimate',
  };
}

/**
 * Synchronous deterministic calculation engine.
 * Used directly by React UI components (BookingEngine, FastQuoteDesk, DeskPhoneQuoteEngine)
 * and as the final pricing core of calculateUnifiedQuote().
 */
export function calculateUnifiedQuoteSync(params = {}, tariffOverride = null) {
  const master = tariffOverride || getMasterTariff() || baseTariffConfig;
  const policies = getCommercialPolicies(master);

  const pickup = String(params.pickup || 'Chennai').trim();
  const rawStops = Array.isArray(params.stops)
    ? params.stops.map((s) => (typeof s === 'string' ? s.trim() : String(s?.text || '').trim())).filter(Boolean)
    : [];
  const drop = String(params.drop || rawStops[rawStops.length - 1] || '').trim();
  const stops = rawStops.length > 0 ? rawStops : (drop ? [drop] : []);

  const vehicle = resolveVehicleConfig(params.vehicleKey || params.vehicle || '', params.paxCount, master);
  const requestedTripType = String(params.tripType || 'round').toLowerCase();
  const tripCategory = String(params.tripCategory || (requestedTripType === 'local' ? 'local' : requestedTripType === 'airport' ? 'airport' : 'outstation')).toLowerCase();

  const needGst = Boolean(params.needGst);
  const mentionsGst = Boolean(params.mentionsGst || needGst);
  const mentionsNightDriving = Boolean(params.mentionsNightDriving);
  const nightDrivingNights = Math.max(0, Number(params.nightDrivingNights) || 0);
  const customAgreedFare = Number(params.customAgreedFare) > 0 ? Math.round(Number(params.customAgreedFare)) : null;

  // =========================================================================
  // 1. LOCAL CHENNAI HOURLY PACKAGE
  // =========================================================================
  if (tripCategory === 'local' || requestedTripType === 'local') {
    const validHours = [4, 5, 8, 10, 12];
    const reqH = Number(params.localPackageHours) || 8;
    const pkgHours = validHours.reduce((best, h) => (Math.abs(h - reqH) < Math.abs(best - reqH) ? h : best), 8);
    const pkgKm = pkgHours * 10;
    const kmCost = vehicle.localPackages[pkgHours] || vehicle.localPackages[8];
    const nightCharge = nightDrivingNights * policies.nightDrivingCharge;
    const baseSubtotal = kmCost + nightCharge;
    const gstAmount = needGst ? Math.round(baseSubtotal * policies.gstRate) : 0;
    const totalFare = customAgreedFare || (baseSubtotal + gstAmount);
    const advance = vehicle.oneWayEligible ? policies.advance : policies.tempoAdvance;
    const balanceToDriver = Math.max(0, totalFare - advance);

    return {
      engineVersion: 'unified-v1',
      tripCategory: 'local',
      tripType: 'local',
      oneWayForcedRound: false,
      pickup,
      stops: ['Chennai Local'],
      drop: 'Chennai Local',
      routeLabel: `Chennai Local (${pkgHours} Hrs / ${pkgKm} Km)`,
      days: 1,
      packageHours: pkgHours,
      paxCount: params.paxCount || null,
      paxLabel: params.paxLabel || (params.paxCount ? String(params.paxCount) : ''),
      travelDates: params.travelDates || '',
      pickupTime: params.pickupTime || '',
      vehicleKey: vehicle.vehicleKey,
      vehicleDisplayName: vehicle.displayName,
      vehicleSeats: vehicle.seats,
      vehicleCategory: vehicle.category,
      ratePerKm: vehicle.extraKmRate,
      extraKmRate: vehicle.extraKmRate,
      extraHrRate: vehicle.extraHrRate,
      minDailyKm: pkgKm,
      minPackageKm: pkgKm,
      estimatedRoadKm: pkgKm,
      billedKm: pkgKm,
      kmCost,
      dailyBata: 0,
      driverBata: 0,
      isInterstate: false,
      stateCode: 'TN',
      statePermit: 0,
      permitItems: [],
      isHillStation: false,
      hillCharge: 0,
      hillAcPolicy: '',
      tollsPolicy: 'extra_actuals',
      includedToll: 0,
      tollResult: null,
      nightDrivingNights,
      nightDrivingCharge: nightCharge,
      mentionsNightDriving,
      needGst,
      mentionsGst,
      gstAmount,
      taxableAmount: baseSubtotal,
      baseSubtotal,
      totalFare,
      customAgreedFare,
      advance,
      balanceToDriver,
      legs: [],
      policies,
      mentionsLocalSightseeing: Boolean(params.mentionsLocalSightseeing),
      mentionsLuggage: Boolean(params.mentionsLuggage),
      mentionsAirportPickup: Boolean(params.mentionsAirportPickup),
      mentionsDriverAccommodation: Boolean(params.mentionsDriverAccommodation),
      mentionsMinKmQuestion: Boolean(params.mentionsMinKmQuestion),
    };
  }

  // =========================================================================
  // 2. CHENNAI AIRPORT CITY TRANSFER (≤50 km Chennai hub pickup/drop)
  // =========================================================================
  if (tripCategory === 'airport' || requestedTripType === 'airport') {
    const destText = drop || params.airportCityPlace || 'Chennai City';
    const cityFare = getCityAirportFlatFareFromMaster(destText, vehicle.vehicleKey, master);
    const parkingInfo = getOfficialAirportParking(vehicle.vehicleKey, params.tariffConfig || baseTariffConfig);
    const airportParking = parkingInfo.amount;
    const nightCharge = nightDrivingNights * policies.nightDrivingCharge;
    const taxableAmount = cityFare + nightCharge;
    const baseSubtotal = taxableAmount + airportParking;
    const gstAmount = needGst ? Math.round(taxableAmount * policies.gstRate) : 0;
    const totalFare = customAgreedFare || (baseSubtotal + gstAmount);
    const advance = vehicle.oneWayEligible ? policies.advance : policies.tempoAdvance;
    const balanceToDriver = Math.max(0, totalFare - advance);

    return {
      engineVersion: 'unified-v1',
      tripCategory: 'airport',
      tripType: 'airport',
      oneWayForcedRound: false,
      pickup,
      stops: [destText],
      drop: destText,
      routeLabel: `${pickup} ➔ ${destText}`,
      days: 1,
      paxCount: params.paxCount || null,
      paxLabel: params.paxLabel || (params.paxCount ? String(params.paxCount) : ''),
      travelDates: params.travelDates || '',
      pickupTime: params.pickupTime || '',
      vehicleKey: vehicle.vehicleKey,
      vehicleDisplayName: vehicle.displayName,
      vehicleSeats: vehicle.seats,
      vehicleCategory: vehicle.category,
      ratePerKm: vehicle.oneWayRate,
      extraKmRate: vehicle.extraKmRate,
      extraHrRate: vehicle.extraHrRate,
      minDailyKm: 40,
      minPackageKm: 40,
      estimatedRoadKm: 40,
      billedKm: 40,
      kmCost: cityFare,
      airportParking,
      airportParkingLabel: parkingInfo.slabLabel,
      airportParkingSourceUrl: parkingInfo.sourceUrl,
      dailyBata: 0,
      driverBata: 0,
      isInterstate: false,
      stateCode: 'TN',
      statePermit: 0,
      permitItems: [],
      isHillStation: false,
      hillCharge: 0,
      hillAcPolicy: '',
      tollsPolicy: 'included',
      includedToll: 0,
      tollResult: null,
      nightDrivingNights,
      nightDrivingCharge: nightCharge,
      mentionsNightDriving,
      needGst,
      mentionsGst,
      gstAmount,
      taxableAmount,
      baseSubtotal,
      totalFare,
      customAgreedFare,
      advance,
      balanceToDriver,
      legs: [],
      policies,
      mentionsLocalSightseeing: Boolean(params.mentionsLocalSightseeing),
      mentionsLuggage: Boolean(params.mentionsLuggage),
      mentionsAirportPickup: true,
      mentionsDriverAccommodation: false,
      mentionsMinKmQuestion: Boolean(params.mentionsMinKmQuestion),
    };
  }

  // =========================================================================
  // 3. OUTSTATION (ROUND TRIP / MULTI-STOP ROUND TRIP / ONE-WAY DROP)
  // =========================================================================
  const wantsOneWay = requestedTripType === 'oneway' || requestedTripType === 'one way' || requestedTripType === 'one way drop';
  const oneWayForcedRound = wantsOneWay && !vehicle.oneWayEligible;
  const effectiveTripType = wantsOneWay && vehicle.oneWayEligible ? 'oneway' : 'round';
  const isRound = effectiveTripType === 'round';
  const effectiveDays = isRound ? Math.max(1, Number(params.days) || 1) : 1;

  // Check if this is a 1-Day Fixed Tour Package (Tirupati, Pondicherry, Thiruvannamalai, Kanchipuram, Vellore, Chidambaram, Mahabalipuram)
  const isSingleStop = stops.length <= 1;
  const primaryDestText = stops[0] || drop || 'Outstation';
  const knownDest = isSingleStop ? matchKnownDestination(primaryDestText) : null;

  const isMultiStop = stops.length >= 2 || Boolean(params.routeData?.isMultiStop && Array.isArray(params.routeData?.legs) && params.routeData.legs.length >= 2);
  const routeData = params.routeData || null;
  const legs = Array.isArray(routeData?.legs) ? routeData.legs : [];

  const ratePerKm = isRound ? vehicle.roundTripRate : vehicle.oneWayRate;
  const minDailyKm = vehicle.minDailyKm;
  const minPackageKm = isRound ? effectiveDays * minDailyKm : vehicle.minDropKm;

  let estimatedRoadKm = 0;
  let billedKm = minPackageKm;

  if (isRound) {
    if (isMultiStop && Number(routeData?.totalKm) > 0) {
      estimatedRoadKm = Math.round(Number(routeData.totalKm));
      billedKm = Math.max(minPackageKm, estimatedRoadKm);
    } else if (isMultiStop) {
      const offline = computeOfflineMultiStopRoute(pickup, stops, 'round');
      estimatedRoadKm = offline.totalKm;
      billedKm = Math.max(minPackageKm, estimatedRoadKm);
    } else {
      const oneWayKm = Number(params.oneWayKm) || Number(routeData?.oneWayKm) || Number(knownDest?.oneWayKm) || 0;
      if (oneWayKm > 0) {
        const pkg = computeRoundTripPackageKm(oneWayKm, minDailyKm, effectiveDays);
        estimatedRoadKm = oneWayKm * 2;
        billedKm = Math.max(pkg.billedKm, pkg.suggestedRoundTripKm || 0);
      } else {
        estimatedRoadKm = minPackageKm;
        billedKm = minPackageKm;
      }
    }
  } else {
    // One-Way Drop (strictly <= 7 seaters)
    const oneWayKm = Number(params.oneWayKm) || Number(routeData?.oneWayKm) || Number(knownDest?.oneWayKm) || vehicle.minDropKm;
    estimatedRoadKm = Math.round(oneWayKm);
    billedKm = Math.max(vehicle.minDropKm, estimatedRoadKm);
  }

  const remainingKm = Math.max(0, billedKm - minPackageKm);
  const minPackageCost = minPackageKm * ratePerKm;
  const remainingKmCost = remainingKm * ratePerKm;
  const kmCost = billedKm * ratePerKm;
  const driverBata = effectiveDays * vehicle.driverBata;

  // Parivahan Multi-State Border Permits (zero double-charging, daily PY vs weekly AP/KA/KL/TS)
  const candidateStates = [
    ...(Array.isArray(routeData?.crossesStates) ? routeData.crossesStates : []),
    ...(knownDest?.stateCode ? [knownDest.stateCode] : []),
    ...stops.map((s) => detectDestinationStateCode(s, master)),
  ];
  if (!isMultiStop && routeData) {
    const resolvedState = resolveEffectivePermitState(knownDest?.stateCode || detectDestinationStateCode(primaryDestText, master), routeData);
    if (resolvedState && resolvedState !== 'TN') candidateStates.push(resolvedState);
  }
  const pyVisitDays = stops.filter((s) => detectDestinationStateCode(s, master) === 'PY').length;
  const multiPermit = getMultiStatePermitBreakdown(candidateStates, vehicle.category, effectiveDays, master, {
    totalStops: stops.length,
    pyVisitDays,
  });
  const statePermit = multiPermit.totalPermit;
  const permitItems = multiPermit.items;
  const isInterstate = multiPermit.isInterstate;
  const stateCode = multiPermit.stateCodeLabel;

  // Hill / Ghat Surcharge (Elevation -> Geofence -> Keyword priority)
  const allStopsCombined = stops.join(', ');
  const allStopCoords = [
    ...(Array.isArray(params.stopCoords) ? params.stopCoords : []),
    ...(legs.map((l) => l?.toCoords).filter(Boolean)),
    ...(routeData?.destCoords ? [routeData.destCoords] : []),
  ];
  const hillInfo = getHillChargeForRoute(
    allStopsCombined || primaryDestText,
    vehicle.vehicleKey,
    master,
    allStopCoords.length > 0 ? allStopCoords : null,
    routeData
  );
  const hillCharge = hillInfo.hillCharge || 0;

  // Tolls Policy — The 1-Day Toll Invariant & Multi-Day Strictly Extra at Actuals
  // Multi-day (>1 day): NEVER bundle FASTag tolls into the fixed quote total.
  // 1-day with verified NHAI toll plazas (when includeOneDayVerifiedTolls !== false): include verified tolls.
  let tollResult = null;
  let includedToll = 0;
  let tollsPolicy = 'extra_actuals';

  const allowOneDayTollInclusion = params.includeOneDayVerifiedTolls !== false;
  if (effectiveDays === 1 && allowOneDayTollInclusion) {
    if (isMultiStop && legs.length >= 2) {
      tollResult = calculateMultiStopToll({ legs, vehicleNameOrId: vehicle.vehicleKey, days: 1 });
    } else if (routeData?.verified && Array.isArray(routeData?.plazas) && routeData.plazas.length > 0) {
      tollResult = calculateExactRouteToll({
        plazas: routeData.plazas,
        verified: true,
        destinationText: primaryDestText,
        originText: pickup,
        vehicleNameOrId: vehicle.vehicleKey,
        tripType: effectiveTripType,
        durationHours: 24,
        days: 1,
      });
    } else if (knownDest && ((knownDest.plazas && knownDest.plazas.length > 0) || (knownDest.plazaIds && knownDest.plazaIds.length > 0))) {
      tollResult = calculateExactRouteToll({
        plazas: knownDest.plazas,
        verified: true,
        destinationText: knownDest.name || primaryDestText,
        originText: pickup,
        vehicleNameOrId: vehicle.vehicleKey,
        tripType: effectiveTripType,
        durationHours: 24,
        days: 1,
      });
    }
    if (tollResult?.verified && tollResult.exactToll > 0) {
      includedToll = tollResult.exactToll;
      tollsPolicy = 'included';
    }
  } else if (isMultiStop && legs.length >= 2) {
    // Keep reference metadata only (NEVER added to totalFare on multi-day trips!)
    tollResult = calculateMultiStopToll({ legs, vehicleNameOrId: vehicle.vehicleKey, days: effectiveDays });
    includedToll = 0;
    tollsPolicy = 'extra_actuals';
  }

  // Night driving allowance (explicit nights added to bill; otherwise disclosed at ₹150/night under Extra)
  const nightDrivingCharge = nightDrivingNights * policies.nightDrivingCharge;

  // Subtotal & Optional 5% GST (0% GST on statutory government state permits)
  const baseSubtotal = kmCost + driverBata + statePermit + hillCharge + nightDrivingCharge + includedToll;
  const taxableAmount = kmCost + driverBata + hillCharge + nightDrivingCharge + includedToll;
  const gstAmount = needGst ? Math.round(taxableAmount * policies.gstRate) : 0;
  const totalFare = customAgreedFare || (baseSubtotal + gstAmount);

  // ₹500 booking advance for cars (≤7S); ₹1,000 for Tempo Traveller / Force Urbania / Mini Bus
  const advance = vehicle.oneWayEligible ? policies.advance : policies.tempoAdvance;
  const balanceToDriver = Math.max(0, totalFare - advance);

  // Operator internal profit margin helper
  const mileage = VEHICLE_MILEAGE[vehicle.category] || 12;
  const estFuelCost = Math.round((Math.max(estimatedRoadKm, billedKm) / mileage) * DIESEL_PRICE_PER_LITRE);
  const estHardCost = estFuelCost + driverBata + statePermit + hillCharge + includedToll + nightDrivingCharge;
  const estNetMargin = totalFare - estHardCost;

  const routeLabel = isMultiStop
    ? `${pickup} ➔ ${stops.join(' ➔ ')}${isRound ? ` ➔ ${pickup.replace(/\s*Airport$/i, '')} Return` : ''}`
    : isRound
      ? `${pickup} ⇄ ${primaryDestText}`
      : `${pickup} ➔ ${primaryDestText}`;

  return {
    engineVersion: 'unified-v1',
    tripCategory: 'outstation',
    tripType: effectiveTripType,
    oneWayForcedRound,
    oneWayNotice: oneWayForcedRound ? ONE_WAY_INELIGIBLE_MESSAGE : '',
    pickup,
    stops,
    drop: primaryDestText,
    routeLabel,
    days: effectiveDays,
    paxCount: params.paxCount || null,
    paxLabel: params.paxLabel || (params.paxCount ? String(params.paxCount) : ''),
    travelDates: params.travelDates || '',
    pickupTime: params.pickupTime || '',
    vehicleKey: vehicle.vehicleKey,
    vehicleDisplayName: vehicle.displayName,
    vehicleSeats: vehicle.seats,
    vehicleCategory: vehicle.category,
    ratePerKm,
    extraKmRate: ratePerKm,
    extraHrRate: vehicle.extraHrRate,
    minDailyKm,
    minPackageKm,
    remainingKm,
    minPackageCost,
    remainingKmCost,
    estimatedRoadKm,
    billedKm,
    kmCost,
    dailyBata: vehicle.driverBata,
    driverBata,
    isInterstate,
    stateCode,
    statePermit,
    permitItems,
    isHillStation: hillInfo.isHillStation,
    hillCharge,
    hillAcPolicy: hillInfo.acPolicy || '',
    matchedHill: hillInfo.matchedHill || null,
    tollsPolicy,
    includedToll,
    tollResult,
    nightDrivingNights,
    nightDrivingCharge,
    mentionsNightDriving,
    needGst,
    mentionsGst,
    gstAmount,
    taxableAmount,
    baseSubtotal,
    totalFare,
    customAgreedFare,
    advance,
    balanceToDriver,
    estFuelCost,
    estNetMargin,
    legs,
    policies,
    mentionsLocalSightseeing: Boolean(params.mentionsLocalSightseeing),
    mentionsLuggage: Boolean(params.mentionsLuggage),
    mentionsAirportPickup: Boolean(params.mentionsAirportPickup || pickup.toLowerCase().includes('airport')),
    mentionsDriverAccommodation: Boolean(params.mentionsDriverAccommodation),
    mentionsMinKmQuestion: Boolean(params.mentionsMinKmQuestion),
  };
}

/**
 * Asynchronous deterministic calculation engine with live OSRM multi-stop route resolution
 * (falls back seamlessly to canonical South India coordinates if offline/rate-limited).
 */
export async function calculateUnifiedQuote(params = {}, tariffOverride = null) {
  const master = tariffOverride || getMasterTariff() || baseTariffConfig;
  const pickup = String(params.pickup || 'Chennai').trim();
  const rawStops = Array.isArray(params.stops)
    ? params.stops.map((s) => (typeof s === 'string' ? s.trim() : String(s?.text || '').trim())).filter(Boolean)
    : [];
  const drop = String(params.drop || rawStops[rawStops.length - 1] || '').trim();
  const stops = rawStops.length > 0 ? rawStops : (drop ? [drop] : []);

  const vehicle = resolveVehicleConfig(params.vehicleKey || params.vehicle || '', params.paxCount, master);
  const requestedTripType = String(params.tripType || 'round').toLowerCase();
  const tripCategory = String(params.tripCategory || (requestedTripType === 'local' ? 'local' : requestedTripType === 'airport' ? 'airport' : 'outstation')).toLowerCase();

  if (tripCategory === 'local' || tripCategory === 'airport') {
    return calculateUnifiedQuoteSync({ ...params, pickup, stops, drop }, master);
  }

  const wantsOneWay = requestedTripType === 'oneway' || requestedTripType === 'one way' || requestedTripType === 'one way drop';
  const effectiveTripType = wantsOneWay && vehicle.oneWayEligible ? 'oneway' : 'round';

  let routeData = params.routeData || null;
  const skipNetwork = Boolean(params.offlineOnly);

  if (!routeData && stops.length >= 2) {
    if (!skipNetwork) {
      try {
        const originCoords =
          params.originCoords ||
          resolveCanonicalCityCoords(pickup) ||
          (pickup.toLowerCase().includes('airport') ? MAA_AIRPORT_COORDS : CANONICAL_CITY_COORDS.chennai);
        const stopPayloads = stops.map((s) => ({
          text: s,
          coords: resolveCanonicalCityCoords(s) || null,
        }));
        const res = await resolveMultiStopRoute({
          originText: pickup,
          originCoords,
          stops: stopPayloads,
          tripType: effectiveTripType,
        });
        if (res && Number(res.totalKm) > 0) {
          routeData = res;
        }
      } catch (_) {}
    }
    if (!routeData) {
      routeData = computeOfflineMultiStopRoute(pickup, stops, effectiveTripType);
    }
  } else if (!routeData && stops.length === 1 && !Number(params.oneWayKm)) {
    const known = matchKnownDestination(stops[0]);
    if (known) {
      routeData = {
        oneWayKm: known.oneWayKm,
        plazas: known.plazas || [],
        plazaIds: known.plazaIds || [],
        verified: Boolean((known.plazas && known.plazas.length > 0) || (known.plazaIds && known.plazaIds.length > 0)),
        crossesStates: known.stateCode && known.stateCode !== 'TN' ? [known.stateCode] : [],
        source: 'known_destination',
      };
    } else if (!skipNetwork) {
      try {
        const originCoords = resolveCanonicalCityCoords(pickup) || CANONICAL_CITY_COORDS.chennai;
        const destCoords = resolveCanonicalCityCoords(stops[0]);
        const res = await resolveExactRouteDistance({
          originText: pickup,
          destText: stops[0],
          originCoords,
          destCoords,
        });
        if (res && Number(res.oneWayKm) > 0) {
          routeData = res;
        }
      } catch (_) {}
    }
    if (!routeData) {
      const originCoords = resolveCanonicalCityCoords(pickup) || CANONICAL_CITY_COORDS.chennai;
      const destCoords = resolveCanonicalCityCoords(stops[0]);
      if (destCoords) {
        const km = Math.max(15, estimateRoadKmFromCoords(originCoords, destCoords));
        routeData = {
          oneWayKm: km,
          plazas: [],
          verified: false,
          crossesStates: [detectDestinationStateCode(stops[0], master)].filter((c) => c !== 'TN'),
          destCoords,
          source: 'canonical_estimate',
        };
      }
    }
  }

  return calculateUnifiedQuoteSync(
    {
      ...params,
      pickup,
      stops,
      drop,
      routeData,
    },
    master
  );
}

/**
 * Computes quotes for multiple requested vehicles (e.g. ["Innova", "Innova Crysta"])
 * reusing the exact same resolved routeData so all options share 100% identical km & stops.
 */
export async function calculateUnifiedQuoteOptions(parsedIntent = {}, tariffOverride = null) {
  const keys = Array.isArray(parsedIntent.vehicleKeys) && parsedIntent.vehicleKeys.length > 0
    ? parsedIntent.vehicleKeys
    : [parsedIntent.vehicleKey || ''];

  const first = await calculateUnifiedQuote({ ...parsedIntent, vehicleKey: keys[0] }, tariffOverride);
  if (keys.length === 1) return [first];

  const sharedRouteData = first.legs?.length >= 2
    ? {
        isMultiStop: true,
        tripType: first.tripType,
        totalKm: first.estimatedRoadKm,
        legs: first.legs,
        crossesStates: first.permitItems.map((p) => p.stateCode),
      }
    : first.estimatedRoadKm > 0
      ? {
          oneWayKm: first.tripType === 'round' ? Math.round(first.estimatedRoadKm / 2) : first.estimatedRoadKm,
          crossesStates: first.permitItems.map((p) => p.stateCode),
        }
      : null;

  const results = [first];
  for (let i = 1; i < keys.length; i++) {
    const next = calculateUnifiedQuoteSync(
      {
        ...parsedIntent,
        vehicleKey: keys[i],
        routeData: sharedRouteData,
        oneWayKm: sharedRouteData?.oneWayKm,
      },
      tariffOverride
    );
    results.push(next);
  }
  return results;
}

/**
 * Formats a permit breakdown cleanly, e.g. "AP ₹1,900 + KA ₹1,500" or "Karnataka (KA)".
 */
function formatPermitLabel(quote) {
  if (!Array.isArray(quote.permitItems) || quote.permitItems.length === 0) {
    return `${quote.stateCode} State Permit`;
  }
  if (quote.permitItems.length === 1) {
    const item = quote.permitItems[0];
    const daysSuffix = item.taxMode === 'DAYS' && item.multiplier > 1 ? ` (${item.multiplier} Days)` : '';
    return `State Entry Tax (${item.stateName}${daysSuffix})`;
  }
  const parts = quote.permitItems.map((p) => `${p.stateCode} ₹${p.statePermit.toLocaleString('en-IN')}`);
  return `State Entry Tax (${parts.join(' + ')})`;
}

/**
 * Canonical WhatsApp Quotation Formatter — strictly follows .agents/rules/communication-tone.md:
 *   - Clean *KALIDASS TRAVELS* short-line dispatch template
 *   - ZERO emojis
 *   - ZERO asterisk field labels (Vehicle:, Pickup:, Rate:, Call: — NEVER *Vehicle:*)
 *   - Bold ONLY header, section headers, and total fare line
 *   - ₹500 advance for cars / ₹1,000 for Tempo & Urbania via UPI: saravn.appu@okhdfcbank
 *   - Multi-day tolls & parking strictly extra as per slip (never contradictory)
 */
export function formatWhatsAppQuote(quoteOrList, options = {}) {
  const quotes = Array.isArray(quoteOrList) ? quoteOrList : [quoteOrList];
  const primary = quotes[0];
  if (!primary) return '';

  const p = primary.policies || getCommercialPolicies();
  const refId = options.quoteRefId ? String(options.quoteRefId).trim() : '';
  const fmt = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

  // =========================================================================
  // LOCAL HOURLY PACKAGE FORMAT
  // =========================================================================
  if (primary.tripCategory === 'local') {
    const lines = [
      '*KALIDASS TRAVELS*',
      `${primary.pickup} Local Rental (${primary.packageHours} Hrs / ${primary.billedKm} Km)`,
    ];
    if (primary.travelDates || primary.pickupTime) {
      lines.push(`Date & Time: ${[primary.travelDates, primary.pickupTime].filter(Boolean).join(', ')}`);
    }
    if (primary.paxLabel) lines.push(`Passengers: ${primary.paxLabel}`);
    lines.push(`Vehicle: ${primary.vehicleDisplayName} (${primary.vehicleSeats})`);
    lines.push('');
    lines.push(`*BILLING (${primary.packageHours} HRS / ${primary.billedKm} KM PACKAGE)*`);
    lines.push(`• Cab Hire (${primary.packageHours} Hrs / ${primary.billedKm} Km) = ${fmt(primary.kmCost)}`);
    if (primary.nightDrivingCharge > 0) {
      lines.push(`• Night Driving (${primary.nightDrivingNights} Night${primary.nightDrivingNights > 1 ? 's' : ''}) = ${fmt(primary.nightDrivingCharge)}`);
    }
    if (primary.needGst && primary.gstAmount > 0) {
      lines.push(`• GST (5%) = ${fmt(primary.gstAmount)}`);
    }
    lines.push(`*Estimated Fare: ${fmt(primary.totalFare)} + Extra*`);
    lines.push('(Includes cab, fuel & driver bata within Chennai)');
    lines.push('');
    lines.push('*Extra (Pay as per slip):*');
    lines.push('• Toll & Parking');
    if (primary.mentionsGst && !primary.needGst) {
      lines.push('• GST: 5% extra (only if GST invoice is needed)');
    }
    lines.push('');
    lines.push(`*Over-limit (Only if > ${primary.packageHours} Hrs or ${primary.billedKm} Km):*`);
    lines.push(`• Extra hr: ${fmt(primary.extraHrRate)}/hr | Extra km: ${fmt(primary.extraKmRate)}/km`);
    if (primary.nightDrivingCharge === 0) {
      lines.push(`• Night Driving (${p.nightWindow.replace(/\s+to\s+/i, ' – ')}): ${fmt(p.nightDrivingCharge)} / night (only if driven)`);
    }
    lines.push('');
    lines.push('*To Confirm:*');
    lines.push(`• Advance now: ${fmt(primary.advance)} (UPI: ${p.upiId})`);
    lines.push(`• Balance to driver: ${fmt(primary.balanceToDriver)} + Extra`);
    lines.push(`Call: ${p.helpline}`);
    if (refId) lines.push(`Ref: ${refId}`);
    return lines.join('\n');
  }

  // =========================================================================
  // MULTI-VEHICLE COMPARISON FORMAT (e.g., Innova vs Innova Crysta)
  // =========================================================================
  if (quotes.length > 1) {
    const tripSuffix = primary.tripType === 'round'
      ? `(${primary.days} Day${primary.days > 1 ? 's' : ''})`
      : '(One-Way Drop)';
    const lines = [
      '*KALIDASS TRAVELS*',
      `${primary.routeLabel} ${tripSuffix}`,
    ];
    if (primary.travelDates || primary.pickupTime) {
      lines.push(`Pickup: ${[primary.travelDates, primary.pickupTime].filter(Boolean).join(', ')}`);
    }
    if (primary.paxLabel) lines.push(`Passengers: ${primary.paxLabel}`);
    if (primary.estimatedRoadKm > 0) {
      const distNote = primary.mentionsLocalSightseeing && primary.estimatedRoadKm < primary.billedKm
        ? `~${primary.billedKm.toLocaleString('en-IN')} km (Highway ~${primary.estimatedRoadKm.toLocaleString('en-IN')} km + local sightseeing & errands)`
        : `~${Math.max(primary.estimatedRoadKm, primary.billedKm).toLocaleString('en-IN')} km`;
      lines.push(`Est. Distance: ${distNote}`);
    }
    if (primary.mentionsAirportPickup) {
      lines.push('Pickup: Call/WhatsApp driver after bags — meets you at your terminal exit, helps with luggage + free shuttle to MLCP cab parking');
    }

    quotes.forEach((q, idx) => {
      lines.push('');
      lines.push(`*OPTION ${idx + 1}: ${q.vehicleDisplayName.toUpperCase()} (${q.vehicleSeats})*`);
      lines.push(`Rate: ${fmt(q.ratePerKm)}/km | Min: ${q.minDailyKm} km/day | Driver Bata: ${fmt(q.dailyBata)}/day`);
      lines.push(`• ${q.billedKm.toLocaleString('en-IN')} km × ${fmt(q.ratePerKm)}/km (Cab & Fuel) = ${fmt(q.kmCost)}`);
      lines.push(`• Driver Bata (${q.days} Day${q.days > 1 ? 's' : ''} × ${fmt(q.dailyBata)}) = ${fmt(q.driverBata)}`);
      if (q.statePermit > 0) {
        lines.push(`• ${formatPermitLabel(q)} = ${fmt(q.statePermit)}`);
      }
      if (q.hillCharge > 0) {
        lines.push(`• Hill / Ghat Charges = ${fmt(q.hillCharge)}`);
      }
      if (q.includedToll > 0) {
        lines.push(`• Highway FASTag Tolls = ${fmt(q.includedToll)}`);
      }
      if (q.nightDrivingCharge > 0) {
        lines.push(`• Night Driving (${q.nightDrivingNights} Night${q.nightDrivingNights > 1 ? 's' : ''}) = ${fmt(q.nightDrivingCharge)}`);
      }
      if (q.needGst && q.gstAmount > 0) {
        lines.push(`• GST (5%) = ${fmt(q.gstAmount)}`);
      }
      const extraTag = q.tollsPolicy === 'included' ? ' + Parking' : ' + Extra';
      lines.push(`*Estimated Fare: ${fmt(q.totalFare)}${extraTag}*`);
      lines.push(`(Balance after ${fmt(q.advance)} advance: ${fmt(q.balanceToDriver)}${extraTag})`);
    });

    lines.push('');
    lines.push('*Extra (Pay as per slip / actuals):*');
    if (primary.tollsPolicy === 'included') {
      lines.push('• Parking charges');
    } else {
      lines.push('• Highway FASTag Tolls & Parking (actuals as per slip)');
    }
    if (primary.mentionsGst && !primary.needGst) {
      lines.push('• GST: 5% extra (only if GST invoice is needed)');
    }

    lines.push('');
    lines.push('*Over-limit & Billing Rules:*');
    const overLimitStr = quotes.map((q) => `${q.vehicleKey} ${fmt(q.extraKmRate)}/km`).join(' | ');
    lines.push(`• Extra km (Only if > ${primary.billedKm.toLocaleString('en-IN')} km): ${overLimitStr}`);
    if (primary.nightDrivingCharge === 0) {
      lines.push(`• Night Driving (${p.nightWindow.replace(/\s+to\s+/i, ' – ')}): ${fmt(p.nightDrivingCharge)} / night (only if driven)`);
    }
    if (primary.days > 1 || primary.mentionsMinKmQuestion) {
      lines.push(`• Min ${primary.minDailyKm} km/day is cumulative (${primary.days} days = ${primary.minPackageKm.toLocaleString('en-IN')} km total), billed on actual odometer`);
    }
    lines.push('• Driver food & accommodation are included in Driver Bata');
    if (primary.isHillStation) {
      lines.push('• Hill AC Note: AC is switched off during steep uphill ghat climbs');
    }

    lines.push('');
    lines.push('*To Confirm:*');
    lines.push(`• Advance now: ${fmt(primary.advance)} (UPI: ${p.upiId})`);
    lines.push(`• Share payment screenshot on WhatsApp: ${p.helpline} (100% deducted from bill; full refund if cancelled ${p.freeCancelHours}+ hrs prior)`);
    lines.push(`Call: ${p.helpline}`);
    if (refId) lines.push(`Ref: ${refId}`);
    return lines.join('\n');
  }

  // =========================================================================
  // SINGLE-VEHICLE CANONICAL OUTSTATION / AIRPORT QUOTE
  // =========================================================================
  const q = primary;
  const tripSuffix = q.tripCategory === 'airport'
    ? '(Airport Transfer)'
    : q.tripType === 'round'
      ? `(${q.days} Day${q.days > 1 ? 's' : ''})`
      : '(One-Way Drop)';

  const lines = [
    '*KALIDASS TRAVELS*',
    `${q.routeLabel} ${tripSuffix}`,
  ];
  if (q.travelDates || q.pickupTime) {
    lines.push(`Pickup: ${[q.travelDates, q.pickupTime].filter(Boolean).join(', ')}`);
  }
  if (q.paxLabel) lines.push(`Passengers: ${q.paxLabel}`);
  lines.push(`Vehicle: ${q.vehicleDisplayName} (${q.vehicleSeats})`);
  if (q.oneWayForcedRound) {
    lines.push('Trip Mode: Round Trip Only (one-way drop is for cars up to 7 seaters only)');
  }
  if (q.tripCategory === 'outstation' && q.estimatedRoadKm > 0) {
    const distNote = q.mentionsLocalSightseeing && q.estimatedRoadKm < q.billedKm
      ? `~${q.billedKm.toLocaleString('en-IN')} km (Highway ~${q.estimatedRoadKm.toLocaleString('en-IN')} km + local sightseeing & errands)`
      : `~${Math.max(q.estimatedRoadKm, q.billedKm).toLocaleString('en-IN')} km`;
    lines.push(`Est. Distance: ${distNote}`);
  }
  if (q.mentionsAirportPickup) {
    lines.push('Pickup: Call/WhatsApp driver after bags — meets you at your terminal exit, helps with luggage + free shuttle to MLCP cab parking');
  }

  lines.push('');
  if (q.tripCategory === 'airport') {
    lines.push('*BILLING (AIRPORT TRANSFER)*');
    lines.push(`• Cab Fare = ${fmt(q.kmCost)}`);
    if (q.airportParking > 0) {
      lines.push(`• Est. Airport Parking (AAI ${q.airportParkingLabel || '1 hr MLCP'}) = ${fmt(q.airportParking)} (actual slip)`);
    }
  } else {
    const pkgTitle = q.tripType === 'round'
      ? `*BILLING (${q.billedKm.toLocaleString('en-IN')} KM PACKAGE — ${q.days} DAY${q.days > 1 ? 'S' : ''})*`
      : `*BILLING (${q.billedKm.toLocaleString('en-IN')} KM ONE-WAY DROP)*`;
    lines.push(pkgTitle);
    const kmLabel = q.remainingKm === 0 && q.tripType === 'round'
      ? `Minimum Package (${q.billedKm.toLocaleString('en-IN')} km × ${fmt(q.ratePerKm)}/km — Cab & Fuel)`
      : `${q.billedKm.toLocaleString('en-IN')} km × ${fmt(q.ratePerKm)}/km (Cab & Fuel)`;
    lines.push(`• ${kmLabel} = ${fmt(q.kmCost)}`);
    lines.push(`• Driver Bata (${q.days} Day${q.days > 1 ? 's' : ''} × ${fmt(q.dailyBata)}/day) = ${fmt(q.driverBata)}`);
    if (q.statePermit > 0) {
      lines.push(`• ${formatPermitLabel(q)} = ${fmt(q.statePermit)}`);
    }
    if (q.hillCharge > 0) {
      lines.push(`• Hill / Ghat Charges = ${fmt(q.hillCharge)}`);
    }
    if (q.includedToll > 0) {
      lines.push(`• Highway FASTag Tolls = ${fmt(q.includedToll)}`);
    }
  }

  if (q.nightDrivingCharge > 0) {
    lines.push(`• Night Driving (${q.nightDrivingNights} Night${q.nightDrivingNights > 1 ? 's' : ''}) = ${fmt(q.nightDrivingCharge)}`);
  }
  if (q.needGst && q.gstAmount > 0) {
    lines.push(`• GST (5%) = ${fmt(q.gstAmount)}`);
  }

  const extraTag = q.tripCategory === 'airport' && q.airportParking > 0
    ? ''
    : q.tollsPolicy === 'included'
      ? ' + Parking'
      : ' + Extra';
  lines.push(`*Estimated Fare: ${fmt(q.totalFare)}${extraTag}*`);
  if (q.tripCategory === 'airport' && q.airportParking > 0) {
    lines.push('(Incl. est. AAI MLCP parking — settled at exact printed slip)');
  }

  if (q.tripCategory === 'outstation') {
    const incParts = ['vehicle', 'fuel', 'driver food & accommodation'];
    if (q.mentionsLocalSightseeing) incParts.push('local sightseeing & errands');
    if (q.mentionsLuggage) incParts.push('luggage help');
    const hillNote = q.isHillStation ? '; AC paused on steep uphill ghat climbs' : '';
    lines.push(`(Includes ${incParts.join(', ')}${hillNote})`);
  }

  lines.push('');
  lines.push('*Extra (Pay as per slip / actuals):*');
  if (q.tollsPolicy === 'included') {
    lines.push('• Parking charges (actuals as per slip)');
  } else {
    lines.push('• Highway FASTag Tolls & Parking (actuals as per slip)');
  }
  if (q.mentionsGst && !q.needGst) {
    lines.push('• GST: 5% extra (only if GST invoice is needed)');
  }

  if (q.tripCategory === 'outstation') {
    lines.push('');
    lines.push(`*Over-limit (Only if > ${q.billedKm.toLocaleString('en-IN')} km):*`);
    lines.push(`• Extra km: ${fmt(q.extraKmRate)} / km`);
    if (q.nightDrivingCharge === 0) {
      lines.push(`• Night Driving (${p.nightWindow.replace(/\s+to\s+/i, ' – ')}): ${fmt(p.nightDrivingCharge)} / night (only if driven)`);
    }
    if (q.days > 1 || q.mentionsMinKmQuestion) {
      lines.push(`• Min ${q.minDailyKm} km/day is cumulative (${q.days} days × ${q.minDailyKm} km = ${q.minPackageKm.toLocaleString('en-IN')} km), billed on actual odometer`);
      lines.push(`• Calendar day is ${p.calendarDayWindow}; return crossing midnight incurs 1 extra day min km & bata`);
    }
  } else if (q.nightDrivingCharge === 0) {
    lines.push('');
    lines.push('*Over-limit (if applicable):*');
    lines.push(`• Night Driving (${p.nightWindow.replace(/\s+to\s+/i, ' – ')}): ${fmt(p.nightDrivingCharge)} / night (only if driven)`);
  }

  lines.push('');
  lines.push('*To Confirm:*');
  lines.push(`• Advance now: ${fmt(q.advance)} (UPI: ${p.upiId})`);
  lines.push(`• Balance to driver: ${fmt(q.balanceToDriver)}${extraTag}`);
  lines.push(`• Share payment screenshot on WhatsApp: ${p.helpline}`);
  lines.push(`Call: ${p.helpline}`);
  if (refId) lines.push(`Ref: ${refId}`);

  return lines.join('\n');
}

/**
 * Formats Admin Co-Pilot Dual-Quote response (Option 1 canonical quote + Option 2 instant availability
 * + Quick Rate Summary + BOOKING_META) using 100% deterministic math from unifiedQuoteEngine.
 */
export function formatAdminCopilotQuoteResponse(quoteOrList, options = {}) {
  const quotes = Array.isArray(quoteOrList) ? quoteOrList : [quoteOrList];
  const primary = quotes[0];
  if (!primary) return '';

  const p = primary.policies || getCommercialPolicies();
  const refId = options.quoteRefId || '';
  const fmt = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
  const option1 = formatWhatsAppQuote(quotes, { quoteRefId: refId });

  const option2 = [
    'Yes Sir/Mam, vehicle is available.',
    '',
    'To confirm booking:',
    '1. Share Pickup Address',
    `2. Pay ${fmt(primary.advance)} advance via attached QR`,
    `   UPI: ${p.upiId} (${p.upiAccountName})`,
  ].join('\n');

  const routeNote = primary.tripCategory === 'outstation'
    ? `Route: ${primary.routeLabel} (${primary.days} Day${primary.days > 1 ? 's' : ''}) — Est. road distance ~${primary.estimatedRoadKm.toLocaleString('en-IN')} km vs ${primary.minPackageKm.toLocaleString('en-IN')} km min billing (${primary.billedKm.toLocaleString('en-IN')} km billed).`
    : `Service: ${primary.routeLabel} (${primary.vehicleDisplayName}).`;

  const summaryLines = [
    `• Base KM Charge: ${primary.billedKm.toLocaleString('en-IN')} km × ${fmt(primary.ratePerKm)}/km = ${fmt(primary.kmCost)}`,
  ];
  if (primary.driverBata > 0) {
    summaryLines.push(`• Driver Bata: ${primary.days} Day${primary.days > 1 ? 's' : ''} × ${fmt(primary.dailyBata)}/day = ${fmt(primary.driverBata)}`);
  }
  if (primary.statePermit > 0) {
    summaryLines.push(`• ${formatPermitLabel(primary)}: ${fmt(primary.statePermit)}`);
  }
  if (primary.hillCharge > 0) {
    summaryLines.push(`• Hill / Ghat Charges: ${fmt(primary.hillCharge)}`);
  }
  if (primary.includedToll > 0) {
    summaryLines.push(`• Highway FASTag Tolls: ${fmt(primary.includedToll)}`);
  }
  if (primary.nightDrivingCharge > 0) {
    summaryLines.push(`• Night Driving (${primary.nightDrivingNights} Nights): ${fmt(primary.nightDrivingCharge)}`);
  }
  if (primary.gstAmount > 0) {
    summaryLines.push(`• GST (5%): ${fmt(primary.gstAmount)}`);
  }
  summaryLines.push(`• Total Estimated Fare: ${fmt(primary.totalFare)} (${primary.tollsPolicy === 'included' ? 'Parking extra' : 'Tolls & Parking extra at actuals'})`);
  summaryLines.push(`• Advance ${fmt(primary.advance)} ➔ Balance to Driver: ${fmt(primary.balanceToDriver)} + Extra`);

  const metaObj = {
    vehicle: primary.vehicleKey,
    tripCategory: primary.tripCategory === 'local'
      ? 'Local Hourly Package'
      : primary.tripCategory === 'airport'
        ? 'Airport Transfer'
        : primary.tripType === 'round'
          ? 'Outstation Round Trip'
          : 'Outstation One-Way Drop',
    pickupLocation: primary.pickup,
    dropLocation: primary.drop,
    route: primary.routeLabel,
    pickupTime: primary.pickupTime || '',
    days: primary.days,
    option1Fare: primary.totalFare,
    option2Fare: primary.totalFare,
    notes: `${primary.days}D ${primary.billedKm}km ${primary.vehicleKey}${primary.statePermit > 0 ? `, Permits ${fmt(primary.statePermit)}` : ''}${primary.hillCharge > 0 ? `, Hill ${fmt(primary.hillCharge)}` : ''}`,
  };

  return [
    routeNote,
    '',
    ':::QUOTE_OPTION_1:::',
    option1,
    ':::END_QUOTE_1:::',
    '',
    ':::QUOTE_OPTION_2:::',
    option2,
    ':::END_QUOTE_2:::',
    '',
    'QUICK RATE SUMMARY (INTERNAL DISPATCHER REFERENCE):',
    ...summaryLines,
    '',
    ':::BOOKING_META:::',
    JSON.stringify(metaObj),
    ':::END_BOOKING_META:::',
  ].join('\n');
}

/**
 * Uses Gemini strictly as a structured JSON intent parser (NEVER for arithmetic!).
 * Merges Gemini output with local deterministic guardrails so vehicle seats are never
 * confused with passenger counts and multi-stop itineraries are preserved in exact order.
 */
export async function extractTripIntentWithGemini({
  text = '',
  history = [],
  attachments = [],
  apiKey = null,
  fetchImpl = typeof fetch === 'function' ? fetch : null,
} = {}) {
  const local = parseInquiryTextLocally(text);
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;

  if (!apiKey || !fetchImpl) {
    return { ...local, extractionSource: 'local_deterministic' };
  }

  const extractorPrompt = `You are a strict JSON travel inquiry parser for Kalidass Travels (Chennai).
DO NOT calculate fares, distances, permits, or totals. ONLY extract structured facts from the user's message, conversation history, and attached images/PDFs.

Return ONLY valid JSON matching this exact schema:
{
  "isQuoteRequest": true or false (true whenever user asks for a fare, quote, price, rate for a trip, attaches a lead screenshot/ticket, or gives a route + days/vehicle/pax; false for pure info questions like helpline, reviews, "show page", or booking policy only),
  "tripCategory": "outstation" | "local" | "airport",
  "tripType": "round" | "oneway" | "local" | "airport",
  "pickup": "Pickup place (default Chennai, or Chennai Airport if airport pickup)",
  "stops": ["Ordered list of destination stops excluding origin Chennai, e.g. [\"Puttaparthi\", \"Ooty\", \"Coonoor\", \"Bangalore\", \"Bangalore Airport\"]"],
  "returnToOrigin": true or false,
  "days": number or null (integer calendar days; e.g. "7-day" -> 7),
  "paxCount": number or null (ACTUAL passenger count ONLY — NEVER put vehicle seat count like 7 from "7-seater" here!),
  "paxLabel": "string like 2-3 or 5 or empty",
  "vehicleKeys": ["Canonical vehicle names requested: Swift Dzire | Toyota Etios | Maruti Ertiga | Kia Carens | Innova | Innova Crysta | Tempo Traveller | 14-Seater Executive Force Tempo | 17-Seater Executive Force Tempo | 20-Seater Grand Force Tempo | 26-Seater Mini Bus / Force Tempo | Force Urbania"],
  "localPackageHours": 4 | 5 | 8 | 10 | 12 | null,
  "travelDates": "written date string like 09 Dec to 15 Dec or empty",
  "pickupTime": "e.g. 06:00 AM or empty",
  "needGst": true ONLY if user explicitly requests GST invoice added to total, else false,
  "mentionsGst": true if user mentions GST,
  "mentionsNightDriving": true if user mentions night travel/driving,
  "nightDrivingNights": integer count if explicitly stated else 0,
  "mentionsLocalSightseeing": true if user mentions local sightseeing/shopping/errands,
  "mentionsLuggage": true if user mentions luggage/suitcases,
  "mentionsAirportPickup": true if Chennai Airport pickup,
  "mentionsDriverAccommodation": true if user asks about driver accommodation/stay,
  "mentionsMinKmQuestion": true if user asks how min daily km is calculated,
  "customAgreedFare": number or null (ONLY if user explicitly supplies an agreed fixed rupee total),
  "customerName": "string or empty",
  "customerPhone": "10-digit Indian mobile or empty"
}`;

  const contents = [];
  for (const h of (Array.isArray(history) ? history : []).slice(-6)) {
    const contentText = String(h?.content || '').trim();
    if (!contentText) continue;
    const role = h.role === 'user' ? 'user' : 'model';
    if (contents.length === 0 && role !== 'user') continue;
    contents.push({ role, parts: [{ text: contentText.slice(0, 1200) }] });
  }

  const parts = [];
  for (const att of (Array.isArray(attachments) ? attachments : [])) {
    if (att?.data) {
      const cleanB64 = String(att.data).replace(/^data:[^;]+;base64,/, '');
      const mimeType = att.mimeType || (att.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      parts.push({ inlineData: { mimeType, data: cleanB64 } });
    }
  }
  parts.push({ text: text || 'Extract the trip details from the attached image/document as JSON.' });

  const prev = contents[contents.length - 1];
  if (prev && prev.role === 'user') {
    prev.parts.push(...parts);
  } else {
    contents.push({ role: 'user', parts });
  }

  const models = ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-flash-latest'];
  for (const model of models) {
    try {
      const res = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: extractorPrompt }] },
            contents,
            generationConfig: {
              temperature: 0.0,
              maxOutputTokens: 1024,
              responseMimeType: 'application/json',
            },
          }),
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const rawJson = data?.candidates?.[0]?.content?.parts?.find((pt) => pt.text && !pt.thought)?.text
        || data?.candidates?.[0]?.content?.parts?.[0]?.text
        || '';
      const cleaned = rawJson.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      if (!parsed || typeof parsed !== 'object') continue;

      // Merge Gemini extraction with deterministic local guardrails
      const mergedStops = Array.isArray(parsed.stops) && parsed.stops.length > 0
        ? parsed.stops.map((s) => String(s || '').trim()).filter((s) => s && s.toLowerCase() !== 'chennai' && s.toLowerCase() !== 'chennai airport')
        : local.stops;

      const mergedVehicles = Array.isArray(parsed.vehicleKeys) && parsed.vehicleKeys.length > 0
        ? Array.from(new Set(parsed.vehicleKeys.map((v) => resolveVehicleConfig(v, parsed.paxCount ?? local.paxCount).vehicleKey)))
        : local.vehicleKeys;

      const mergedPax = local.paxCount !== null
        ? local.paxCount
        : (Number(parsed.paxCount) > 0 ? Number(parsed.paxCount) : null);

      const mergedDays = local.explicitDaysProvided
        ? local.days
        : (Number(parsed.days) > 0 ? Math.min(30, Number(parsed.days)) : local.days);

      return {
        ...local,
        isQuoteRequest: Boolean(parsed.isQuoteRequest || (hasAttachments && mergedStops.length > 0) || local.isQuoteRequest),
        tripCategory: parsed.tripCategory || local.tripCategory,
        tripType: parsed.tripType || local.tripType,
        pickup: String(parsed.pickup || local.pickup || 'Chennai').trim(),
        stops: mergedStops,
        drop: mergedStops[mergedStops.length - 1] || local.drop,
        returnToOrigin: parsed.returnToOrigin !== undefined ? Boolean(parsed.returnToOrigin) : local.returnToOrigin,
        days: mergedDays,
        paxCount: mergedPax,
        paxLabel: local.paxLabel || String(parsed.paxLabel || (mergedPax ? String(mergedPax) : '')),
        vehicleKeys: mergedVehicles,
        localPackageHours: parsed.localPackageHours || local.localPackageHours,
        travelDates: String(parsed.travelDates || local.travelDates || '').trim(),
        pickupTime: String(parsed.pickupTime || local.pickupTime || '').trim(),
        needGst: Boolean(parsed.needGst || local.needGst),
        mentionsGst: Boolean(parsed.mentionsGst || local.mentionsGst),
        mentionsNightDriving: Boolean(parsed.mentionsNightDriving || local.mentionsNightDriving),
        nightDrivingNights: Math.max(Number(parsed.nightDrivingNights) || 0, local.nightDrivingNights || 0),
        mentionsLocalSightseeing: Boolean(parsed.mentionsLocalSightseeing || local.mentionsLocalSightseeing),
        mentionsLuggage: Boolean(parsed.mentionsLuggage || local.mentionsLuggage),
        mentionsAirportPickup: Boolean(parsed.mentionsAirportPickup || local.mentionsAirportPickup),
        mentionsDriverAccommodation: Boolean(parsed.mentionsDriverAccommodation || local.mentionsDriverAccommodation),
        mentionsMinKmQuestion: Boolean(parsed.mentionsMinKmQuestion || local.mentionsMinKmQuestion),
        customAgreedFare: Number(parsed.customAgreedFare) > 0 ? Math.round(Number(parsed.customAgreedFare)) : local.customAgreedFare,
        customerName: String(parsed.customerName || local.customerName || '').trim(),
        customerPhone: String(parsed.customerPhone || local.customerPhone || '').trim(),
        extractionSource: `gemini_${model}`,
      };
    } catch (_) {}
  }

  return { ...local, extractionSource: 'local_deterministic' };
}

/**
 * Shared deterministic quote router for Website AI Chat, Admin AI Co-Pilot, and Dev Middleware.
 * Uses Gemini strictly as a structured JSON intent parser, then executes 100% of routing,
 * km billing, Parivahan permits, hill charges, GST, and WhatsApp formatting deterministically.
 */
export async function tryGenerateDeterministicChatQuote({
  messages = [],
  attachments = [],
  apiKey = null,
  fetchImpl = typeof fetch === 'function' ? fetch : null,
  mode = 'customer', // 'customer' | 'admin_copilot'
  quoteRefId = '',
  offlineOnly = false,
} = {}) {
  const safeMessages = Array.isArray(messages) ? messages : [];
  const lastUserMsg = [...safeMessages].reverse().find((m) => m?.role === 'user');
  const rawText = String(lastUserMsg?.content || '').trim();
  const msgAttachments = [
    ...(Array.isArray(attachments) ? attachments : []),
    ...(Array.isArray(lastUserMsg?.attachments) ? lastUserMsg.attachments : []),
  ];

  if (!rawText && msgAttachments.length === 0) {
    return { handled: false };
  }

  const lower = rawText.toLowerCase();

  // Do not hijack specialized non-cab verticals, page-link requests, or admin duty-slip/receipt/search tasks
  const isNonCabVertical = /\b(?:acting\s*driver|call\s*driver|personal\s*car|bada\s*dost|mini\s*truck|cargo|goods\s*carrier|home\s*shifting|vintage|cabriolet|wedding\s*car|mercedes|audi|bmw)\b/i.test(lower);
  const isPageLinkOnly = /\b(?:show|open|link|give\s+me\s+the\s+link)\b.*\b(?:page|url|link|calculator)\b/i.test(lower);
  const isAdminOpsNonQuote =
    mode === 'admin_copilot' &&
    /\b(?:duty\s*slip|khata|settlement|rc\s*book|driving\s*licen[cs]e|toll\s*receipt|darshan\s*timing|train\s*schedule|flight\s*status|virtual\s*q|ssd\s*token|booking\s*confirmed)\b/i.test(lower);

  if (isNonCabVertical || isPageLinkOnly || isAdminOpsNonQuote) {
    return { handled: false };
  }

  // Fast pre-check when there are no attachments and no clear quote/trip signals
  const localPre = parseInquiryTextLocally(rawText);
  const hasExplicitQuoteTrigger =
    localPre.isQuoteRequest ||
    msgAttachments.length > 0 ||
    /\b(?:quot(?:e|ation)|rate|fare|price|cost|km|crysta|innova|ertiga|sedan|tempo|urbania|puttaparthi|ooty|tirupati|pondicherry|bangalore|madurai|kumbakonam|rameswaram|munnar|coorg|velankanni)\b/i.test(lower);

  if (!hasExplicitQuoteTrigger) {
    return { handled: false };
  }

  // Build rolling history (excluding current user turn)
  const history = safeMessages.slice(0, -1).map((m) => ({
    role: m?.role === 'user' ? 'user' : 'assistant',
    content: String(m?.content || ''),
  }));

  const intent = await extractTripIntentWithGemini({
    text: rawText,
    history,
    attachments: msgAttachments,
    apiKey,
    fetchImpl,
  });

  const hasRoutableTrip =
    intent.isQuoteRequest &&
    (intent.stops.length > 0 || intent.tripCategory === 'local' || intent.tripCategory === 'airport');

  if (!hasRoutableTrip) {
    return { handled: false, intent };
  }

  const quotes = await calculateUnifiedQuoteOptions(
    { ...intent, offlineOnly },
    null
  );

  if (!Array.isArray(quotes) || quotes.length === 0) {
    return { handled: false, intent };
  }

  const reply =
    mode === 'admin_copilot'
      ? formatAdminCopilotQuoteResponse(quotes, { quoteRefId })
      : `\`\`\`text\n${formatWhatsAppQuote(quotes, { quoteRefId })}\n\`\`\``;

  return {
    handled: true,
    reply,
    quotes,
    intent,
    source: 'unified_quote_engine',
  };
}
