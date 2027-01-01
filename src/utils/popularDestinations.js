/**
 * Dynamic Popular Destinations Ranking Engine
 *
 * Uses Exponential Time-Decay + Multi-Signal Weighting over recent orders and fare checks:
 *   Score(d) = Σ w_i * 2^(-age_days(i) / halfLifeDays)
 *
 * - Confirmed bookings (dispatch_trips): w = 5.0
 * - Website fare calculations (rd_calculations): w = 1.0 (deduplicated per route/day spam)
 * - Half-life: 14 days (recent surges like Yelagiri / Yercaud climb within days and fade naturally)
 * - Lookback window: 45 days
 * - Guardrails: Evergreen anchors (Tirupati, Pondicherry) remain available alongside the top 4
 *   trending destinations, and any unfilled slots backfill from DEFAULT_POPULAR_DESTINATIONS.
 */

export const DEFAULT_POPULAR_DESTINATIONS = [
  'Tirupati',
  'Kanchipuram',
  'Pondicherry',
  'Mahabalipuram',
  'Kumbakonam',
  'Bangalore'
];

export const EVERGREEN_ANCHORS = ['Tirupati', 'Pondicherry'];

export const DEFAULT_RANKING_CONFIG = {
  limit: 6,
  halfLifeDays: 14,
  lookbackDays: 45,
  bookingWeight: 5.0,
  calculationWeight: 1.0,
  anchors: EVERGREEN_ANCHORS
};

const INTERNAL_TRIP_IDS = new Set(['__KT_OFFICE_QR__', '__KT_QUOTE_VAULT__']);

const EXCLUDED_TERMS = [
  'chennai',
  'airport',
  'meenambakkam',
  'tirusulam',
  'local sightseeing',
  'local package',
  'local rental',
  'hourly',
  'city ride',
  'medavakkam',
  'velachery',
  'anna nagar',
  't nagar',
  't. nagar',
  'tambaram',
  'guindy',
  'porur',
  'sholinganallur',
  'perungudi',
  'adyar',
  'mylapore',
  'vadapalani',
  'chromepet',
  'pallavaram',
  'omr',
  'ecr',
  'avadi',
  'ambattur',
  'egmore',
  'central railway',
  'koyambedu',
  'cmbt',
  'kilambakkam',
  'kcbt',
  'n/a',
  'unknown',
  'test',
  'demo',
  'website',
  'acting driver'
];

// Order matters: more specific multi-word patterns first
const DESTINATION_ALIASES = [
  { pattern: /\b(yelagiri|elagiri)\b/i, label: 'Yelagiri' },
  { pattern: /\b(yercaud|shevaroy)\b/i, label: 'Yercaud' },
  { pattern: /\b(tirupati|thirupathi|tirupathi|tirumala|balaji\s*temple)\b/i, label: 'Tirupati' },
  { pattern: /\b(pondicherry|puducherry|pondy|auroville)\b/i, label: 'Pondicherry' },
  { pattern: /\b(kanchipuram|kancheepuram|kanchi)\b/i, label: 'Kanchipuram' },
  { pattern: /\b(mahabalipuram|mamallapuram)\b/i, label: 'Mahabalipuram' },
  { pattern: /\b(kumbakonam|navagraha|swamimalai)\b/i, label: 'Kumbakonam' },
  { pattern: /\b(bangalore|bengaluru|electronic\s*city|whitefield)\b/i, label: 'Bangalore' },
  { pattern: /\b(thiruvannamalai|tiruvannamalai|arunachalam|annamalaiyar)\b/i, label: 'Thiruvannamalai' },
  { pattern: /\b(vellore|sripuram|golden\s*temple|cmc\s*vellore|katpadi)\b/i, label: 'Vellore' },
  { pattern: /\b(hogenakkal|hogenakal)\b/i, label: 'Hogenakkal' },
  { pattern: /\b(kodaikanal|kodai)\b/i, label: 'Kodaikanal' },
  { pattern: /\b(ooty|udhagamandalam|coonoor|nilgiris)\b/i, label: 'Ooty' },
  { pattern: /\b(madurai)\b/i, label: 'Madurai' },
  { pattern: /\b(rameswaram|rameshwaram|dhanushkodi)\b/i, label: 'Rameswaram' },
  { pattern: /\b(kanyakumari|kanniyakumari)\b/i, label: 'Kanyakumari' },
  { pattern: /\b(velankanni|vailankanni)\b/i, label: 'Velankanni' },
  { pattern: /\b(chidambaram|pichavaram)\b/i, label: 'Chidambaram' },
  { pattern: /\b(trichy|tiruchirappalli|tiruchirapalli|srirangam)\b/i, label: 'Trichy' },
  { pattern: /\b(thanjavur|tanjore)\b/i, label: 'Thanjavur' },
  { pattern: /\b(coimbatore|kovai|adiyogi|isha\s*yoga)\b/i, label: 'Coimbatore' },
  { pattern: /\b(salem)\b/i, label: 'Salem' },
  { pattern: /\b(mysore|mysuru)\b/i, label: 'Mysore' },
  { pattern: /\b(coorg|madikeri|kodagu)\b/i, label: 'Coorg' },
  { pattern: /\b(munnar)\b/i, label: 'Munnar' },
  { pattern: /\b(wayanad)\b/i, label: 'Wayanad' },
  { pattern: /\b(sabarimala|pamba|nilakkal)\b/i, label: 'Sabarimala' },
  { pattern: /\b(palani|pazhani)\b/i, label: 'Palani' },
  { pattern: /\b(tiruchendur|thiruchendur)\b/i, label: 'Tiruchendur' },
  { pattern: /\b(srikalahasti|kalahasti)\b/i, label: 'Srikalahasti' },
  { pattern: /\b(tiruttani|thiruttani)\b/i, label: 'Tiruttani' },
  { pattern: /\b(kolli\s*hills|kollimalai)\b/i, label: 'Kolli Hills' },
  { pattern: /\b(valparai)\b/i, label: 'Valparai' },
  { pattern: /\b(courtallam|kutralam)\b/i, label: 'Courtallam' },
  { pattern: /\b(megamalai|theni)\b/i, label: 'Megamalai' },
  { pattern: /\b(nellore|sriharikota)\b/i, label: 'Nellore' },
  { pattern: /\b(vijayawada)\b/i, label: 'Vijayawada' },
  { pattern: /\b(hyderabad)\b/i, label: 'Hyderabad' },
  { pattern: /\b(kochi|cochin|ernakulam)\b/i, label: 'Kochi' },
  { pattern: /\b(hosur)\b/i, label: 'Hosur' },
  { pattern: /\b(krishnagiri)\b/i, label: 'Krishnagiri' },
  { pattern: /\b(cuddalore|neyveli)\b/i, label: 'Cuddalore' },
  { pattern: /\b(villupuram|viluppuram)\b/i, label: 'Villupuram' },
  { pattern: /\b(gingee)\b/i, label: 'Gingee' },
  { pattern: /\b(karaikal|thirunallar)\b/i, label: 'Karaikal' },
  { pattern: /\b(nagapattinam)\b/i, label: 'Nagapattinam' },
  { pattern: /\b(tirunelveli)\b/i, label: 'Tirunelveli' },
  { pattern: /\b(thoothukudi|tuticorin)\b/i, label: 'Thoothukudi' },
  { pattern: /\b(erode)\b/i, label: 'Erode' },
  { pattern: /\b(tiruppur|tirupur)\b/i, label: 'Tiruppur' },
  { pattern: /\b(dindigul)\b/i, label: 'Dindigul' },
  { pattern: /\b(karur)\b/i, label: 'Karur' },
  { pattern: /\b(namakkal)\b/i, label: 'Namakkal' },
  { pattern: /\b(dharmapuri)\b/i, label: 'Dharmapuri' },
  { pattern: /\b(ranipet|arcot)\b/i, label: 'Ranipet' },
  { pattern: /\b(tindivanam)\b/i, label: 'Tindivanam' },
  { pattern: /\b(melmaruvathur)\b/i, label: 'Melmaruvathur' },
  { pattern: /\b(sriperumbudur)\b/i, label: 'Sriperumbudur' },
  { pattern: /\b(kanipakam)\b/i, label: 'Kanipakam' },
  { pattern: /\b(chittoor)\b/i, label: 'Chittoor' },
  { pattern: /\b(chikmagalur|chikkamagaluru)\b/i, label: 'Chikmagalur' },
  { pattern: /\b(trivandrum|thiruvananthapuram)\b/i, label: 'Trivandrum' },
  { pattern: /\b(alleppey|alappuzha)\b/i, label: 'Alleppey' }
];

const ADDRESS_NOISE_RE = /\b(road|rd|street|st|nagar|colony|layout|phase|sector|block|flat|floor|apartment|apartments|enclave|avenue|cross|main|junction|signal|hospital|hotel|resort|school|college|mall|park|bus\s*stand|railway|station|terminal|airport|gate|km|hr|hrs|package|local|pickup|drop)\b/i;

function isExcludedSegment(text) {
  const lower = text.toLowerCase().trim();
  if (!lower || lower.length < 3) return true;
  return EXCLUDED_TERMS.some((term) => lower === term || lower.includes(term));
}

function toTitleCase(str) {
  return str
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

/**
 * Extracts one or more canonical outstation destination names from a raw route or drop string.
 * Examples:
 *  - "Yelagiri Hills, Tamil Nadu, India" -> ["Yelagiri"]
 *  - "Chennai → Yelagiri → Yercaud" -> ["Yelagiri", "Yercaud"]
 *  - "Chennai Airport Terminal 2" -> []
 */
export function extractCanonicalDestinations(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return [];

  // Split multi-stop or route strings ("Chennai → Yelagiri → Yercaud", "Chennai to Yercaud", "A / B")
  const rawSegments = rawInput
    .split(/\s*(?:→|->|=>|\bto\b|\+|&|\|)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const results = [];
  const seen = new Set();

  for (const segment of rawSegments) {
    // 1. Check alias dictionary first (handles "Yelagiri Hills, TN", "Tirupati Balaji", etc.)
    let matchedAlias = false;
    for (const { pattern, label } of DESTINATION_ALIASES) {
      if (pattern.test(segment)) {
        if (!seen.has(label)) {
          seen.add(label);
          results.push(label);
        }
        matchedAlias = true;
      }
    }
    if (matchedAlias) continue;

    // 2. Fallback: accept clean 1-2 word outstation city/town names that aren't Chennai/local/address noise
    const primaryPart = segment
      .split(',')[0]
      .replace(/\b\d{6}\b/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim();

    if (!primaryPart || isExcludedSegment(primaryPart)) continue;
    if (ADDRESS_NOISE_RE.test(primaryPart)) continue;
    if (!/^[A-Za-z][A-Za-z\s-]{2,20}$/.test(primaryPart)) continue;

    const words = primaryPart.split(/\s+/).filter(Boolean);
    if (words.length < 1 || words.length > 2) continue;

    const cleanLabel = toTitleCase(primaryPart);
    if (!seen.has(cleanLabel)) {
      seen.add(cleanLabel);
      results.push(cleanLabel);
    }
  }

  return results;
}

export function parseEventTimestamp(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.getTime();
  }
  const str = String(value).trim();
  if (!str) return null;
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? null : parsed;
}

function getTripDestinationText(trip) {
  if (!trip || typeof trip !== 'object') return '';
  const payload = trip.data && typeof trip.data === 'object' ? trip.data : trip;
  const candidates = [
    payload.dropLocation,
    payload.drop,
    payload.destination,
    payload.to,
    payload.route,
    trip.dropLocation,
    trip.drop,
    trip.destination,
    trip.route
  ];
  return candidates.find((c) => typeof c === 'string' && c.trim().length > 0) || '';
}

function getTripCategoryText(trip) {
  const payload = trip?.data && typeof trip.data === 'object' ? trip.data : trip || {};
  return String(payload.tripCategory || payload.tripType || trip?.tripType || '').toLowerCase();
}

function isCancelledTrip(trip) {
  const status = String(
    trip?.manifest_status || trip?.manifestStatus || trip?.data?.manifestStatus || trip?.status || ''
  ).toLowerCase();
  return status.includes('cancel') || status.includes('delete') || status.includes('void');
}

function isNonOutstationTripType(tripTypeStr) {
  const lower = String(tripTypeStr || '').toLowerCase();
  return (
    lower.includes('local') ||
    lower.includes('airport') ||
    lower.includes('hourly') ||
    lower.includes('acting driver')
  );
}

/**
 * Ranks popular outstation destinations using exponential time-decay weighting.
 */
export function rankPopularDestinations({
  trips = [],
  calculations = [],
  now = Date.now(),
  limit = DEFAULT_RANKING_CONFIG.limit,
  halfLifeDays = DEFAULT_RANKING_CONFIG.halfLifeDays,
  lookbackDays = DEFAULT_RANKING_CONFIG.lookbackDays,
  bookingWeight = DEFAULT_RANKING_CONFIG.bookingWeight,
  calculationWeight = DEFAULT_RANKING_CONFIG.calculationWeight,
  anchors = DEFAULT_RANKING_CONFIG.anchors
} = {}) {
  const nowMs = typeof now === 'number' ? now : parseEventTimestamp(now) || Date.now();
  const msPerDay = 86400000;
  const maxAgeMs = lookbackDays * msPerDay;

  const stats = new Map(); // city -> { city, score, bookings, searches }

  const addScore = (city, weight, ageDays, kind) => {
    const safeAgeDays = Math.max(0, ageDays);
    const decay = Math.pow(2, -safeAgeDays / halfLifeDays);
    const points = weight * decay;
    const prev = stats.get(city) || { city, score: 0, bookings: 0, searches: 0 };
    prev.score += points;
    if (kind === 'booking') prev.bookings += 1;
    if (kind === 'search') prev.searches += 1;
    stats.set(city, prev);
  };

  let totalTripsAnalyzed = 0;
  let totalCalculationsAnalyzed = 0;

  // 1. Score confirmed dispatch bookings (highest signal weight)
  for (const trip of Array.isArray(trips) ? trips : []) {
    if (!trip || INTERNAL_TRIP_IDS.has(String(trip.id || ''))) continue;
    if (isCancelledTrip(trip)) continue;
    if (isNonOutstationTripType(getTripCategoryText(trip))) continue;

    const ts =
      parseEventTimestamp(trip.created_at || trip.createdAt || trip.updated_at || trip.updatedAt || trip.pickup_date || trip.pickupDate) ||
      nowMs;
    const ageMs = nowMs - ts;
    if (ageMs > maxAgeMs) continue;

    const destText = getTripDestinationText(trip);
    const cities = extractCanonicalDestinations(destText);
    if (cities.length === 0) continue;

    totalTripsAnalyzed += 1;
    const ageDays = ageMs / msPerDay;
    for (const city of cities) {
      addScore(city, bookingWeight, ageDays, 'booking');
    }
  }

  // 2. Score website fare calculations (early demand signal, deduplicated per city/day/fare)
  const seenCalcKeys = new Set();
  for (const calc of Array.isArray(calculations) ? calculations : []) {
    if (!calc || typeof calc !== 'object') continue;
    const sourcePage = String(calc.source_page || calc.sourcePage || '').toLowerCase();
    if (sourcePage.startsWith('/admin')) continue;

    const tripType = String(calc.trip_type || calc.tripType || '');
    if (isNonOutstationTripType(tripType)) continue;

    const ts = parseEventTimestamp(calc.created_at || calc.createdAt || calc.timestamp);
    if (!ts) continue;
    const ageMs = nowMs - ts;
    if (ageMs > maxAgeMs) continue;

    const dropText = String(calc.drop_location || calc.drop || '');
    const cities = extractCanonicalDestinations(dropText);
    if (cities.length === 0) continue;

    const dayBucket = new Date(ts).toISOString().slice(0, 10);
    const fareBucket = String(calc.estimated_fare ?? calc.estimatedFare ?? '');
    const phoneBucket = String(calc.phone || '');

    totalCalculationsAnalyzed += 1;
    const ageDays = ageMs / msPerDay;
    for (const city of cities) {
      const dedupeKey = `${dayBucket}|${city}|${fareBucket}|${phoneBucket}`;
      if (seenCalcKeys.has(dedupeKey)) continue;
      seenCalcKeys.add(dedupeKey);
      addScore(city, calculationWeight, ageDays, 'search');
    }
  }

  const defaultRankIndex = new Map(DEFAULT_POPULAR_DESTINATIONS.map((c, idx) => [c, idx]));
  const anchorSet = new Set(Array.isArray(anchors) ? anchors : []);

  const compareEntries = (a, b) => {
    if (Math.abs(b.score - a.score) > 1e-6) return b.score - a.score;
    if (b.bookings !== a.bookings) return b.bookings - a.bookings;
    const idxA = defaultRankIndex.has(a.city) ? defaultRankIndex.get(a.city) : 999;
    const idxB = defaultRankIndex.has(b.city) ? defaultRankIndex.get(b.city) : 999;
    if (idxA !== idxB) return idxA - idxB;
    return a.city.localeCompare(b.city);
  };

  // Build selected set:
  // - Guarantee evergreen anchors are present (up to limit)
  // - Fill remaining slots with highest-scoring non-anchor destinations
  // - Backfill any remaining slots from DEFAULT_POPULAR_DESTINATIONS
  const selectedMap = new Map();

  for (const anchor of anchorSet) {
    if (selectedMap.size >= limit) break;
    const entry = stats.get(anchor) || { city: anchor, score: 0, bookings: 0, searches: 0 };
    selectedMap.set(anchor, { ...entry, isAnchor: true });
  }

  const nonAnchorScored = Array.from(stats.values())
    .filter((entry) => !anchorSet.has(entry.city) && entry.score > 0)
    .sort(compareEntries);

  for (const entry of nonAnchorScored) {
    if (selectedMap.size >= limit) break;
    selectedMap.set(entry.city, { ...entry, isAnchor: false });
  }

  for (const fallbackCity of DEFAULT_POPULAR_DESTINATIONS) {
    if (selectedMap.size >= limit) break;
    if (!selectedMap.has(fallbackCity)) {
      const entry = stats.get(fallbackCity) || { city: fallbackCity, score: 0, bookings: 0, searches: 0 };
      selectedMap.set(fallbackCity, { ...entry, isAnchor: anchorSet.has(fallbackCity) });
    }
  }

  // Final ordering: highest live score first (so surging Yelagiri/Yercaud lead the row),
  // preserving default order when scores are tied at 0.
  const ranked = Array.from(selectedMap.values())
    .sort(compareEntries)
    .map((item) => ({
      city: item.city,
      score: Number(item.score.toFixed(2)),
      bookings: item.bookings,
      searches: item.searches,
      isAnchor: Boolean(item.isAnchor)
    }));

  return {
    destinations: ranked.map((r) => r.city),
    ranked,
    meta: {
      algorithm: 'exponential-time-decay-v1',
      halfLifeDays,
      lookbackDays,
      bookingWeight,
      calculationWeight,
      totalTripsAnalyzed,
      totalCalculationsAnalyzed,
      updatedAt: new Date(nowMs).toISOString()
    }
  };
}
