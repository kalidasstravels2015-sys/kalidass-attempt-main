/**
 * Zero-AI, 0ms Deterministic Fast-Dispatch Utilities
 * 1. Admin session detection (for admin-only website quick-send bar)
 * 2. 1-Box Broker/Driver Paste parser (Indian RTO plates, 10-digit mobiles, car models, driver names)
 * 3. Customer Contact Paste parser (vCard + Name/Phone strings)
 * 4. Google Maps Pin extractor
 * 5. Broker Self-Submit Allotment URL & WhatsApp builder (strictly hides customer fare & phone)
 */

import {
  formatIndianPlateNumber,
  normalizeVehicleCategory
} from '../data/chennaiFleetStandards.js';
import {
  normalizePhoneNumber,
  stripWhatsAppIcons,
  formatShortDate
} from './adminBookingHelper.js';
import { extractCleanLocationAndMap } from './tripSchema.js';

const PIN_KEY = 'kt_admin_pin_verified';
const PIN_REMEMBER_UNTIL_KEY = 'kt_admin_pin_verified_until';

/**
 * Returns true ONLY in the browser when the admin has an active unlocked /admin session.
 * Matches CleanOperationsDesk.jsx unlock storage (localStorage kt_admin_pin_verified_until + sessionStorage kt_admin_pin_verified).
 * Public website visitors always get false (zero UI footprint).
 */
export function isAdminSessionActive() {
  if (typeof window === 'undefined') return false;
  try {
    const until = Number(window.localStorage?.getItem(PIN_REMEMBER_UNTIL_KEY) || 0);
    if (until > Date.now()) return true;
    if (window.sessionStorage?.getItem(PIN_KEY) === 'true') return true;
    if (window.localStorage?.getItem(PIN_KEY) === 'true') {
      if (until > 0 && Date.now() > until) return false;
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

const VALID_INDIAN_STATES =
  'TN|AP|TS|KA|KL|PY|MH|DL|GJ|RJ|UP|MP|WB|HR|PB|CH|OR|OD|BR|JH|CG|UK|HP|JK|GA|AS|TR|ML|MN|MZ|NL|AR|SK|AN|DN|DD|LD|LA';

// Standard RTO plate (e.g. TN 09 DQ 7988, TN09DQ7988, TN-06-Q-9389) or Bharat series (24 BH 1234 AA)
const INDIAN_PLATE_REGEX = new RegExp(
  `\\b((?:${VALID_INDIAN_STATES})[\\s-]*\\d{1,2}[\\s-]*[A-Z]{0,3}[\\s-]*\\d{3,4}|\\d{2}[\\s-]*BH[\\s-]*\\d{4}[\\s-]*[A-Z]{1,2})\\b`,
  'i'
);

const VEHICLE_MATCHERS = [
  { re: /\b(?:innova\s*hycross|hycross)\b/i, model: 'Innova Hycross' },
  { re: /\b(?:innova\s*crysta|crysta)\b/i, model: 'Innova Crysta' },
  { re: /\b(?:toyota\s*innova|innova)\b/i, model: 'Toyota Innova' },
  { re: /\b(?:toyota\s*fortuner|fortuner)\b/i, model: 'Toyota Fortuner' },
  { re: /\b(?:force\s*urbania|urbania)\b/i, model: 'Force Urbania' },
  { re: /\b(?:26[\s-]*(?:seater|s))\b/i, model: '26-Seater Mini Bus AC' },
  { re: /\b(?:25[\s-]*(?:seater|s))\b/i, model: '25-Seater Mini Bus AC' },
  { re: /\b(?:21[\s-]*(?:seater|s))\b/i, model: '21-Seater Mini Bus AC' },
  { re: /\b(?:20[\s-]*(?:seater|s))\b/i, model: 'Tempo Traveller 20-Seater' },
  { re: /\b(?:17[\s-]*(?:seater|s))\b/i, model: 'Tempo Traveller 17-Seater' },
  { re: /\b(?:14[\s-]*(?:seater|s))\b/i, model: 'Tempo Traveller 14-Seater' },
  { re: /\b(?:12[\s-]*(?:seater|s))\b/i, model: 'Tempo Traveller 12-Seater' },
  { re: /\b(?:mini\s*bus|minibus)\b/i, model: '25-Seater Mini Bus AC' },
  { re: /\b(?:tempo\s*traveller|traveller|tempo|tt)\b/i, model: 'Tempo Traveller 12-Seater' },
  { re: /\b(?:kia\s*carens|carens)\b/i, model: 'Kia Carens' },
  { re: /\b(?:maruti\s*xl6|xl6)\b/i, model: 'Maruti XL6' },
  { re: /\b(?:maruti\s*ertiga|ertiga)\b/i, model: 'Maruti Ertiga' },
  { re: /\b(?:mahindra\s*marazzo|marazzo)\b/i, model: 'Mahindra Marazzo' },
  { re: /\b(?:tavera)\b/i, model: 'Chevrolet Tavera' },
  { re: /\b(?:xylo|bolero)\b/i, model: 'Mahindra Xylo / Bolero' },
  { re: /\b(?:swift\s*dzire|dzire|desire)\b/i, model: 'Swift Dzire' },
  { re: /\b(?:toyota\s*etios|etios)\b/i, model: 'Toyota Etios' },
  { re: /\b(?:hyundai\s*aura|aura|xcent)\b/i, model: 'Hyundai Aura / Xcent' },
  { re: /\b(?:honda\s*amaze|amaze)\b/i, model: 'Honda Amaze' },
  { re: /\b(?:tata\s*tigor|tigor|zest)\b/i, model: 'Tata Tigor / Zest' },
  { re: /\b(?:sedan)\b/i, model: 'Swift Dzire' },
  { re: /\b(?:suv|muv)\b/i, model: 'Maruti Ertiga' }
];

const NOISE_WORDS_REGEX =
  /\b(?:driver\s*name|driver|chauffeur|name|vehicle\s*no|vehicle\s*number|vehicle|car\s*no|car\s*number|car|cab\s*no|cab\s*number|cab|reg\s*no|reg|plate|number|no|phone|mobile|mob|ph|contact|call|whatsapp|wa|model|type|ac|non[\s-]?ac|white|silver|black|grey|gray|red|blue|pearl|metallic|new|clean|good|sir|bro|anna|ji|ok|confirm|confirmed|assigned|details|cab\s*details|driver\s*details|attached|owner|acting)\b/gi;

function toTitleCaseName(str) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  // Preserve mixed-case names like "McDonald", normalize ALL CAPS or all lowercase
  const isAllUpper = clean === clean.toUpperCase();
  const isAllLower = clean === clean.toLowerCase();
  if (!isAllUpper && !isAllLower) return clean;
  return clean
    .split(' ')
    .map((word) => {
      if (!word) return '';
      if (word.length <= 2 && /^[a-z]+$/i.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function parseVCard(raw) {
  const s = String(raw || '');
  if (!/BEGIN:VCARD/i.test(s)) return null;
  const fnMatch = s.match(/^FN(?:;[^:]*)?:(.+)$/im);
  const nMatch = s.match(/^N(?:;[^:]*)?:([^;\r\n]*);([^;\r\n]*)/im);
  const telMatch = s.match(/^TEL(?:;[^:]*)?:(.+)$/im);
  const name = fnMatch?.[1]?.trim() || [nMatch?.[2], nMatch?.[1]].filter(Boolean).join(' ').trim();
  const rawTel = telMatch?.[1]?.trim() || '';
  return {
    name: name ? toTitleCaseName(name) : '',
    phone: rawTel ? normalizePhoneNumber(rawTel) : ''
  };
}

/**
 * 0ms deterministic parser for broker/vendor WhatsApp driver messages:
 * e.g. "TN 09 DQ 7988 Manikandan 9840998877 Crysta"
 * or multi-line "Vehicle: TN09DQ7988\nDriver: Manikandan\nMob: +91 98409 98877\nCar: Innova Crysta"
 */
export function parseDriverPasteText(rawText = '') {
  const raw = stripWhatsAppIcons(String(rawText || '')).trim();
  if (!raw) {
    return {
      plate: '',
      phone: '',
      vehicle: '',
      category: '',
      driverName: '',
      hasAny: false
    };
  }

  // Handle pasted vCard cleanly
  const vcard = parseVCard(raw);
  if (vcard && (vcard.name || vcard.phone)) {
    return {
      plate: '',
      phone: vcard.phone.replace(/\D/g, '').slice(-10),
      vehicle: '',
      category: '',
      driverName: vcard.name,
      hasAny: true
    };
  }

  let working = raw;

  // 1. Extract Indian RTO Registration Plate
  let plate = '';
  const plateMatch = working.match(INDIAN_PLATE_REGEX);
  if (plateMatch) {
    plate = formatIndianPlateNumber(plateMatch[1]) || plateMatch[1].toUpperCase().replace(/\s+/g, ' ').trim();
    working = working.replace(plateMatch[0], ' ');
  }

  // 2. Extract 10-digit Indian mobile number (allow spaces/hyphens inside like 98409 98877 or +91-98409-98877)
  let phone = '';
  const phoneRegex = /(?:\+?91[\s.-]*)?([6-9]\d{2}[\s.-]?\d{3}[\s.-]?\d{4}|[6-9]\d{4}[\s.-]?\d{5}|[6-9]\d{9})\b/;
  const phoneMatch = working.match(phoneRegex);
  if (phoneMatch) {
    phone = phoneMatch[1].replace(/\D/g, '').slice(-10);
    working = working.replace(phoneMatch[0], ' ');
  }

  // 3. Extract Vehicle Model
  let vehicle = '';
  for (const matcher of VEHICLE_MATCHERS) {
    const m = working.match(matcher.re);
    if (m) {
      vehicle = matcher.model;
      working = working.replace(matcher.re, ' ');
      break;
    }
  }
  const category = vehicle ? normalizeVehicleCategory(vehicle) : '';

  // 4. Extract Driver Name — first check explicit label like "Driver: Manikandan" on original text
  let driverName = '';
  const explicitNameMatch = raw.match(/(?:driver\s*name|driver|chauffeur|name)\s*[:\-–—]\s*([^\n\r,|/]+)/i);
  if (explicitNameMatch) {
    let candidate = explicitNameMatch[1];
    candidate = candidate.replace(INDIAN_PLATE_REGEX, ' ');
    candidate = candidate.replace(phoneRegex, ' ');
    for (const matcher of VEHICLE_MATCHERS) {
      candidate = candidate.replace(matcher.re, ' ');
    }
    candidate = candidate
      .replace(NOISE_WORDS_REGEX, ' ')
      .replace(/[^A-Za-z.\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (candidate.length >= 2) {
      driverName = toTitleCaseName(candidate);
    }
  }

  // Fallback: clean whatever alphabetic words remain in `working`
  if (!driverName) {
    const cleanedLines = working
      .split(/[\n\r,|/]+/)
      .map((seg) =>
        seg
          .replace(NOISE_WORDS_REGEX, ' ')
          .replace(/[^A-Za-z.\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .filter((seg) => seg.length >= 2 && /[A-Za-z]{2,}/.test(seg));

    if (cleanedLines.length > 0) {
      driverName = toTitleCaseName(cleanedLines[0]);
    }
  }

  const hasAny = Boolean(plate || phone || vehicle || driverName);
  return {
    plate,
    phone,
    vehicle,
    category,
    driverName,
    hasAny
  };
}

/**
 * 0ms deterministic parser for customer contact copy-paste or vCard.
 * Handles "Mr Vincent Manoj +91 98401 23456", "9840123456 Vincent", or international "+1 408 555 1234 John".
 */
export function parseContactPasteText(rawText = '') {
  const raw = stripWhatsAppIcons(String(rawText || '')).trim();
  if (!raw) return { name: '', phone: '', hasAny: false };

  const vcard = parseVCard(raw);
  if (vcard && (vcard.name || vcard.phone)) {
    return { name: vcard.name, phone: vcard.phone, hasAny: true };
  }

  let phone = '';
  let working = raw;

  // Match international (+XX ...) or Indian 10-digit mobile
  const intlMatch = working.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,5}/);
  if (intlMatch) {
    const digits = intlMatch[0].replace(/\D/g, '');
    if (digits.length >= 8 && digits.length <= 15) {
      phone = normalizePhoneNumber(intlMatch[0]);
      working = working.replace(intlMatch[0], ' ');
    }
  }

  const cleanedName = working
    .replace(/\b(?:customer|guest|client|name|phone|mobile|mob|ph|contact|whatsapp|wa)\b/gi, ' ')
    .replace(/[:\-–—|/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const name = cleanedName.length >= 2 ? toTitleCaseName(cleanedName) : '';
  return {
    name,
    phone,
    hasAny: Boolean(name || phone)
  };
}

/**
 * Detects a Google Maps pin/share URL in raw text (e.g. clipboard or Android Share Target).
 */
export function extractMapsPinFromText(rawText = '') {
  const raw = String(rawText || '').trim();
  if (!raw) return { mapUrl: '', cleanAddress: '', hasMap: false };
  const { text, mapUrl, hasExplicitMap } = extractCleanLocationAndMap(raw, '');
  if (hasExplicitMap && mapUrl) {
    return {
      mapUrl,
      cleanAddress: text && text !== mapUrl ? text : '',
      hasMap: true
    };
  }
  return { mapUrl: '', cleanAddress: '', hasMap: false };
}

/**
 * Broker / Vendor Self-Submit Car & Driver Link (Strictly hides customer fare, advance & phone!)
 */
export function buildBrokerAssignUrl(tripId, assignToken, originOverride = '') {
  const origin =
    originOverride ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://kalidasstravels.in');
  const params = new URLSearchParams({
    id: String(tripId || '').trim(),
    k: String(assignToken || '').trim()
  });
  return `${origin.replace(/\/+$/, '')}/trip-assign/?${params.toString()}`;
}

export function buildBrokerAssignLinkWA(trip, assignUrl) {
  const ref = String(trip?.id || '').trim().replace(/^#/, '');
  const dateStr = formatShortDate(trip?.pickupDate);
  const returnStr =
    trip?.returnDate && trip.returnDate !== trip.pickupDate ? ` to ${formatShortDate(trip.returnDate)}` : '';
  const timeStr = trip?.pickupTime || 'ASAP';
  const route = trip?.route || [trip?.pickupLocation, trip?.dropLocation].filter(Boolean).join(' → ') || 'Trip';
  const vehicle = trip?.vehicle || 'Cab';

  return stripWhatsAppIcons(
    [
      `*KALIDASS TRAVELS — CAR ALLOTMENT*`,
      `Ref: #${ref}`,
      `Date: ${dateStr}${returnStr} · ${timeStr}`,
      `Route: ${route}`,
      `Vehicle Needed: ${vehicle}`,
      ``,
      `Please submit Car Number, Driver Name & Mobile using this 10-second link:`,
      assignUrl
    ].join('\n')
  );
}
