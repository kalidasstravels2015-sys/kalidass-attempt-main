// Fast offline parser for 5-second spoken / rough call notes on Android.
// Example inputs:
//   "Ramesh 9840123456 tomorrow 5am Velachery to Tirupati Innova 1 day 8500"
//   "Priya 98401 11223 today 7:30 pm Airport pickup to OMR Sedan 1200 advance paid"
//   "Karthik 9003123456 friday 6am Tambaram to Pondicherry 12 seater tempo 2 days 16500"

import {
  getTodayIsoIST,
  addDaysToIsoDate,
  normalizePhoneNumber,
  formatShortDate
} from './adminBookingHelper.js';
import {
  TRIP_CATEGORY,
  getStandardAdvanceForVehicle,
  buildCanonicalRouteString
} from './tripSchema.js';

const KNOWN_DESTINATIONS = [
  'Tirupati', 'Tirumala', 'Pondicherry', 'Puducherry', 'Vellore', 'CMC Vellore',
  'Thiruvannamalai', 'Tiruvannamalai', 'Kanchipuram', 'Mahabalipuram', 'Mamallapuram',
  'Rameswaram', 'Sabarimala', 'Kumbakonam', 'Navagraha', 'Chidambaram', 'Velankanni',
  'Srikalahasti', 'Kanipakam', 'Bangalore', 'Bengaluru', 'Coimbatore', 'Madurai',
  'Trichy', 'Tiruchirappalli', 'Salem', 'Erode', 'Hosur', 'Ooty', 'Kodaikanal',
  'Munnar', 'Coorg', 'Yelagiri', 'Yercaud', 'Kanyakumari', 'Thanjavur', 'Tanjore',
  'Neyveli', 'Cuddalore', 'Villupuram', 'Kallakurichi', 'Nellore', 'Vijayawada',
  'Hyderabad', 'Chennai Airport', 'Airport', 'MAA', 'Central', 'Egmore', 'Koyambedu',
  'Kilambakkam'
];

const WEEKDAYS = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6
};

const MONTHS = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12'
};

function titleCase(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function getNextWeekdayIso(todayIso, targetDay) {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const currentDay = dt.getUTCDay();
  let diff = (targetDay - currentDay + 7) % 7;
  if (diff === 0) diff = 7;
  return addDaysToIsoDate(todayIso, diff);
}

function formatTime12h(hours, minutes = 0) {
  const h = Number(hours);
  const m = Number(minutes) || 0;
  if (!Number.isFinite(h) || h < 0 || h > 23 || m < 0 || m > 59) return '';
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function extractVehicleFromVoice(text) {
  const s = String(text || '');
  if (/\burbania\b/i.test(s)) return 'Force Urbania (16 Seats)';
  if (/\b(?:26|25|21)\s*(?:seater|s\b|seat)?\s*(?:mini\s*bus|bus)?\b|\bmini\s*bus\b/i.test(s)) {
    return '26-Seater Mini Bus';
  }
  if (/\b20\s*(?:seater|s\b|seat)\b/i.test(s)) return 'Tempo Traveller (20 Seats)';
  if (/\b17\s*(?:seater|s\b|seat)\b/i.test(s)) return 'Tempo Traveller (17 Seats)';
  if (/\b14\s*(?:seater|s\b|seat)\b/i.test(s)) return 'Tempo Traveller (14 Seats)';
  if (/\b12\s*(?:seater|s\b|seat)\b|\btempo\b|\btraveller\b|\btraveler\b/i.test(s)) {
    return 'Tempo Traveller (12 Seats)';
  }
  if (/\bhycross\b/i.test(s)) return 'Innova Hycross';
  if (/\bcrysta\b/i.test(s)) return 'Innova Crysta';
  if (/\binnova\b/i.test(s)) return 'Toyota Innova';
  if (/\bcarens\b/i.test(s)) return 'Kia Carens';
  if (/\bertiga\b|\bxl6\b|\bsuv\b|\b6\s*seater\b/i.test(s)) return 'Maruti Ertiga';
  if (/\betios\b/i.test(s)) return 'Toyota Etios';
  if (/\bdzire\b|\bdesire\b|\bswift\b|\bsedan\b|\b4\s*seater\b/i.test(s)) return 'Swift Dzire (Sedan)';
  if (/\bacting\s*driver\b|\bdriver\s*only\b/i.test(s)) return 'Acting Driver';
  return 'Swift Dzire (Sedan)';
}

export function extractDateFromVoice(text, todayIso = getTodayIsoIST(0)) {
  const s = String(text || '');
  const lower = s.toLowerCase();

  if (/\b(?:day\s*after\s*tomorrow|day\s*after|naalaiku\s*marunaal)\b/i.test(lower)) {
    return addDaysToIsoDate(todayIso, 2);
  }
  if (/\b(?:tomorrow|tmrw|tmr|tommorow|nalai|naalai|naleiku|naalaiku)\b/i.test(lower)) {
    return addDaysToIsoDate(todayIso, 1);
  }
  if (/\b(?:today|tonight|now|iniki|innaiku)\b/i.test(lower)) {
    return todayIso;
  }

  // Explicit DD/MM or DD-MM
  const dmy = s.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (dmy) {
    const dd = Number(dmy[1]);
    const mm = Number(dmy[2]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      const year = dmy[3]
        ? dmy[3].length === 2
          ? `20${dmy[3]}`
          : dmy[3]
        : todayIso.slice(0, 4);
      return `${year}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }

  // Natural "15 Jan" or "Jan 15"
  const dMon = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/i);
  if (dMon) {
    const dd = String(Number(dMon[1])).padStart(2, '0');
    const mm = MONTHS[dMon[2].toLowerCase()];
    if (mm) return `${todayIso.slice(0, 4)}-${mm}-${dd}`;
  }
  const monD = s.match(/\b(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i);
  if (monD) {
    const mm = MONTHS[monD[1].toLowerCase()];
    const dd = String(Number(monD[2])).padStart(2, '0');
    if (mm) return `${todayIso.slice(0, 4)}-${mm}-${dd}`;
  }

  // Weekday ("friday", "sunday", etc.)
  const wdMatch = lower.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thurs|fri|sat)\b/);
  if (wdMatch && WEEKDAYS[wdMatch[1]] !== undefined) {
    return getNextWeekdayIso(todayIso, WEEKDAYS[wdMatch[1]]);
  }

  return addDaysToIsoDate(todayIso, 1);
}

export function extractTimeFromVoice(text) {
  const s = String(text || '');

  // Standard 5am, 5:30 pm, 5 30 am, 10.30am
  const ampm = s.match(/\b(\d{1,2})(?:[:.\s](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = ampm[2] ? Number(ampm[2]) : 0;
    const isPm = /^p/i.test(ampm[3]);
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (isPm && h !== 12) h += 12;
      if (!isPm && h === 12) h = 0;
      return formatTime12h(h, m);
    }
  }

  // Spoken period + hour: "morning 5", "evening 6:30", "night 10", "afternoon 2"
  const periodFirst = s.match(/\b(early\s*morning|morning|afternoon|evening|night)\s*(?:at\s*)?(\d{1,2})(?:[:.](\d{2}))?\b/i);
  if (periodFirst) {
    const p = periodFirst[1].toLowerCase();
    let h = Number(periodFirst[2]);
    const m = periodFirst[3] ? Number(periodFirst[3]) : 0;
    if (h >= 1 && h <= 12) {
      if ((p === 'afternoon' || p === 'evening' || p === 'night') && h !== 12) h += 12;
      if (p.includes('morning') && h === 12) h = 0;
      return formatTime12h(h, m);
    }
  }

  // 24-hour HH:MM
  const h24 = s.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (h24) {
    return formatTime12h(Number(h24[1]), Number(h24[2]));
  }

  return '06:00 AM';
}

export function extractPhoneFromVoice(text) {
  const s = String(text || '');
  // Match 10 digits even with spaces/hyphens (common when speaking digits on Android)
  const spaced = s.match(/(?:\+?91[\s\-]*)?([6-9](?:[\s\-]?\d){9})\b/);
  if (spaced) {
    return normalizePhoneNumber(spaced[1].replace(/\D/g, ''));
  }
  return '';
}

export function extractFareAndAdvance(text, vehicle) {
  const s = String(text || '');
  // Remove phone numbers first so digits inside phone numbers aren't mistaken for fare
  const withoutPhone = s.replace(/(?:\+?91[\s\-]*)?[6-9](?:[\s\-]?\d){9}\b/g, ' ');
  // Remove dates like 15/01/2026 or 2026
  const cleaned = withoutPhone
    .replace(/\b20\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/g, ' ');

  let fare = 0;
  // Explicit currency or fare keyword: "rs 8500", "₹8,500", "fare 6500", "8500 rupees", "8.5k"
  const kMatch = cleaned.match(/\b(\d{1,2}(?:\.\d)?)\s*k\b/i);
  const explicitFare = cleaned.match(/(?:₹|rs\.?|inr|fare|rate|total|quote|amount|price|for)\s*[:\-]?\s*([\d,]{3,6})\b/i)
    || cleaned.match(/\b([\d,]{3,6})\s*(?:rs\.?|rupees?|inr|only)\b/i);

  if (explicitFare) {
    fare = parseInt(explicitFare[1].replace(/,/g, ''), 10) || 0;
  } else if (kMatch) {
    fare = Math.round(parseFloat(kMatch[1]) * 1000);
  } else {
    // Fallback: standalone 4-5 digit number (₹1,000 – ₹99,999) not followed by km/seater/hr/am/pm
    const nums = [...cleaned.matchAll(/\b(\d{4,5})\b(?!\s*(?:km|kms|seater|seat|hr|hrs|hour|am|pm))/gi)];
    if (nums.length > 0) {
      // Pick the largest plausible fare (in case both advance 1000 and fare 8500 are spoken)
      const candidates = nums
        .map((m) => parseInt(m[1], 10))
        .filter((n) => n >= 800 && n <= 150000);
      if (candidates.length > 0) {
        fare = Math.max(...candidates);
      }
    }
  }

  const stdAdvance = getStandardAdvanceForVehicle(vehicle);
  const advPaidFlag = /\b(?:advance\s*paid|adv\s*paid|paid\s*advance|paid\s*adv|confirmed|booked)\b/i.test(s);
  const explicitAdv = cleaned.match(/\b(?:adv(?:ance)?\s*(?:paid)?|paid)\s*[:\-]?\s*₹?\s*([\d,]{3,5})\b/i);
  const advanceAmount = advPaidFlag
    ? (explicitAdv ? parseInt(explicitAdv[1].replace(/,/g, ''), 10) || stdAdvance : stdAdvance)
    : 0;

  return {
    agreedRate: fare,
    suggestedAdvance: stdAdvance,
    advance: advanceAmount,
    advancePaid: advPaidFlag
  };
}

export function extractRouteFromVoice(text) {
  const s = String(text || '').trim();
  let pickup = '';
  let drop = '';

  // Pattern 1: "<Pickup> to <Drop>" stopping before vehicle/day/fare/time keywords
  const stopBoundary = '(?=\\s+(?:innova|crysta|hycross|ertiga|xl6|carens|sedan|dzire|desire|swift|etios|tempo|traveller|urbania|mini\\s*bus|bus|acting|12|14|17|20|26|\\d+\\s*days?|\\d+\\s*d\\b|one\\s*way|round\\s*trip|drop\\s*only|rs\\.?|₹|\\d{4,5}\\b|advance|adv\\b|paid|pending)|[,.]|$)';
  const toRegex = new RegExp(`(?:from\\s+)?([A-Za-z][A-Za-z\\s]{1,28}?)\\s+(?:to|->|➔)\\s+([A-Za-z][A-Za-z\\s]{1,28}?)${stopBoundary}`, 'i');
  const m = s.match(toRegex);

  if (m) {
    let rawPickup = m[1].trim();
    // Strip leading time/date/name noise from pickup
    rawPickup = rawPickup
      .replace(/^.*\b(?:today|tomorrow|tmrw|tmr|nalai|naalai|morning|evening|night|afternoon|am|pm|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b\s*/i, '')
      .replace(/^.*\b\d{1,2}(?::\d{2})?\s*/, '')
      .trim();
    pickup = titleCase(rawPickup);
    drop = titleCase(m[2].trim());
  }

  // Pattern 2: Known destination mentioned without explicit "to"
  if (!drop) {
    for (const dest of KNOWN_DESTINATIONS) {
      const re = new RegExp(`\\b${dest.replace(/\s+/g, '\\s+')}\\b`, 'i');
      if (re.test(s)) {
        if (/airport|maa/i.test(dest) && /pickup/i.test(s)) {
          pickup = 'Chennai Airport (MAA)';
        } else if (!drop) {
          drop = dest;
        }
      }
    }
  }

  if (!pickup) pickup = 'Chennai';
  if (!drop && /local|hourly|4\s*hr|8\s*hr/i.test(s)) drop = 'Chennai Local';

  return { pickup, drop };
}

export function extractNameFromVoice(text, phone) {
  let s = String(text || '').trim();
  if (!s) return '';

  // Explicit "name Ramesh" / "customer Ramesh" / "guest Ramesh"
  const explicit = s.match(/\b(?:name|customer|guest|client|caller)\s*[:\-]?\s*([A-Za-z][A-Za-z\s]{1,24}?)(?=\s+(?:\d|today|tomorrow|from|to|innova|ertiga|sedan|dzire|tempo|airport)|[,.]|$)/i);
  if (explicit) return titleCase(explicit[1]);

  // If phone is present, take 1-2 leading words before the phone number (if they look like a name)
  if (phone) {
    const firstPhoneIdx = s.search(/(?:\+?91[\s\-]*)?[6-9](?:[\s\-]?\d){9}/);
    if (firstPhoneIdx > 1) {
      const before = s.slice(0, firstPhoneIdx).replace(/[^\w\s]/g, ' ').trim();
      const words = before.split(/\s+/).filter(Boolean);
      const nonName = /^(today|tomorrow|tmrw|from|to|chennai|airport|pickup|drop|need|want|book|booking|cab|car|taxi|innova|ertiga|sedan|tempo|sir|madam|call|from)$/i;
      const cleanWords = words.filter((w) => !nonName.test(w) && /^[A-Za-z]+$/.test(w));
      if (cleanWords.length >= 1 && cleanWords.length <= 3) {
        return titleCase(cleanWords.join(' '));
      }
    }
  }

  // Fallback: first 1-2 words if followed by date/time/from
  const lead = s.match(/^([A-Za-z]{2,16}(?:\s+[A-Za-z]{2,16})?)\s+(?:today|tomorrow|tmrw|friday|saturday|sunday|monday|tuesday|wednesday|thursday|\d{1,2}\s*(?:am|pm))/i);
  if (lead) {
    const candidate = lead[1].trim();
    if (!/^(airport|pickup|drop|chennai|need|book|car|cab|taxi|local|outstation)$/i.test(candidate)) {
      return titleCase(candidate);
    }
  }

  return '';
}

export function extractTripCategoryFromVoice(text, pickup, drop) {
  const s = String(text || '').toLowerCase();
  if (/acting\s*driver|driver\s*only/.test(s)) return TRIP_CATEGORY.ACTING_DRIVER;
  if (/airport\s*pickup|pickup\s*(?:from\s*)?airport/.test(s) || /airport|maa/i.test(pickup)) {
    return TRIP_CATEGORY.AIRPORT_PICKUP;
  }
  if (/airport\s*drop|drop\s*(?:to\s*)?airport/.test(s) || /airport|maa/i.test(drop)) {
    return TRIP_CATEGORY.AIRPORT_DROP;
  }
  if (/local|4\s*hr|8\s*hr|hourly/.test(s)) return TRIP_CATEGORY.LOCAL;
  if (/one\s*way|drop\s*only|single\s*drop/.test(s)) return TRIP_CATEGORY.ONE_WAY;
  return TRIP_CATEGORY.OUTSTATION;
}

export function parseVoiceCallNote(rawText, todayIso = getTodayIsoIST(0)) {
  const text = String(rawText || '').trim();
  const phone = extractPhoneFromVoice(text);
  const vehicle = extractVehicleFromVoice(text);
  const pickupDate = extractDateFromVoice(text, todayIso);
  const pickupTime = extractTimeFromVoice(text);

  const daysMatch = text.match(/\b(\d{1,2})\s*(?:days?|d\b)/i);
  const days = daysMatch ? Math.max(1, Math.min(30, parseInt(daysMatch[1], 10))) : 1;
  const returnDate = days > 1 ? addDaysToIsoDate(pickupDate, days - 1) : pickupDate;

  const { pickup, drop } = extractRouteFromVoice(text);
  const tripCategory = extractTripCategoryFromVoice(text, pickup, drop);
  const customerName = extractNameFromVoice(text, phone);
  const { agreedRate, suggestedAdvance, advance, advancePaid } = extractFareAndAdvance(text, vehicle);

  return {
    customerName,
    phone,
    pickupDate,
    returnDate,
    pickupTime,
    days,
    pickupLocation: pickup,
    dropLocation: drop,
    vehicle,
    tripCategory,
    agreedRate,
    suggestedAdvance,
    advance,
    advancePaid,
    route: buildCanonicalRouteString({ pickupLocation: pickup, dropLocation: drop, tripCategory })
  };
}

/**
 * Clean, cut-and-dried WhatsApp advance request (follows RULES.md §19 & §20).
 */
export function buildQuickAdvanceRequestWA(trip) {
  const vehicle = trip.vehicle || 'Cab';
  const adv = Number(trip.suggestedAdvance) || getStandardAdvanceForVehicle(vehicle) || 500;
  const route = trip.route || [trip.pickupLocation, trip.dropLocation].filter(Boolean).join(' → ') || 'Trip';
  const dateLabel = formatShortDate(trip.pickupDate) || trip.pickupDate || '';
  const fareLine = Number(trip.agreedRate) > 0
    ? `Estimated Fare: ₹${Number(trip.agreedRate).toLocaleString('en-IN')}\n`
    : '';

  return [
    `Kalidass Travels — Booking Summary (#${trip.id || 'NEW'})`,
    ``,
    `Route: ${route}`,
    `Date & Time: ${dateLabel}${trip.pickupTime ? ` at ${trip.pickupTime}` : ''}${Number(trip.days) > 1 ? ` (${trip.days} Days)` : ''}`,
    `Vehicle: ${vehicle}`,
    fareLine.trim(),
    ``,
    `Advance now: ₹${adv.toLocaleString('en-IN')} (UPI: saravn.appu@okhdfcbank — Saravanan K)`,
    `100% deducted from final bill. Fully refundable if cancelled 6+ hours prior.`,
    `Please share the payment screenshot here to confirm your cab.`
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}
