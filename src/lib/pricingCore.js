/**
 * Unified Pricing Core — Kalidass Travels (Single Source of Truth)
 *
 * Shared by:
 *   1. Admin Phone Fast Quote (/admin/fast-quote)
 *   2. Admin AI Copilot (/api/admin/copilot)
 *   3. Website AI Chat (/api/ai-chat)
 *   4. Website Booking Engine (/api/route-distance + client calculator)
 *
 * Invariant:
 *   - 100% of rates come from src/data/tariff_config.json (via tariffConfig.generated.js).
 *   - 100% of distances come from Google Routes API (src/lib/googleRoutes.js) or explicit manual km override.
 *   - Zero hardcoded rates in AI prompts. Zero OSRM/Nominatim guesswork.
 */

import baseTariff from '../data/tariffConfig.generated.js';
import { computeGoogleRoute, detectHillFromText, detectStatesFromText } from './googleRoutes.js';
import { calculateMultiStopToll, buildGoogleMapsMultiStopUrl } from '../utils/routeDistanceAndToll.js';
import { getMultiStatePermitBreakdown, detectDestinationStateCode } from '../utils/masterTariff.js';
import { parseInquiryTextLocally } from '../utils/unifiedQuoteEngine.js';

const DISPLAY_NAMES = {
  'Swift Dzire': 'Swift Dzire AC (4+1)',
  'Toyota Etios': 'Toyota Etios AC (4+1)',
  'Maruti Ertiga': 'Maruti Ertiga AC (6+1)',
  'Kia Carens': 'Kia Carens AC (6+1)',
  'Innova': 'Toyota Innova AC (7+1)',
  'Innova Crysta': 'Toyota Innova Crysta AC (7+1)',
  'Innova Hycross': 'Toyota Innova Hycross AC (6+1)',
  'Tempo Traveller': '12-Seater Tempo Traveller AC',
  '12-Seater Luxury Force Tempo': '12-Seater Tempo Traveller AC',
  '14-Seater Executive Force Tempo': '14-Seater Tempo Traveller AC',
  '17-Seater Executive Force Tempo': '17-Seater Tempo Traveller AC',
  '20-Seater Grand Force Tempo': '20-Seater Tempo Traveller AC',
  '26-Seater Mini Bus / Force Tempo': '26-Seater Mini Bus AC',
  'Force Urbania': 'Force Urbania AC (16+1)',
  'Force Urbania VIP Luxury': 'Force Urbania AC (16+1)',
};

export function getPolicies(tariff = baseTariff) {
  const p = tariff?.policies || baseTariff.policies || {};
  return {
    carAdvance: Number(p.advance) || 500,
    tempoAdvance: Number(p.tempo_advance) || 1000,
    upiId: p.upi_id || 'saravn.appu@okhdfcbank',
    helpline: p.helpline || '+91 89395 39211',
    dispatchDesk: p.dispatch_desk || '+91 90923 03060',
    gstRate: Number(p.gst_rate ?? 0.05),
    gstin: p.gstin || '33COVPM0531D1Z4',
    oneWayMaxSeats: Number(p.one_way_max_seats) || 7,
    freeCancelHours: Number(p.free_cancel_hours) || 6,
  };
}

export function resolveVehicle(vehicleInput = '', paxCount = null, tariff = baseTariff) {
  const vehicles = tariff?.vehicles || baseTariff.vehicles || {};
  const raw = String(vehicleInput || '').trim();
  const low = raw.toLowerCase();

  let key = '';
  if (raw && vehicles[raw]) {
    key = raw;
  } else if (low) {
    if (low.includes('urbania')) key = 'Force Urbania';
    else if (/\b(26|mini\s*bus|minibus|bus)\b/.test(low)) key = '26-Seater Mini Bus / Force Tempo';
    else if (/\b(20|18|19)\s*-?\s*(seater|s\b)/.test(low)) key = '20-Seater Grand Force Tempo';
    else if (/\b(17|16|15)\s*-?\s*(seater|s\b)/.test(low)) key = '17-Seater Executive Force Tempo';
    else if (/\b(14|13)\s*-?\s*(seater|s\b)/.test(low)) key = '14-Seater Executive Force Tempo';
    else if (/\b(tempo|traveller|traveler|12\s*-?\s*seater|12s|tt)\b/.test(low)) key = 'Tempo Traveller';
    else if (low.includes('hycross')) key = 'Innova Hycross';
    else if (low.includes('crysta')) key = 'Innova Crysta';
    else if (low.includes('innova') || low.includes('muv')) key = 'Innova';
    else if (low.includes('carens')) key = 'Kia Carens';
    else if (low.includes('ertiga') || low.includes('xl6') || low.includes('suv')) key = 'Maruti Ertiga';
    else if (low.includes('etios')) key = 'Toyota Etios';
    else if (low.includes('dzire') || low.includes('sedan') || low.includes('cab') || low.includes('car')) key = 'Swift Dzire';
  }

  if (!key) {
    const pax = Number(paxCount) || 0;
    if (pax >= 21) key = '26-Seater Mini Bus / Force Tempo';
    else if (pax >= 18) key = '20-Seater Grand Force Tempo';
    else if (pax >= 15) key = '17-Seater Executive Force Tempo';
    else if (pax >= 13) key = '14-Seater Executive Force Tempo';
    else if (pax >= 8) key = 'Tempo Traveller';
    else if (pax >= 7) key = 'Innova';
    else if (pax >= 5) key = 'Maruti Ertiga';
    else key = 'Swift Dzire';
  }

  const v = vehicles[key] || vehicles['Swift Dzire'];
  const seatsNum = parseInt(String(v.seats || '4'), 10) || 4;
  const isLargeVehicle = seatsNum > 7 || v.category === 'tempo' || v.category === 'coach';

  return {
    key,
    displayName: DISPLAY_NAMES[key] || key,
    category: v.category || 'sedan',
    seats: v.seats || '4+1',
    seatsNum,
    isLargeVehicle,
    oneWayEligible: !isLargeVehicle,
    roundTripRate: Number(v.round_trip_rate) || 14,
    oneWayRate: Number(v.one_way_rate) || 16,
    minKmPerDay: Number(v.min_km_per_day) || 250,
    minDropKm: Number(v.min_drop_km) || 130,
    driverBata: Number(v.driver_bata) || 500,
    extraKmRate: Number(v.extra_km_rate) || Number(v.round_trip_rate) || 15,
    extraHrRate: Number(v.extra_hr_rate) || 150,
    localPackages: {
      4: Number(v.local_4hr_pkg) || 1600,
      5: Number(v.local_5hr_pkg) || 1800,
      8: Number(v.local_8hr_pkg) || 2600,
      10: Number(v.local_10hr_pkg) || 3100,
      12: Number(v.local_12hr_pkg) || 3700,
    },
  };
}

function getPermitEstimate(crossesStates = [], category = 'sedan', days = 1, stops = [], tariff = baseTariff, pyDays = 0) {
  const stopList = Array.isArray(stops) ? stops : [];
  const pyVisitDays = stopList.filter((s) => detectDestinationStateCode(s, tariff) === 'PY').length;
  const mp = getMultiStatePermitBreakdown(crossesStates, category, days, tariff, {
    totalStops: stopList.length,
    pyVisitDays,
    pyDaysOverride: Number(pyDays) || 0,
  });
  return {
    total: mp.totalPermit || 0,
    breakdown: (mp.items || []).map((it) => ({
      state: it.stateCode,
      stateCode: it.stateCode,
      stateName: it.stateName,
      amount: it.statePermit,
      unitRate: it.unitRate,
      multiplier: it.multiplier,
      taxMode: it.taxMode,
      validityDays: it.validityDays,
      verified: it.breakdown?.verified ?? null,
      authority: it.authority || '',
      proratedNote: it.proratedNote || '',
    })),
  };
}

function formatShortPlaceLabel(place = '') {
  const raw = String(place || '').trim();
  if (!raw || !raw.includes(',')) return raw;
  const parts = raw.split(',').map((x) => x.trim()).filter(Boolean);
  if (parts.length <= 2) return raw;
  const meaningful = parts.filter(
    (x) => !/^(?:india|tamil\s*nadu|andhra\s*pradesh|karnataka|kerala|puducherry|telangana|pondicherry)(?:\s+\d{6})?$/i.test(x) && !/^\d{6}$/.test(x)
  );
  if (meaningful.length >= 2) {
    const landmark = meaningful[0];
    const city = meaningful[meaningful.length - 1];
    if (landmark.toLowerCase().includes(city.toLowerCase())) return landmark;
    return `${landmark} (${city})`;
  }
  return meaningful[0] || parts[0];
}

/**
 * Deterministically parses structured booking messages containing From / Via (Stops) / To
 * so multi-stop temple/hotel itineraries never lose intermediate stops or full addresses.
 */
function parseStructuredRouteMessage(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return null;

  const hasFrom = /(?:^|[\n\r]|🏁|📍|\s)\*?From\*?\s*:\*?\s*/i.test(raw);
  const hasTo = /(?:^|[\n\r]|🏁|📍|\s)\*?To\*?\s*:\*?\s*/i.test(raw);
  const hasVia = /\*?Via\s*(?:\(Stops\))?\*?\s*:\*?\s*/i.test(raw);
  if (!hasFrom || (!hasTo && !hasVia)) return null;

  const cleanField = (val) =>
    String(val || '')
      .replace(/^[\s*🏁📍🚕•\-:]+/, '')
      .replace(/[\s*🏁📍]+$/, '')
      .trim();

  // Extract From: up to Via (Stops): or To: or newline
  const fromMatch = raw.match(/(?:^|[\n\r]|🏁|📍|\s)\*?From\*?\s*:\*?\s*([\s\S]+?)(?=(?:\r?\n|\s+(?:🏁\s*)?\*?Via\s*(?:\(Stops\))?\*?\s*:|\s+(?:🏁\s*)?\*?To\*?\s*:|$))/i);
  const origin = cleanField(fromMatch?.[1] || '');

  // Extract Via (Stops): up to To: or newline
  const viaMatch = raw.match(/\*?Via\s*(?:\(Stops\))?\*?\s*:\*?\s*([\s\S]+?)(?=(?:\r?\n\s*(?:🏁\s*)?\*?To\*?\s*:|\s+(?:🏁\s*)?\*?To\*?\s*:|\r?\n\s*\*?(?:Date|Pickup|Vehicle|Trip|Passengers|Pax)\*?\s*:|$))/i);
  const viaStops = viaMatch?.[1]
    ? viaMatch[1]
        .split(/\s*(?:>|➔|→|->|\|)\s*/)
        .map(cleanField)
        .filter((s) => s.length >= 2)
    : [];

  // Extract To: up to next labeled line or end
  const toMatch = raw.match(/(?:^|[\n\r]|🏁|📍|\s)\*?To\*?\s*:\*?\s*([\s\S]+?)(?=(?:\r?\n\s*\*?(?:Date|Pickup|Vehicle|Trip|Passengers|Pax|Via|Return)\*?\s*:|$))/i);
  let rawTo = cleanField(toMatch?.[1] || '');
  // Strip trailing natural-language notes after a sentence boundary (e.g. ". leave at 5:30 am, arrive around 5 pm")
  if (rawTo) {
    const trailingNoteIdx = rawTo.search(/\.\s+(?:leave|leaving|start|starting|depart|departing|pickup|pick\s*up|arrive|arriving|reach|reaching|need|want|looking|we\s+|please|pls|date|on\s+\d|for\s+\d|in\s+(?:a|an|sedan|ertiga|innova|crysta|tempo))/i);
    if (trailingNoteIdx > 4) {
      rawTo = rawTo.slice(0, trailingNoteIdx).trim();
    } else {
      rawTo = rawTo.split(/\r?\n/)[0].replace(/\.\s*$/, '').trim();
    }
  }

  const stops = [...viaStops];
  if (rawTo && rawTo.length >= 2) {
    const lastStop = stops[stops.length - 1] || '';
    if (lastStop.toLowerCase() !== rawTo.toLowerCase()) {
      stops.push(rawTo);
    }
  }

  if (!origin || stops.length === 0) return null;
  return { origin, stops };
}

/**
 * Pure deterministic fare calculation from verified distance (km) + trip parameters.
 */
export function calculateQuoteFromDistance({
  origin = 'Chennai',
  stops = [],
  routeKm = 0,
  days = 1,
  vehicle = 'Swift Dzire',
  paxCount = null,
  tripType = 'round',
  crossesStates = null,
  isHillRoute = null,
  hillDestination = null,
  legs = [],
  durationMinutes = 0,
  googleMapsUrl = '',
  routeSource = 'google_routes',
  gst = false,
  discount = 0,
  localHours = 0,
  pyDays = 0,
  tariff = baseTariff,
} = {}) {
  const policies = getPolicies(tariff);
  const v = resolveVehicle(vehicle, paxCount, tariff);
  const cleanOrigin = String(origin || 'Chennai').trim() || 'Chennai';
  const cleanStops = (Array.isArray(stops) ? stops : [stops]).map((s) => String(s || '').trim()).filter(Boolean);

  // Local hourly package
  if (Number(localHours) > 0) {
    const hrs = [4, 5, 8, 10, 12].includes(Number(localHours)) ? Number(localHours) : 8;
    const includedKm = hrs * 10;
    const baseFare = v.localPackages[hrs] || v.localPackages[8];
    const disc = Math.max(0, Number(discount) || 0);
    const subtotal = Math.max(0, baseFare - disc);
    const gstAmount = gst ? Math.round(subtotal * policies.gstRate) : 0;
    const totalFare = subtotal + gstAmount;
    const advance = v.isLargeVehicle ? policies.tempoAdvance : policies.carAdvance;

    return {
      mode: 'local',
      tripType: 'local',
      origin: cleanOrigin,
      stops: [],
      routeText: `${cleanOrigin} Local (${hrs} Hrs / ${includedKm} Km)`,
      days: 1,
      localHours: hrs,
      includedKm,
      vehicle: v,
      actualKm: includedKm,
      billedKm: includedKm,
      ratePerKm: v.extraKmRate,
      baseFare,
      driverBata: 0,
      hillCharge: 0,
      permitTotal: 0,
      permitBreakdown: [],
      discount: disc,
      subtotal,
      gstIncluded: Boolean(gst),
      gstAmount,
      totalFare,
      advance,
      balance: Math.max(0, totalFare - advance),
      tollsPolicy: 'extra_actuals',
      oneWayForcedToRound: false,
      legs: [],
      durationMinutes: hrs * 60,
      routeSource: 'local_package',
      policies,
    };
  }

  // Outstation (Round Trip or One-Way)
  const requestedOneWay = String(tripType || 'round').toLowerCase().includes('one');
  const oneWayForcedToRound = requestedOneWay && !v.oneWayEligible;
  const effectiveTripType = requestedOneWay && v.oneWayEligible ? 'oneway' : 'round';

  const safeDays = effectiveTripType === 'oneway' ? 1 : Math.max(1, Math.round(Number(days) || 1));
  const actualKm = Math.max(1, Math.round(Number(routeKm) || 0));
  const minKmTotal = effectiveTripType === 'oneway' ? v.minDropKm : safeDays * v.minKmPerDay;
  const billedKm = Math.max(actualKm, minKmTotal);
  const minKmApplied = billedKm > actualKm;

  const ratePerKm = effectiveTripType === 'oneway' ? v.oneWayRate : v.roundTripRate;
  const baseFare = billedKm * ratePerKm;
  const driverBata = safeDays * v.driverBata;

  const allTexts = [cleanOrigin, ...cleanStops];
  const states = Array.isArray(crossesStates) ? crossesStates : detectStatesFromText(allTexts);
  const hillInfo =
    typeof isHillRoute === 'boolean'
      ? { isHillRoute, hillDestination }
      : detectHillFromText(allTexts);

  const hillRates = tariff?.hill_charges?.rates || baseTariff?.hill_charges?.rates || {};
  const hillCharge = hillInfo.isHillRoute ? Number(hillRates[v.category] ?? (v.isLargeVehicle ? 1500 : 500)) : 0;
  const permitInfo = getPermitEstimate(states, v.category, safeDays, cleanStops, tariff, pyDays);
  const cleanLegs = Array.isArray(legs) ? legs : [];
  const tollResult = cleanLegs.length > 0
    ? calculateMultiStopToll({ legs: cleanLegs, vehicleNameOrId: v.key, days: safeDays })
    : { verified: false, exactToll: 0, totalCrossings: 0, plazaCount: 0, tollClassLabel: v.displayName, legBreakdowns: [] };
  const estimatedToll = Number(tollResult?.exactToll) || 0;
  const plazaCount = Number(tollResult?.totalCrossings || tollResult?.plazaCount) || 0;

  // Multi-day & open outstation: tolls, parking & state permits are shown upfront at actuals
  const disc = Math.max(0, Number(discount) || 0);
  const subtotal = Math.max(0, baseFare + driverBata + hillCharge - disc);
  const gstAmount = gst ? Math.round(subtotal * policies.gstRate) : 0;
  const totalFare = subtotal + gstAmount;
  const allInEstimatedTotal = totalFare + estimatedToll + permitInfo.total;
  const advance = v.isLargeVehicle ? policies.tempoAdvance : policies.carAdvance;

  const shortOrigin = formatShortPlaceLabel(cleanOrigin);
  const shortStops = cleanStops.map(formatShortPlaceLabel);
  const compactMapOrigin = shortOrigin.replace(/\s*\(([^)]+)\)$/, ', $1');
  const compactMapStops = shortStops.map((s) => s.replace(/\s*\(([^)]+)\)$/, ', $1'));
  const mapsUrl =
    cleanStops.length > 0
      ? buildGoogleMapsMultiStopUrl(compactMapOrigin, compactMapStops, effectiveTripType)
      : (googleMapsUrl || '');

  const routeChain =
    effectiveTripType === 'round'
      ? [shortOrigin, ...shortStops, shortOrigin].join(' → ')
      : [shortOrigin, ...shortStops].join(' → ');

  return {
    mode: 'outstation',
    tripType: effectiveTripType,
    oneWayForcedToRound,
    origin: cleanOrigin,
    stops: cleanStops,
    routeText: routeChain,
    googleMapsUrl: mapsUrl,
    days: safeDays,
    vehicle: v,
    actualKm,
    minKmTotal,
    billedKm,
    minKmApplied,
    ratePerKm,
    baseFare,
    driverBata,
    hillCharge,
    isHillRoute: hillInfo.isHillRoute,
    hillDestination: hillInfo.hillDestination,
    crossesStates: states,
    permitTotal: permitInfo.total,
    permitBreakdown: permitInfo.breakdown,
    tollResult,
    estimatedToll,
    plazaCount,
    discount: disc,
    subtotal,
    gstIncluded: Boolean(gst),
    gstAmount,
    totalFare,
    allInEstimatedTotal,
    advance,
    balance: Math.max(0, totalFare - advance),
    tollsPolicy: 'extra_actuals',
    legs: cleanLegs,
    durationMinutes: Number(durationMinutes) || 0,
    routeSource,
    policies,
  };
}

/**
 * End-to-end live quote: calls Google Routes API for exact road distance,
 * then runs calculateQuoteFromDistance().
 */
export async function computeLiveGoogleQuote({
  origin = 'Chennai',
  stops = [],
  days = 1,
  vehicle = 'Swift Dzire',
  paxCount = null,
  tripType = 'round',
  gst = false,
  discount = 0,
  overrideKm = 0,
  localHours = 0,
  pyDays = 0,
  apiKey = '',
  env = null,
  tariff = baseTariff,
} = {}) {
  if (Number(localHours) > 0) {
    return calculateQuoteFromDistance({
      origin,
      localHours,
      vehicle,
      paxCount,
      gst,
      discount,
      tariff,
    });
  }

  const v = resolveVehicle(vehicle, paxCount, tariff);
  const requestedOneWay = String(tripType || 'round').toLowerCase().includes('one');
  const effectiveTripType = requestedOneWay && v.oneWayEligible ? 'oneway' : 'round';

  let routeData = null;
  if (Number(overrideKm) > 0) {
    return calculateQuoteFromDistance({
      origin,
      stops,
      routeKm: Number(overrideKm),
      days,
      vehicle: v.key,
      paxCount,
      tripType,
      gst,
      discount,
      pyDays,
      routeSource: 'manual_override',
      tariff,
    });
  }

  routeData = await computeGoogleRoute({
    origin,
    stops,
    tripType: effectiveTripType,
    apiKey,
    env,
  });

  return calculateQuoteFromDistance({
    origin: routeData.origin?.text || origin,
    stops: routeData.stops.map((s) => s.text),
    routeKm: routeData.totalKm,
    days,
    vehicle: v.key,
    paxCount,
    tripType,
    crossesStates: routeData.crossesStates,
    isHillRoute: routeData.isHillRoute,
    hillDestination: routeData.hillDestination,
    legs: routeData.legs,
    durationMinutes: routeData.totalDurationMinutes,
    googleMapsUrl: routeData.googleMapsUrl || '',
    routeSource: 'google_routes',
    gst,
    discount,
    pyDays,
    tariff,
  });
}

function rs(n) {
  return `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
}

/**
 * Crisp, unified short-line WhatsApp quotation (mirrors Confirmation & Duty Slip).
 * 100% compliant with RULES.md #11, #13, #14, #19, #20 and communication-tone.md.
 */
const STATE_SHORT_CODES = {
  'andhra pradesh': 'AP',
  karnataka: 'KA',
  kerala: 'KL',
  puducherry: 'PY',
  'puducherry (ut)': 'PY',
  pondicherry: 'PY',
  'tamil nadu': 'TN',
  telangana: 'TS',
};

function shortStateCode(name = '') {
  const s = String(name || '').trim();
  return STATE_SHORT_CODES[s.toLowerCase()] || s;
}

export function formatCleanWhatsAppQuote(q, { customerName = '', travelDates = '', pickupTime = '', quoteRef = '', otherOptions = [] } = {}) {
  if (!q) return '';
  const lines = [];
  lines.push('*KALIDASS TRAVELS — QUOTATION*');
  if (quoteRef) lines.push(`Ref: ${String(quoteRef).replace(/^#/, '')}`);
  lines.push('');
  lines.push('*TRIP*');

  if (customerName && customerName.toLowerCase() !== 'guest') lines.push(`Guest: ${customerName}`);

  const whenStr = [travelDates, pickupTime].filter(Boolean).join(', ');
  if (q.mode === 'local') {
    lines.push(`Local: ${q.localHours}h / ${q.includedKm} km`);
    if (whenStr) lines.push(`Date: ${whenStr}`);
    lines.push(`Cab: ${q.vehicle.displayName}`);
  } else {
    const tripLabel = q.tripType === 'oneway' ? 'One-Way Drop' : `Round Trip • ${q.days} ${q.days === 1 ? 'Day' : 'Days'}`;
    lines.push(`Route: ${q.routeText}`);
    lines.push(tripLabel);
    if (whenStr) lines.push(`Date: ${whenStr}`);
    lines.push(`Cab: ${q.vehicle.displayName}`);
    if (q.oneWayForcedToRound) {
      lines.push('Note: Round Trip only for Tempo');
    }
  }

  const tollNeedsReview = q.tollResult?.tollConfidence === 'NEEDS_REVIEW';
  const includeEstimatedToll = q.mode !== 'local' && !tollNeedsReview && q.estimatedToll > 0;
  const displayTotal = q.mode === 'local'
    ? q.totalFare
    : includeEstimatedToll
      ? q.allInEstimatedTotal
      : q.totalFare + (q.permitTotal || 0);
  const displayBalance = Math.max(0, displayTotal - q.advance);
  const extraLabel = includeEstimatedToll ? 'Parking' : 'Toll & Parking';

  lines.push('');
  lines.push('*FARE DETAILS*');
  if (q.mode === 'local') {
    const hasExtraLines = q.discount > 0 || (q.gstIncluded && q.gstAmount > 0);
    if (hasExtraLines) {
      lines.push(`Package: ${rs(q.baseFare)}`);
      if (q.discount > 0) lines.push(`Discount: -${rs(q.discount)}`);
      if (q.gstIncluded && q.gstAmount > 0) lines.push(`GST (5%): ${rs(q.gstAmount)}`);
    }
    lines.push(`*Total Fare: ${rs(displayTotal)}*`);
    lines.push(`Extra: ${rs(q.vehicle.extraKmRate)}/km | ${rs(q.vehicle.extraHrRate)}/hr`);
    lines.push('Tolls & Parking: Actuals');
  } else {
    const kmStr = `${q.billedKm.toLocaleString('en-IN')} km`;
    lines.push(`Base (${kmStr} × ${rs(q.ratePerKm)}): ${rs(q.baseFare)}`);
    const bataLabel = q.days > 1
      ? `Driver Bata (${q.days} × ${rs(q.vehicle.driverBata)}): ${rs(q.driverBata)}`
      : `Driver Bata: ${rs(q.driverBata)}`;
    lines.push(bataLabel);
    if (includeEstimatedToll) {
      const plazaWord = Number(q.plazaCount) === 1 ? 'Plaza' : 'Plazas';
      lines.push(`Tolls (${q.plazaCount} ${plazaWord}): ${rs(q.estimatedToll)} (approx)`);
    }
    if (q.permitTotal > 0) {
      const permitParts = (q.permitBreakdown || []).map((p) => {
        const code = shortStateCode(p.stateCode || p.state || p.stateName);
        return p.taxMode === 'DAYS' && Number(p.multiplier) > 1 ? `${code}, ${p.multiplier}d` : code;
      });
      lines.push(`Permit (${permitParts.join('/')}): ${rs(q.permitTotal)} (approx)`);
    }
    if (q.hillCharge > 0) {
      lines.push(`Hill Charge: ${rs(q.hillCharge)}`);
    }
    if (q.discount > 0) {
      lines.push(`Discount: -${rs(q.discount)}`);
    }
    if (q.gstIncluded && q.gstAmount > 0) {
      lines.push(`GST (5%): ${rs(q.gstAmount)}`);
    }
    lines.push(`*Total Fare: ${rs(displayTotal)}*`);
    lines.push(`Extra: ${rs(q.ratePerKm)}/km`);
    lines.push(extraLabel === 'Parking' ? 'Parking: Actuals' : 'Tolls & Parking: Actuals');
    if (q.hillCharge > 0) {
      lines.push('AC: Off on steep climbs');
    }
  }

  if (Array.isArray(otherOptions) && otherOptions.length > 0) {
    lines.push('');
    lines.push('*OTHER OPTIONS*');
    otherOptions.forEach((opt) => {
      const optTotal = opt.mode !== 'local' && (opt.estimatedToll > 0 || opt.permitTotal > 0)
        ? opt.allInEstimatedTotal
        : opt.totalFare;
      const shortName = String(opt.vehicle?.displayName || opt.vehicle?.key || '')
        .replace(/^Maruti\s+/i, '')
        .replace(/^Toyota\s+/i, '')
        .replace(/\s+AC\b/i, '');
      lines.push(`${shortName}: ${rs(optTotal)}`);
    });
  }

  lines.push('');
  lines.push('*PAYMENT*');
  lines.push(`Advance: ${rs(q.advance)}`);
  lines.push(`UPI: ${q.policies.upiId}`);
  lines.push('Name: Saravanan K');
  lines.push(`Balance: *${rs(displayBalance)} + ${extraLabel}*`);
  lines.push('Pay: UPI, Cash, Card, Pay Later/EMI');
  lines.push('Refund: 100% if cancelled 6h+ prior');
  lines.push('Share screenshot to confirm booking');
  lines.push('');
  lines.push(`Call: ${q.policies.helpline}`);

  return lines.join('\n');
}

function estimatePyDaysFromText(text = '', totalDays = 1) {
  const raw = String(text || '');
  if (!/\b(puducherry|pondicherry|pondy|auroville|karaikal)\b/i.test(raw)) return 0;
  // Match day-by-day entries like "5 February: Vellore - Puducherry" or "Day 5: ..." or "5-7 Feb: Puducherry"
  const monthPattern = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  const entryRe = new RegExp(
    `(?:(?:Day\\s*\\d+(?:\\s*[-–—to&]+\\s*\\d+)?)|(?:\\d{1,2}(?:\\s*[-–—to&]+\\s*\\d{1,2})?\\s+${monthPattern}))\\s*[:\\-–—]?\\s*([\\s\\S]*?)(?=(?:(?:Day\\s*\\d+)|(?:\\d{1,2}(?:\\s*[-–—to&]+\\s*\\d{1,2})?\\s+${monthPattern})|Duration\\b|Car\\s+required\\b|Thank\\s+you\\b|$))`,
    'gi'
  );
  let pyDaysCount = 0;
  let match;
  while ((match = entryRe.exec(raw)) !== null) {
    const header = match[0].slice(0, match[0].length - (match[1]?.length || 0));
    const body = match[1] || '';
    if (/\b(puducherry|pondicherry|pondy|auroville|karaikal)\b/i.test(body)) {
      const rangeM = header.match(/(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})/i);
      if (rangeM) {
        const span = Math.max(1, parseInt(rangeM[2], 10) - parseInt(rangeM[1], 10) + 1);
        pyDaysCount += Math.min(span, Math.max(1, Number(totalDays) || 1));
      } else {
        pyDaysCount += 1;
      }
    }
  }
  const safeMax = Math.max(1, Number(totalDays) || 1);
  return pyDaysCount > 0 ? Math.min(pyDaysCount, safeMax) : 0;
}

function hasExplicitVehicleMention(text = '') {
  const low = String(text || '').toLowerCase();
  return /\b(dzire|etios|sedan|ertiga|xl6|carens|innova|crysta|tempo|traveller|traveler|urbania|mini\s*bus|minibus|bus|suv|muv|\d{1,2}\s*-?\s*seater|\d{1,2}\s*(?:pax|people|persons|passengers|members|adults))\b/i.test(low);
}

/**
 * Lightweight Gemini JSON-only intent extractor for AI Chat & Admin Copilot.
 * Extracts ONLY structured fields; NEVER calculates fares or distances.
 */
export async function extractTripIntent(message = '', history = [], geminiApiKey = '') {
  const text = String(message || '').trim();
  if (!text) return null;

  // Never hijack non-cab-quote queries (page-link requests, acting drivers, cargo mini-truck, or duty slips)
  const lowGuard = text.toLowerCase();
  if (
    /\b(acting\s*driver|call\s*driver|personal\s*car)\b/.test(lowGuard) ||
    /\b(bada\s*dost|mini\s*truck|cargo|goods\s*carrier|home\s*shifting|1\s*bhk|2\s*bhk)\b/.test(lowGuard) ||
    /\b(duty\s*slip|trip\s*sheet|driver\s*khata)\b/.test(lowGuard) ||
    /^(?:show|open|share|give|send)\s+(?:me\s+)?(?:the\s+)?[a-z0-9\s-]+\s+(?:page|link|url)\b/.test(lowGuard)
  ) {
    return { isQuoteRequest: false, stops: [] };
  }

  // Priority 0A: Follow-up vehicle / number / pax selection after a vehicle-picker prompt
  const VEHICLE_OPTION_INDEX_MAP = {
    '1': 'Swift Dzire',
    '2': 'Maruti Ertiga',
    '3': 'Innova',
    '4': 'Innova Crysta',
    '5': 'Tempo Traveller',
  };
  const trimmedNum = text.replace(/^[#\s.()]+|[#\s.()]+$/g, '');
  const isFollowupVehiclePick =
    Array.isArray(history) &&
    history.length > 0 &&
    !parseStructuredRouteMessage(text) &&
    (Boolean(VEHICLE_OPTION_INDEX_MAP[trimmedNum]) || (hasExplicitVehicleMention(text) && text.length <= 80));

  if (isFollowupVehiclePick) {
    const priorUserMsgs = history
      .filter((m) => m && m.role === 'user')
      .map((m) => String(m.content || m.text || '').trim())
      .filter(Boolean)
      .reverse();
    const prevStructuredMsg = priorUserMsgs.find((m) => Boolean(parseStructuredRouteMessage(m)));
    if (prevStructuredMsg) {
      const prevStructured = parseStructuredRouteMessage(prevStructuredMsg);
      const prevLocal = parseInquiryTextLocally(prevStructuredMsg);
      const curLocal = parseInquiryTextLocally(text);
      const pickedKey = VEHICLE_OPTION_INDEX_MAP[trimmedNum] || curLocal.vehicleKeys?.[0] || text;
      const v = resolveVehicle(pickedKey, curLocal.paxCount || prevLocal.paxCount);
      const pickupTimeMatch = prevStructuredMsg.match(/\b(?:leave|leaving|start|starting|depart|pickup|pick\s*up)\s*(?:at|by|around)?\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i);
      const pickupTime = prevLocal.pickupTime || (pickupTimeMatch ? pickupTimeMatch[1].toUpperCase().replace(/\s+/g, ' ') : '');
      const prevLow = prevStructuredMsg.toLowerCase();
      const explicitOneWay =
        prevStructured.stops.length === 1 &&
        /\b(?:one\s*way|one-way|drop\s*only|single\s*drop)\b/i.test(prevLow) &&
        !/\b(?:round\s*trip|return)\b/i.test(prevLow);

      return {
        isQuoteRequest: true,
        origin: prevStructured.origin,
        stops: prevStructured.stops,
        days: Math.max(1, Number(curLocal.days || prevLocal.days) || 1),
        vehicle: v.key,
        vehicleMentioned: true,
        paxCount: curLocal.paxCount || prevLocal.paxCount || null,
        tripType: explicitOneWay ? 'oneway' : 'round',
        localHours: 0,
        gst: Boolean(curLocal.needGst || prevLocal.needGst),
        discount: 0,
        travelDates: curLocal.travelDates || prevLocal.travelDates || '',
        pickupTime,
      };
    }
  }

  // Priority 0B: Lossless deterministic extraction for structured From / Via (Stops) / To messages
  const structuredRoute = parseStructuredRouteMessage(text);
  if (structuredRoute) {
    const localParsed = parseInquiryTextLocally(text);
    const low = text.toLowerCase();
    const discMatch = low.match(/(?:discount|off)\s*(?:of\s*)?(?:rs\.?|₹)?\s*(\d{2,5})|(?:rs\.?|₹)?\s*(\d{2,5})\s*(?:discount|off)/);
    const discount = discMatch ? parseInt(discMatch[1] || discMatch[2], 10) : 0;
    const v = resolveVehicle(localParsed.vehicleKeys?.[0] || text, localParsed.paxCount);
    const pickupTimeMatch = text.match(/\b(?:leave|leaving|start|starting|depart|pickup|pick\s*up)\s*(?:at|by|around)?\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i);
    const pickupTime = localParsed.pickupTime || (pickupTimeMatch ? pickupTimeMatch[1].toUpperCase().replace(/\s+/g, ' ') : '');
    const explicitOneWay =
      structuredRoute.stops.length === 1 &&
      /\b(?:one\s*way|one-way|drop\s*only|single\s*drop)\b/i.test(low) &&
      !/\b(?:round\s*trip|return)\b/i.test(low);

    return {
      isQuoteRequest: true,
      origin: structuredRoute.origin,
      stops: structuredRoute.stops,
      days: Math.max(1, Number(localParsed.days) || 1),
      vehicle: v.key,
      vehicleMentioned: hasExplicitVehicleMention(text),
      paxCount: localParsed.paxCount || null,
      tripType: explicitOneWay ? 'oneway' : 'round',
      localHours: 0,
      gst: Boolean(localParsed.needGst),
      discount,
      travelDates: localParsed.travelDates || '',
      pickupTime,
    };
  }

  const recentContext = (Array.isArray(history) ? history.slice(-4) : [])
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.content || m.text || '').slice(0, 250)}`)
    .join('\n');

  if (geminiApiKey) {
    try {
      const prompt = `Extract travel quotation intent from this message for Kalidass Travels (Chennai).
Return ONLY valid JSON with these exact keys:
{
  "isQuoteRequest": boolean,
  "origin": string (default "Chennai"),
  "stops": string[] (ordered destination stops; do NOT repeat origin at the end for round trip),
  "days": number (default 1; if multi-stop >450km and unspecified, estimate realistic days),
  "vehicle": string (e.g. "Swift Dzire", "Maruti Ertiga", "Kia Carens", "Innova", "Innova Crysta", "Tempo Traveller", "14-Seater Executive Force Tempo", "17-Seater Executive Force Tempo", "20-Seater Grand Force Tempo", "26-Seater Mini Bus / Force Tempo", "Force Urbania"),
  "paxCount": number or null,
  "tripType": "round" | "oneway" | "local",
  "localHours": number (0 unless Chennai local hourly package like 4/5/8/10/12 hrs),
  "gst": boolean,
  "discount": number,
  "pyDays": number (0 if not visiting Puducherry/Pondicherry; otherwise exact count of calendar days spent in Puducherry/Pondicherry/Auroville including entry and exit days),
  "travelDates": string,
  "pickupTime": string
}

Rules:
- Set isQuoteRequest=true whenever the user asks for a fare, quote, package rate, or route price with at least 1 destination or local hours.
- Preserve EVERY stop, temple, hotel, and town in exact order! NEVER drop intermediate stops (e.g., Sriperumbudur, Kanchipuram temples, Thiruttani) or collapse multiple temples into one city name.
- Example: "chennai - rameshwaram - madurai - pondicherry - chennai 3 days tempo 12 seater" => origin: "Chennai", stops: ["Rameswaram", "Madurai", "Pondicherry"], days: 3, vehicle: "Tempo Traveller", tripType: "round".
- Never confuse "12 seater" with paxCount; map "tempo 12 seater" to vehicle: "Tempo Traveller".
- If this is a follow-up (e.g. "make it 4 days" or "what about crysta?"), merge with Recent Conversation.

Recent Conversation:
${recentContext || '(none)'}

Current Message:
${text}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0,
              responseMimeType: 'application/json',
            },
          }),
        }
      );
      clearTimeout(timer);

      if (res.ok) {
        const data = await res.json();
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(rawJson);
        if (parsed && typeof parsed === 'object') {
          const combinedForVehicle = `${recentContext}\n${text}`;
          parsed.vehicleMentioned = hasExplicitVehicleMention(combinedForVehicle) || Boolean(parsed.paxCount);
          return parsed;
        }
      }
    } catch (_) {
      // Fall through to local regex parser below
    }
  }

  // Fast deterministic fallback parser using parseInquiryTextLocally + clean chain fallback
  const localParsed = parseInquiryTextLocally(text);
  const low = text.toLowerCase();
  const hasStructuredLabels = /\b(?:pickup\s*point|pickup|pick\s*up|destination|places\s+to\s+visit|no\.?\s*of\s+passengers|vehicle\s*[:\-]|from\s*:)\b/i.test(text);

  let origin = localParsed.pickup || 'Chennai';
  let stops = Array.isArray(localParsed.stops) ? [...localParsed.stops] : [];

  // Preserve custom Chennai neighborhood origin like "from keelkattalai - rameswaram..."
  const fromLocalMatch = text.match(/\bfrom\s+([A-Za-z][A-Za-z\s.]{2,25}?)(?:\s*(?:->|➔|→|-|–|—|\bto\b))/i);
  if (fromLocalMatch && fromLocalMatch[1]) {
    const candidateOrigin = fromLocalMatch[1].trim();
    if (!/^(chennai|package|trip|days?|here)$/i.test(candidateOrigin) && origin === 'Chennai') {
      origin = candidateOrigin;
    }
  }

  // Fallback arrow / hyphen stop chain only when text has no structured labels (e.g. "keelkattalai - rameswaram - madurai - pondicherry - keelkattalai")
  if (!hasStructuredLabels && stops.length === 0) {
    const chainMatch = text.match(/([A-Za-z][A-Za-z\s.]{1,60}(?:\s*(?:->|➔|→|\bto\b|-|–|—)\s*[A-Za-z][A-Za-z\s.]{1,40})+)/i);
    if (chainMatch) {
      const parts = chainMatch[1]
        .split(/\s*(?:->|➔|→|\bto\b|-|–|—)\s*/i)
        .map((p, idx) => {
          let cleaned = p.trim();
          if (idx === 0) {
            cleaned = cleaned.replace(/^(?:.*?\bfrom\s+)/i, '').trim();
          }
          return cleaned
            .replace(/\b(in|for|by|on|with|tempo|seater|days?|package|quote|quotation|car|cab|sedan|ertiga|innova|crysta|urbania)\b.*$/i, '')
            .trim();
        })
        .filter((p) => p.length >= 2);
      if (parts.length >= 2) {
        origin = parts[0];
        stops = parts.slice(1);
        const originBase = origin.toLowerCase().trim();
        if (!localParsed.tripType?.includes('one') && stops.length >= 2 && stops[stops.length - 1].toLowerCase().trim() === originBase) {
          stops.pop();
        }
      }
    }
  }

  const discMatch = low.match(/(?:discount|off)\s*(?:of\s*)?(?:rs\.?|₹)?\s*(\d{2,5})|(?:rs\.?|₹)?\s*(\d{2,5})\s*(?:discount|off)/);
  const discount = discMatch ? parseInt(discMatch[1] || discMatch[2], 10) : 0;
  const v = resolveVehicle(localParsed.vehicleKeys?.[0] || text, localParsed.paxCount);
  const localHours = Number(localParsed.localPackageHours) || 0;
  const isQuoteRequest = Boolean(localParsed.isQuoteRequest || stops.length > 0 || localHours > 0);

  const safeDays = Math.max(1, Number(localParsed.days) || 1);
  return {
    isQuoteRequest,
    origin,
    stops,
    days: safeDays,
    vehicle: v.key,
    vehicleMentioned: hasExplicitVehicleMention(text),
    paxCount: localParsed.paxCount || null,
    tripType: localHours > 0 ? 'local' : (localParsed.tripType === 'oneway' ? 'oneway' : 'round'),
    localHours,
    gst: Boolean(localParsed.needGst),
    discount,
    pyDays: estimatePyDaysFromText(text, safeDays),
    travelDates: localParsed.travelDates || '',
    pickupTime: localParsed.pickupTime || '',
  };
}

/**
 * Mandatory Pre-Delivery Validation Gate.
 * Verifies stop preservation, Google Routes source & leg count, interstate permits,
 * arithmetic integrity, and one-way vehicle guardrails BEFORE any quote is delivered.
 */
export function validateQuoteBeforeDelivery({ rawMessage = '', intent = null, quote = null } = {}) {
  const errors = [];
  const warnings = [];

  if (!quote || typeof quote !== 'object') {
    return { passed: false, errors: ['EMPTY_QUOTE'], warnings };
  }

  // 1. Stop preservation check against structured raw input
  const structured = parseStructuredRouteMessage(rawMessage);
  if (structured && structured.stops.length > 0) {
    const actualStops = Array.isArray(quote.stops) ? quote.stops : [];
    if (actualStops.length < structured.stops.length) {
      errors.push(`STOP_COUNT_MISMATCH: expected ${structured.stops.length} stops from input, got ${actualStops.length}`);
    }
  }

  // 2. Outstation Google Routes & leg count check
  if (quote.mode !== 'local') {
    if (quote.routeSource !== 'google_routes' && quote.routeSource !== 'manual_km') {
      errors.push(`NON_GOOGLE_ROUTE_SOURCE: got "${quote.routeSource}" instead of "google_routes"`);
    }
    if (!Number.isFinite(Number(quote.actualKm)) || Number(quote.actualKm) <= 0) {
      errors.push('INVALID_ROUTE_KM');
    }
    const stopCount = Array.isArray(quote.stops) ? quote.stops.length : 0;
    const expectedMinLegs = quote.tripType === 'round' ? stopCount + 1 : stopCount;
    if (quote.routeSource === 'google_routes' && (!Array.isArray(quote.legs) || quote.legs.length < expectedMinLegs)) {
      errors.push(`LEG_COUNT_MISMATCH: expected >= ${expectedMinLegs} legs, got ${Array.isArray(quote.legs) ? quote.legs.length : 0}`);
    }

    // 3. Interstate permit check
    const nonTnStates = (Array.isArray(quote.crossesStates) ? quote.crossesStates : []).filter((s) => s && s !== 'TN');
    if (nonTnStates.length > 0 && Number(quote.permitTotal || 0) <= 0) {
      errors.push(`MISSING_STATE_PERMIT: crosses ${nonTnStates.join(',')} but permitTotal is 0`);
    }

    // 4. Arithmetic integrity check
    const expectedBase = quote.billedKm * quote.ratePerKm;
    if (quote.baseFare !== expectedBase) {
      errors.push(`BASE_FARE_MISMATCH: ${quote.baseFare} !== ${quote.billedKm} * ${quote.ratePerKm}`);
    }
    const expectedBata = quote.days * quote.vehicle.driverBata;
    if (quote.driverBata !== expectedBata) {
      errors.push(`BATA_MISMATCH: ${quote.driverBata} !== ${quote.days} * ${quote.vehicle.driverBata}`);
    }
    const expectedSubtotal = Math.max(0, quote.baseFare + quote.driverBata + quote.hillCharge - quote.discount);
    if (quote.subtotal !== expectedSubtotal) {
      errors.push(`SUBTOTAL_MISMATCH: ${quote.subtotal} !== ${expectedSubtotal}`);
    }
    const expectedAllIn = quote.totalFare + (quote.estimatedToll || 0) + (quote.permitTotal || 0);
    if (quote.allInEstimatedTotal !== expectedAllIn) {
      errors.push(`ALL_IN_TOTAL_MISMATCH: ${quote.allInEstimatedTotal} !== ${expectedAllIn}`);
    }

    // 5. One-way large-vehicle guardrail
    if (quote.vehicle?.isLargeVehicle && quote.tripType === 'oneway') {
      errors.push('ONEWAY_LARGE_VEHICLE_VIOLATION');
    }

    // 6. Live Google IN_FASTAG toll rate drift warning
    const tollDriftWarnings = quote.tollResult?.tollAuditWarnings || [];
    for (const w of tollDriftWarnings) {
      warnings.push(
        `TOLL_RATE_DRIFT_${w.type}: leg ${w.legIndex + 1} Google=₹${w.googleLegCar} vs JSON=₹${w.jsonFastagCar} (${w.plazas.join(', ')})`
      );
    }
  }

  // 6. Unspecified vehicle warning
  if (intent && intent.vehicleMentioned === false && !intent.paxCount) {
    warnings.push('VEHICLE_UNSPECIFIED: showed Swift Dzire with Ertiga/Innova comparison options');
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Formats a concise, unified vehicle-selection prompt when the customer did not specify
 * a vehicle or passenger count (prevents silently defaulting to Swift Dzire).
 */
export function formatVehicleSelectionPrompt(optionQuotes = [], { travelDates = '', pickupTime = '' } = {}) {
  if (!Array.isArray(optionQuotes) || optionQuotes.length === 0) return '';
  const base = optionQuotes[0];
  const lines = [];
  lines.push('*KALIDASS TRAVELS — SELECT VEHICLE*');
  lines.push('');
  lines.push(`Route: ${base.routeText}`);
  if (base.mode === 'local') {
    lines.push(`Trip: Chennai Local (${base.localHours}h / ${base.includedKm} km)`);
  } else {
    const tripLabel = base.tripType === 'oneway' ? 'One-Way Drop' : `Round Trip (${base.days} ${base.days === 1 ? 'Day' : 'Days'})`;
    lines.push(`Trip: ${tripLabel} • ${base.billedKm.toLocaleString('en-IN')} km`);
  }
  if (travelDates) lines.push(`Date: ${travelDates}`);
  if (pickupTime) lines.push(`Pickup: ${pickupTime}`);
  lines.push('');
  lines.push('Which vehicle or how many passengers?');
  optionQuotes.forEach((q, idx) => {
    const total = q.mode !== 'local' && (q.estimatedToll > 0 || q.permitTotal > 0)
      ? q.allInEstimatedTotal
      : q.totalFare;
    lines.push(`${idx + 1}. ${q.vehicle.displayName}: ${rs(total)}`);
  });
  lines.push('');
  lines.push('(Includes km, driver bata, approx. tolls & state permit. Parking extra.)');
  lines.push('Reply with a number (1–5), vehicle name, or passenger count for the final quotation.');
  return lines.join('\n');
}

/**
 * Single Canonical Self-Validating Quote Pipeline.
 * Shared by Website AI Chat, Admin Co-Pilot, and Quote Assistant so every surface
 * runs Google Routes API first, validates the quote before delivery, asks for vehicle
 * when unspecified, and outputs identical numbers.
 */
export async function generateValidatedQuote({
  message = '',
  history = [],
  geminiApiKey = '',
  googleRoutesApiKey = '',
  env = null,
  quoteRef = '',
  customerName = '',
  tariff = baseTariff,
} = {}) {
  const intent = await extractTripIntent(message, history, geminiApiKey);
  if (!intent?.isQuoteRequest || (!intent.stops?.length && !Number(intent.localHours))) {
    return { handled: false, needsVehicleSelection: false, intent, quote: null, quotes: [], reply: '', followups: [], validation: null };
  }

  const quote = await computeLiveGoogleQuote({
    origin: intent.origin || 'Chennai',
    stops: intent.stops || [],
    days: intent.days || 1,
    vehicle: intent.vehicle || 'Swift Dzire',
    paxCount: intent.paxCount,
    tripType: intent.tripType || 'round',
    localHours: intent.localHours || 0,
    pyDays: Number(intent.pyDays) || estimatePyDaysFromText(message, intent.days || 1),
    gst: Boolean(intent.gst),
    discount: Number(intent.discount) || 0,
    apiKey: googleRoutesApiKey,
    env,
    tariff,
  });

  const validation = validateQuoteBeforeDelivery({ rawMessage: message, intent, quote });
  if (!validation.passed) {
    return {
      handled: false,
      needsVehicleSelection: false,
      intent,
      quote,
      quotes: [quote],
      reply: '',
      followups: [],
      validation,
    };
  }

  // If customer did NOT specify a vehicle or passenger count, NEVER silently lock Swift Dzire!
  // Reuse the single verified Google Routes result (0 extra API calls) to show all 5 vehicles & ask.
  if (intent.vehicleMentioned === false && !intent.paxCount && quote.mode !== 'local') {
    const vehicleMenu = ['Swift Dzire', 'Maruti Ertiga', 'Innova', 'Innova Crysta', 'Tempo Traveller'];
    const optionQuotes = [];
    for (const vKey of vehicleMenu) {
      const optQuote = vKey === quote.vehicle.key
        ? quote
        : calculateQuoteFromDistance({
            origin: quote.origin,
            stops: quote.stops,
            routeKm: quote.actualKm,
            days: quote.days,
            vehicle: vKey,
            tripType: quote.tripType,
            crossesStates: quote.crossesStates,
            isHillRoute: quote.isHillRoute,
            hillDestination: quote.hillDestination,
            legs: quote.legs,
            durationMinutes: quote.durationMinutes,
            googleMapsUrl: quote.googleMapsUrl,
            routeSource: quote.routeSource,
            gst: quote.gstIncluded,
            discount: quote.discount,
            tariff,
          });
      const optCheck = validateQuoteBeforeDelivery({ rawMessage: message, intent, quote: optQuote });
      if (optCheck.passed) {
        optionQuotes.push(optQuote);
      }
    }

    const reply = formatVehicleSelectionPrompt(optionQuotes, {
      travelDates: intent.travelDates || '',
      pickupTime: intent.pickupTime || '',
    });
    const followups = optionQuotes.map((q) => q.vehicle.displayName);

    return {
      handled: true,
      needsVehicleSelection: true,
      intent,
      quote: optionQuotes[0] || quote,
      quotes: optionQuotes,
      reply,
      followups,
      validation,
    };
  }

  const reply = formatCleanWhatsAppQuote(quote, {
    customerName,
    travelDates: intent.travelDates || '',
    pickupTime: intent.pickupTime || '',
    quoteRef,
  });

  return {
    handled: true,
    needsVehicleSelection: false,
    intent,
    quote,
    quotes: [quote],
    reply,
    followups: ['Change vehicle type', 'Compare Sedan vs Ertiga vs Tempo', 'Book on WhatsApp'],
    validation,
  };
}
