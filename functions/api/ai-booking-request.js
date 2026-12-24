// Cloudflare Pages Function: /api/ai-booking-request
// Accepts structured booking inquiries from AI assistants (ChatGPT Actions, Claude MCP, Gemini, Perplexity, etc.).
// Computes a live itemized fare via /api/quote-summary.json (Google Routes API first),
// logs the lead to Supabase rd_calculations (separate from Live Dispatch),
// and returns a Quote ID + pre-filled WhatsApp confirmation link + advance payment details.

import { onRequestGet as getQuoteSummary } from './quote-summary.json.js';
import { addQuoteToBuffer } from './_quotesBuffer.js';
import { supabaseRequest } from './_supabase.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

function getKolkataDateCode() {
  const d = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).formatToParts(d);
  const dd = parts.find((p) => p.type === 'day')?.value || '01';
  const mm = parts.find((p) => p.type === 'month')?.value || '01';
  const yy = parts.find((p) => p.type === 'year')?.value || '26';
  return `${dd}${mm}${yy}`;
}

function generateAiQuoteId() {
  const dateCode = getKolkataDateCode();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `AI-${dateCode}-${suffix}`;
}

function sanitizePhone(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '').trim();
  const numericOnly = digits.replace(/\D/g, '');
  if (numericOnly.length < 10 || numericOnly.length > 15) return null;
  return digits.startsWith('+') ? digits : numericOnly.length === 10 ? `+91${numericOnly}` : `+${numericOnly}`;
}

function isLargeVehicle(name = '') {
  return /tempo|traveller|urbania|mini\s*bus|12|14|17|20|26/i.test(String(name));
}

function isWeddingVehicle(service = '', vehicle = '') {
  return /wedding/i.test(String(service)) || /vintage|audi|mercedes|bmw|contessa/i.test(String(vehicle));
}

export async function handleAiBookingRequest(payload, { request, env }) {
  const data = payload && typeof payload === 'object' ? payload : {};

  const customerName = String(data.customerName || data.name || '').trim();
  const phone = sanitizePhone(data.phone || data.mobile || data.customerPhone);

  if (!customerName || customerName.length < 2) {
    return {
      status: 400,
      body: {
        success: false,
        error: 'customerName is required (at least 2 characters).',
      },
    };
  }

  if (!phone) {
    return {
      status: 400,
      body: {
        success: false,
        error: 'A valid phone number (10–15 digits, e.g. +919876543210) is required.',
      },
    };
  }

  const service = String(data.service || 'outstation').toLowerCase().trim();
  const pickup = String(data.pickup || data.from || 'Chennai').trim();
  const destination = String(data.destination || data.dest || '').trim();
  const stopsRaw = Array.isArray(data.stops)
    ? data.stops.map((s) => String(s || '').trim()).filter(Boolean).join(',')
    : String(data.stops || '').trim();
  const vehicle = String(data.vehicle || 'Swift Dzire').trim();
  const days = Math.max(1, Math.min(30, parseInt(data.days || '1', 10) || 1));
  const tripType = String(data.tripType || data.type || 'round').toLowerCase().trim();
  const pkg = String(data.pkg || data.package || 'local_4hr_pkg').trim();
  const needGst = Boolean(data.gst);
  const pickupDate = String(data.pickupDate || data.date || '').trim();
  const pickupTime = String(data.pickupTime || data.time || '').trim();
  const notes = String(data.notes || '').trim();
  const sourceAgent = String(data.sourceAgent || 'ai-agent').trim();

  if (service === 'outstation' && !destination && !stopsRaw) {
    return {
      status: 400,
      body: {
        success: false,
        error: 'For outstation bookings, please provide either destination or stops.',
      },
    };
  }

  // Compute live quote directly via /api/quote-summary.json handler (uses Google Routes API first)
  let quote = null;
  if (['outstation', 'local', 'airport', 'airport-taxi', 'acting-driver', 'corporate'].includes(service)) {
    try {
      const origin = request ? new URL(request.url).origin : 'https://kalidasstravels.in';
      const qUrl = new URL('/api/quote-summary.json', origin);
      qUrl.searchParams.set('service', service);
      qUrl.searchParams.set('pickup', pickup);
      if (destination) qUrl.searchParams.set('dest', destination);
      if (stopsRaw) qUrl.searchParams.set('stops', stopsRaw);
      qUrl.searchParams.set('vehicle', vehicle);
      qUrl.searchParams.set('days', String(days));
      qUrl.searchParams.set('type', tripType);
      if (pkg) qUrl.searchParams.set('pkg', pkg);
      if (needGst) qUrl.searchParams.set('gst', 'true');

      const qRes = await getQuoteSummary({
        request: new Request(qUrl.toString(), { method: 'GET' }),
        env,
      });
      if (qRes && qRes.ok) {
        quote = await qRes.json();
      }
    } catch (_) {
      // Proceed with inquiry logging even if live quote cannot be resolved for a specialty/custom route
    }
  }

  const quoteId = generateAiQuoteId();
  const routeLabel =
    (quote && quote.route) ||
    (stopsRaw ? `${pickup} -> ${stopsRaw.replace(/,/g, ' -> ')}` : destination ? `${pickup} <-> ${destination}` : `${pickup} (${service})`);
  const resolvedVehicle = (quote && quote.vehicle) || vehicle;
  const estimatedFare = Number((quote && (quote.totalFare || quote.allInEstimatedTotal)) || 0);
  const advanceAmountInr =
    (quote && typeof quote.advance === 'number' && quote.advance) ||
    (isWeddingVehicle(service, resolvedVehicle) ? 2000 : isLargeVehicle(resolvedVehicle) ? 1000 : 500);
  const balanceToChauffeur =
    quote && typeof quote.balanceToChauffeur === 'number'
      ? quote.balanceToChauffeur
      : estimatedFare > 0
        ? Math.max(0, estimatedFare - advanceAmountInr)
        : null;

  const isoDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const timestamp = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const metaObj = {
    isoDate,
    sourceAgent,
    service,
    pickupDate,
    pickupTime,
    days,
    tripType,
    needGst,
    stops: stopsRaw || undefined,
    notes: notes || undefined,
    advanceAmountInr,
    quoteSource: quote?.source || 'manual_dispatch_review',
    actualKm: quote?.actualKm ?? quote?.billedKm ?? null,
  };

  // Buffer in edge worker memory
  addQuoteToBuffer({
    quoteId,
    timestamp,
    isoDate,
    createdAt: new Date().toISOString(),
    sourcePage: '/api/ai-booking-request',
    calculatorEngine: `AI Agent (${sourceAgent})`,
    tripType: service === 'outstation' ? (tripType === 'oneway' ? 'One Way' : 'Round Trip') : service,
    pickup,
    drop: destination || stopsRaw || service,
    vehicle: resolvedVehicle,
    distanceKm: String(quote?.actualKm || quote?.billedKm || 'TBD'),
    estimatedFare,
    status: 'AI Booking Request',
    meta: metaObj,
    metadata: JSON.stringify(metaObj),
  });

  // Persist to Supabase rd_calculations (kept separate from Live Dispatch per operational policy)
  let loggedToDb = false;
  try {
    const dbRes = await supabaseRequest(env, 'rd_calculations', {
      method: 'POST',
      prefer: 'return=minimal',
      body: {
        quote_id: quoteId,
        source_page: '/api/ai-booking-request',
        calculator_engine: `AI Agent (${sourceAgent})`,
        trip_type: service === 'outstation' ? (tripType === 'oneway' ? 'One Way' : 'Round Trip') : service,
        pickup,
        drop_location: destination || stopsRaw || service,
        vehicle: resolvedVehicle,
        distance_km: String(quote?.actualKm || quote?.billedKm || 'TBD'),
        estimated_fare: estimatedFare,
        status: 'AI Booking Request',
        guest_name: customerName,
        phone,
        metadata: metaObj,
      },
    });
    loggedToDb = Boolean(dbRes && dbRes.ok);
  } catch (_) {
    loggedToDb = false;
  }

  // Build pre-filled WhatsApp confirmation message
  const waLines = [
    `Hello Kalidass Travels, I would like to confirm my booking inquiry.`,
    `Ref: ${quoteId}`,
    `Name: ${customerName}`,
    `Phone: ${phone}`,
    `Service: ${service.toUpperCase()} (${tripType === 'oneway' ? 'One-Way' : 'Round Trip'}, ${days} Day${days > 1 ? 's' : ''})`,
    `Route: ${routeLabel}`,
    `Vehicle: ${resolvedVehicle}`,
  ];
  if (pickupDate) waLines.push(`Pickup Date: ${pickupDate}${pickupTime ? ` at ${pickupTime}` : ''}`);
  if (estimatedFare > 0) {
    waLines.push(`Estimated Fare: ₹${estimatedFare.toLocaleString('en-IN')}`);
    waLines.push(`Booking Advance: ₹${advanceAmountInr.toLocaleString('en-IN')} (100% deducted from final bill)`);
  }
  if (notes) waLines.push(`Notes: ${notes}`);

  const whatsappUrl = `https://wa.me/918939539211?text=${encodeURIComponent(waLines.join('\n'))}`;

  return {
    status: 200,
    body: {
      success: true,
      quoteId,
      status: 'inquiry_logged',
      loggedToDb,
      bookingSummary: {
        customerName,
        phone,
        service,
        route: routeLabel,
        vehicle: resolvedVehicle,
        days,
        tripType,
        pickupDate: pickupDate || null,
        pickupTime: pickupTime || null,
        estimatedFareInr: estimatedFare || null,
        advanceAmountInr,
        balanceToChauffeurInr: balanceToChauffeur,
        currency: 'INR',
      },
      quote,
      confirmation: {
        whatsappUrl,
        callDispatch: '+91 89395 39211',
        secondaryHelplines: ['+91 63819 39769', '+91 90923 03060'],
        upiId: 'saravn.appu@okhdfcbank',
        advancePolicy: `₹${advanceAmountInr.toLocaleString('en-IN')} refundable booking advance via UPI (saravn.appu@okhdfcbank). 100% deducted from the final bill; full refund if cancelled 6+ hours prior.`,
        paymentOptions: {
          directUpiAndCash: '0% extra fee',
          razorpayCardAndEmi: '~2.5% gateway fee at actuals (Credit/Debit Card & Card EMI)',
          razorpayPayLater: '~3.5% gateway fee at actuals (Amazon Pay Later, Simpl, LazyPay, Bajaj Finserv Cardless EMI)',
        },
        nextSteps: [
          'Share the WhatsApp confirmation link with the customer so they can tap once to confirm directly with Kalidass Travels 24/7 dispatch.',
          `Alternatively, the customer can call +91 89395 39211 and cite Quote Ref ${quoteId}.`,
          `To lock the vehicle immediately, the ₹${advanceAmountInr.toLocaleString('en-IN')} booking advance (100% adjusted in final bill) is payable via UPI to saravn.appu@okhdfcbank.`,
        ],
      },
    },
  };
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet() {
  return jsonResponse({
    endpoint: 'https://kalidasstravels.in/api/ai-booking-request',
    method: 'POST',
    contentType: 'application/json',
    description:
      'Submit a structured cab/Tempo Traveller booking inquiry from an AI assistant (ChatGPT Actions, Claude MCP, Gemini) and receive a Quote ID, live Google Routes fare, UPI advance details, and pre-filled WhatsApp confirmation link.',
    requiredFields: ['customerName', 'phone'],
    optionalFields: [
      'service',
      'pickup',
      'destination',
      'stops',
      'pickupDate',
      'pickupTime',
      'days',
      'tripType',
      'vehicle',
      'gst',
      'notes',
      'sourceAgent',
    ],
    openapi: 'https://kalidasstravels.in/openapi.json',
    mcpEndpoint: 'https://kalidasstravels.in/api/mcp',
  });
}

export async function onRequestPost(context) {
  let payload = null;
  try {
    payload = await context.request.json();
  } catch (_) {
    return jsonResponse({ success: false, error: 'Invalid JSON request body.' }, 400);
  }

  const result = await handleAiBookingRequest(payload, context);
  return jsonResponse(result.body, result.status);
}
