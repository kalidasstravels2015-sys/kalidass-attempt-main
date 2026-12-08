// src/lib/quoteAssistantEngine.ts
import fs from 'node:fs';
import path from 'node:path';
import baseTariffConfig from '../data/tariff_config.json';
import {
  extractTripIntentWithGemini,
  calculateUnifiedQuoteOptions,
  formatWhatsAppQuote,
  getCommercialPolicies,
} from '../utils/unifiedQuoteEngine.js';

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
  const policies = getCommercialPolicies(tariff);

  // 1. Structured intent extraction (LLM ONLY parses JSON; 100% of math is deterministic in unifiedQuoteEngine)
  const attachments = audioBase64
    ? [{ mimeType: audioMimeType, data: audioBase64, name: 'voice_note.mp3' }]
    : [];

  let intent: any;
  if (mode === 'ai' && (rawText || audioBase64)) {
    intent = await extractTripIntentWithGemini({
      text: rawText,
      attachments,
      apiKey,
    });
  } else {
    const reqStops = Array.isArray(body.stops) && body.stops.length > 0
      ? body.stops
      : (body.destination ? [body.destination] : ['Puducherry']);
    const tripTypeStr = String(body.tripType || 'Round Trip').toLowerCase();
    const mappedTripType = tripTypeStr.includes('local')
      ? 'local'
      : tripTypeStr.includes('one')
        ? 'oneway'
        : 'round';
    intent = {
      isQuoteRequest: true,
      tripCategory: mappedTripType === 'local' ? 'local' : 'outstation',
      tripType: mappedTripType,
      pickup: body.pickup || 'Chennai',
      stops: reqStops,
      drop: reqStops[reqStops.length - 1] || body.destination || 'Puducherry',
      returnToOrigin: mappedTripType === 'round',
      days: Math.max(1, Number(body.days) || 1),
      paxCount: Number(body.paxCount) || null,
      paxLabel: body.paxCount ? String(body.paxCount) : '',
      vehicleKeys: body.vehicleKey ? [body.vehicleKey] : ['Swift Dzire'],
      travelDates: body.travelDates || '',
      pickupTime: body.pickupTime || '',
      needGst: Boolean(body.needGst),
      mentionsGst: Boolean(body.mentionsGst || body.needGst),
      mentionsNightDriving: Boolean(body.mentionsNightDriving),
      nightDrivingNights: Number(body.nightDrivingNights) || 0,
      mentionsLocalSightseeing: Boolean(body.mentionsLocalSightseeing),
      mentionsLuggage: Boolean(body.mentionsLuggage),
      mentionsAirportPickup: String(body.pickup || '').toLowerCase().includes('airport'),
      customerName: body.customerName || 'Guest',
      customerPhone: body.customerPhone || '',
      oneWayKm: Number(body.estimatedKmOneWay) || 0,
      notes: body.notes || '',
    };
  }

  // 2. Deterministic calculation via Unified Quote Engine
  const quotes = await calculateUnifiedQuoteOptions(intent, tariff);
  const primary = quotes[0];

  // Build comparison vehicle options if customer only requested 1 vehicle (for FastQuoteDesk 3-option mode)
  let comparisonQuotes = quotes;
  if (quotes.length === 1) {
    let compKeys = ['Swift Dzire', 'Maruti Ertiga', 'Innova'];
    if ((primary.paxCount || 0) >= 8 || primary.vehicleCategory === 'tempo' || primary.vehicleCategory === 'coach') {
      compKeys = ['Innova', 'Innova Crysta', primary.vehicleKey === 'Innova' || primary.vehicleKey === 'Innova Crysta' ? 'Tempo Traveller' : primary.vehicleKey];
    } else if (primary.vehicleKey === 'Innova Crysta' || primary.vehicleKey === 'Innova' || (primary.paxCount || 0) >= 5) {
      compKeys = ['Maruti Ertiga', 'Innova', 'Innova Crysta'];
    }
    if (!compKeys.includes(primary.vehicleKey)) {
      compKeys = [primary.vehicleKey, ...compKeys.slice(0, 2)];
    }
    comparisonQuotes = await calculateUnifiedQuoteOptions({ ...intent, vehicleKeys: compKeys }, tariff);
  }

  const whatsappSingleBill = formatWhatsAppQuote(quotes);
  const whatsappMultiBill = formatWhatsAppQuote(comparisonQuotes);

  const estOneWayKm = primary.tripType === 'round'
    ? Math.round((primary.estimatedRoadKm || primary.billedKm) / 2)
    : Math.round(primary.estimatedRoadKm || primary.billedKm);

  const extracted = {
    customerName: intent.customerName || body.customerName || 'Guest',
    customerPhone: intent.customerPhone || body.customerPhone || '',
    pickup: primary.pickup,
    destination: primary.stops.length > 1 ? primary.stops.join(' ➔ ') : primary.drop,
    stops: primary.stops,
    travelDates: primary.travelDates || '',
    pickupTime: primary.pickupTime || '',
    days: primary.days,
    paxCount: primary.paxCount || 4,
    paxLabel: primary.paxLabel || '',
    vehicleKey: primary.vehicleKey,
    vehicleKeys: quotes.map((q) => q.vehicleKey),
    tripType: primary.tripType === 'oneway' ? 'One Way Drop' : primary.tripType === 'local' ? 'Local Package' : 'Round Trip',
    estimatedKmOneWay: estOneWayKm,
    needGst: primary.needGst,
    mentionsGst: primary.mentionsGst,
    mentionsNightDriving: primary.mentionsNightDriving,
    nightDrivingNights: primary.nightDrivingNights,
    mentionsLocalSightseeing: primary.mentionsLocalSightseeing,
    mentionsLuggage: primary.mentionsLuggage,
    mentionsAirportPickup: primary.mentionsAirportPickup,
    notes: intent.notes || '',
  };

  const profitMarginPercent = primary.totalFare > 0
    ? Math.round(((primary.estNetMargin || 0) / primary.totalFare) * 100)
    : 0;
  const isSafe = (primary.estNetMargin || 0) >= (primary.days * 1200);

  return {
    success: true,
    extracted,
    quotes,
    calculation: {
      days: primary.days,
      ratePerKm: primary.ratePerKm,
      minRunKm: primary.minPackageKm,
      actualTotalEstimatedRunKm: primary.estimatedRoadKm,
      billableKm: primary.billedKm,
      carAndFuelCharge: primary.kmCost,
      dailyBata: primary.dailyBata,
      driverBataTotal: primary.driverBata,
      statePermit: primary.statePermit,
      hillCharge: primary.hillCharge,
      includedToll: primary.includedToll,
      gstAmount: primary.gstAmount,
      totalQuoteFare: primary.totalFare,
      advance: policies.advance,
      balanceToDriver: primary.balanceToDriver,
      realFuelCost: primary.estFuelCost || 0,
      realDriverPayout: primary.driverBata,
      hardOutOfPocketCost: (primary.estFuelCost || 0) + primary.driverBata + primary.statePermit + primary.hillCharge,
      netOwnerProfit: primary.estNetMargin || 0,
      profitMarginPercent,
      isSafe,
      tollsPolicy: primary.tollsPolicy,
    },
    whatsappBill: quotes.length === 1 && intent.explicitVehicleProvided ? whatsappSingleBill : whatsappMultiBill,
    whatsappSingleBill,
    whatsappMultiBill,
  };
}
