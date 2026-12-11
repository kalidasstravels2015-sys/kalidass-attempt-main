import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import { calculateQuote, type QuoteRequest } from '../../utils/bookingFareCalculator';
import { isChennaiOrigin, matchKnownDestination } from '../../utils/routeDistanceAndToll';
import { computeLiveGoogleQuote, formatCleanWhatsAppQuote } from '../../lib/pricingCore';

export const prerender = false; // Dynamic serverless endpoint

function readServerGoogleRoutesKey(): string {
  if (process.env.GOOGLE_ROUTES_API_KEY) return process.env.GOOGLE_ROUTES_API_KEY;
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const match = fs.readFileSync(envPath, 'utf8').match(/^GOOGLE_ROUTES_API_KEY\s*=\s*(.+)$/m);
      if (match) return match[1].replace(/["']/g, '').trim();
    }
  } catch (_) {}
  return '';
}

export const GET: APIRoute = async ({ url }) => {
  const params = url.searchParams;
  const service = (params.get('service') || params.get('tab') || 'outstation').toLowerCase();
  const vehicle = params.get('vehicle') || params.get('car') || 'Sedan';
  const dest = params.get('dest') || params.get('destination') || 'pondicherry';
  const stopsParam = params.get('stops') || '';
  const pickup = params.get('pickup') || params.get('from') || 'Chennai';
  const days = params.get('days') || '1';
  const type = (params.get('type') || params.get('tripType') || 'round').toLowerCase();
  const pkg = params.get('pkg') || params.get('package') || 'local_4hr_pkg';
  const needGst = params.get('gst') === 'true' || params.get('gst') === '1';
  const airportDirection = (params.get('direction') || 'to_airport') as 'to_airport' | 'from_airport';
  const driverType = params.get('driverType') as any;
  const corporatePkg = params.get('corporatePkg') || undefined;

  const stopsList = stopsParam
    ? stopsParam.split(/[,;|>➔→]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  // Multi-stop or custom outstation queries route directly through Google Routes API + Unified Pricing Core
  if (
    service === 'outstation' &&
    (stopsList.length >= 2 || !isChennaiOrigin(pickup) || !matchKnownDestination(dest))
  ) {
    try {
      const apiKey = readServerGoogleRoutesKey();
      const q = await computeLiveGoogleQuote({
        origin: pickup,
        stops: stopsList.length > 0 ? stopsList : [dest],
        days: Math.max(1, parseInt(days, 10) || 1),
        vehicle,
        tripType: type.includes('one') ? 'oneway' : 'round',
        gst: needGst,
        apiKey,
      });

      return new Response(
        JSON.stringify(
          {
            source: 'google_routes_pricing_core',
            currency: 'INR',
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
            balance: q.balance,
            tollsPolicy: q.tollsPolicy,
            crossesStates: q.crossesStates,
            googleMapsUrl: q.googleMapsUrl,
            legs: q.legs,
            whatsappSummary: formatCleanWhatsAppQuote(q),
          },
          null,
          2
        ),
        {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=3600',
          },
        }
      );
    } catch (_) {}
  }

  const quoteReq: QuoteRequest = {
    service,
    vehicle,
    dest,
    pickup,
    days,
    type,
    pkg,
    needGst,
    airportDirection,
    driverType,
    corporatePkg,
  };

  const result = calculateQuote(quoteReq);

  return new Response(JSON.stringify(result, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
