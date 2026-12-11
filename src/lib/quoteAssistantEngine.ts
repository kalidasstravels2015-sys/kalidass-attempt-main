// src/lib/quoteAssistantEngine.ts
import fs from 'node:fs';
import path from 'node:path';
import baseTariffConfig from '../data/tariff_config.json';
import {
  extractTripIntent,
  calculateQuoteFromDistance,
  computeLiveGoogleQuote,
  formatCleanWhatsAppQuote,
  getPolicies,
} from '../lib/pricingCore.js';

// Known one-way distances from Chennai
export const KNOWN_ONE_WAY_KM: Record<string, number> = {
  pondicherry: 151,
  puducherry: 151,
  auroville: 150,
  tirupati: 135,
  tirumala: 155,
  vellore: 137,
  kanchipuram: 75,
  mahabalipuram: 56,
  pichavaram: 225,
  chidambaram: 215,
  kumbakonam: 298,
  thanjavur: 342,
  trichy: 332,
  madurai: 462,
  coimbatore: 505,
  salem: 340,
  tiruvannamalai: 195,
  bangalore: 346,
  bengaluru: 346,
  mysore: 480,
  ooty: 555,
  kodaikanal: 530,
  rameshwaram: 575,
  kanyakumari: 708
};

// AC fuel mileage (km / litre)
export const VEHICLE_MILEAGE: Record<string, number> = {
  'Swift Dzire': 16.5,
  'Toyota Etios': 16.0,
  'Maruti Ertiga': 14.0,
  'Innova': 11.5,
  'Innova Crysta': 11.0,
  'Tempo Traveller': 7.5,
  '12-Seater': 7.5,
  '17-Seater': 7.0
};

export const DIESEL_PRICE_PER_LITRE = 93.5;

export function getApiKey(): string | null {
  let apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    try {
      const envPath = path.resolve(process.cwd(), '.env');
      if (fs.existsSync(envPath)) {
        const m = fs.readFileSync(envPath, 'utf8').match(/GEMINI_API_KEY\s*=\s*(.+)/);
        if (m) apiKey = m[1].trim();
      }
    } catch (_) {}
  }
  return apiKey || null;
}

export function loadTariffConfig() {
  try {
    const tariffPath = path.resolve(process.cwd(), 'src/data/tariff_config.json');
    if (fs.existsSync(tariffPath)) {
      return JSON.parse(fs.readFileSync(tariffPath, 'utf8'));
    }
  } catch (_) {}
  return baseTariffConfig;
}

export async function processQuoteAssistant(body: any) {
  const mode = body.mode || 'ai'; // 'ai' | 'calc' | 'adjust'
  const rawText = String(body.text || '').trim();
  const audioBase64 = body.audioBase64 || null;
  const audioMimeType = body.audioMimeType || 'audio/mp3';
  const apiKey = getApiKey();

  // Mode: Interactive AI Adjustment of Existing Quotation
  if (mode === 'adjust') {
    const currentQuote = String(body.currentQuote || '').trim();
    const instruction = String(body.instruction || '').trim();
    if (!instruction) {
      return { success: false, error: 'No adjustment instruction provided' };
    }

    if (apiKey) {
      try {
        const adjustPrompt = `You are the lead travel quote dispatcher for Kalidass Travels (Chennai).
Your job is to update an existing WhatsApp customer fare quotation based on the business operator's adjustment or correction instruction.

OPERATOR'S CORRECTION / INSTRUCTION:
"${instruction}"

CURRENT WHATSAPP QUOTATION:
"""
${currentQuote}
"""

RULES:
1. Apply the correction precisely:
   - If they ask for a discount (e.g. "₹300 discount", "give 5% off"), adjust the total estimate price clearly and mention the discount.
   - If they ask to add tolls/permits (e.g. "Add Tirumala permit ₹500", "Add AP border tax"), add it cleanly to EXTRA CHARGES or the fare breakdown.
   - If they specify pickup time or location (e.g. "Pickup at 4:30 AM Chennai Airport T2"), update the TRIP DETAILS section.
   - If they ask to change vehicle options or focus (e.g. "Only Dzire and Innova", "Remove tempo"), modify the VEHICLE FARE OPTIONS section accordingly.
   - If they ask for Tamil greeting or friendly local touch, add appropriate greetings (e.g. "வணக்கம் / Hello").
   - If they ask to make it shorter/punchier, condense bullet points while retaining rates, vehicle, and booking terms.
2. Maintain standard WhatsApp formatting:
   - Keep zero emojis, zero asterisk field labels (write Pickup:, Vehicle:, Call:, NEVER *Vehicle:*), and clean bullet points (•).
   - Retain Kalidass Travels booking terms: ₹500 advance for cars / ₹1,000 for Tempo Traveller, Force Urbania & Mini Bus (UPI: saravn.appu@okhdfcbank), 100% deducted from final bill, balance to driver at trip end. Call: +91 89395 39211.
   - Multi-day highway FASTag tolls & parking are strictly extra at actuals as per slip (never bundle into fixed multi-day totals).
3. Return ONLY the finalized, ready-to-send WhatsApp quotation text.
   Do NOT output markdown code blocks (no \`\`\` or \`\`\`whatsapp), and do NOT include any introductory or concluding chat remarks like "Here is your updated quote:". Just the message itself.`;

        const geminiModels = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-pro-latest'];
        for (const model of geminiModels) {
          try {
            const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: adjustPrompt }] }],
                generationConfig: { temperature: 0.2, maxOutputTokens: 2000 }
              })
            });

            if (res.ok) {
              const data = await res.json();
              let textPart = data.candidates?.[0]?.content?.parts?.find((p: any) => p.text && !p.thought)?.text || data.candidates?.[0]?.content?.parts?.[0]?.text || '';
              textPart = textPart.replace(/^```(?:whatsapp|markdown|text)?\n?/i, '').replace(/\n?```$/i, '').trim();
              if (textPart && textPart.length > 50) {
                return {
                  success: true,
                  updatedQuote: textPart,
                  instructionApplied: instruction,
                  method: 'ai'
                };
              }
            }
          } catch (_) {}
        }
      } catch (_) {}
    }

    // Smart Fallback Rule Engine if API is unavailable
    let fallbackText = currentQuote;
    const lowerInst = instruction.toLowerCase();

    // Check discount
    const discMatch = lowerInst.match(/(?:discount|reduce|less|off|minus)\s*(?:by|of)?\s*(?:rs\.?|₹)?\s*(\d+)/i) ||
                      lowerInst.match(/(\d+)\s*(?:rs|₹)?\s*(?:discount|off|less|reduce)/i);
    if (discMatch) {
      const disc = parseInt(discMatch[1], 10);
      fallbackText = fallbackText.replace(/(👉\s*TOTAL ESTIMATE\s*:\s*₹?)([0-9,]+)/g, (_, prefix, val) => {
        const orig = parseInt(val.replace(/,/g, ''), 10);
        const updated = Math.max(0, orig - disc);
        return `${prefix}${updated.toLocaleString('en-IN')} *(Special Owner Discount applied: -₹${disc})*`;
      });
    }

    // Check pickup time
    const timeMatch = instruction.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.))/i);
    if (timeMatch && fallbackText.includes('Dates:')) {
      fallbackText = fallbackText.replace(/(Dates:[^\n]+)/, `$1\n• Reporting Time: ${timeMatch[1].toUpperCase()} sharp`);
    }

    // Check Tamil greeting
    if (lowerInst.includes('tamil') || lowerInst.includes('vanakkam')) {
      fallbackText = fallbackText.replace(/Hello [^,]+,/i, 'வணக்கம் / Hello Sir/Madam,');
    }

    return {
      success: true,
      updatedQuote: fallbackText,
      instructionApplied: instruction,
      method: 'heuristic'
    };
  }

  const tariff = loadTariffConfig();
  const policies = getPolicies(tariff);
  const routesKey = process.env.GOOGLE_ROUTES_API_KEY || (() => {
    try {
      const envPath = path.resolve(process.cwd(), '.env');
      if (fs.existsSync(envPath)) {
        const m = fs.readFileSync(envPath, 'utf8').match(/^GOOGLE_ROUTES_API_KEY\s*=\s*(.+)$/m);
        if (m) return m[1].replace(/["']/g, '').trim();
      }
    } catch (_) {}
    return '';
  })();

  let intent: any;
  if (mode === 'ai' && rawText) {
    intent = await extractTripIntent(rawText, [], apiKey || '');
  }

  const reqStops = intent?.stops?.length
    ? intent.stops
    : Array.isArray(body.stops) && body.stops.length > 0
      ? body.stops
      : (body.destination ? [body.destination] : ['Puducherry']);
  const tripTypeStr = String(intent?.tripType || body.tripType || 'Round Trip').toLowerCase();
  const mappedTripType = tripTypeStr.includes('local') ? 'local' : tripTypeStr.includes('one') ? 'oneway' : 'round';
  const daysNum = Math.max(1, Number(intent?.days || body.days) || 1);
  const vehicleStr = intent?.vehicle || body.vehicleKey || 'Swift Dzire';
  const originStr = intent?.origin || body.pickup || 'Chennai';
  const overrideKm = Number(body.estimatedKmOneWay) > 0 && mode !== 'ai'
    ? (mappedTripType === 'round' ? Number(body.estimatedKmOneWay) * 2 : Number(body.estimatedKmOneWay))
    : 0;

  const primaryQuote = await computeLiveGoogleQuote({
    origin: originStr,
    stops: reqStops,
    days: daysNum,
    vehicle: vehicleStr,
    paxCount: intent?.paxCount || body.paxCount || null,
    tripType: mappedTripType,
    localHours: mappedTripType === 'local' ? (Number(intent?.localHours) || 8) : 0,
    gst: Boolean(intent?.gst || body.needGst),
    discount: Number(intent?.discount) || 0,
    overrideKm,
    apiKey: routesKey,
    tariff,
  });

  // Reuse the same verified routeKm for comparison vehicles (0 extra Google Routes calls)
  let compKeys = ['Swift Dzire', 'Maruti Ertiga', 'Innova'];
  if (primaryQuote.vehicle.isLargeVehicle || (Number(body.paxCount) || 0) >= 8) {
    compKeys = ['Innova', 'Innova Crysta', primaryQuote.vehicle.key];
  } else if (primaryQuote.vehicle.key === 'Innova Crysta' || primaryQuote.vehicle.key === 'Innova') {
    compKeys = ['Maruti Ertiga', 'Innova', 'Innova Crysta'];
  }
  if (!compKeys.includes(primaryQuote.vehicle.key)) {
    compKeys = [primaryQuote.vehicle.key, ...compKeys.slice(0, 2)];
  }
  const comparisonQuotes = compKeys.map((k) =>
    calculateQuoteFromDistance({
      origin: primaryQuote.origin,
      stops: primaryQuote.stops,
      routeKm: primaryQuote.actualKm,
      days: primaryQuote.days,
      vehicle: k,
      tripType: primaryQuote.tripType,
      localHours: primaryQuote.localHours || 0,
      crossesStates: primaryQuote.crossesStates,
      isHillRoute: primaryQuote.isHillRoute,
      hillDestination: primaryQuote.hillDestination,
      legs: primaryQuote.legs,
      durationMinutes: primaryQuote.durationMinutes,
      gst: primaryQuote.gstIncluded,
      discount: primaryQuote.discount,
      tariff,
    })
  );

  const metaOpts = {
    customerName: body.customerName || 'Guest',
    travelDates: intent?.travelDates || body.travelDates || '',
    pickupTime: intent?.pickupTime || body.pickupTime || '',
  };
  const whatsappSingleBill = formatCleanWhatsAppQuote(primaryQuote, metaOpts);
  const whatsappMultiBill = comparisonQuotes
    .map((q) => formatCleanWhatsAppQuote(q, metaOpts))
    .join('\n\n==============================\n\n');

  const estOneWayKm = primaryQuote.tripType === 'round'
    ? Math.round(primaryQuote.actualKm / 2)
    : primaryQuote.actualKm;

  const extracted = {
    customerName: body.customerName || 'Guest',
    customerPhone: body.customerPhone || '',
    pickup: primaryQuote.origin,
    destination: primaryQuote.stops.length > 1 ? primaryQuote.stops.join(' ➔ ') : (primaryQuote.stops[0] || 'Puducherry'),
    stops: primaryQuote.stops,
    travelDates: metaOpts.travelDates,
    pickupTime: metaOpts.pickupTime,
    days: primaryQuote.days,
    paxCount: Number(intent?.paxCount || body.paxCount) || 4,
    paxLabel: body.paxCount ? String(body.paxCount) : '',
    vehicleKey: primaryQuote.vehicle.key,
    vehicleKeys: [primaryQuote.vehicle.key],
    tripType: primaryQuote.tripType === 'oneway' ? 'One Way Drop' : primaryQuote.tripType === 'local' ? 'Local Package' : 'Round Trip',
    estimatedKmOneWay: estOneWayKm,
    needGst: primaryQuote.gstIncluded,
    mentionsGst: primaryQuote.gstIncluded,
    mentionsNightDriving: false,
    nightDrivingNights: 0,
    mentionsLocalSightseeing: false,
    mentionsLuggage: false,
    mentionsAirportPickup: primaryQuote.origin.toLowerCase().includes('airport'),
    notes: body.notes || '',
  };

  const mileage = primaryQuote.vehicle.category === 'coach' ? 6.5 : primaryQuote.vehicle.category === 'tempo' ? 7.5 : primaryQuote.vehicle.category === 'muv' ? 11.2 : primaryQuote.vehicle.category === 'suv' ? 14 : 16.5;
  const realFuelCost = Math.round((primaryQuote.billedKm / mileage) * 93.5);
  const netProfit = Math.max(0, primaryQuote.subtotal - realFuelCost - primaryQuote.driverBata);
  const profitMarginPercent = primaryQuote.totalFare > 0 ? Math.round((netProfit / primaryQuote.totalFare) * 100) : 0;
  const isSafe = netProfit >= (primaryQuote.days * 1200);

  return {
    success: true,
    extracted,
    quotes: [primaryQuote],
    calculation: {
      days: primaryQuote.days,
      ratePerKm: primaryQuote.ratePerKm,
      minRunKm: primaryQuote.minKmTotal,
      actualTotalEstimatedRunKm: primaryQuote.actualKm,
      billableKm: primaryQuote.billedKm,
      carAndFuelCharge: primaryQuote.baseFare,
      dailyBata: primaryQuote.vehicle.driverBata,
      driverBataTotal: primaryQuote.driverBata,
      statePermit: primaryQuote.permitTotal,
      hillCharge: primaryQuote.hillCharge,
      includedToll: 0,
      gstAmount: primaryQuote.gstAmount,
      totalQuoteFare: primaryQuote.totalFare,
      advance: primaryQuote.advance,
      balanceToDriver: primaryQuote.balance,
      realFuelCost,
      realDriverPayout: primaryQuote.driverBata,
      hardOutOfPocketCost: realFuelCost + primaryQuote.driverBata + primaryQuote.permitTotal + primaryQuote.hillCharge,
      netOwnerProfit: netProfit,
      profitMarginPercent,
      isSafe,
      tollsPolicy: primaryQuote.tollsPolicy,
    },
    whatsappBill: whatsappSingleBill,
    whatsappSingleBill,
    whatsappMultiBill,
  };
}
