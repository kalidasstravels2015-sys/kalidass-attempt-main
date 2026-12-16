import tariffConfig from '../../src/data/tariffConfig.generated.js';
import {
  calculateAirportTransferFare,
  getOfficialAirportParking,
} from '../../src/utils/airportTransferFare.js';
import { computeOutstationRoundTripEstimate } from '../../src/utils/outstationFareHelper.js';
import {
  calculateExactRouteToll,
  isChennaiOrigin,
  matchKnownDestination,
} from '../../src/utils/routeDistanceAndToll.js';
import {
  computeLiveGoogleQuote,
  formatCleanWhatsAppQuote,
} from '../../src/lib/pricingCore.js';
import { getGoogleRoutesApiKey } from '../../src/lib/googleRoutes.js';

/**
 * Live Itemized Quote API (/api/quote-summary.json) — Cloudflare Pages Function
 *
 * Powers OpenAPI / AI assistant tool calls (ChatGPT, Gemini, Perplexity, Claude)
 * with exact, all-inclusive, zero-hidden-extra fare breakdowns matching the live site.
 */

function jsonResponse(body, status = 200, cacheSeconds = 900) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Cache-Control': status === 200 ? `public, max-age=${cacheSeconds}` : 'no-store',
    },
  });
}

function resolveLocalVehicle(vehicleInput) {
  const vehicles = tariffConfig.vehicles || {};
  const q = String(vehicleInput || 'Swift Dzire').toLowerCase().trim();
  const entries = Object.entries(vehicles);
  const exact = entries.find(([k]) => k.toLowerCase() === q);
  if (exact) return exact;
  if (q.includes('crysta')) return entries.find(([k]) => /crysta/i.test(k)) || entries[0];
  if (q.includes('innova')) return entries.find(([k]) => /^toyota innova$/i.test(k) || (/innova/i.test(k) && !/crysta/i.test(k))) || entries[0];
  if (q.includes('ertiga') || q.includes('xl6')) return entries.find(([k]) => /ertiga/i.test(k)) || entries[0];
  if (q.includes('carens')) return entries.find(([k]) => /carens/i.test(k)) || entries[0];
  if (q.includes('urbania')) return entries.find(([k]) => /urbania/i.test(k)) || entries[0];
  if (q.includes('26')) return entries.find(([k]) => /26/i.test(k)) || entries[0];
  if (q.includes('20')) return entries.find(([k]) => /20/i.test(k)) || entries[0];
  if (q.includes('17')) return entries.find(([k]) => /17/i.test(k)) || entries[0];
  if (q.includes('14')) return entries.find(([k]) => /14/i.test(k)) || entries[0];
  if (q.includes('tempo') || q.includes('traveller') || q.includes('12')) {
    return entries.find(([k]) => /12/i.test(k) && /tempo/i.test(k)) || entries.find(([k]) => /tempo/i.test(k)) || entries[0];
  }
  return entries.find(([k]) => /dzire|sedan/i.test(k)) || entries[0];
}

function isLargeVehicleName(name = '') {
  return /tempo|traveller|urbania|mini\s*bus|12|14|17|20|26/i.test(String(name));
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const params = url.searchParams;

  const service = (params.get('service') || params.get('tab') || 'outstation').toLowerCase().trim();
  const vehicle = (params.get('vehicle') || params.get('car') || 'Swift Dzire').trim();
  const dest = (params.get('dest') || params.get('destination') || 'pondicherry').trim();
  const stopsParam = (params.get('stops') || '').trim();
  const pickup = (params.get('pickup') || params.get('from') || 'Chennai').trim();
  const days = Math.max(1, parseInt(params.get('days') || '1', 10) || 1);
  const type = (params.get('type') || params.get('tripType') || 'round').toLowerCase().trim();
  const pkg = (params.get('pkg') || params.get('package') || 'local_4hr_pkg').trim();
  const needGst = params.get('gst') === 'true' || params.get('gst') === '1';

  const stopsList = stopsParam
    ? stopsParam.split(/[,;|>➔→]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  const meta = {
    provider: 'Kalidass Travels Chennai',
    website: 'https://kalidasstravels.in/',
    phone: '+91 89395 39211',
    whatsapp: 'https://wa.me/918939539211',
    upiAdvanceId: 'saravn.appu@okhdfcbank',
    currency: 'INR',
    transparencyPolicy: 'All fare components itemized upfront. Zero surge pricing. Booking advance is 100% deducted from final bill and refundable up to 6h prior.',
    paymentOptions: {
      directUpiAndCash: { methods: ['UPI (saravn.appu@okhdfcbank)', 'Cash'], gatewayFeePercent: 0 },
      razorpayCardAndEmi: { methods: ['Credit Card', 'Debit Card', 'Credit Card EMI', 'Debit Card EMI'], gatewayFeePercentApprox: 2.5, note: 'Billed at actuals via Razorpay Payment Link' },
      razorpayPayLaterAndCardlessEmi: { methods: ['Amazon Pay Later', 'Simpl', 'LazyPay', 'Bajaj Finserv Cardless EMI'], gatewayFeePercentApprox: 3.5, note: 'Billed at actuals via Razorpay Payment Link' },
    },
  };

  // 1. Airport Transfer Quote (Chennai Airport MAA -> City or Highway Destination)
  if (service === 'airport' || service === 'airport-taxi') {
    const known = matchKnownDestination(dest);
    const passengerKm = known?.oneWayKm;
    const stateCode = known?.stateCode || 'TN';
    const tollResult =
      passengerKm && passengerKm > 50
        ? calculateExactRouteToll({
            destinationText: dest,
            originText: 'Chennai',
            vehicleNameOrId: vehicle,
            tripType: 'round',
            durationHours: 12,
            days: 1,
          })
        : null;

    const airportRes = calculateAirportTransferFare({
      vehicleKey: vehicle,
      destText: dest,
      passengerKm,
      tollResult,
      stateCode,
      tariffConfig,
    });

    const mlcp = getOfficialAirportParking(vehicle, tariffConfig);
    const gstAmount = needGst ? Math.round((airportRes.taxableAmount ?? airportRes.totalFare) * 0.05) : 0;
    const finalTotal = airportRes.totalFare + gstAmount;
    const advance = airportRes.advance ?? (isLargeVehicleName(vehicle) ? 1000 : 500);

    return jsonResponse({
      ...meta,
      source: 'airport_transfer_engine',
      service: 'airport',
      route: `Chennai International Airport (MAA) -> ${dest}`,
      vehicle: airportRes.vehicleKey || vehicle,
      band: airportRes.band,
      billedKm: airportRes.billedKm,
      ratePerKm: airportRes.ratePerKm,
      allInclusive: true,
      baseFare: airportRes.kmCost ?? airportRes.minPackageCost ?? (airportRes.totalFare - (airportRes.airportParking ?? mlcp.amount)),
      driverBata: airportRes.driverBata || 0,
      tollsAmount: airportRes.includedToll || 0,
      tollPlazas: airportRes.tollResult?.plazaNames || [],
      statePermit: airportRes.statePermit || 0,
      stateCode: airportRes.stateCode || 'TN',
      airportParkingMlcp: airportRes.airportParking ?? mlcp.amount,
      airportParkingSource: airportRes.airportParkingSourceUrl || mlcp.sourceUrl,
      gstAmount,
      totalFare: finalTotal,
      advance,
      balanceToChauffeur: Math.max(0, finalTotal - advance),
      bookingUrl: `https://kalidasstravels.in/services/chennai-airport-taxi/`,
    });
  }

  // 2. Local Hourly Car Rental Quote (Chennai City)
  if (service === 'local' || service === 'hourly') {
    const [vehName, vData] = resolveLocalVehicle(vehicle);
    const validPkgs = ['local_4hr_pkg', 'local_5hr_pkg', 'local_8hr_pkg', 'local_10hr_pkg', 'local_12hr_pkg'];
    const resolvedPkg = validPkgs.includes(pkg) ? pkg : 'local_4hr_pkg';
    const baseFare = Number(vData?.[resolvedPkg] || vData?.local_4hr_pkg || 1600);
    const gstAmount = needGst ? Math.round(baseFare * 0.05) : 0;
    const totalFare = baseFare + gstAmount;
    const advance = isLargeVehicleName(vehName) ? 1000 : 500;

    return jsonResponse({
      ...meta,
      source: 'local_hourly_tariff_engine',
      service: 'local',
      city: 'Chennai',
      vehicle: vehName,
      packageCode: resolvedPkg,
      baseFare,
      driverBata: 0,
      extraKmRate: vData?.extra_km_rate || 15,
      extraHrRate: vData?.extra_hr_rate || 150,
      tollsAndParking: 'Extra as per actual slip (if applicable)',
      gstAmount,
      totalFare,
      advance,
      balanceToChauffeur: Math.max(0, totalFare - advance),
      bookingUrl: `https://kalidasstravels.in/services/local-hourly-cabs/?vehicle=${encodeURIComponent(vehName)}&pkg=${encodeURIComponent(resolvedPkg)}`,
    });
  }

  // 3. Outstation Quote — Live Google Routes Pricing Core for multi-stop or custom routes
  if (stopsList.length >= 2 || !isChennaiOrigin(pickup) || !matchKnownDestination(dest)) {
    try {
      const apiKey = getGoogleRoutesApiKey(context.env || {});
      if (apiKey) {
        const q = await computeLiveGoogleQuote({
          origin: pickup,
          stops: stopsList.length > 0 ? stopsList : [dest],
          days,
          vehicle,
          tripType: type.includes('one') ? 'oneway' : 'round',
          gst: needGst,
          apiKey,
        });

        return jsonResponse({
          ...meta,
          source: 'google_routes_pricing_core',
          service: 'outstation',
          route: q.routeText,
          tripType: q.tripType,
          days: q.days,
          vehicle: q.vehicle.displayName,
          actualKm: q.actualKm,
          billedKm: q.billedKm,
          ratePerKm: q.ratePerKm,
          baseFare: q.baseFare,
          driverBata: q.driverBata,
          hillCharge: q.hillCharge,
          estimatedToll: q.estimatedToll,
          plazaCount: q.plazaCount,
          permitTotal: q.permitTotal,
          permitBreakdown: q.permitBreakdown,
          gstAmount: q.gstAmount,
          totalFare: q.totalFare,
          allInEstimatedTotal: q.allInEstimatedTotal,
          advance: q.advance,
          balanceToChauffeur: q.balance,
          tollsPolicy: q.tollsPolicy,
          crossesStates: q.crossesStates,
          googleMapsUrl: q.googleMapsUrl,
          legs: q.legs,
          whatsappSummary: formatCleanWhatsAppQuote(q),
        });
      }
    } catch (_) {
      // Fall through cleanly to canonical offline estimate
    }
  }

  // 4. Outstation Quote — Canonical Offline Route Estimate (Zero-Latency, Verified NHAI Tolls & Permits)
  const est = computeOutstationRoundTripEstimate({
    destinationText: dest,
    vehicleKey: vehicle,
    days,
    tariffConfig,
  });

  if (!est) {
    return jsonResponse(
      {
        ...meta,
        error: 'Destination not found in offline catalog. Please provide a valid South India city or use /calculator/.',
        calculatorUrl: 'https://kalidasstravels.in/calculator/',
      },
      400,
      0
    );
  }

  const gstAmount = needGst ? Math.round(est.totalFare * 0.05) : 0;
  const totalFare = est.totalFare + gstAmount;
  const advance = isLargeVehicleName(vehicle) ? 1000 : 500;

  return jsonResponse({
    ...meta,
    source: 'canonical_outstation_engine',
    service: 'outstation',
    route: `${pickup} <-> ${est.destinationName || dest}`,
    tripType: 'round',
    days: est.days,
    vehicle,
    billedKm: est.billedKm,
    ratePerKm: est.ratePerKm,
    baseFare: est.kmCost ?? est.baseFare ?? (est.billedKm * est.ratePerKm),
    driverBata: est.driverBata,
    hillCharge: est.hillCharge || 0,
    includedToll: est.includedToll || 0,
    statePermit: est.statePermit || 0,
    stateCode: est.stateCode || 'TN',
    tollsPolicy:
      est.days === 1
        ? 'Verified NHAI FASTag tolls and statutory state entry permit included upfront (1-Day package).'
        : 'Approximate FASTag tolls included in estimated total; settled at actual FASTag receipts. Parking as per actual.',
    gstAmount,
    totalFare,
    advance,
    balanceToChauffeur: Math.max(0, totalFare - advance),
    bookingUrl: `https://kalidasstravels.in/?tab=outstation&dest=${encodeURIComponent(dest)}&vehicle=${encodeURIComponent(vehicle)}&days=${est.days}`,
  });
}
