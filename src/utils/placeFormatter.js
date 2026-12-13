/**
 * Shared Google Places & Route Endpoint Formatting Utilities
 * Formats picked places as "Place Name, Area, City" (e.g. "Sri Ayyappa Temple, Perambur, Chennai")
 * so both customers and drivers see the exact landmark and locality instead of street names or door numbers.
 */

const STATE_COUNTRY_REGEX = /^(?:india|tamil nadu|andhra pradesh|karnataka|kerala|puducherry|pondicherry|telangana|maharashtra|delhi|goa)$/i;
const PLUS_CODE_REGEX = /^[A-Z0-9]{4,8}\+[A-Z0-9]{2,}(?:\s|$)/i;
const DOOR_NUMBER_REGEX = /^(?:no\.?\s*)?[\d/\\-]+(?:\s*[A-Za-z])?$/i;

function stripNoiseParts(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .replace(/\b\d{6}\b/g, '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => {
      if (!s) return false;
      if (STATE_COUNTRY_REGEX.test(s)) return false;
      if (PLUS_CODE_REGEX.test(s)) return false;
      return true;
    });
}

function isNoiseName(name) {
  if (!name) return true;
  const trimmed = name.trim();
  if (!trimmed) return true;
  if (PLUS_CODE_REGEX.test(trimmed)) return true;
  if (DOOR_NUMBER_REGEX.test(trimmed)) return true;
  return false;
}

function addUniquePart(list, candidate) {
  if (!candidate) return;
  const clean = candidate.trim();
  if (!clean || isNoiseName(clean) || STATE_COUNTRY_REGEX.test(clean)) return;
  const lower = clean.toLowerCase();
  const exists = list.some((item) => {
    const itemLower = item.toLowerCase();
    return itemLower === lower || itemLower.includes(lower);
  });
  if (!exists) {
    list.push(clean);
  }
}

function getComponent(components, types) {
  if (!Array.isArray(components)) return '';
  for (const type of types) {
    const match = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
    if (match) {
      return (match.long_name || match.longText || match.short_name || '').trim();
    }
  }
  return '';
}

/**
 * Format a Google Places `place` (from Autocomplete.getPlace(), PlacesService.getDetails(), or Geocoder)
 * into a concise, human-readable "Place Name, Area, City" string.
 */
export function formatPickedPlaceName(place, fallback = '') {
  if (!place) return fallback;
  if (typeof place === 'string') return formatRouteEndpoint(place, fallback);

  const rawName = (place.name || '').trim();
  const components = place.address_components;
  const formatted = (place.formatted_address || '').trim();

  let sublocality = getComponent(components, [
    'sublocality_level_1',
    'sublocality',
    'neighborhood',
    'sublocality_level_2',
  ]);
  let city = getComponent(components, ['locality', 'administrative_area_level_3']);

  // Fallback to formatted_address trailing segments if address_components didn't provide area/city
  if (!city && formatted) {
    const parts = stripNoiseParts(formatted);
    if (parts.length >= 2) {
      city = parts[parts.length - 1];
      if (!sublocality && parts.length >= 3) {
        sublocality = parts[parts.length - 2];
      }
    } else if (parts.length === 1) {
      city = parts[0];
    }
  }

  const result = [];
  if (!isNoiseName(rawName)) {
    addUniquePart(result, rawName);
  }
  addUniquePart(result, sublocality);
  addUniquePart(result, city);

  if (result.length > 0) {
    return result.slice(0, 3).join(', ');
  }

  return formatRouteEndpoint(formatted || rawName, fallback);
}

/**
 * Clean a raw or manually typed address string into up to 3 meaningful segments ("Place, Area, City"),
 * stripping PIN codes, Plus Codes, state/country suffixes, and middle street clutter.
 */
export function formatRouteEndpoint(rawAddress, fallback = '') {
  if (!rawAddress || typeof rawAddress !== 'string') return fallback;
  const parts = stripNoiseParts(rawAddress).filter((p) => !isNoiseName(p));
  if (parts.length === 0) return fallback;
  if (parts.length <= 3) return parts.join(', ');

  // Keep the leading place/area and the trailing area + city, dropping middle street lines
  const compact = [];
  addUniquePart(compact, parts[0]);
  addUniquePart(compact, parts[parts.length - 2]);
  addUniquePart(compact, parts[parts.length - 1]);
  return compact.join(', ') || fallback;
}

/**
 * Compact 2-part label ("Place, City") for multi-stop route summaries so WhatsApp headers
 * stay clean and readable instead of dumping sub-ward/street clutter for every stop.
 */
export function formatCompactStopName(rawAddress, fallback = '') {
  if (!rawAddress || typeof rawAddress !== 'string') return fallback;
  const parts = stripNoiseParts(rawAddress).filter((p) => !isNoiseName(p));
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0];

  const compact = [];
  addUniquePart(compact, parts[0]);
  addUniquePart(compact, parts[parts.length - 1]);
  return compact.join(', ') || fallback;
}
