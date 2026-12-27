// Shared Agentic Tool-Calling Operations Co-Pilot Engine — Kalidass Travels
// Runs identically on Cloudflare Pages Functions (functions/api/admin/copilot.js)
// and Astro Dev/SSR API (src/pages/api/admin/copilot.ts).
// Zero Node-only imports (no fs/path) — 100% Web Standards & Cloudflare Edge compatible.

import tariffConfig from '../data/tariffConfig.generated.js';
import { computeGoogleRoute, getGoogleRoutesApiKey } from './googleRoutes.js';
import {
  calculateQuoteFromDistance,
  validateQuoteBeforeDelivery,
  formatCleanWhatsAppQuote,
  formatVehicleSelectionPrompt,
  generateValidatedQuote,
  resolveVehicle,
} from './pricingCore.js';
import { calculateMultiStopToll } from '../utils/routeDistanceAndToll.js';
import {
  getMultiStatePermitBreakdown,
  getHillChargeForRoute,
  getVehiclePermitCategory,
} from '../utils/masterTariff.js';
import { getFormattedDateCode, formatWhatsAppRefId } from '../utils/sequenceGenerator.js';
import {
  COPILOT_CANDIDATE_MODELS,
  COPILOT_SEARCH_MODELS,
  buildCopilotSystemPrompt,
  extractGeminiReplyText,
  cleanCopilotReplyText,
  formatModelDisplayName,
} from './copilotSystemPrompt.js';

const MAX_TOOL_ROUNDS = 4;
const GEMINI_TIMEOUT_MS = 28000;
const SEARCH_TIMEOUT_MS = 12000;
const MAX_OUTPUT_TOKENS = 16384;

const OFFICE_QR_RECORD_ID = '__KT_OFFICE_QR__';
const QUOTE_VAULT_RECORD_ID = '__KT_QUOTE_VAULT__';

// ============================================================================
// GEMINI FUNCTION-CALLING TOOL DECLARATIONS
// ============================================================================
export const COPILOT_TOOL_DECLARATIONS = [
  {
    name: 'compute_route_and_tolls',
    description:
      'Calls live Google Routes API v2 (with IN_FASTAG) and the 4-state NHAI/TNRDC toll plaza database to compute exact leg-by-leg driving km, duration, every toll plaza name and FASTag rate, Google IN_FASTAG cross-check warnings, hill/ghat detection, and interstate border crossings. ALWAYS call this when rechecking tolls, auditing a route, or comparing highway corridors.',
    parameters: {
      type: 'OBJECT',
      properties: {
        origin: {
          type: 'STRING',
          description: 'Pickup city, airport, or Chennai neighborhood (default "Chennai").',
        },
        stops: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description:
            'Ordered list of intermediate and destination stops (e.g. ["Kanchipuram", "Vellore", "Puducherry"]). Do NOT repeat origin at the end for round trips.',
        },
        tripType: {
          type: 'STRING',
          enum: ['round', 'oneway'],
          description: 'Trip mode ("round" or "oneway"). Default "round".',
        },
        vehicle: {
          type: 'STRING',
          description: 'Vehicle name or class (e.g. "Maruti Ertiga", "Swift Dzire", "Innova Crysta", "12-Seater Tempo Traveller").',
        },
        days: {
          type: 'INTEGER',
          description: 'Total calendar days of the trip (default 1).',
        },
      },
      required: ['stops'],
    },
  },
  {
    name: 'calculate_verified_quote',
    description:
      'Runs Kalidass Travels official Pricing Core + Google Routes API + NHAI FASTag Toll Engine + Parivahan Permit Engine + Pre-Delivery Validation Gate. ALWAYS call this BEFORE quoting any fare, comparing vehicles, or updating an itinerary. Supports single vehicle, multi-vehicle comparison, unspecified vehicle (pass empty vehicles array to get all 5 options), local hourly packages, multi-day PY permits (pyDays), GST, and custom overrides.',
    parameters: {
      type: 'OBJECT',
      properties: {
        origin: {
          type: 'STRING',
          description: 'Pickup location (default "Chennai").',
        },
        stops: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Ordered destination stops (do NOT repeat origin at end for round trip). Leave empty only for Chennai local hourly packages.',
        },
        days: {
          type: 'INTEGER',
          description: 'Total calendar days (Midnight-to-Midnight). Default 1.',
        },
        vehicles: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description:
            'One or more requested vehicles (e.g. ["Maruti Ertiga"] or ["Maruti Ertiga", "Innova Crysta"]). Pass [] if the customer did NOT specify a vehicle or passenger count.',
        },
        paxCount: {
          type: 'INTEGER',
          description: 'Passenger count if mentioned (e.g. 4, 6, 12, 18).',
        },
        tripType: {
          type: 'STRING',
          enum: ['round', 'oneway', 'local'],
          description: '"round" (default), "oneway" (cars <=7 seats only), or "local" (Chennai hourly package).',
        },
        localHours: {
          type: 'INTEGER',
          description: 'Hours for Chennai local package: 4, 5, 8, 10, or 12. Set 0 for outstation.',
        },
        pyDays: {
          type: 'INTEGER',
          description:
            'EXACT calendar days spent inside Puducherry (UT) including entry day, sightseeing days, and exit day (e.g. Feb 5 Vellore->Puducherry, Feb 6 Puducherry, Feb 7 Puducherry->Chennai = 3). CRITICAL because Parivahan PY permit is billed PER DAY.',
        },
        gst: {
          type: 'BOOLEAN',
          description: 'True only if customer explicitly asked for 5% GST invoice.',
        },
        discount: {
          type: 'NUMBER',
          description: 'Explicit rupee discount ONLY if operator instructed a discount (default 0).',
        },
        overrideKm: {
          type: 'NUMBER',
          description: 'Manual km override ONLY if operator explicitly specifies custom km.',
        },
        travelDates: {
          type: 'STRING',
          description: 'Full human-readable travel date or range using written month names (e.g. "1–7 Feb 2027").',
        },
        pickupTime: {
          type: 'STRING',
          description: 'Pickup time if mentioned (e.g. "6:00 AM").',
        },
        customerName: {
          type: 'STRING',
          description: 'Customer name if provided.',
        },
      },
      required: ['days'],
    },
  },
  {
    name: 'check_state_permit',
    description:
      'Checks official Parivahan CheckPost interstate border tax schedules from tariff_config.json (taxMode DAYS vs WEEKLY, exact breakdown, verified status, and RC check warnings for Tempo/Coach). ALWAYS call this when rechecking permits or auditing multi-day Puducherry / AP / KA / KL border taxes.',
    parameters: {
      type: 'OBJECT',
      properties: {
        states: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'State codes crossed (e.g. ["PY"], ["AP", "KA"], ["KL"]).',
        },
        vehicle: {
          type: 'STRING',
          description: 'Vehicle name (e.g. "Maruti Ertiga", "Innova Crysta", "14-Seater Tempo").',
        },
        days: {
          type: 'INTEGER',
          description: 'Total trip calendar days (default 1).',
        },
        pyDays: {
          type: 'INTEGER',
          description: 'Exact calendar days spent inside Puducherry UT (including entry and exit days).',
        },
      },
      required: ['states', 'vehicle'],
    },
  },
  {
    name: 'lookup_tariff_and_packages',
    description:
      'Looks up verified rates directly from Kalidass Travels Master Tariff SSOT: fixed 1-day/multi-day tour packages, Chennai airport slabs & AAI MLCP parking, acting driver rates, hill surcharges, and fleet specs.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Keyword to search (e.g. "tirupati", "pondicherry", "airport", "acting driver", "urbania", "all vehicles", "hill").',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'lookup_dispatch_data',
    description:
      'Read-only lookup of live Kalidass Travels bookings/trips, driver roster, and recent quotes from Supabase dispatch database. Use when operator asks about an existing booking ref, driver phone/plate, who is free on a date, or drafting a duty slip.',
    parameters: {
      type: 'OBJECT',
      properties: {
        type: {
          type: 'STRING',
          enum: ['trips', 'drivers', 'quotes', 'summary'],
          description: 'What dispatch records to inspect.',
        },
        search: {
          type: 'STRING',
          description: 'Optional filter keyword (ref ID like "KT/27DEC/01", customer name, date, vehicle, or driver name).',
        },
      },
      required: ['type'],
    },
  },
  {
    name: 'web_search',
    description:
      'Runs live Google Search ONLY for real-time external information like Tirupati darshan tokens, temple opening hours, train/flight timings, festival rush dates, or road closures. NEVER use this for distances, NHAI tolls, or Kalidass tariffs (use compute_route_and_tolls / calculate_verified_quote / check_state_permit instead).',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Focused search query.',
        },
      },
      required: ['query'],
    },
  },
];

// ============================================================================
// READ-ONLY SUPABASE HELPER (ZERO EXTERNAL DEPS, EDGE SAFE)
// ============================================================================
function getEnvVal(env, key) {
  if (env && env[key]) return String(env[key]).trim();
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return String(process.env[key]).trim();
  }
  return '';
}

async function fetchSupabaseReadOnly(env, tablePath) {
  const url = (getEnvVal(env, 'SUPABASE_URL') || getEnvVal(env, 'PUBLIC_SUPABASE_URL')).replace(/\/+$/, '');
  const key = getEnvVal(env, 'SUPABASE_SERVICE_ROLE_KEY') || getEnvVal(env, 'SUPABASE_ANON_KEY');
  if (!url || !key) {
    return { ok: false, configured: false, data: [], error: 'Supabase not configured' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${url}/rest/v1/${tablePath}`, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
    });
    const data = await res.json().catch(() => null);
    return {
      ok: res.ok,
      configured: true,
      data: Array.isArray(data) ? data : [],
      error: res.ok ? null : (data?.message || `HTTP ${res.status}`),
    };
  } catch (err) {
    return { ok: false, configured: true, data: [], error: err?.message || 'Supabase fetch failed' };
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// INDIVIDUAL TOOL EXECUTORS
// ============================================================================
function buildRouteCacheKey(origin, stops, tripType) {
  const normTrip = String(tripType || 'round').toLowerCase().includes('one') ? 'oneway' : 'round';
  const normOrigin = String(origin || 'Chennai').trim().toLowerCase();
  const normStops = (Array.isArray(stops) ? stops : [])
    .map((s) => String(s || '').trim().toLowerCase())
    .filter(Boolean);
  return `${normTrip}|${normOrigin}|${normStops.join('>')}`;
}

async function getCachedGoogleRoute({ origin, stops, tripType, googleRoutesApiKey, env, routeCache }) {
  const key = buildRouteCacheKey(origin, stops, tripType);
  if (routeCache.has(key)) return routeCache.get(key);
  const routeData = await computeGoogleRoute({
    origin: origin || 'Chennai',
    stops,
    tripType: String(tripType || 'round').toLowerCase().includes('one') ? 'oneway' : 'round',
    apiKey: googleRoutesApiKey,
    env,
  });
  routeCache.set(key, routeData);
  return routeData;
}

function summarizeLegsForAudit(legs = [], tollResult = null) {
  const breakdownByLeg = new Map();
  for (const lb of tollResult?.legBreakdowns || []) {
    breakdownByLeg.set(lb.legIndex, lb);
  }
  return (Array.isArray(legs) ? legs : []).map((leg, idx) => {
    const lb = breakdownByLeg.get(idx);
    const plazas = (lb?.plazas || leg.plazas || []).map((p) => ({
      name: p.name,
      highway: p.highway || '',
      single: Number(p.single ?? p.rates?.car?.single ?? 0),
      return24h: Number(p.return24h ?? p.rates?.car?.return24h ?? 0),
      applied: Number(p.applied ?? p.single ?? 0),
      approxKmInLeg: Number(p.approxKmInLeg || 0),
    }));
    return {
      legNumber: idx + 1,
      from: leg.fromText || lb?.fromShort || `Stop ${idx}`,
      to: leg.toText || lb?.toShort || `Stop ${idx + 1}`,
      km: Number(leg.km) || 0,
      durationMinutes: Number(leg.durationMinutes) || 0,
      googleFastagCarToll: Number(leg.googleFastagCarToll) || 0,
      legToll: Number(lb?.legToll ?? 0),
      plazas,
    };
  });
}

function checkPondyCorridorNote(origin = '', stops = []) {
  const all = [origin, ...(Array.isArray(stops) ? stops : [])].join(' ').toLowerCase();
  const hasChennai = /\bchennai|tambaram|guindy|velachery|adyar|medavakkam|airport|t\.?\s*nagar|anna\s*nagar|omr|ecr\b/.test(all);
  const hasPondy = /\bpondicherry|puducherry|pondy|auroville\b/.test(all);
  if (hasChennai && hasPondy) {
    return 'Pondicherry ↔ Chennai corridor note: NH-32/GST Road (via Tindivanam) crosses Morattandi + Athur + Paranur (+ Vanagaram if Chennai Bypass = ₹275 car); coastal ECR crosses only Akkarai (₹75 car) — actual FASTag slip depends on highway taken.';
  }
  return '';
}

async function executeComputeRouteAndTolls(args, ctx) {
  const origin = String(args?.origin || 'Chennai').trim() || 'Chennai';
  const stops = (Array.isArray(args?.stops) ? args.stops : []).map((s) => String(s || '').trim()).filter(Boolean);
  if (stops.length === 0) {
    return { ok: false, error: 'At least one destination stop is required.' };
  }
  const days = Math.max(1, Math.round(Number(args?.days) || 1));
  const vehicle = resolveVehicle(args?.vehicle || 'Swift Dzire', null, ctx.tariff);
  const requestedOneWay = String(args?.tripType || 'round').toLowerCase().includes('one');
  const effectiveTripType = requestedOneWay && vehicle.oneWayEligible ? 'oneway' : 'round';

  const routeData = await getCachedGoogleRoute({
    origin,
    stops,
    tripType: effectiveTripType,
    googleRoutesApiKey: ctx.googleRoutesApiKey,
    env: ctx.env,
    routeCache: ctx.routeCache,
  });

  const tollResult = calculateMultiStopToll({
    legs: routeData.legs || [],
    vehicleNameOrId: vehicle.key,
    days,
  });

  const hillInfo = getHillChargeForRoute(
    [origin, ...stops].join(', '),
    vehicle.key,
    ctx.tariff,
    routeData.destCoords ? [routeData.destCoords] : null,
    { isHillStation: routeData.isHillRoute }
  );

  const legsAudit = summarizeLegsForAudit(routeData.legs, tollResult);
  const corridorNote = checkPondyCorridorNote(origin, stops);

  // Merge into response audit state so Mobile UI shows full breakdown
  ctx.audit.route = {
    origin: routeData.origin?.text || origin,
    stops: routeData.stops.map((s) => s.text),
    tripType: effectiveTripType,
    actualKm: routeData.totalKm,
    durationMinutes: routeData.totalDurationMinutes,
    routeLabel: routeData.routeLabel,
    googleMapsUrl: routeData.googleMapsUrl,
    crossesStates: routeData.crossesStates || [],
    isHillRoute: Boolean(routeData.isHillRoute || hillInfo.isHillStation),
    hillDestination: routeData.hillDestination || hillInfo.matchedHill || null,
    legs: legsAudit,
  };
  ctx.audit.tolls = {
    vehicle: vehicle.displayName,
    tollClass: tollResult.tollClass,
    tollClassLabel: tollResult.tollClassLabel,
    exactToll: tollResult.exactToll,
    plazaCount: tollResult.totalCrossings || tollResult.plazaCount || 0,
    returnRule: tollResult.returnRule,
    tollConfidence: tollResult.tollConfidence,
    googleFastagCarTollTotal: routeData.googleFastagCarToll || 0,
    auditWarnings: tollResult.tollAuditWarnings || [],
    corridorNote,
  };
  if (corridorNote && !ctx.audit.warnings.includes(corridorNote)) {
    ctx.audit.warnings.push(corridorNote);
  }

  return {
    ok: true,
    source: 'google_routes_v2_and_nhai_db',
    origin: routeData.origin?.text || origin,
    stops: routeData.stops.map((s) => s.text),
    tripType: effectiveTripType,
    oneWayForcedToRound: requestedOneWay && !vehicle.oneWayEligible,
    days,
    vehicle: vehicle.displayName,
    totalKm: routeData.totalKm,
    oneWayKm: routeData.oneWayKm,
    roundTripKm: routeData.roundTripKm,
    totalDurationMinutes: routeData.totalDurationMinutes,
    routeLabel: routeData.routeLabel,
    googleMapsUrl: routeData.googleMapsUrl,
    crossesStates: routeData.crossesStates,
    entryCheckpost: routeData.entryCheckpost,
    isHillRoute: Boolean(routeData.isHillRoute || hillInfo.isHillStation),
    hillDestination: routeData.hillDestination || hillInfo.matchedHill || null,
    hillCharge: hillInfo.hillCharge || 0,
    legs: legsAudit,
    tollSummary: {
      tollClass: tollResult.tollClass,
      tollClassLabel: tollResult.tollClassLabel,
      exactToll: tollResult.exactToll,
      totalCrossings: tollResult.totalCrossings || tollResult.plazaCount || 0,
      returnRule: tollResult.returnRule,
      tollConfidence: tollResult.tollConfidence,
      googleFastagCarTollTotal: routeData.googleFastagCarToll || 0,
      tollAuditWarnings: tollResult.tollAuditWarnings || [],
    },
    ...(corridorNote ? { corridorNote } : {}),
  };
}

function executeCheckStatePermit(args, ctx) {
  const states = (Array.isArray(args?.states) ? args.states : [args?.states])
    .map((s) => String(s || '').toUpperCase().trim())
    .filter(Boolean);
  const days = Math.max(1, Math.round(Number(args?.days) || 1));
  const pyDays = Math.max(0, Math.round(Number(args?.pyDays) || 0));
  const vehicle = resolveVehicle(args?.vehicle || 'Swift Dzire', null, ctx.tariff);
  const category = getVehiclePermitCategory(vehicle.key);
  const permitsCfg = ctx.tariff?.state_permits || {};

  const multi = getMultiStatePermitBreakdown(states, category, days, ctx.tariff, {
    pyDaysOverride: pyDays,
  });

  const detailedItems = (multi.items || []).map((it) => {
    const cfg = permitsCfg[it.stateCode] || {};
    const bd = cfg.breakdowns?.[category] || null;
    const verified = Boolean(bd?.verified);
    const needsRcCheck = (category === 'tempo' || category === 'coach') && !verified;
    return {
      stateCode: it.stateCode,
      stateName: it.stateName,
      vehicleCategory: category,
      taxMode: it.taxMode,
      validityDays: it.validityDays,
      unitRate: it.unitRate,
      billedDaysOrSlabs: it.multiplier,
      totalPermit: it.statePermit,
      authority: cfg.authority || it.authority || '',
      statutoryBasis: cfg.statutoryBasis || it.statutoryBasis || '',
      portalUrl: cfg.portalUrl || 'https://services.parivahan.gov.in/checkpostv4',
      verified,
      needsRcCheck,
      rcCheckWarning: needsRcCheck
        ? `Verify exact assigned ${vehicle.displayName} RC number on services.parivahan.gov.in/checkpostv4 before locking fixed ${it.stateCode} permit.`
        : '',
      allCategoryUnitRates: cfg.rates || {},
      proratedNote: it.proratedNote || '',
    };
  });

  ctx.audit.permits = {
    vehicle: vehicle.displayName,
    category,
    totalPermit: multi.totalPermit,
    items: detailedItems,
  };
  for (const item of detailedItems) {
    if (item.rcCheckWarning && !ctx.audit.warnings.includes(item.rcCheckWarning)) {
      ctx.audit.warnings.push(item.rcCheckWarning);
    }
  }

  return {
    ok: true,
    vehicle: vehicle.displayName,
    vehicleCategory: category,
    totalTripDays: days,
    pyDaysApplied: pyDays || (states.includes('PY') ? days : 0),
    totalPermit: multi.totalPermit,
    items: detailedItems,
  };
}

async function executeCalculateVerifiedQuote(args, ctx) {
  const origin = String(args?.origin || 'Chennai').trim() || 'Chennai';
  const stops = (Array.isArray(args?.stops) ? args.stops : []).map((s) => String(s || '').trim()).filter(Boolean);
  const days = Math.max(1, Math.round(Number(args?.days) || 1));
  const localHours = Math.max(0, Math.round(Number(args?.localHours) || 0));
  const pyDays = Math.max(0, Math.round(Number(args?.pyDays) || 0));
  const gst = Boolean(args?.gst);
  const discount = Math.max(0, Math.round(Number(args?.discount) || 0));
  const overrideKm = Math.max(0, Math.round(Number(args?.overrideKm) || 0));
  const paxCount = args?.paxCount ? Math.round(Number(args.paxCount)) : null;
  const travelDates = String(args?.travelDates || '').trim();
  const pickupTime = String(args?.pickupTime || '').trim();
  const customerName = String(args?.customerName || '').trim();
  const reqTripType = localHours > 0 ? 'local' : String(args?.tripType || 'round').toLowerCase();

  const rawVehicles = Array.isArray(args?.vehicles)
    ? args.vehicles.map((v) => String(v || '').trim()).filter(Boolean)
    : [];

  const needsVehiclePicker = rawVehicles.length === 0 && !paxCount && localHours === 0;
  const targetVehicles = needsVehiclePicker
    ? ['Swift Dzire', 'Maruti Ertiga', 'Innova', 'Innova Crysta', 'Tempo Traveller']
    : rawVehicles.length > 0
      ? rawVehicles
      : [resolveVehicle('', paxCount, ctx.tariff).key];

  // Resolve Google Routes ONCE (0 wasted API calls even when comparing 5 vehicles)
  let routeData = null;
  if (localHours === 0 && overrideKm === 0) {
    if (stops.length === 0) {
      return { ok: false, error: 'Either stops (for outstation) or localHours (for Chennai local) is required.' };
    }
    const primaryVeh = resolveVehicle(targetVehicles[0], paxCount, ctx.tariff);
    const effectiveRouteTripType =
      reqTripType.includes('one') && primaryVeh.oneWayEligible ? 'oneway' : 'round';
    routeData = await getCachedGoogleRoute({
      origin,
      stops,
      tripType: effectiveRouteTripType,
      googleRoutesApiKey: ctx.googleRoutesApiKey,
      env: ctx.env,
      routeCache: ctx.routeCache,
    });
  }

  const computedQuotes = [];
  const validationErrors = [];
  const warnings = [];

  for (const vInput of targetVehicles) {
    const v = resolveVehicle(vInput, paxCount, ctx.tariff);
    const q = localHours > 0
      ? calculateQuoteFromDistance({
          origin,
          localHours,
          vehicle: v.key,
          paxCount,
          gst,
          discount,
          tariff: ctx.tariff,
        })
      : overrideKm > 0
        ? calculateQuoteFromDistance({
            origin,
            stops,
            routeKm: overrideKm,
            days,
            vehicle: v.key,
            paxCount,
            tripType: reqTripType,
            gst,
            discount,
            pyDays,
            routeSource: 'manual_km',
            tariff: ctx.tariff,
          })
        : calculateQuoteFromDistance({
            origin: routeData.origin?.text || origin,
            stops: routeData.stops.map((s) => s.text),
            routeKm: routeData.totalKm,
            days,
            vehicle: v.key,
            paxCount,
            tripType: reqTripType,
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
            tariff: ctx.tariff,
          });

    const check = validateQuoteBeforeDelivery({
      rawMessage: ctx.rawUserMessage,
      intent: { vehicleMentioned: !needsVehiclePicker, paxCount },
      quote: q,
    });
    if (!check.passed) {
      validationErrors.push(...check.errors);
    }
    for (const w of check.warnings || []) {
      if (!warnings.includes(w)) warnings.push(w);
    }
    computedQuotes.push(q);
  }

  const primary = computedQuotes[0];
  const corridorNote = primary.mode !== 'local' ? checkPondyCorridorNote(primary.origin, primary.stops) : '';
  if (corridorNote) warnings.push(corridorNote);

  if (primary.mode !== 'local' && primary.minKmApplied) {
    warnings.push(
      `Actual highway loop is ${primary.actualKm.toLocaleString('en-IN')} km vs ${primary.billedKm.toLocaleString('en-IN')} km minimum billing (${primary.days}d × ${primary.vehicle.minKmPerDay} km/day; ~${(primary.billedKm - primary.actualKm).toLocaleString('en-IN')} km local sightseeing buffer).`
    );
  }

  // Flag Tempo/Coach unverified interstate permits
  for (const pb of primary.permitBreakdown || []) {
    if ((primary.vehicle.category === 'tempo' || primary.vehicle.category === 'coach') && pb.verified !== true) {
      warnings.push(
        `Verify assigned ${primary.vehicle.displayName} RC on services.parivahan.gov.in/checkpostv4 for exact ${pb.stateCode} permit.`
      );
    }
  }

  // Build canonical WhatsApp copy
  const canonicalWhatsAppQuote = needsVehiclePicker
    ? formatVehicleSelectionPrompt(computedQuotes, { travelDates, pickupTime })
    : computedQuotes.length === 1
      ? formatCleanWhatsAppQuote(primary, {
          customerName,
          travelDates,
          pickupTime,
          quoteRef: ctx.quoteRef,
        })
      : formatCleanWhatsAppQuote(primary, {
          customerName,
          travelDates,
          pickupTime,
          quoteRef: ctx.quoteRef,
          otherOptions: computedQuotes.slice(1),
        });

  // Save rich audit metadata for Mobile UI & next-turn follow-up context
  const legsAudit = primary.mode !== 'local' ? summarizeLegsForAudit(primary.legs, primary.tollResult) : [];
  if (primary.mode !== 'local') {
    ctx.audit.route = {
      origin: primary.origin,
      stops: primary.stops,
      tripType: primary.tripType,
      days: primary.days,
      actualKm: primary.actualKm,
      billedKm: primary.billedKm,
      minKmApplied: primary.minKmApplied,
      durationMinutes: primary.durationMinutes,
      googleMapsUrl: primary.googleMapsUrl,
      crossesStates: primary.crossesStates,
      isHillRoute: primary.isHillRoute,
      hillDestination: primary.hillDestination,
      legs: legsAudit,
    };
    ctx.audit.tolls = {
      vehicle: primary.vehicle.displayName,
      tollClass: primary.tollResult?.tollClass || '',
      tollClassLabel: primary.tollResult?.tollClassLabel || '',
      exactToll: primary.estimatedToll,
      plazaCount: primary.plazaCount,
      returnRule: primary.tollResult?.returnRule || '',
      tollConfidence: primary.tollResult?.tollConfidence || '',
      googleFastagCarTollTotal: routeData?.googleFastagCarToll || 0,
      auditWarnings: primary.tollResult?.tollAuditWarnings || [],
      corridorNote,
    };
    ctx.audit.permits = {
      vehicle: primary.vehicle.displayName,
      category: primary.vehicle.category,
      totalPermit: primary.permitTotal,
      items: (primary.permitBreakdown || []).map((p) => ({
        stateCode: p.stateCode || p.state,
        stateName: p.stateName,
        taxMode: p.taxMode,
        unitRate: p.unitRate,
        billedDaysOrSlabs: p.multiplier,
        totalPermit: p.amount,
        verified: p.verified,
        proratedNote: p.proratedNote,
      })),
    };
  }

  ctx.audit.validation = {
    passed: validationErrors.length === 0,
    errors: validationErrors,
    warnings,
  };
  ctx.audit.warnings = Array.from(new Set([...ctx.audit.warnings, ...warnings]));
  const getDisplayTotal = (q) => {
    if (q.mode === 'local') return q.totalFare;
    const tollNeedsReview = q.tollResult?.tollConfidence === 'NEEDS_REVIEW';
    const includeToll = !tollNeedsReview && Number(q.estimatedToll) > 0;
    return includeToll ? q.allInEstimatedTotal : q.totalFare + (q.permitTotal || 0);
  };

  ctx.audit.quotes = computedQuotes.map((q) => {
    const finalTotal = getDisplayTotal(q);
    return {
      vehicleKey: q.vehicle.key,
      displayName: q.vehicle.displayName,
      days: q.days,
      actualKm: q.actualKm,
      billedKm: q.billedKm,
      ratePerKm: q.ratePerKm,
      baseFare: q.baseFare,
      driverBata: q.driverBata,
      estimatedToll: q.estimatedToll || 0,
      plazaCount: q.plazaCount || 0,
      permitTotal: q.permitTotal || 0,
      hillCharge: q.hillCharge || 0,
      gstAmount: q.gstAmount || 0,
      discount: q.discount || 0,
      totalFare: finalTotal,
      advance: q.advance,
      balance: Math.max(0, finalTotal - q.advance),
    };
  });

  const primaryTotal = getDisplayTotal(primary);
  ctx.bookingMeta = {
    vehicle: primary.vehicle.key,
    tripCategory:
      primary.mode === 'local'
        ? 'Local Hourly Package'
        : primary.tripType === 'oneway'
          ? 'Outstation One-Way Drop'
          : 'Outstation Round Trip',
    pickupLocation: primary.origin,
    dropLocation: primary.stops?.[primary.stops.length - 1] || primary.origin,
    route: primary.routeText,
    pickupTime: pickupTime || '',
    travelDates: travelDates || '',
    days: primary.days,
    option1Fare: primaryTotal,
    option2Fare: primaryTotal,
    notes: `${primary.days}D ${primary.billedKm}km ${primary.vehicle.key}${primary.permitTotal ? `, Permit ₹${primary.permitTotal}` : ''}${primary.estimatedToll ? `, Tolls ₹${primary.estimatedToll}` : ''}`,
  };

  return {
    ok: true,
    quoteRef: ctx.quoteRef,
    needsVehiclePicker,
    validation: ctx.audit.validation,
    route: ctx.audit.route,
    tolls: ctx.audit.tolls,
    permits: ctx.audit.permits,
    quotes: ctx.audit.quotes,
    canonicalWhatsAppQuote,
  };
}

function executeLookupTariffAndPackages(args, ctx) {
  const q = String(args?.query || '').toLowerCase().trim();
  const t = ctx.tariff || tariffConfig;
  const result = { query: q };

  if (!q || q.includes('all') || q.includes('vehicle') || q.includes('fleet') || q.includes('rate') || q.includes('local') || q.includes('tempo') || q.includes('urbania') || q.includes('ertiga') || q.includes('innova') || q.includes('crysta') || q.includes('hycross') || q.includes('sedan') || q.includes('dzire') || q.includes('carens') || q.includes('bus')) {
    const entries = Object.entries(t.vehicles || {}).filter(([name]) =>
      !q || q.includes('all') || q.includes('vehicle') || q.includes('fleet') || q.includes('rate') || q.includes('local') || name.toLowerCase().includes(q)
    );
    result.vehicles = Object.fromEntries(entries.length > 0 ? entries : Object.entries(t.vehicles || {}));
  }

  if (!q || q.includes('airport') || q.includes('maa') || q.includes('mlcp') || q.includes('parking')) {
    result.airport_tariffs = t.airport_tariffs || {};
  }

  if (!q || q.includes('acting') || q.includes('driver')) {
    result.acting_drivers = t.acting_drivers || {};
  }

  if (!q || q.includes('hill') || q.includes('ghat') || q.includes('ooty') || q.includes('kodai') || q.includes('munnar') || q.includes('sabarimala')) {
    result.hill_charges = {
      rates: t.hill_charges?.rates || {},
      acPolicy: t.hill_charges?.acPolicy || '',
    };
  }

  // Match fixed tour packages
  const pkgEntries = Object.entries(t.tour_packages || {}).filter(([slug, pkg]) => {
    if (!q || q.includes('tour') || q.includes('package') || q.includes('all')) return true;
    return slug.toLowerCase().includes(q) || String(pkg?.name || '').toLowerCase().includes(q);
  });
  if (pkgEntries.length > 0) {
    result.tour_packages = pkgEntries.slice(0, 12).map(([slug, pkg]) => ({
      slug,
      name: pkg.name,
      roundTripKm: pkg.roundTripKm,
      stateCode: pkg.stateCode,
      vehicles: pkg.vehicles,
    }));
  }

  result.policies = t.policies || {};
  return result;
}

async function executeLookupDispatchData(args, ctx) {
  const type = String(args?.type || 'summary').toLowerCase();
  const search = String(args?.search || '').toLowerCase().trim();

  const [tripsRes, driversRes] = await Promise.all([
    type === 'drivers' || type === 'quotes'
      ? Promise.resolve({ ok: true, configured: true, data: [] })
      : fetchSupabaseReadOnly(ctx.env, 'dispatch_trips?select=*&order=updated_at.desc&limit=50'),
    type === 'trips'
      ? Promise.resolve({ ok: true, configured: true, data: [] })
      : fetchSupabaseReadOnly(ctx.env, 'dispatch_drivers?select=*&order=updated_at.desc&limit=100'),
  ]);

  if (!tripsRes.configured || !driversRes.configured) {
    return {
      ok: false,
      configured: false,
      note: 'Supabase dispatch database is not configured in this environment.',
    };
  }

  const filterMatch = (obj) => !search || JSON.stringify(obj).toLowerCase().includes(search);

  const rawTrips = (tripsRes.data || []).map((row) => {
    const p = row.data && typeof row.data === 'object' ? row.data : {};
    return {
      id: row.id || p.id,
      status: row.manifest_status || p.manifestStatus || '',
      pickupDate: row.pickup_date || p.pickupDate || '',
      pickupTime: p.pickupTime || '',
      customerName: row.customer_name || p.customerName || '',
      phone: row.phone || p.phone || '',
      route: p.route || `${p.pickupLocation || ''} -> ${p.dropLocation || ''}`,
      vehicle: p.vehicle || p.vehicleCategory || '',
      driverName: row.driver_name || p.driverName || '',
      driverPhone: p.driverPhone || '',
      vehicleNumber: row.vehicle_number || p.vehicleNumber || '',
      agreedRate: p.agreedRate || 0,
      advance: p.advance || 0,
    };
  });

  const rawDriversAll = driversRes.data || [];
  const vaultRow = rawDriversAll.find((r) => r && r.id === QUOTE_VAULT_RECORD_ID);
  const recentQuotes = Array.isArray(vaultRow?.data?.quotes) ? vaultRow.data.quotes : [];

  const drivers = rawDriversAll
    .filter((r) => r && r.id !== OFFICE_QR_RECORD_ID && r.id !== QUOTE_VAULT_RECORD_ID)
    .map((row) => {
      const p = row.data && typeof row.data === 'object' ? row.data : {};
      return {
        id: row.id || p.id,
        name: row.name || p.name || '',
        phone: row.phone || p.phone || '',
        category: row.category || p.category || '',
        vehicle: row.vehicle || p.vehicle || '',
        plate: row.plate || p.plate || '',
      };
    });

  if (type === 'trips') {
    const filtered = rawTrips.filter(filterMatch).slice(0, 15);
    return { ok: true, count: filtered.length, trips: filtered };
  }
  if (type === 'drivers') {
    const filtered = drivers.filter(filterMatch).slice(0, 25);
    return { ok: true, count: filtered.length, drivers: filtered };
  }
  if (type === 'quotes') {
    const filtered = recentQuotes.filter(filterMatch).slice(0, 15);
    return { ok: true, count: filtered.length, recentQuotes: filtered };
  }
  return {
    ok: true,
    activeTripsCount: rawTrips.filter((t) => !['Completed', 'Cancelled'].includes(t.status)).length,
    recentTrips: rawTrips.filter(filterMatch).slice(0, 10),
    driversCount: drivers.length,
    drivers: drivers.filter(filterMatch).slice(0, 15),
    recentQuotes: recentQuotes.filter(filterMatch).slice(0, 8),
  };
}

async function executeWebSearch(args, ctx) {
  const query = String(args?.query || '').trim();
  if (!query) return { ok: false, error: 'Search query is required.' };
  if (!ctx.geminiApiKey) return { ok: false, error: 'GEMINI_API_KEY missing for web search.' };

  for (const model of COPILOT_SEARCH_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(ctx.geminiApiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Search Google and return concise, verified factual bullet points for this query (no citation brackets like [1.1]): ${query}`,
                },
              ],
            },
          ],
          tools: [{ googleSearch: {} }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 4096 },
        }),
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      const text = extractGeminiReplyText(data);
      if (!text) continue;
      const meta = data.candidates?.[0]?.groundingMetadata;
      const webQueries = meta?.webSearchQueries || [query];
      const sources = (meta?.groundingChunks || []).map((c) => c.web?.title).filter(Boolean).slice(0, 5);
      ctx.grounding = {
        webQueries: Array.from(new Set([...(ctx.grounding?.webQueries || []), ...webQueries])),
        sources: Array.from(new Set([...(ctx.grounding?.sources || []), ...sources])),
      };
      return {
        ok: true,
        summary: cleanCopilotReplyText(text),
        webQueries,
        sources,
      };
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return { ok: false, error: 'Live web search is temporarily unavailable.' };
}

async function dispatchToolCall(name, args, ctx) {
  ctx.toolsUsed.push(name);
  try {
    if (name === 'compute_route_and_tolls') {
      return await executeComputeRouteAndTolls(args, ctx);
    }
    if (name === 'calculate_verified_quote') {
      return await executeCalculateVerifiedQuote(args, ctx);
    }
    if (name === 'check_state_permit') {
      return executeCheckStatePermit(args, ctx);
    }
    if (name === 'lookup_tariff_and_packages') {
      return executeLookupTariffAndPackages(args, ctx);
    }
    if (name === 'lookup_dispatch_data') {
      return await executeLookupDispatchData(args, ctx);
    }
    if (name === 'web_search') {
      return await executeWebSearch(args, ctx);
    }
    return { ok: false, error: `Unknown tool: ${name}` };
  } catch (err) {
    return { ok: false, error: err?.message || `Tool ${name} failed` };
  }
}

// ============================================================================
// GEMINI AGENTIC LOOP RUNNER (WITH THOUGHT-SIGNATURE & MAX_TOKENS PROTECTION)
// ============================================================================
async function callGeminiTurn(model, apiKey, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return { ok: false, status: res.status, error: errBody.slice(0, 300) };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err?.message || 'Network timeout' };
  } finally {
    clearTimeout(timer);
  }
}

function buildPriorAuditContextText(lastAudit) {
  if (!lastAudit || typeof lastAudit !== 'object') return '';
  const pieces = [];
  if (lastAudit.route) {
    const r = lastAudit.route;
    pieces.push(
      `Active Route Context: ${r.origin || 'Chennai'} -> ${(r.stops || []).join(' -> ')} (${r.tripType || 'round'}, ${r.days || 1} days, actual ${r.actualKm || 0} km, billed ${r.billedKm || 0} km, states: ${(r.crossesStates || []).join(',') || 'TN'}).`
    );
    if (Array.isArray(r.legs) && r.legs.length > 0) {
      const legSummary = r.legs
        .map(
          (l) =>
            `Leg ${l.legNumber} (${l.from}->${l.to}, ${l.km}km): ${
              l.plazas?.length ? l.plazas.map((p) => `${p.name} ₹${p.applied}`).join(' + ') : 'No toll plaza'
            }`
        )
        .join(' | ');
      pieces.push(`Last Verified Legs: ${legSummary}`);
    }
  }
  if (lastAudit.permits?.items?.length) {
    const pStr = lastAudit.permits.items
      .map((p) => `${p.stateCode} (${p.taxMode}, ${p.billedDaysOrSlabs}×₹${p.unitRate}=₹${p.totalPermit})`)
      .join(', ');
    pieces.push(`Last Permits: ${pStr}`);
  }
  if (lastAudit.quotes?.length) {
    const q0 = lastAudit.quotes[0];
    pieces.push(`Last Quoted Vehicle: ${q0.displayName}, Total ₹${q0.totalFare}.`);
  }
  return pieces.join('\n');
}

function buildConversationContents({ history = [], promptText = '', attachments = [], lastAudit = null }) {
  const contents = [];
  const priorHistory = Array.isArray(history) ? history.slice(-10) : [];

  // Avoid duplicating current user message if client already appended it to history
  if (
    priorHistory.length > 0 &&
    priorHistory[priorHistory.length - 1]?.role === 'user' &&
    String(priorHistory[priorHistory.length - 1]?.content || '').trim() === promptText
  ) {
    priorHistory.pop();
  }

  for (const h of priorHistory) {
    if (!h?.role || !h?.content) continue;
    const mappedRole = h.role === 'user' ? 'user' : 'model';
    const prev = contents[contents.length - 1];
    if (prev && prev.role === mappedRole) {
      prev.parts.push({ text: String(h.content) });
    } else {
      contents.push({ role: mappedRole, parts: [{ text: String(h.content) }] });
    }
  }

  const userParts = [];
  for (const att of attachments) {
    if (att && att.data) {
      const cleanBase64 = String(att.data).replace(/^data:[^;]+;base64,/, '');
      const mimeType =
        att.mimeType || (att.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      userParts.push({
        inlineData: {
          mimeType,
          data: cleanBase64,
        },
      });
    }
  }

  const effectivePrompt =
    promptText ||
    (attachments.length > 0
      ? 'Read the attached screenshot(s)/PDF document(s) carefully. Call calculate_verified_quote for any trip inquiry, then output ONLY the clean copy-ready *KALIDASS TRAVELS — QUOTATION* (or a 2–4 line WhatsApp reply if it is a customer follow-up question).'
      : '');

  const auditNote = buildPriorAuditContextText(lastAudit);
  const combinedPrompt = auditNote
    ? `[PRIOR TURN VERIFIED STATE — FOR FOLLOW-UP CONTEXT ONLY, DO NOT ECHO THIS HEADER]\n${auditNote}\n\n[CURRENT OPERATOR MESSAGE]\n${effectivePrompt}`
    : effectivePrompt;

  userParts.push({ text: combinedPrompt });

  const lastTurn = contents[contents.length - 1];
  if (lastTurn && lastTurn.role === 'user') {
    lastTurn.parts.push(...userParts);
  } else {
    contents.push({ role: 'user', parts: userParts });
  }

  return contents;
}

/**
 * Main entry point for Admin Operations Co-Pilot (Cloudflare Pages + Astro Dev).
 */
export async function runCopilotAgent({
  message = '',
  history = [],
  attachments = [],
  lastAudit = null,
  geminiApiKey = '',
  googleRoutesApiKey = '',
  env = null,
  tariff = tariffConfig,
} = {}) {
  const promptText = String(message || '').trim();
  const cleanAttachments = Array.isArray(attachments) ? attachments.filter((a) => a && a.data) : [];

  if (!promptText && cleanAttachments.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'Message or at least one photo/PDF is required',
    };
  }

  const resolvedGeminiKey = geminiApiKey || getEnvVal(env, 'GEMINI_API_KEY');
  const resolvedRoutesKey = googleRoutesApiKey || getGoogleRoutesApiKey(env);
  const dateCode = getFormattedDateCode();
  const quoteRef = formatWhatsAppRefId(`Q-${dateCode}-1`);

  const baseContents = buildConversationContents({
    history,
    promptText,
    attachments: cleanAttachments,
    lastAudit,
  });

  const systemPrompt = buildCopilotSystemPrompt(tariff, { todayRef: quoteRef });

  // 1. Primary Path: Agentic Gemini Function Calling Loop (Flagship Reasoning Model FIRST!)
  if (resolvedGeminiKey) {
    for (const model of COPILOT_CANDIDATE_MODELS) {
      const ctx = {
        rawUserMessage: promptText,
        quoteRef,
        geminiApiKey: resolvedGeminiKey,
        googleRoutesApiKey: resolvedRoutesKey,
        env,
        tariff,
        routeCache: new Map(),
        toolsUsed: [],
        grounding: null,
        bookingMeta: null,
        audit: {
          model,
          modelLabel: formatModelDisplayName(model),
          toolsUsed: [],
          route: null,
          tolls: null,
          permits: null,
          validation: null,
          warnings: [],
          quotes: [],
        },
      };

      // Deep-clone baseContents for each candidate model attempt
      const contents = baseContents.map((turn) => ({
        role: turn.role,
        parts: turn.parts.map((p) => ({ ...p })),
      }));

      let modelSucceeded = false;
      let finalReply = '';
      let modelFailedHard = false;

      for (let round = 0; round < MAX_TOOL_ROUNDS + 1; round++) {
        const allowTools = round < MAX_TOOL_ROUNDS;
        const payload = {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
          },
          ...(allowTools
            ? {
                tools: [{ functionDeclarations: COPILOT_TOOL_DECLARATIONS }],
                toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
              }
            : {}),
        };

        const res = await callGeminiTurn(model, resolvedGeminiKey, payload);
        if (!res.ok) {
          modelFailedHard = true;
          break;
        }

        const candidate = res.data?.candidates?.[0];
        const candidateContent = candidate?.content;
        const parts = Array.isArray(candidateContent?.parts) ? candidateContent.parts : [];
        const functionCalls = parts.filter((p) => p && p.functionCall && p.functionCall.name);

        // If the model requested 1+ tool calls, execute all in parallel and continue the loop
        if (functionCalls.length > 0 && allowTools) {
          // CRITICAL: Preserve candidateContent verbatim (including thoughtSignature!) for Gemini 2.5/3/4 thinking models
          contents.push(candidateContent);

          const toolResults = await Promise.all(
            functionCalls.map(async (fcPart) => {
              const fnName = fcPart.functionCall.name;
              const fnArgs = fcPart.functionCall.args || {};
              const resultObj = await dispatchToolCall(fnName, fnArgs, ctx);
              return {
                functionResponse: {
                  name: fnName,
                  response: resultObj,
                },
              };
            })
          );

          contents.push({
            role: 'user',
            parts: toolResults,
          });
          continue;
        }

        // Otherwise we have a final text answer!
        let text = extractGeminiReplyText(res.data);

        // Auto-continue once if MAX_TOKENS ever truncates a long audit reply
        if (text && candidate?.finishReason === 'MAX_TOKENS') {
          contents.push(candidateContent);
          contents.push({
            role: 'user',
            parts: [{ text: 'Continue cleanly from exactly where you stopped and finish the remaining items completely.' }],
          });
          const contRes = await callGeminiTurn(model, resolvedGeminiKey, {
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: {
              temperature: 0.15,
              maxOutputTokens: MAX_OUTPUT_TOKENS,
            },
          });
          if (contRes.ok) {
            const extraText = extractGeminiReplyText(contRes.data);
            if (extraText) text = `${text}\n${extraText}`;
          }
        }

        if (text) {
          finalReply = cleanCopilotReplyText(text);
          modelSucceeded = true;
          break;
        }

        // Empty text and no tool calls -> fail over to next candidate model
        modelFailedHard = true;
        break;
      }

      if (modelSucceeded && finalReply) {
        ctx.audit.toolsUsed = Array.from(new Set(ctx.toolsUsed));
        // Extract bookingMeta tag if model appended one, otherwise use structured meta from calculate_verified_quote
        let bookingMeta = ctx.bookingMeta;
        const metaMatch = finalReply.match(/:::BOOKING_META:::\s*([\s\S]*?)\s*(?::::END_BOOKING_META:::|$)/i);
        if (metaMatch && metaMatch[1]) {
          try {
            bookingMeta = JSON.parse(metaMatch[1].trim());
          } catch (_) {}
        }

        return {
          ok: true,
          status: 200,
          success: true,
          reply: finalReply,
          source: 'gemini_agent',
          model,
          modelLabel: formatModelDisplayName(model),
          toolsUsed: ctx.audit.toolsUsed,
          bookingMeta,
          quotes: ctx.audit.quotes,
          validation: ctx.audit.validation,
          audit: ctx.audit,
          grounding: ctx.grounding,
        };
      }

      if (!modelFailedHard) break;
    }
  }

  // 2. Resilient Deterministic Fallback ONLY when GEMINI_API_KEY is missing or all Gemini models fail
  if (promptText && cleanAttachments.length === 0) {
    try {
      const result = await generateValidatedQuote({
        message: promptText,
        history: history.slice(-6),
        geminiApiKey: '',
        googleRoutesApiKey: resolvedRoutesKey,
        env,
        quoteRef,
        tariff,
      });
      if (result.handled && result.validation?.passed) {
        const primary = result.quote;
        const legsAudit = primary && primary.mode !== 'local'
          ? summarizeLegsForAudit(primary.legs, primary.tollResult)
          : [];
        const audit = {
          model: 'google_routes_pricing_core',
          modelLabel: 'Google Routes Pricing Core (Fallback)',
          toolsUsed: ['calculate_verified_quote'],
          route: primary && primary.mode !== 'local'
            ? {
                origin: primary.origin,
                stops: primary.stops,
                tripType: primary.tripType,
                days: primary.days,
                actualKm: primary.actualKm,
                billedKm: primary.billedKm,
                minKmApplied: primary.minKmApplied,
                durationMinutes: primary.durationMinutes,
                googleMapsUrl: primary.googleMapsUrl,
                crossesStates: primary.crossesStates,
                isHillRoute: primary.isHillRoute,
                hillDestination: primary.hillDestination,
                legs: legsAudit,
              }
            : null,
          tolls: primary && primary.mode !== 'local'
            ? {
                vehicle: primary.vehicle.displayName,
                tollClass: primary.tollResult?.tollClass || '',
                tollClassLabel: primary.tollResult?.tollClassLabel || '',
                exactToll: primary.estimatedToll,
                plazaCount: primary.plazaCount,
                returnRule: primary.tollResult?.returnRule || '',
                tollConfidence: primary.tollResult?.tollConfidence || '',
                auditWarnings: primary.tollResult?.tollAuditWarnings || [],
              }
            : null,
          permits: primary && primary.mode !== 'local'
            ? {
                vehicle: primary.vehicle.displayName,
                category: primary.vehicle.category,
                totalPermit: primary.permitTotal,
                items: (primary.permitBreakdown || []).map((p) => ({
                  stateCode: p.stateCode || p.state,
                  stateName: p.stateName,
                  taxMode: p.taxMode,
                  unitRate: p.unitRate,
                  billedDaysOrSlabs: p.multiplier,
                  totalPermit: p.amount,
                  verified: p.verified,
                  proratedNote: p.proratedNote,
                })),
              }
            : null,
          validation: result.validation,
          warnings: [
            ...(result.validation?.warnings || []),
            'Gemini AI unavailable — generated via verified Google Routes Pricing Core.',
          ],
          quotes: (result.quotes || []).map((q) => ({
            vehicleKey: q.vehicle.key,
            displayName: q.vehicle.displayName,
            days: q.days,
            actualKm: q.actualKm,
            billedKm: q.billedKm,
            ratePerKm: q.ratePerKm,
            baseFare: q.baseFare,
            driverBata: q.driverBata,
            estimatedToll: q.estimatedToll || 0,
            plazaCount: q.plazaCount || 0,
            permitTotal: q.permitTotal || 0,
            hillCharge: q.hillCharge || 0,
            totalFare: q.mode === 'local' ? q.totalFare : q.allInEstimatedTotal,
            advance: q.advance,
          })),
        };
        return {
          ok: true,
          status: 200,
          success: true,
          reply: result.reply,
          source: 'google_routes_pricing_core',
          model: 'google_routes_pricing_core',
          modelLabel: 'Google Routes Pricing Core',
          toolsUsed: ['calculate_verified_quote'],
          quotes: result.quotes,
          validation: result.validation,
          audit,
          grounding: null,
        };
      }
    } catch (_) {}
  }

  // 3. Final Offline Tariff Fallback
  const fallback = [
    'Gemini API is currently unreachable. Quick official rate card:',
    '• Sedan (4+1): ₹14/km (250 km/day) + ₹500 bata | Local 8h/80km: ₹2,600',
    '• Ertiga (6+1): ₹17/km (250 km/day) + ₹700 bata | Local 8h/80km: ₹3,400',
    '• Innova (7+1): ₹20/km (250 km/day) + ₹700 bata | Crysta: ₹22/km + ₹700 bata',
    '• Tempo 12S: ₹24/km (300 km/day) + ₹800 bata | Advance: ₹500 cars / ₹1,000 Tempo',
    'Call: +91 89395 39211',
  ].join('\n');

  return {
    ok: true,
    status: 200,
    success: true,
    reply: fallback,
    source: 'local_fallback',
    model: 'local_fallback',
    modelLabel: 'Offline Tariff Fallback',
    toolsUsed: [],
    audit: null,
    grounding: null,
  };
}

// Export individual tool executors for direct unit & integration verification
export const __testTools = {
  executeComputeRouteAndTolls,
  executeCalculateVerifiedQuote,
  executeCheckStatePermit,
  executeLookupTariffAndPackages,
};
