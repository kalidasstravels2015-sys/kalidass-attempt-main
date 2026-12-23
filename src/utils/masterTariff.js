import baseTariffConfig from '../data/tariffConfig.generated.js';

export const MASTER_TARIFF_STORAGE_KEY = 'kt_master_tariff_override_v1';

/**
 * Returns the active Single Master Tariff configuration.
 * On the browser, merges any live operator overrides from localStorage.
 */
export function getMasterTariff() {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(MASTER_TARIFF_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.vehicles && parsed.state_permits) {
          return {
            ...baseTariffConfig,
            ...parsed,
            vehicles: { ...baseTariffConfig.vehicles, ...(parsed.vehicles || {}) },
            tempo_fleet: { ...baseTariffConfig.tempo_fleet, ...(parsed.tempo_fleet || {}) },
            state_permits: { ...baseTariffConfig.state_permits, ...(parsed.state_permits || {}) },
            hill_charges: { ...baseTariffConfig.hill_charges, ...(parsed.hill_charges || {}) },
            airport_tariffs: { ...baseTariffConfig.airport_tariffs, ...(parsed.airport_tariffs || {}) },
            acting_drivers: { ...baseTariffConfig.acting_drivers, ...(parsed.acting_drivers || {}) },
            tour_packages: { ...baseTariffConfig.tour_packages, ...(parsed.tour_packages || {}) }
          };
        }
      }
    } catch (_) {
      // Fall back to base config if storage is malformed
    }
  }
  return baseTariffConfig;
}

/**
 * Saves live Master Tariff edits in localStorage and broadcasts a global update event.
 */
export function saveMasterTariffOverride(newConfig) {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(MASTER_TARIFF_STORAGE_KEY, JSON.stringify(newConfig));
      window.dispatchEvent(new CustomEvent('kt_master_tariff_updated', { detail: newConfig }));
    } catch (_) {}
  }
}

/**
 * Clears local Master Tariff overrides so defaults from tariff_config.json are restored.
 */
export function clearMasterTariffOverride() {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(MASTER_TARIFF_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent('kt_master_tariff_updated', { detail: baseTariffConfig }));
    } catch (_) {}
  }
}

/**
 * Maps any vehicle key, ID, or label to its statutory Parivahan Checkpost Tax class:
 * - 'sedan' (4+1 Motor Cab: Swift Dzire, Toyota Etios)
 * - 'suv'   (6+1 Motor/Maxi Cab: Maruti Ertiga, XL6)
 * - 'muv'   (7+1 Maxi Cab: Toyota Innova, Innova Crysta)
 * - 'tempo' (12+1 to 14+1 Maxi Cab: 12-Seater / 14-Seater Tempo Traveller)
 * - 'coach' (16+1 to 26+1 Large Coach / Van: 17S, 20S, 26S Tempo / Mini Bus, Force Urbania)
 */
export function getVehiclePermitCategory(vehicleNameOrId = '') {
  const v = String(vehicleNameOrId || '').toLowerCase().trim();
  if (!v) return 'sedan';

  if (
    v.includes('urbania') ||
    v.includes('tempo17') ||
    v.includes('17-seater') ||
    v.includes('17 seater') ||
    v.includes('20-seater') ||
    v.includes('20 seater') ||
    v.includes('26-seater') ||
    v.includes('26 seater') ||
    v.includes('mini bus') ||
    v.includes('coach')
  ) {
    return 'coach';
  }

  if (
    v.includes('tempo') ||
    v.includes('12-seater') ||
    v.includes('12 seater') ||
    v.includes('14-seater') ||
    v.includes('14 seater')
  ) {
    return 'tempo';
  }

  if (v.includes('innova') || v.includes('crysta') || v.includes('muv') || v.includes('hycross')) {
    return 'muv';
  }

  if (v.includes('ertiga') || v.includes('xl6') || v.includes('suv') || v.includes('carens') || v.includes('marazzo')) {
    return 'suv';
  }

  return 'sedan';
}

/**
 * Detects the destination state code ('TN', 'PY', 'AP', 'KA', 'KL') from a route text or explicit state code.
 */
export function detectDestinationStateCode(routeTextOrCode = '', tariffOverride = null) {
  const raw = String(routeTextOrCode || '').trim();
  if (!raw) return 'TN';

  const upper = raw.toUpperCase();
  if (['TN', 'PY', 'AP', 'KA', 'KL', 'TS'].includes(upper)) {
    return upper;
  }

  const lower = raw.toLowerCase();
  const master = tariffOverride || getMasterTariff();
  const permits = master.state_permits || baseTariffConfig.state_permits;

  // Check interstate codes in priority order using word boundaries so short keywords never false-match substrings
  const hasKeyword = (kw) => {
    const escaped = String(kw || '').toLowerCase().trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return Boolean(escaped) && new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  };
  for (const code of ['AP', 'KA', 'PY', 'KL', 'TS']) {
    const stateEntry = permits[code];
    if (!stateEntry) continue;
    const keywords = stateEntry.keywords || [];
    if (keywords.some(hasKeyword)) {
      return code;
    }
  }

  // Fallback: match full state names from Google Places / Nominatim addresses
  if (hasKeyword('karnataka')) return 'KA';
  if (hasKeyword('kerala')) return 'KL';
  if (hasKeyword('andhra pradesh')) return 'AP';
  if (hasKeyword('telangana')) return 'TS';
  if (hasKeyword('puducherry') || hasKeyword('pondicherry')) return 'PY';

  return 'TN';
}

/**
 * Computes the official Parivahan State Entry Permit and estimated highway tolls
 * for a given destination/route and vehicle.
 * Supports both positional args and an options object:
 *   getStatePermitForRoute(routeTextOrStateCode, vehicleNameOrId, isRoundTrip, distanceKm, tariffOverride)
 *   getStatePermitForRoute({ destinationText, stateCode, vehicleIdOrName, is1DayFixedTourPackage, isRoundTrip, distanceKm, tariff })
 */
export function getStatePermitForRoute(
  arg1 = '',
  vehicleNameOrId = 'Swift Dzire',
  isRoundTrip = true,
  distanceKm = 0,
  tariffOverride = null
) {
  let routeTextOrStateCode = arg1;
  let vName = vehicleNameOrId;
  let roundTrip = isRoundTrip;
  let distKm = distanceKm;
  let customTariff = tariffOverride;
  let is1DayFixedTourPackage = false;

  let days = 1;

  if (arg1 && typeof arg1 === 'object' && !Array.isArray(arg1)) {
    routeTextOrStateCode = arg1.stateCode || arg1.destinationText || arg1.routeText || '';
    vName = arg1.vehicleIdOrName || arg1.vehicleNameOrId || arg1.vehicle || 'Swift Dzire';
    roundTrip = arg1.isRoundTrip !== undefined ? arg1.isRoundTrip : true;
    distKm = arg1.distanceKm || 0;
    customTariff = arg1.tariff || arg1.tariffOverride || null;
    is1DayFixedTourPackage = Boolean(arg1.is1DayFixedTourPackage);
    days = Math.max(1, Number(arg1.days) || 1);
  }

  const master = customTariff || getMasterTariff();
  const permits = master.state_permits || baseTariffConfig.state_permits;
  const stateCode = detectDestinationStateCode(routeTextOrStateCode, master);
  const stateEntry = permits[stateCode] || permits.TN;
  const vehicleCategory = getVehiclePermitCategory(vName);

  const permitDetails = getStatePermitBreakdown(stateCode, vehicleCategory, days, master);
  const rawPermitCost = permitDetails.statePermit;
  const permitCost = is1DayFixedTourPackage ? 0 : rawPermitCost;
  const totalKm = roundTrip ? (Number(distKm) || 0) * 2 : (Number(distKm) || 0);

  let tollsEst = 0;
  if (stateCode === 'TN') {
    const factor = stateEntry?.tolls_est?.per_km_factor || 0.85;
    const minToll = stateEntry?.tolls_est?.min_toll || 80;
    tollsEst = Math.round((totalKm * factor) / 10) * 10;
    if (tollsEst < minToll && totalKm >= 50) tollsEst = minToll;
  } else {
    tollsEst = roundTrip
      ? Number(stateEntry?.tolls_est?.round_trip || 400)
      : Number(stateEntry?.tolls_est?.one_way || 220);
  }

  return {
    stateCode,
    stateName: stateEntry?.stateName || 'Tamil Nadu',
    vehicleCategory,
    permitCost,
    amount: permitCost,
    statePermitEst: permitCost,
    rawStatutoryPermitCost: rawPermitCost,
    is1DayFixedTourPackage,
    tollsOneWay: Number(stateEntry?.tolls_est?.one_way || 0),
    tollsRoundTrip: Number(stateEntry?.tolls_est?.round_trip || 0),
    tollsEst,
    authority: stateEntry?.authority || '',
    statutoryBasis: stateEntry?.statutoryBasis || '',
    validity: stateEntry?.validity || (permitDetails.taxMode === 'DAYS' ? '1 Day Entry Tax (Per Day)' : '7 Days Short-Term Entry Tax'),
    portalUrl: stateEntry?.portalUrl || 'https://checkpost.parivahan.gov.in/',
    permitBreakdown: permitDetails
  };
}

/**
 * Computes itemized Parivahan CheckPost state border tax and multiplier (DAYS vs WEEKLY slab).
 */
export function getStatePermitBreakdown(
  stateCode = 'TN',
  vehicleCategoryOrName = 'sedan',
  days = 1,
  tariffOverride = null
) {
  const code = String(stateCode || 'TN').toUpperCase().trim();
  if (!code || code === 'TN') {
    return { stateCode: 'TN', statePermit: 0, unitRate: 0, multiplier: 1, taxMode: 'NONE', validityDays: 0, breakdown: null };
  }
  const master = tariffOverride || getMasterTariff();
  const permits = master.state_permits || baseTariffConfig.state_permits;
  const stateEntry = permits?.[code];
  if (!stateEntry) {
    return { stateCode: code, statePermit: 0, unitRate: 0, multiplier: 1, taxMode: 'WEEKLY', validityDays: 7, breakdown: null };
  }
  const cat = ['sedan', 'suv', 'muv', 'tempo', 'coach'].includes(vehicleCategoryOrName)
    ? vehicleCategoryOrName
    : getVehiclePermitCategory(vehicleCategoryOrName);
  const unitRate = Number(stateEntry.rates?.[cat] ?? 0);
  const bd = stateEntry.breakdowns?.[cat] || null;
  const taxMode = bd?.taxMode || stateEntry.taxMode || 'WEEKLY';
  const validityDays = Number(bd?.validityDays || stateEntry.validityDays || (taxMode === 'DAYS' ? 1 : 7));
  const safeDays = Math.max(1, Number(days) || 1);
  const multiplier = taxMode === 'DAYS' ? safeDays : Math.max(1, Math.ceil(safeDays / Math.max(1, validityDays)));

  return {
    stateCode: code,
    stateName: stateEntry.stateName || code,
    vehicleCategory: cat,
    unitRate,
    multiplier,
    statePermit: unitRate * multiplier,
    taxMode,
    validityDays,
    authority: stateEntry.authority || 'Parivahan CheckPost',
    statutoryBasis: stateEntry.statutoryBasis || '',
    breakdown: bd
  };
}

/**
 * Aggregates unique interstate Parivahan CheckPost border taxes across a multi-stop loop
 * (e.g., TN -> KA -> KL -> TN sums KA + KL once each without double-charging).
 */
export function getMultiStatePermitBreakdown(
  stateCodes = [],
  vehicleCategoryOrName = 'sedan',
  days = 1,
  tariffOverride = null,
  options = {}
) {
  const uniqueNonTn = Array.from(
    new Set(
      (Array.isArray(stateCodes) ? stateCodes : [])
        .map((c) => String(c || '').toUpperCase().trim())
        .filter((c) => c && c !== 'TN')
    )
  );

  if (uniqueNonTn.length === 0) {
    return {
      isInterstate: false,
      stateCodes: [],
      stateCodeLabel: 'TN',
      totalPermit: 0,
      items: [],
    };
  }

  const safeDays = Math.max(1, Number(days) || 1);
  const totalStops = Number(options?.totalStops) || 0;
  const pyVisitDays = Number(options?.pyVisitDays) || 0;
  const pyDaysOverride = Number(options?.pyDaysOverride) || 0;

  const items = uniqueNonTn
    .map((code) => {
      // On multi-state or multi-stop loops (e.g. Rameswaram + Madurai + Pondicherry in 3 days),
      // daily-billed states like PY only apply for the days spent in PY (min 1) rather than all trip days.
      let effectiveDaysForState = safeDays;
      if (code === 'PY') {
        if (pyDaysOverride >= 1) {
          effectiveDaysForState = Math.min(safeDays, pyDaysOverride);
        } else if (totalStops >= 2 && pyVisitDays < totalStops) {
          effectiveDaysForState = Math.min(safeDays, Math.max(1, pyVisitDays));
        } else if (uniqueNonTn.length >= 2) {
          effectiveDaysForState = Math.max(1, safeDays - (uniqueNonTn.length - 1));
        }
      }
      const bd = getStatePermitBreakdown(code, vehicleCategoryOrName, effectiveDaysForState, tariffOverride);
      if (bd && code === 'PY' && effectiveDaysForState < safeDays) {
        const note = pyVisitDays === 0 && pyDaysOverride < 1 && totalStops >= 2
          ? `Est. ${effectiveDaysForState}d transit across PY (extra PY days at actuals)`
          : `Est. ${effectiveDaysForState}d in PY (extra PY days at actuals)`;
        return {
          ...bd,
          proratedNote: note,
        };
      }
      return bd;
    })
    .filter((item) => item && item.statePermit > 0);

  const totalPermit = items.reduce((sum, item) => sum + (Number(item.statePermit) || 0), 0);
  const activeCodes = items.map((item) => item.stateCode);

  return {
    isInterstate: items.length > 0,
    stateCodes: activeCodes,
    stateCodeLabel: activeCodes.join(' + ') || uniqueNonTn.join(' + '),
    totalPermit,
    items,
  };
}

const HILL_STATION_ZONES = [
  // Tamil Nadu Hill Stations & Ghat Sections
  { label: 'yelagiri', lat: 12.585, lng: 78.640, radiusMeters: 5500 },
  { label: 'yercaud', lat: 11.7753, lng: 78.2093, radiusMeters: 7500 },
  { label: 'kolli hills', lat: 11.2485, lng: 78.3387, radiusMeters: 9000 },
  { label: 'javadi hills', lat: 12.584, lng: 78.887, radiusMeters: 12000 },
  { label: 'kalrayan hills', lat: 11.833, lng: 78.633, radiusMeters: 12000 },
  { label: 'pachamalai', lat: 11.333, lng: 78.633, radiusMeters: 10000 },
  { label: 'ooty', lat: 11.4102, lng: 76.6950, radiusMeters: 13000 },
  { label: 'coonoor', lat: 11.3530, lng: 76.7959, radiusMeters: 6500 },
  { label: 'kotagiri', lat: 11.4218, lng: 76.8617, radiusMeters: 7000 },
  { label: 'masinagudi', lat: 11.5720, lng: 76.6440, radiusMeters: 7000 },
  { label: 'gudalur', lat: 11.5030, lng: 76.4910, radiusMeters: 8000 },
  { label: 'avalanche', lat: 11.3000, lng: 76.5900, radiusMeters: 8000 },
  { label: 'kodaikanal', lat: 10.2381, lng: 77.4892, radiusMeters: 10000 },
  { label: 'mannavanur', lat: 10.2300, lng: 77.3800, radiusMeters: 9000 },
  { label: 'valparai', lat: 10.3270, lng: 76.9554, radiusMeters: 9000 },
  { label: 'topslip', lat: 10.4720, lng: 76.8420, radiusMeters: 7000 },
  { label: 'sirumalai', lat: 10.1972, lng: 77.9972, radiusMeters: 6000 },
  { label: 'megamalai', lat: 9.6989, lng: 77.3965, radiusMeters: 8000 },
  { label: 'kurangani', lat: 10.0770, lng: 77.2530, radiusMeters: 6000 },
  { label: 'bodimettu', lat: 10.0170, lng: 77.2480, radiusMeters: 5000 },
  { label: 'kolukkumalai', lat: 10.0800, lng: 77.2180, radiusMeters: 6000 },
  { label: 'manjolai', lat: 8.5550, lng: 77.3670, radiusMeters: 7000 },
  // Interstate South India Hill Stations (KL / KA / AP)
  { label: 'munnar', lat: 10.0889, lng: 77.0595, radiusMeters: 10000 },
  { label: 'thekkady', lat: 9.6031, lng: 77.1615, radiusMeters: 6000 },
  { label: 'kumily', lat: 9.6064, lng: 77.1695, radiusMeters: 6000 },
  { label: 'peermade', lat: 9.5750, lng: 76.9850, radiusMeters: 8000 },
  { label: 'sabarimala', lat: 9.4328, lng: 77.0819, radiusMeters: 12000 },
  { label: 'pamba', lat: 9.4139, lng: 77.0684, radiusMeters: 8000 },
  { label: 'nilakkal', lat: 9.3910, lng: 76.9708, radiusMeters: 8000 },
  { label: 'vagamon', lat: 9.6862, lng: 76.9052, radiusMeters: 6500 },
  { label: 'wayanad', lat: 11.6085, lng: 76.0836, radiusMeters: 18000 },
  { label: 'coorg', lat: 12.4244, lng: 75.7382, radiusMeters: 15000 },
  { label: 'chikmagalur', lat: 13.3161, lng: 75.7720, radiusMeters: 12000 },
  { label: 'nandi hills', lat: 13.3702, lng: 77.6835, radiusMeters: 4000 },
  { label: 'horsley hills', lat: 13.6524, lng: 78.4000, radiusMeters: 4000 },
  { label: 'tirumala', lat: 13.6833, lng: 79.3472, radiusMeters: 4500 },
  { label: 'srisailam', lat: 16.0733, lng: 78.8687, radiusMeters: 7000 },
  { label: 'araku valley', lat: 18.3273, lng: 82.8775, radiusMeters: 10000 },
  { label: 'sakleshpur', lat: 12.9442, lng: 75.7866, radiusMeters: 10000 },
  { label: 'mm hills', lat: 12.0320, lng: 77.5906, radiusMeters: 6000 },
  { label: 'br hills', lat: 11.9955, lng: 77.1436, radiusMeters: 6000 },
  { label: 'agumbe', lat: 13.5087, lng: 75.0959, radiusMeters: 6000 },
  { label: 'ponmudi', lat: 8.7599, lng: 77.1169, radiusMeters: 5000 },
  { label: 'nelliyampathy', lat: 10.5354, lng: 76.6936, radiusMeters: 7000 },
  { label: 'idukki', lat: 9.8494, lng: 76.9710, radiusMeters: 12000 },
  { label: 'gavi', lat: 9.4357, lng: 77.1656, radiusMeters: 6000 }
];

function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Detects whether a destination/route includes a ghat hill station and returns
 * the one-time flat hill surcharge for the vehicle category plus AC policy.
 * Priority:
 * 1. Live DEM elevation + climb physics (`routeMeta.isHillStation`) — works for any Plus Code, resort, or unnamed hill.
 * 2. Coordinate geofence (`coords`) fallback.
 * 3. Keyword matching (`routeText`) fallback.
 */
export function getHillChargeForRoute(
  routeText = '',
  vehicleNameOrId = 'Swift Dzire',
  tariffOverride = null,
  coords = null,
  routeMeta = null
) {
  const master = tariffOverride || getMasterTariff();
  const hillConfig = master.hill_charges || baseTariffConfig.hill_charges || {};
  const keywords = Array.isArray(hillConfig.keywords) ? hillConfig.keywords : [];
  const normalized = String(routeText || '').toLowerCase().trim();
  let matchedHill = routeMeta?.isHillStation
    ? `ghat (${routeMeta.hillElevationM ?? ''}m)`
    : null;

  if (!matchedHill && normalized) {
    matchedHill = keywords.find((kw) => normalized.includes(String(kw).toLowerCase())) || null;
  }

  const coordsList = Array.isArray(coords) ? coords : (coords ? [coords] : []);
  if (!matchedHill && coordsList.length > 0) {
    for (const pt of coordsList) {
      if (!pt || !Number.isFinite(Number(pt.lat)) || !Number.isFinite(Number(pt.lng))) continue;
      const cLat = Number(pt.lat);
      const cLng = Number(pt.lng);
      const zone = HILL_STATION_ZONES.find(
        (z) => haversineDistanceMeters(cLat, cLng, z.lat, z.lng) <= z.radiusMeters
      );
      if (zone) {
        matchedHill = zone.label;
        break;
      }
    }
  }

  if (!matchedHill) {
    return {
      isHillStation: false,
      hillCharge: 0,
      matchedHill: null,
      acPolicy: ''
    };
  }

  const vehicleCategory = getVehiclePermitCategory(vehicleNameOrId);
  const hillCharge = Number(hillConfig.rates?.[vehicleCategory] ?? 0);

  return {
    isHillStation: true,
    hillCharge,
    matchedHill,
    acPolicy: hillConfig.acPolicy || 'AC will be switched off during steep uphill ghat climbs to prevent engine overheating.'
  };
}

/**
 * Unified replacement for estimateRoadExtras across QuotationEngine, OutstationQuotationModal, and AirportBookingEngine.
 */
export function estimateRoadExtrasFromMaster(
  pickup = '',
  drop = '',
  distanceKm = 0,
  days = 1,
  isRoundTrip = true,
  vehicle = 'Swift Dzire',
  tariffOverride = null
) {
  const master = tariffOverride || getMasterTariff();
  const text = `${pickup || ''} ${drop || ''}`.trim();
  const nights = isRoundTrip ? Math.max(0, (Number(days) || 1) - 1) : 0;

  const permitInfo = getStatePermitForRoute(text, vehicle, isRoundTrip, distanceKm, master);
  const statePermitEst = permitInfo.permitCost;
  const tollsEst = permitInfo.tollsEst;
  const driverNightStayEst = 0;
  const roadExtrasEst = tollsEst + statePermitEst;

  return {
    stateCode: permitInfo.stateCode,
    stateName: permitInfo.stateName,
    vehicleCategory: permitInfo.vehicleCategory,
    statePermitEst,
    tollsEst,
    nights,
    driverNightStayEst,
    roadExtrasEst
  };
}

/**
 * Computes the flat Chennai city airport transfer fare from the Single Master Tariff
 * using point-to-point distance slabs (base 15 km + extra km rate, symmetric for Pickup & Drop).
 */
export function getCityAirportFlatFareFromMaster(locText = '', selectedVeh = 'Swift Dzire', tariffOverride = null) {
  const master = tariffOverride || getMasterTariff();
  const airportConfig = master.airport_tariffs || baseTariffConfig.airport_tariffs;
  const zones = airportConfig?.city_zones || {};
  const slabs = airportConfig?.city_vehicle_slabs || {};
  const baseKm = Number(airportConfig?.base_km) || 15;

  const t = (locText || '').toLowerCase();
  let passengerKm = zones.south?.typical_passenger_km || 12;

  if (
    t.includes('ambattur') ||
    t.includes('avadi') ||
    t.includes('madhavaram') ||
    t.includes('redhills') ||
    t.includes('red hills') ||
    t.includes('kolathur') ||
    t.includes('puzhal')
  ) {
    passengerKm = zones.north_west?.typical_passenger_km || 28;
  } else if (
    t.includes('ecr') ||
    t.includes('kovalam') ||
    t.includes('muttukadu') ||
    t.includes('kanathur') ||
    t.includes('akkarai') ||
    t.includes('injambakkam')
  ) {
    passengerKm = zones.ecr?.typical_passenger_km || 28;
  } else if (
    t.includes('omr') ||
    t.includes('sholinganallur') ||
    t.includes('siruseri') ||
    t.includes('navalur') ||
    t.includes('perungudi') ||
    t.includes('thoraipakkam') ||
    t.includes('kelambakkam')
  ) {
    passengerKm = zones.omr?.typical_passenger_km || 22;
  } else if (
    t.includes('central') ||
    t.includes('t nagar') ||
    t.includes('t. nagar') ||
    t.includes('anna nagar') ||
    t.includes('egmore') ||
    t.includes('mylapore') ||
    t.includes('besant nagar') ||
    t.includes('adyar') ||
    t.includes('triplicane') ||
    t.includes('marina') ||
    t.includes('nungambakkam') ||
    t.includes('vadapalani') ||
    t.includes('koyambedu') ||
    t.includes('kilpauk') ||
    t.includes('royapettah') ||
    t.includes('thiruvanmiyur')
  ) {
    passengerKm = zones.central?.typical_passenger_km || 17;
  } else if (
    t.includes('tambaram') ||
    t.includes('guindy') ||
    t.includes('pallavaram') ||
    t.includes('chromepet') ||
    t.includes('alandur') ||
    t.includes('velachery') ||
    t.includes('medavakkam') ||
    t.includes('sithalapakkam') ||
    t.includes('madipakkam') ||
    t.includes('porur')
  ) {
    passengerKm = zones.south?.typical_passenger_km || 12;
  } else {
    passengerKm = zones.central?.typical_passenger_km || 17;
  }

  const v = String(selectedVeh || '').toLowerCase();
  const slabKey =
    v.includes('urbania') ? 'Force Urbania VIP Luxury' :
    v.includes('26') || v.includes('mini bus') ? '26-Seater Mini Bus / Force Tempo' :
    v.includes('20') ? '20-Seater Grand Force Tempo' :
    v.includes('17') ? '17-Seater Executive Force Tempo' :
    v.includes('14') ? '14-Seater Executive Force Tempo' :
    v.includes('tempo') || v.includes('traveller') ? 'Tempo Traveller' :
    v.includes('crysta') ? 'Innova Crysta' :
    v.includes('innova') ? 'Innova' :
    v.includes('carens') ? 'Kia Carens' :
    v.includes('ertiga') || v.includes('xl6') ? 'Maruti Ertiga' :
    'Swift Dzire';

  const slab = slabs[slabKey] || { base_fare: 950, extra_km_rate: 28 };
  const extraRate = Number(slab.extra_km_rate) || 28;
  const extraKm = Math.max(0, passengerKm - baseKm);
  return Math.round((slab.base_fare + extraKm * extraRate) / 50) * 50;
}
