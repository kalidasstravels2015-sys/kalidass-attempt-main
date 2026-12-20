/**
 * Single Canonical Trip Schema (SSOT) for Kalidass Travels
 * Shared across Booking Engines, WhatsApp Quote Parser, PasteQuoteModal,
 * EditTripModal, Dispatch Store, and WhatsApp Message Builders.
 */

export const TRIP_CATEGORY = {
  LOCAL_PACKAGE: 'Local Package',
  OUTSTATION_ROUND: 'Outstation Round Trip',
  OUTSTATION_ONEWAY: 'Outstation One-Way Drop',
  AIRPORT_TRANSFER: 'Airport Transfer',
  TOUR_PACKAGE: 'Tour Package',
  MULTI_DAY_CUSTOM: 'Multi-Day Custom Itinerary',
  ACTING_DRIVER: 'Acting Driver'
};

export const TRIP_CATEGORY_OPTIONS = [
  TRIP_CATEGORY.LOCAL_PACKAGE,
  TRIP_CATEGORY.OUTSTATION_ROUND,
  TRIP_CATEGORY.OUTSTATION_ONEWAY,
  TRIP_CATEGORY.AIRPORT_TRANSFER,
  TRIP_CATEGORY.TOUR_PACKAGE,
  TRIP_CATEGORY.MULTI_DAY_CUSTOM,
  TRIP_CATEGORY.ACTING_DRIVER
];

export const LOCAL_PACKAGE_PRESETS = [
  { id: '4hr_40km', key: 'local_4hr_pkg', label: '4 Hr / 40 km', hrs: 4, km: 40 },
  { id: '5hr_50km', key: 'local_5hr_pkg', label: '5 Hr / 50 km', hrs: 5, km: 50 },
  { id: '8hr_80km', key: 'local_8hr_pkg', label: '8 Hr / 80 km', hrs: 8, km: 80 },
  { id: '10hr_100km', key: 'local_10hr_pkg', label: '10 Hr / 100 km', hrs: 10, km: 100 },
  { id: '12hr_120km', key: 'local_12hr_pkg', label: '12 Hr / 120 km', hrs: 12, km: 120 }
];

const MAPS_URL_REGEX = /(https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.com|www\.google\.com\/maps)[^\s)]*)/i;

/**
 * Normalizes any legacy or shorthand trip category into the canonical enum.
 */
export function normalizeTripCategory(raw, hints = {}) {
  const s = String(raw || '').trim().toLowerCase();
  if (
    s === 'local' ||
    s === 'local package' ||
    s === 'local chennai rental' ||
    s === 'local rental' ||
    s === 'chennai local' ||
    s === 'city hourly' ||
    s === 'hourly rental' ||
    /\blocal\b/.test(s)
  ) {
    return TRIP_CATEGORY.LOCAL_PACKAGE;
  }
  if (s.includes('one-way') || s.includes('one way') || s === 'oneway' || s.includes('drop only')) {
    return TRIP_CATEGORY.OUTSTATION_ONEWAY;
  }
  if (s.includes('airport')) {
    return TRIP_CATEGORY.AIRPORT_TRANSFER;
  }
  if (s.includes('multi-day') || s.includes('multi day') || s.includes('custom itinerary')) {
    return TRIP_CATEGORY.MULTI_DAY_CUSTOM;
  }
  if (s.includes('tour') || s.includes('temple') || s.includes('pilgrimage')) {
    return TRIP_CATEGORY.TOUR_PACKAGE;
  }
  if (s.includes('acting driver') || s.includes('call driver')) {
    return TRIP_CATEGORY.ACTING_DRIVER;
  }
  if (s.includes('round') || s.includes('outstation')) {
    return TRIP_CATEGORY.OUTSTATION_ROUND;
  }

  // Fallback inference from structured fields when category is missing
  if (Number(hints.includedHrs) > 0 || Number(hints.extraHrRate) > 0) {
    return TRIP_CATEGORY.LOCAL_PACKAGE;
  }
  if (hints.flightNumber || hints.terminal) {
    return TRIP_CATEGORY.AIRPORT_TRANSFER;
  }
  if (Array.isArray(hints.dayPlan) && hints.dayPlan.length >= 2) {
    return TRIP_CATEGORY.MULTI_DAY_CUSTOM;
  }
  if (hints.tourKey) {
    return TRIP_CATEGORY.TOUR_PACKAGE;
  }

  return '';
}

export function isLocalPackageTrip(trip) {
  if (!trip) return false;
  const cat = normalizeTripCategory(trip.tripCategory, trip);
  if (cat === TRIP_CATEGORY.LOCAL_PACKAGE) return true;
  if (Number(trip.includedHrs) > 0 && Number(trip.extraHrRate) > 0 && !isAirportTrip(trip)) return true;
  return false;
}

export function isAirportTrip(trip) {
  if (!trip) return false;
  const cat = String(trip.tripCategory || '').toLowerCase();
  if (cat.includes('airport')) return true;
  return Boolean(trip.flightNumber || trip.terminal || trip.airportDirection);
}

/**
 * Formats canonical local package label, e.g. "5 Hr / 50 km".
 */
export function formatLocalPackageLabel(trip) {
  if (!trip) return '';
  if (Number(trip.includedHrs) > 0 && Number(trip.includedKm) > 0) {
    return `${Number(trip.includedHrs)} Hr / ${Number(trip.includedKm)} km`;
  }
  if (trip.packageLabel) {
    return String(trip.packageLabel)
      .replace(/\b(\d{1,2})\s*(?:hrs?|hours?|h)\s*(?:\/|&)\s*(\d{2,3})\s*(?:kms?|km)\b/i, '$1 Hr / $2 km')
      .trim();
  }
  return '';
}

/**
 * Extracts clean text + explicit Google Maps URL from a raw pickup string or separate mapUrl field.
 */
export function extractCleanLocationAndMap(rawLocation = '', explicitMapUrl = '') {
  const loc = String(rawLocation || '').trim();
  const explicit = String(explicitMapUrl || '').trim();
  const urlMatch = loc.match(MAPS_URL_REGEX);

  if (urlMatch) {
    const mapUrl = explicit || urlMatch[1];
    const cleaned = loc.replace(urlMatch[0], '').replace(/[(),]+/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      text: cleaned || 'Google Maps Pin',
      mapUrl,
      hasExplicitMap: true
    };
  }

  if (explicit) {
    return {
      text: loc || 'Google Maps Pin',
      mapUrl: explicit,
      hasExplicitMap: true
    };
  }

  return {
    text: loc,
    mapUrl: '',
    hasExplicitMap: false
  };
}

/**
 * Computes a clean, never-corrupted route or trip headline.
 * - Local Package: "Local: 5 Hr / 50 km" (never "https://maps... -> Outstation Round Trip")
 * - Outstation/Airport/Tour: clean "Pickup → Drop" without raw Google Maps URLs or duplicate origin.
 */
export function formatTripRouteDisplay(trip) {
  if (!trip) return '';
  if (isLocalPackageTrip(trip)) {
    const pkg = formatLocalPackageLabel(trip);
    return pkg ? `Local: ${pkg}` : 'Local Package';
  }

  const cleanPickup = extractCleanLocationAndMap(trip.pickupLocation, trip.pickupMapUrl).text;
  const rawDrop = String(trip.dropLocation || '').trim();
  const cleanDrop = rawDrop.replace(MAPS_URL_REGEX, '').trim();

  // Guard against legacy corrupted drops where tripCategory leaked into dropLocation
  const isLegacyCorruptedDrop =
    !cleanDrop ||
    /^outstation\s*round\s*trip$/i.test(cleanDrop) ||
    /^outstation\s*one[\s-]?way\s*drop$/i.test(cleanDrop) ||
    /^local\s*(?:package|chennai\s*rental)$/i.test(cleanDrop);

  if (!isLegacyCorruptedDrop) {
    // Avoid duplicating origin if drop already contains an arrow (e.g. "Chennai -> Tirupati")
    if (/(?:->|→|⇄|↔)/.test(cleanDrop)) {
      return cleanDrop.replace(/\s*->\s*/g, ' → ');
    }
    const isGenericPin = !cleanPickup || /^google\s*maps\s*pin$/i.test(cleanPickup) || /^chennai\s*\(location\s*pending\)$/i.test(cleanPickup);
    if (isGenericPin) return cleanDrop;
    if (cleanPickup.toLowerCase() === cleanDrop.toLowerCase()) return cleanDrop;
    return `${cleanPickup} → ${cleanDrop}`;
  }

  const rawRoute = String(trip.route || '').replace(MAPS_URL_REGEX, '').replace(/\s*->\s*/g, ' → ').trim();
  if (rawRoute && !/^→/.test(rawRoute) && !/→\s*$/.test(rawRoute)) {
    return rawRoute;
  }
  return cleanDrop || cleanPickup || 'Chennai';
}

/**
 * Returns a clean, canonical route string for storage/display without raw URLs.
 */
export function buildCanonicalRouteString(trip) {
  if (!trip) return '';
  if (isLocalPackageTrip(trip)) {
    const pkg = formatLocalPackageLabel(trip);
    return pkg ? `Local Package (${pkg})` : 'Local Package';
  }
  return formatTripRouteDisplay(trip);
}

/**
 * Suggests the standard refundable advance based on vehicle class (₹500 cars, ₹1,000 Tempo/Urbania/Mini Bus).
 */
export function getStandardAdvanceForVehicle(vehicle = '') {
  const v = String(vehicle || '').toLowerCase();
  if (/\b(?:tempo|traveller|urbania|mini\s*bus|minibus|coach|volvo|12|14|16|17|18|20|21|25|26|32|45)\b/i.test(v)) {
    return 1000;
  }
  return 500;
}
