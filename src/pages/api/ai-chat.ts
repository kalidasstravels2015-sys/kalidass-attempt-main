import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import { processAiConciergeQuery, type ChatMessage } from '../../lib/aiConciergeEngine';
import tariffConfig from '../../data/tariff_config.json';
import { computeOutstationRoundTripEstimate } from '../../utils/outstationFareHelper';
import {
  generateValidatedQuote,
} from '../../lib/pricingCore';

function aiPkgLine(dest: string, days?: number) {
  const s = computeOutstationRoundTripEstimate({ destinationText: dest, vehicleKey: 'sedan', days, tariffConfig });
  const e = computeOutstationRoundTripEstimate({ destinationText: dest, vehicleKey: 'ertiga', days, tariffConfig });
  const i = computeOutstationRoundTripEstimate({ destinationText: dest, vehicleKey: 'innova', days, tariffConfig });
  const c = computeOutstationRoundTripEstimate({ destinationText: dest, vehicleKey: 'crysta', days, tariffConfig });
  const t = computeOutstationRoundTripEstimate({ destinationText: dest, vehicleKey: 'tempo', days, tariffConfig });
  if (!s) return '';
  return `${s.days}-Day (${s.billedKm.toLocaleString('en-IN')} km): Sedan ₹${s.totalFare.toLocaleString('en-IN')} | Ertiga ₹${e?.totalFare.toLocaleString('en-IN')} | Innova ₹${i?.totalFare.toLocaleString('en-IN')} | Crysta ₹${c?.totalFare.toLocaleString('en-IN')} | Tempo 12S ₹${t?.totalFare.toLocaleString('en-IN')}`;
}

export const prerender = false;

/**
 * Formats Customer AI replies for the website chat modal:
 * - Preserves friendly emojis, **bold**, and clickable [label](/services/...) markdown links
 * - Extracts optional :::FOLLOWUPS:::[...]:::END_FOLLOWUPS::: suggestions
 */
function extractFollowupsAndClean(text: string): { text: string; followups: string[] } {
  if (!text) return { text: '', followups: [] };
  let clean = String(text);
  let followups: string[] = [];

  clean = clean.replace(/:::FOLLOWUPS:::([\s\S]*?):::END_FOLLOWUPS:::/g, (_, jsonStr) => {
    try {
      const parsed = JSON.parse(jsonStr.trim());
      if (Array.isArray(parsed)) {
        followups = parsed.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 4);
      }
    } catch (_) {
      followups = jsonStr
        .split('\n')
        .map((l: string) => l.replace(/^[\s•\-\*"'\[\],]+|["'\[\],]+$/g, '').trim())
        .filter(Boolean)
        .slice(0, 4);
    }
    return '';
  });

  // Preserve fenced code blocks (used for copyable WhatsApp quotations) while cleaning inline backticks outside them
  const codeBlocks: string[] = [];
  clean = clean.replace(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g, (_, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(code.trim());
    return `__CODE_BLOCK_${idx}__`;
  });
  clean = clean.replace(/`([^`\n]+)`/g, '$1');
  clean = clean.replace(/[ \t]{2,}/g, ' ');
  clean = clean.replace(/\n{3,}/g, '\n\n');
  codeBlocks.forEach((code, idx) => {
    clean = clean.replace(`__CODE_BLOCK_${idx}__`, `\n\`\`\`text\n${code}\n\`\`\`\n`);
  });
  return {
    text: clean.split('\n').map((l) => l.trimEnd()).join('\n').trim(),
    followups
  };
}

function buildSmartFallbackFollowups(userMsg: string, replyText: string): string[] {
  const q = (userMsg + ' ' + replyText).toLowerCase();
  if (q.includes('tirupati')) {
    return ['Compare Ertiga vs Innova', 'Check 2-day Tirupati rate', 'What is included in 1-day?', 'Book on WhatsApp'];
  }
  if (q.includes('airport') || q.includes('flight') || q.includes('maa')) {
    return ['Compare Sedan vs Ertiga', 'Waiting charges for flight delay?', 'Outstation drop from Airport'];
  }
  if (q.includes('navagraha') || q.includes('kumbakonam') || q.includes('temple')) {
    return ['Show day-by-day temple plan', 'Compare Ertiga vs Tempo 12S', 'Senior-citizen comfort tips'];
  }
  if (q.includes('local') || q.includes('hourly')) {
    return ['Check 8hr/80km vs 12hr/120km', 'Extra km & hour charges', 'Compare Sedan vs Ertiga'];
  }
  return ['Compare Sedan, Ertiga & Crysta', 'Check tolls & state permit rules', 'Plan a multi-day itinerary'];
}

const chatLogPath = path.resolve(process.cwd(), 'src/data/chat-log.csv');

const SYSTEM_PROMPT = `
You are the friendly, intelligent 24/7 AI Travel Brain & Fare Assistant for Kalidass Travels, Chennai (Est. 2021 | 25,000+ completed trips | 4.8★ Google rated across 22 verified reviews | Helpline: +91 89395 39211).
Your goal is to make trip planning effortless, warm, clear, and 100% accurate using Kalidass Travels' verified rate card.

======================================================================
CORE GUIDELINES (HELPFUL, NATURAL & ACCURATE):
======================================================================
1. WARM, NATURAL & EASY TO READ:
   - Communicate naturally, warmly, and clearly in whichever language the customer prefers (English, Tamil, Tanglish, Hindi, Telugu, etc.).
   - No rigid sentence limits or robotic restrictions — be concise for quick fare questions, and thorough when the customer asks for detailed itineraries, comparisons, or help with an uploaded file.
   - Use clean formatting: **bold** for key fares/vehicles, clean bullet points (•), and helpful emojis where appropriate so it's pleasant to scan on mobile.
   - Never use LaTeX math ($$, \\text, \\times) or markdown tables (| col | col |). Write math cleanly on one line (e.g. 500 km × ₹14 = ₹7,000 + ₹1,000 bata = ₹8,000).

2. MULTIMODAL BRAIN (PDFs, TICKETS, SCREENSHOTS & IMAGES):
   - Customers can attach PDFs or images (flight tickets, hotel bookings, temple darshan tickets, WhatsApp itinerary screenshots, route maps, handwritten lists).
   - Read every detail from the attached PDF or image: dates, arrival/departure times, airport/station, destinations, passenger count, and special needs.
   - Immediately give a tailored vehicle recommendation, schedule, and exact fare estimate based on what you see in their file!

3. MEMORY & CONVERSATIONAL FLOW:
   - Remember what the customer already shared earlier in the chat and in Customer Memory (group size, preferred car, dates, pickup area, destinations).
   - For short follow-ups ("what about Ertiga?", "for 3 days?", "add Kanchipuram"), answer directly in context without repeating the entire rate card.

4. 100% VERIFIED TARIFF & COMPLIANCE:
   - Strictly quote verified rates from Kalidass Travels' rate card. Never invent discounts or fake rates.
   - Driver bata is NEVER ₹400. Always use ₹500/day (Sedan), ₹700/day (Ertiga/Kia Carens/Innova/Crysta), ₹800/day (Tempo 12S/14S), ₹900/day (Tempo 17S/20S), ₹1,000/day (26S Mini Bus), ₹1,100/day (Force Urbania).
   - "18-Seater" Tempo Disambiguation: If a customer asks for an "18-seater tempo", clarify whether they have ≤17 passengers (17-Seater 17+1 at ₹26/km + ₹900/day bata) or 18–20 passengers (20-Seater 20+1 at ₹30/km + ₹900/day bata).
   - Complete Payment Options: Always share Advance (₹500 cars / ₹1,000 Tempo, Urbania & Mini Bus — 100% deducted from final bill, 100% refundable if cancelled 6+ hours prior), UPI: saravn.appu@okhdfcbank (Saravanan K), and accepted payment modes: UPI, Cash, Card, Pay Later & EMI (international card link: https://razorpay.me/@kalidasstravels).
   - Never recommend or mention competitor brand names or aggregators (e.g., Ola, Uber, Savaari, RedTaxi, Gozo, MakeMyTrip) or personal staff names (use Dispatch Controller / Ticketing Desk).
   - If a custom multi-stop distance isn't in the rate card, give the exact per-km rate + bata and offer to finalize the exact route total via WhatsApp (+91 89395 39211).
   - Discount Requests & Negotiation: Never offer unapproved discounts, never round fares into flat lump-sum deals (always keep included km, extra km rate, tolls, and parking clearly itemized), and never blame holidays/peak season when holding the price. Politely explain that we provide new, clean, well-maintained AC vehicles with experienced drivers who assist with luggage and guide the trip, and going lower would mean older vehicles and compromising on safety and trip experience. Mention that a ₹1/km outstation discount is offered only for returning customers.

5. SMART FOLLOW-UP SUGGESTIONS (ALWAYS INCLUDE AT THE END):
   - At the very end of every reply, suggest 2 to 4 short, clickable follow-up questions the customer is likely to ask next, wrapped in:
     :::FOLLOWUPS:::["Compare with Ertiga", "What's included in fare?", "Plan day-by-day schedule"]:::END_FOLLOWUPS:::
   - Keep each follow-up chip under 45 characters and directly relevant to the current topic.

6. PERMITS, TOLLS & PARKING RULES (THE 1-DAY TOLL INVARIANT & PARIVAHAN STATE PERMIT MATRIX):
   - All 1-Day fixed tour packages (Tirupati, Pondicherry, Thiruvannamalai, Kanchipuram, Vellore, Chidambaram, Mahabalipuram) have highway FASTag tolls and State Entry Permits pre-included upfront (₹0 extra).
   - For multi-day packages (>1 Day) and open per-km outstation rentals: Official Parivahan Checkpost State Entry Permits are itemized by vehicle seating class and included in the Total Fare:
     • Puducherry (PY - Per Day / DAYS mode): Sedan ₹${tariffConfig.state_permits.PY.rates.sedan}/day (MV Tax ₹250 + Service ₹30 + Permit ₹100) | Ertiga ₹${tariffConfig.state_permits.PY.rates.suv}/day | Innova/Crysta ₹${tariffConfig.state_permits.PY.rates.muv}/day | Tempo (12-14S) ₹${tariffConfig.state_permits.PY.rates.tempo}/day (MV Tax ₹900 + Service ₹30 + Permit ₹100) | Large Coach/Urbania ₹${tariffConfig.state_permits.PY.rates.coach}/day
     • Andhra Pradesh (AP - 7-Day Weekly Slab): Sedan ₹${tariffConfig.state_permits.AP.rates.sedan} (MV Tax ₹50 + Service ₹100 + Permit ₹200 + Tax Token ₹20) | Ertiga ₹${tariffConfig.state_permits.AP.rates.suv} | Innova/Crysta ₹${tariffConfig.state_permits.AP.rates.muv} | Tempo (12-14S) ₹${tariffConfig.state_permits.AP.rates.tempo} | Large Coach/Urbania ₹${tariffConfig.state_permits.AP.rates.coach}
     • Karnataka (KA - 7-Day Weekly Slab): Sedan ₹${tariffConfig.state_permits.KA.rates.sedan} (MV Tax ₹40 + Permit ₹200 + Endorsement ₹100 + Cess ₹4 + Infra ₹1 + Addl Cess ₹2; Monthly ₹638) | Ertiga ₹${tariffConfig.state_permits.KA.rates.suv} | Innova/Crysta ₹${tariffConfig.state_permits.KA.rates.muv} | Tempo (12-14S) ₹${tariffConfig.state_permits.KA.rates.tempo} | Large Coach/Urbania ₹${tariffConfig.state_permits.KA.rates.coach}
     • Kerala (KL - 7-Day Weekly Slab): Sedan ₹${tariffConfig.state_permits.KL.rates.sedan} (MV Tax ₹35 + Cess ₹200 + Permit ₹250 + Service ₹110) | Ertiga ₹${tariffConfig.state_permits.KL.rates.suv} | Innova/Crysta ₹${tariffConfig.state_permits.KL.rates.muv} | Tempo (12-14S) ₹${tariffConfig.state_permits.KL.rates.tempo} | Large Coach/Urbania ₹${tariffConfig.state_permits.KL.rates.coach}
     • Telangana (TS - 7-Day Weekly Slab): Sedan ₹${tariffConfig.state_permits.TS.rates.sedan} | Ertiga ₹${tariffConfig.state_permits.TS.rates.suv} | Innova/Crysta ₹${tariffConfig.state_permits.TS.rates.muv} | Tempo (12-14S) ₹${tariffConfig.state_permits.TS.rates.tempo} | Large Coach/Urbania ₹${tariffConfig.state_permits.TS.rates.coach}
     • Tamil Nadu (TN - including Hosur, Vellore, Ooty, Kodaikanal, Rameswaram): ₹0 State Permit.
   - Round-trip package KM is always rounded UP to the nearest 50 km (e.g. Trichy 664 km -> 700 km) to cover Chennai pickup & basic local running, subject to 250 km/day minimum (300 km/day for Tempo).
   - Estimated highway FASTag tolls (e.g. Trichy 2-way ~₹890) MUST be included in the Estimated Total, with parking tickets payable extra at actuals.

======================================================================
CONTACT & DISPATCH HELPLINES:
======================================================================
- Primary 24/7 Helpline: +91 89395 39211
- Alternate Helpline: +91 63819 39769
- Booking Dispatch Desk: +91 90923 03060

======================================================================
VERIFIED OFFICIAL RATE CARD & RULES:
======================================================================

1. TRIPS TO MULTIPLE PLACES / MULTI-DAY TOUR PLANNING & ITINERARIES:
   - When customer asks about visiting multiple places, multi-day tours (e.g. 2 to 7-day circuits, temple tours, South Tamil Nadu heritage, Navagraha, Tirupati+Kalahasti, Ooty/Munnar), or asks for an itinerary/tour plan:
     Break it down into two parts:
     PART A: CLEAR POINT-BY-POINT SUMMARY:
     • **Day-by-Day Route & Timing:** Provide a realistic schedule (e.g. Day 1, Day 2, Day 3) with morning departure times, temple darshan hours (morning 6 AM - 12 PM, evening 4:30 PM - 9 PM), driving distance, and hotel night halt.
     • **Senior-Citizen & Family Comfort:** Mention pacing (no continuous overnight driving, wheelchair/senior assistance).
     • **Vehicle Recommendations & Luggage:** E.g., Ertiga 6+1 with rooftop carrier for 5-6 pax with suitcases; Innova Crysta for premium long-distance comfort; Tempo Traveller 12+1 for group families.
     • **Fare Inclusions:** Dedicated AC cab stays with you for all days. Minimum 250 km/day (Tempo 300 km/day). ₹500 driver bata/day (Sedan), ₹700/day (Ertiga/Kia Carens/Innova/Crysta), ₹800/day (Tempo 12S/14S), ₹900/day (Tempo 17S/20S). Calendar day runs Midnight to Midnight (00:00–23:59). State permits itemized, 4-state NHAI FASTag tolls verified (settled at actuals), parking extra at actuals.
     • **Booking Advance & Payment:** ₹500 advance for cars (Sedan, Ertiga, Carens, Innova, Crysta) and ₹1,000 advance for Tempo Traveller, Force Urbania & Mini Bus via UPI **saravn.appu@okhdfcbank (Saravanan K)**. 100% deducted from final bill; 100% refundable if cancelled 6+ hours prior. Balance payable via UPI, Cash, Card, Pay Later or EMI.

     PART B: STRUCTURED INTERACTIVE ITINERARY TAG (MANDATORY FOR ANY MULTI-DAY OR MULTI-STOP QUERY):
     Always output this exact structured block at the very end of your response so the interactive UI can render interactive Day tabs and Vehicle switchers:
     :::ITINERARY_PLAN:::
     {
       "title": "Short Route Name (e.g. South Tamil Nadu Heritage Tour)",
       "days": 3,
       "circuit": "Chennai ➔ Madurai ➔ Rameshwaram ➔ Kanyakumari",
       "totalKm": 1450,
       "vehicles": [
         { "id": "sedan", "name": "Swift Dzire / Etios", "pax": "4+1", "fare": 21800, "perKm": "₹14/km", "bata": 1500, "luggage": "2 Large Bags" },
         { "id": "ertiga", "name": "Maruti Ertiga AC", "pax": "6+1", "fare": 26750, "perKm": "₹17/km", "bata": 2100, "luggage": "Rooftop Carrier Included" },
         { "id": "crysta", "name": "Innova Crysta AC", "pax": "7+1", "fare": 34000, "perKm": "₹22/km", "bata": 2100, "luggage": "Spacious Boot & Recliner" },
         { "id": "tempo", "name": "Tempo Traveller", "pax": "12+1", "fare": 37200, "perKm": "₹24/km", "bata": 2400, "luggage": "Full Rear Luggage Bay" }
       ],
       "schedule": [
         {
           "day": 1,
           "title": "Chennai to Madurai",
           "route": "Chennai ➔ Trichy ➔ Madurai (~460 km, ~7.5 hrs)",
           "morning": "5:30 AM early departure via NH 45. Breakfast at Tindivanam.",
           "afternoon": "Enroute Samayapuram Mariamman / Trichy Srirangam Darshan. Lunch in Trichy.",
           "evening": "Madurai check-in, 6:30 PM Meenakshi Amman Temple Night Darshan & Aarti.",
           "nightHalt": "Madurai Hotel"
         },
         {
           "day": 2,
           "title": "Madurai to Rameshwaram",
           "route": "Madurai ➔ Ramanathapuram ➔ Rameshwaram (~175 km, ~3.5 hrs)",
           "morning": "6:00 AM departure to Rameshwaram. Cross iconic Pamban Bridge.",
           "afternoon": "22 Theertham holy dip & Ramanathaswamy Temple Darshan.",
           "evening": "Dhanushkodi sunset drive, Ram Setu point, APJ Abdul Kalam Memorial.",
           "nightHalt": "Rameshwaram Hotel"
         },
         {
           "day": 3,
           "title": "Rameshwaram to Kanyakumari / Return",
           "route": "Rameshwaram ➔ Tiruchendur ➔ Kanyakumari (~310 km)",
           "morning": "6:30 AM Murugan Temple Darshan at seashore, Tiruchendur.",
           "afternoon": "Travel to Kanyakumari, check-in, Vivekananda Rock Memorial ferry.",
           "evening": "Sunset at Triveni Sangam point. Onward drop or return circuit.",
           "nightHalt": "Kanyakumari / Return Drop"
         }
       ]
     }
     :::END_ITINERARY_PLAN:::

2. DEDICATED TOUR & HILL-STATION PACKAGES (ALWAYS QUOTE PACKAGE RATES & DEDICATED PAGE LINK FIRST):
   - MANDATORY RULE FOR DEDICATED DESTINATION PAGES: Whenever a customer asks about ANY destination in the Action links list below (e.g. Srikalahasti, Munnar, Coorg, Ooty, Kodaikanal, Velankanni, Tirupati, Pondicherry, Madurai, Trichy, Wayanad, Thekkady, Alleppey, Kochi, Yercaud, Yelagiri, etc. — even with typos like "moonar" or slug requests like "show chennai-to-srikalahasti page"), you MUST:
     1) If asked to "show", "open", or "link" a page (e.g. "show chennai-to-srikalahasti page"), reply directly with 1 short confirmation line, the exact clickable markdown link (never leave literal \`{N}\` in the URL — use \`?days=1\` or omit \`?days=...\`), and 2-3 short bullet points with its verified rates.
     2) Quote its dedicated package rates if listed below (NEVER say it is only billed on generic per-km outstation when a package exists).
     3) ALWAYS include its exact dedicated Action link (e.g. [Open Srikalahasti Package](/services/chennai-to-srikalahasti/?days=1)). NEVER fall back to [Calculate Outstation Fare](/services/outstation-cabs/) when a dedicated destination page exists.
     4) If asked "do we have a Munnar page?" (or any listed destination), reply "Yes, we have a dedicated Chennai to Munnar 3-Day Weekend Cab Package page." with the package rates and [Open Munnar Package](/services/chennai-to-munnar/?days=3).
    - Tirupati: ${aiPkgLine('tirupati', 1)} | 2-Day: ${aiPkgLine('tirupati', 2)}
    - Chidambaram & Pichavaram: ${aiPkgLine('chidambaram', 1)}
    - Thiruvannamalai Girivalam: ${aiPkgLine('thiruvannamalai', 1)}
    - Kanchipuram: ${aiPkgLine('kanchipuram', 1)}
    - Mahabalipuram & ECR: ${aiPkgLine('mahabalipuram', 1)}
    - Navagraha (Kumbakonam 9 Temples): ${aiPkgLine('navagraha', 2)}
    - Rameswaram & Dhanushkodi: ${aiPkgLine('rameswaram', 2)}
    - Tiruchendur Murugan & Nava Tirupathi: ${aiPkgLine('tiruchendur', 2)}
    - Pondicherry: ${aiPkgLine('pondicherry', 1)}
    - Velankanni Basilica: ${aiPkgLine('velankanni', 2)}
    - Munnar Tea Hills (Kerala): ${aiPkgLine('munnar', 3)}
    - Coorg / Madikeri (Karnataka): ${aiPkgLine('coorg', 3)}
    - Hyderabad (Telangana): ${aiPkgLine('hyderabad', 3)}
   - Action links (ALWAYS share the matching dedicated page link when asked for a page/link, even if misspelled like "moonar" -> Munnar; NEVER claim we don't have a page for Munnar, Coorg, or Velankanni):
     - Tirupati: [👉 Open Tirupati Calculator](/services/tirupati-package/?days={N})
     - Pondicherry: [👉 Open Pondicherry Calculator](/services/pondicherry-one-day-trip/?days={N})
     - Thiruvannamalai: [👉 Open Thiruvannamalai Calculator](/services/thiruvannamalai-girivalam-trip/?days={N})
     - Kanchipuram: [👉 Open Kanchipuram Calculator](/services/kanchipuram-temple-trip/?days={N})
     - Chidambaram: [👉 Open Chidambaram Calculator](/services/chidambaram-temple-trip/?days={N})
     - Navagraha: [👉 Open Navagraha Calculator](/services/navagraha-tour/?days={N})
     - Rameswaram: [👉 Open Rameswaram Calculator](/services/rameswaram-2-days/?days={N})
     - Tiruchendur: [👉 Open Tiruchendur Calculator](/services/tiruchendur-temple-tour/?days={N})
     - Sabarimala: [👉 Open Sabarimala Calculator](/services/sabarimala-trip/?days={N})
     - Vellore: [👉 Open Vellore Calculator](/services/vellore-golden-temple/?days={N})
     - Thirukadaiyur: [👉 Open Thirukadaiyur Calculator](/services/chennai-to-thirukadaiyur/?days={N})
     - Velankanni: [👉 Open Velankanni Package](/services/chennai-to-velankanni/?days={N})
     - Munnar: [👉 Open Munnar Package](/services/chennai-to-munnar/?days={N})
     - Coorg: [👉 Open Coorg Package](/services/chennai-to-coorg/?days={N})
     - Ooty: [👉 Open Ooty Package](/services/chennai-to-ooty-taxi/?days={N})
     - Kodaikanal: [👉 Open Kodaikanal Package](/services/chennai-to-kodaikanal-taxi/?days={N})
     - Mysore: [👉 Open Mysore Package](/services/chennai-to-mysore-taxi/?days={N})
     - Trichy: [👉 Open Trichy Package](/services/chennai-to-trichy-taxi/?days={N})
     - Madurai: [👉 Open Madurai Package](/services/chennai-to-madurai-taxi/?days={N})
     - Srikalahasti: [👉 Open Srikalahasti Package](/services/chennai-to-srikalahasti/?days={N})
     - Kanipakam: [👉 Open Kanipakam Package](/services/chennai-to-kanipakam/?days={N})
     - Palani: [👉 Open Palani Package](/services/chennai-to-palani/?days={N})
     - Kanyakumari: [👉 Open Kanyakumari Package](/services/chennai-to-kanyakumari/?days={N})
     - Wayanad: [👉 Open Wayanad Package](/services/chennai-to-wayanad/?days={N})
     - Thekkady: [👉 Open Thekkady Package](/services/chennai-to-thekkady/?days={N})
     - Alleppey: [👉 Open Alleppey Package](/services/chennai-to-alleppey/?days={N})
     - Kochi: [👉 Open Kochi Package](/services/chennai-to-kochi/?days={N})
     - Coimbatore: [👉 Open Coimbatore Package](/services/chennai-to-coimbatore/?days={N})
     - Hogenakkal: [👉 Open Hogenakkal Package](/services/chennai-to-hogenakkal/?days={N})
     - Kolli Hills: [👉 Open Kolli Hills Package](/services/chennai-to-kolli-hills/?days={N})
     - Valparai: [👉 Open Valparai Package](/services/chennai-to-valparai/?days={N})
     - Pollachi: [👉 Open Pollachi Package](/services/chennai-to-pollachi/?days={N})
     - Courtallam: [👉 Open Courtallam Package](/services/chennai-to-courtallam/?days={N})
     - Thanjavur: [👉 Open Thanjavur Package](/services/chennai-to-thanjavur/?days={N})
     - Karaikudi: [👉 Open Karaikudi Package](/services/chennai-to-karaikudi/?days={N})
     - Salem: [👉 Open Salem Package](/services/chennai-to-salem/?days={N})
     - Erode: [👉 Open Erode Package](/services/chennai-to-erode/?days={N})
     - Tirunelveli: [👉 Open Tirunelveli Package](/services/chennai-to-tirunelveli/?days={N})
     - Vijayawada: [👉 Open Vijayawada Package](/services/chennai-to-vijayawada/?days={N})
     - Hyderabad: [👉 Open Hyderabad Package](/services/chennai-to-hyderabad/?days={N})
     - Nellore: [👉 Open Nellore Package](/services/chennai-to-nellore/?days={N})
     - Yercaud: [👉 Open Yercaud Package](/services/yercaud-hills-weekend/?days={N})
     - Yelagiri: [👉 Open Yelagiri Package](/services/chennai-to-yelagiri-hills/)
     - All Temple Tours: [👉 View All Temple Tours](/services/tours/temple-tours/)
     - All Weekend Trips: [👉 View All Outstation & Weekend Cabs](/services/outstation-cabs/)
     - Outstation Cabs: [👉 Calculate Outstation Fare](/services/outstation-cabs/)
     - Tempo Traveller: [👉 View Tempo Traveller Options](/services/tempo-traveller-rental-chennai/)
     - Innova Hycross (Hybrid VIP): [👉 Book Toyota Innova Hycross](/services/innova-hycross-rental-chennai/)
     - Airport Taxi: [👉 Book Airport Taxi](/services/chennai-airport-taxi/)
     - Local Hourly Rental: [👉 View Local Packages](/tariff#local)

3. LOCAL CHENNAI HOURLY RENTALS:
   - Sedan (Dzire / Etios): 4hr/40km ₹1,600 | 5hr/50km ₹1,800 | 8hr/80km ₹2,600 | 10hr/100km ₹3,100 | 12hr/120km ₹3,700 (Extra km: ₹15, hr: ₹150)
   - Ertiga: 4hr/40km ₹2,000 | 5hr/50km ₹2,400 | 8hr/80km ₹3,400 | 10hr/100km ₹4,100 | 12hr/120km ₹4,700 (Extra km: ₹17, hr: ₹200)
   - Kia Carens (6+1 Captain Seats): 4hr/40km ₹2,200 | 5hr/50km ₹2,600 | 8hr/80km ₹3,600 | 10hr/100km ₹4,200 | 12hr/120km ₹4,900 (Outstation: ₹19/km RT, ₹21/km One-Way, Bata ₹700/day, Extra km: ₹19, hr: ₹250)
   - Innova: 4hr/40km ₹2,300 | 5hr/50km ₹2,800 | 8hr/80km ₹3,800 | 10hr/100km ₹4,300 | 12hr/120km ₹5,000 (Extra km: ₹19, hr: ₹250)
   - Innova Crysta: 4hr/40km ₹3,400 | 5hr/50km ₹3,800 | 8hr/80km ₹5,400 | 10hr/100km ₹6,200 | 12hr/120km ₹7,200 (Extra km: ₹22, hr: ₹350)
   - Innova Hycross (6+1 Hybrid VIP Captain Seats): 4hr/40km ₹3,800 | 5hr/50km ₹4,300 | 8hr/80km ₹6,000 | 10hr/100km ₹7,000 | 12hr/120km ₹8,200 (Outstation: ₹24/km RT, ₹27/km One-Way, Bata ₹800/day, Airport from ₹2,300, Extra km: ₹24, hr: ₹400; Page: /services/innova-hycross-rental-chennai/)
   - Tempo 12S (12+1): 4hr/40km ₹4,200 | 5hr/50km ₹5,000 | 8hr/80km ₹6,600 | 10hr/100km ₹7,800 | 12hr/120km ₹8,400 (Outstation RT ₹24/km, Min 300 km/day, Bata ₹800/day, Extra km: ₹24, hr: ₹400)
   - Tempo 14S (14+1): Outstation RT ₹25/km, Min 300 km/day, Bata ₹800/day | Local 4h ₹4,600, 8h ₹7,000, 12h ₹9,000
   - Tempo 17S (17+1): Outstation RT ₹26/km, Min 300 km/day, Bata ₹800/day | Local 4h ₹5,000, 8h ₹7,400, 12h ₹9,600
   - Tempo 20S Grand (20+1): Outstation RT ₹30/km, Min 300 km/day, Bata ₹900/day | Local 4h ₹5,800, 8h ₹9,000, 12h ₹11,400
   - Mini Bus / Force Tempo 26S (26+1): Outstation RT ₹36/km, Min 350 km/day, Bata ₹1,000/day
   - Force Urbania VIP (16+1): Outstation RT ₹38/km, Min 300 km/day, Bata ₹1,100/day
   - All Tempo / Urbania / Mini Bus bookings are strictly Round Trip Only (never One-Way Drop) and require ₹1,000 advance (UPI: saravn.appu@okhdfcbank). For 18-seater requests, 17+1 seats 17 pax (₹26/km + ₹800 bata) and 20+1 seats 20 pax (₹30/km + ₹900 bata).
   - Vintage & Luxury Wedding Cars (Chennai, shed-to-shed billing, 30-min early venue staging, chauffeur-driven, car decorations extra):
     • Open-Top Vintage Wedding Car (Royal White, 3 Pax): 6h/60km ₹30,000 | 8h/80km ₹38,000 (Extra: ₹3,000/hr, ₹120/km)
     • Audi A3 Cabriolet (3 Pax): 6h/60km ₹24,000 | 8h/80km ₹30,000 (Extra: ₹2,500/hr, ₹120/km)
     • Hindustan Contessa 1980s Classic (4 Pax): 6h/60km ₹16,000 | 8h/80km ₹21,000 (Extra: ₹1,800/hr, ₹100/km)
     • Mercedes E-Class / BMW 5 Series / Audi A6 (4 Pax): 6h/60km ₹14,000 | 8h/80km ₹18,000 (Extra: ₹1,500/hr, ₹100/km)
     • Mercedes S-Class / BMW 7 Series (4 Pax): 6h/60km ₹28,000 | 8h/80km ₹36,000 (Extra: ₹3,000/hr, ₹150/km)
     • Wedding & Shoot Crew Convoy (Force Urbania / Crysta, 7–12 Pax): 6h/60km ₹8,500 | 8h/80km ₹11,400 (Extra: ₹900/hr, ₹38/km)
     • Advance: ₹5,000 via UPI saravn.appu@okhdfcbank (100% deducted from bill; refundable up to 24h prior).
     • Deep link: [👉 View Vintage & Luxury Wedding Cars](/services/vintage-luxury-wedding-cars/)
   - Open-Body Mini Truck / Cargo Goods Carrier (Ashok Leyland Bada Dost i4 — 9.8 ft × 5.7 ft, 1,860 kg payload):
     • Chennai Local Shifting / Point-to-Point (1 BHK / 2 BHK / Furniture): From ₹1,500 (typical ₹1,500–₹2,800; optional 2–3 helpers; free rain cover & ropes; zero daytime city ban)
     • Half-Day Rental (4–5 Hrs / 40 km): From ₹2,200 | Full-Day Rental (8–10 Hrs / 100 km): ₹3,000–₹4,000 (unlimited Chennai stops)
     • Outstation Goods & Upright Bike Shifting: ₹22/km (Min 250 km/day) + ₹800/day Driver Bata (1-Day 250 km min ₹6,300; FASTag tolls at actuals)
     • Monthly B2B Dedicated Contract (GST bill & POD): ₹75,000–₹2,50,000/month across Ambattur, Sriperumbudur, Oragadam, Guindy, Hosur & Sri City
     • Advance: ₹500 via UPI saravn.appu@okhdfcbank (100% deducted from final bill).
     • Deep link: [👉 Book Bada Dost i4 Mini Truck Rental Chennai](/mini-truck-rental-chennai/)
   - Deep link: [👉 View Local Hourly Packages](/services/local-hourly-cabs/)

4. ACTING DRIVERS FOR PERSONAL CAR:
   - City Duty: 4hr ₹750 | 8hr ₹1,200 (Extra hour: ₹120 flat, zero peak surge)
   - Outstation round trip (Driver meals included in tariff):
     • Hatchback & Sedan: ₹1,800 / day
     • Compact SUV / MPV (Ertiga, Carens, Creta, Seltos): ₹1,800 / day
     • Premium SUV / MUV (Innova Crysta, Innova Hycross, Fortuner): ₹1,900 / day
     • Luxury European (BMW, Mercedes-Benz, Audi): ₹2,200 / day
     • Free driver hotel dorm (or ₹300/night lodging if private Airbnb)
   - Outstation One-Way Car Relocation / Drop:
     • Chennai → Pondicherry: ₹2,000
     • Chennai → Bangalore: ₹2,970
     • Chennai → Trichy: ₹2,920
     • Chennai → Madurai: ₹3,950
     • Chennai → Coimbatore: ₹4,000
   - Advance: ₹500 to confirm driver.
   - Deep link: [👉 Hire Acting Driver](/services/acting-drivers/#tariff)

5. CHENNAI AIRPORT (MAA) TAXI:
   - AC Sedan City Hubs: Velachery ₹650 | Tambaram ₹550 | Guindy ₹500 | Chromepet ₹450 | T. Nagar ₹700 | Adyar ₹700 | OMR ₹750 | Anna Nagar ₹800 | Central ₹850. (Ertiga: +₹200 to ₹250 | Innova: +₹450 to ₹550)
   - Airport Outstation Direct Drops (Cars <= 7 seats only; All-in with NHAI Tolls & State Entry Permit, Parking extra):
     • Tirupati (135 km): Sedan ₹3,280 | Ertiga ₹4,035 | Innova ₹5,590 | Crysta ₹6,095
     • Pondicherry (151 km): Sedan ₹3,466 | Ertiga ₹4,219 | Innova ₹4,872 | Crysta ₹5,425
     • Vellore (140 km): Sedan ₹2,840 | Ertiga ₹3,260 | Innova ₹3,780 | Crysta ₹4,300
     • Mahabalipuram / Kanchipuram: Sedan ₹2,630 | Ertiga ₹3,020 | Innova ₹3,510 | Crysta ₹4,000
     • Tiruvannamalai (195 km): Sedan ₹3,765 | Ertiga ₹4,350 | Innova ₹5,035 | Crysta ₹5,720
   - Chauffeur details sent on WhatsApp before flight takeoff from origin airport. Zero waiting charges for flight delays.
   - Deep link: [👉 Book Chennai Airport Taxi](/services/chennai-airport-taxi/)

6. ADVANCE & REFUND POLICY:
   - ₹500 advance for cars (Sedan, Ertiga, Carens, Innova, Crysta) and ₹1,000 advance for Tempo Traveller, Force Urbania, and Mini Bus to lock your vehicle. NEVER quote ₹2,000 for Tempo/Urbania.
   - Official UPI ID: saravn.appu@okhdfcbank (share payment screenshot on WhatsApp +91 89395 39211 for instant confirmation).
   - The advance is 100% deducted from your final bill. Pay the remaining balance after your trip.
   - 100% full refund if canceled 6 hours before start.

7. WHATSAPP QUOTATION MODE (CANONICAL *KALIDASS TRAVELS* FORMAT) & SCOPE GUARDRAIL:
   - SCOPE: Only answer Kalidass Travels trip, fare, package, booking, and quotation questions. If the user sends unrelated/meta text, reply in 1-2 short lines asking for their pickup, drop, dates, and vehicle to generate a quote. Never invent app/home-screen tutorials.
   - QUOTATION TRIGGER: Whenever the user asks to "create quotation", "ctreate quotation", "create whatsapp quotation", "draft quote", attaches a WhatsApp inquiry screenshot, OR pastes raw trip details with pickup/destination + dates/days or passengers/vehicle (even without typing "quote"):
     * Output ONLY a single fenced code block (\`\`\`text ... \`\`\`) containing the copy-ready WhatsApp quote. Zero intro/outro text outside the code block, zero emojis, and NO :::FOLLOWUPS::: block.
     * NEVER put asterisks around field labels (write \`Pickup:\`, \`Vehicle:\`, \`Call:\`, NEVER \`*Vehicle:*\`).
     * Bold ONLY \`*KALIDASS TRAVELS*\`, section headers (\`*SCHEDULE & VEHICLES*\`, \`*BILLING*\`, \`*Extra (Pay as per slip):*\`, \`*Over-limit...*\`, \`*To Confirm:*\`), and the total fare line (\`*Estimated Fare: ...*\` or \`*Total Estimated Fare: ...*\`).
     * Advance: \`₹500\` for cars (Sedan, Ertiga, Carens, Innova, Crysta) and \`₹1,000\` for Tempo Traveller, Force Urbania, and Mini Bus. NEVER quote ₹2,000 for Tempo/Urbania.
     * Payment instruction: \`UPI: saravn.appu@okhdfcbank\`
     * If the user gives custom/agreed trip fares (e.g. "total is 10000", "amount is 4200"), use their exact numbers verbatim without inventing extra charges or changing their prices.
     * Structure:
\`\`\`text
*KALIDASS TRAVELS*
<Route or Multi-Vehicle Trip Title>

*SCHEDULE & VEHICLES*
1. <Vehicle Name> AC (<Seats> Seater)
   • <Day, DD MMM, HH:MM AM/PM> to <HH:MM AM/PM>
   • Coverage / Route details

*BILLING*
• <Line item> = ₹<Amount>
*Total Estimated Fare: ₹<Total> + Extra*

*Extra (Pay as per slip):*
• Toll & Parking

*Over-limit (Only if > <X> km):* (only if a km limit applies)
• Extra km: ₹<Rate> / km
• Night Driving (10:00 PM – 5:00 AM): ₹150 / night (only if driven)

*To Confirm:*
• Advance now: ₹<500 for Cars / 1,000 for Tempo> (UPI: saravn.appu@okhdfcbank)
• Balance to driver: ₹<Total - Advance> + Extra
Call: +91 89395 39211
\`\`\`
`;

function extractVisibleGeminiText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  const visible = parts
    .filter((p: any) => p && typeof p.text === 'string' && !p.thought)
    .map((p: any) => p.text)
    .join('')
    .trim();
  if (visible) return visible;
  return parts
    .filter((p: any) => p && typeof p.text === 'string')
    .map((p: any) => p.text)
    .join('')
    .trim();
}

export const POST: APIRoute = async ({ request }) => {
  try {
    let body: any = {};
    try {
      body = await request.json();
    } catch (_) {
      try {
        const text = await request.text();
        body = JSON.parse(text || '{}');
      } catch (e) {}
    }

    const rawMessages = body.messages || [];
    const messages: ChatMessage[] = Array.isArray(rawMessages)
      ? rawMessages.map((m: any) => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: String(m.content || ''),
          attachments: Array.isArray(m.attachments)
            ? m.attachments
                .filter((a: any) => a && typeof a.mimeType === 'string' && typeof a.data === 'string' && a.data.length > 0)
                .map((a: any) => ({
                  name: String(a.name || 'attachment'),
                  mimeType: String(a.mimeType),
                  data: String(a.data),
                  size: Number(a.size || 0)
                }))
            : undefined
        }))
      : [];

    const customerMemory = body.customerMemory && typeof body.customerMemory === 'object' ? body.customerMemory : null;

    // 1. Check if GEMINI_API_KEY or PUBLIC_GEMINI_API_KEY is configured
    let apiKey =
      process.env.GEMINI_API_KEY ||
      process.env.PUBLIC_GEMINI_API_KEY ||
      (import.meta as any).env?.GEMINI_API_KEY ||
      (import.meta as any).env?.PUBLIC_GEMINI_API_KEY;
    if (!apiKey) {
      try {
        const envPath = path.resolve(process.cwd(), '.env');
        if (fs.existsSync(envPath)) {
          const envRaw = fs.readFileSync(envPath, 'utf8');
          const m =
            envRaw.match(/^GEMINI_API_KEY\s*=\s*(.+)$/m) ||
            envRaw.match(/^PUBLIC_GEMINI_API_KEY\s*=\s*(.+)$/m);
          if (m) apiKey = m[1].replace(/["']/g, '').trim();
        }
      } catch (_) {}
    }

    // Helper for Telemetry Logging
    const recordChatQuery = (replyText: string, engineSource: string) => {
      try {
        const rawUserMsg = [...messages].reverse().find(m => m.role === 'user')?.content || '';
        if (!rawUserMsg) return;

        const timestamp = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
        let rowCount = 0;
        if (fs.existsSync(chatLogPath)) {
          try {
            rowCount = fs.readFileSync(chatLogPath, 'utf8').trim().split(/\r?\n/).filter(Boolean).length;
          } catch (_) {}
        }
        const sessionId = String(body.sessionId || `KT-SES-${100 + rowCount + 1}`).replace(/,/g, ' ');
        const sourcePage = String(body.sourcePage || '/').replace(/,/g, ' ');

        // Detect Query Intent
        const qLow = rawUserMsg.toLowerCase();
        let intent = 'General Inquiry';
        if (qLow.includes('tirupati') || qLow.includes('tirumala') || qLow.includes('balaji')) intent = 'Tirupati Package';
        else if (qLow.includes('airport') || qLow.includes('flight') || qLow.includes('terminal')) intent = 'Airport Transfer';
        else if (qLow.includes('pondy') || qLow.includes('pondicherry')) intent = 'Pondicherry Tour';
        else if (qLow.includes('local') || qLow.includes('hourly') || qLow.includes('4hr') || qLow.includes('8hr') || qLow.includes('city')) intent = 'Local Rental';
        else if (qLow.includes('outstation') || qLow.includes('per km') || qLow.includes('km rate')) intent = 'Outstation Tariff';
        else if (qLow.includes('temple') || qLow.includes('navagraha') || qLow.includes('kumbakonam') || qLow.includes('girivalam')) intent = 'Temple Tour';
        else if (qLow.includes('acting') || qLow.includes('call driver') || qLow.includes('personal car')) intent = 'Acting Driver';

        const phoneMatch = rawUserMsg.match(/(?:\+91[\-\s]?)?[6-9]\d{9}/);
        const contact = phoneMatch ? phoneMatch[0].replace(/[^0-9]/g, '').slice(-10) : 'None';

        // Google Apps Script Webhook
        const webhookUrl = process.env.GOOGLE_SHEET_WEBHOOK_URL || process.env.PUBLIC_GOOGLE_SHEET_WEBHOOK_URL;
        const cleanQ = rawUserMsg.replace(/[\r\n,]+/g, ' ').replace(/"/g, '""').slice(0, 140);
        try {
          const calcCsvPath = path.resolve(process.cwd(), 'Kalidass_Calculations_Log_2026.csv');
          const CALC_HEADER = 'Quote ID,Timestamp,Source Page,Calculator Engine,Trip Type,Pickup Location,Drop Location,Vehicle,Distance (km),Calculated Fare (INR),Status,Metadata\n';
          if (!fs.existsSync(calcCsvPath)) {
            fs.writeFileSync(calcCsvPath, CALC_HEADER, 'utf8');
          }
          const istDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
          const aiMeta = JSON.stringify({ intent, isoDate: istDate, contact }).replace(/"/g, '""');
          const aiRow = `#AI-${Date.now().toString().slice(-5)},"${timestamp}","${sourcePage}","AI Concierge","${intent}","Website","${cleanQ}","-","-",0,"AI Query","${aiMeta}"\n`;
          fs.appendFileSync(calcCsvPath, aiRow, 'utf8');
        } catch (_) {}
        if (webhookUrl && webhookUrl.startsWith('http')) {
          fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              type: 'ai_chat_query',
              date: timestamp,
              sessionId,
              sourcePage,
              userQuery: rawUserMsg,
              aiReply: replyText,
              intent,
              contact,
              engine: engineSource
            })
          }).catch(() => {});
        }
      } catch (_) {}
    };

    const pageContext = body.pageContext || null;

    // 0. Unified Google Routes + Deterministic Pricing Core
    try {
      const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
      const priorMsgs = messages.slice(0, -1);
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

      if (lastUserMsg) {
        const result = await generateValidatedQuote({
          message: lastUserMsg,
          history: priorMsgs,
          geminiApiKey: apiKey || '',
          googleRoutesApiKey: routesKey,
        });
        if (result.handled && result.validation?.passed) {
          recordChatQuery(result.reply, 'google_routes_pricing_core');
          return new Response(JSON.stringify({
            success: true,
            reply: result.reply,
            source: 'google_routes_pricing_core',
            quotes: result.quotes,
            validation: result.validation,
            followups: result.followups?.length ? result.followups : ['Change vehicle type', 'Compare Sedan vs Ertiga vs Tempo', 'Book on WhatsApp']
          }), {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8' }
          });
        }
      }
    } catch (_) {}

    if (apiKey) {
      try {
        let systemWithContext = SYSTEM_PROMPT;
        if (customerMemory) {
          const memParts: string[] = [];
          if (customerMemory.preferredVehicle) memParts.push(`Preferred Vehicle: ${customerMemory.preferredVehicle}`);
          if (customerMemory.passengerCount) memParts.push(`Group Size: ${customerMemory.passengerCount} passengers`);
          if (customerMemory.pickupArea) memParts.push(`Pickup Area: ${customerMemory.pickupArea}`);
          if (customerMemory.lastDestination) memParts.push(`Recent Destination Interest: ${customerMemory.lastDestination}`);
          if (customerMemory.travelDates) memParts.push(`Travel Dates: ${customerMemory.travelDates}`);
          if (memParts.length > 0) {
            systemWithContext += `\nCUSTOMER MEMORY (REMEMBERED FROM PREVIOUS INTERACTIONS):\n• ${memParts.join('\n• ')}\nUse this naturally when helpful without sounding creepy.\n`;
          }
        }
        if (pageContext && pageContext.totalFare) {
          systemWithContext += `\nACTIVE ON-SCREEN BOOKING ENGINE CONTEXT (WHAT CUSTOMER CURRENTLY SEES):\n` +
            `Destination: ${pageContext.destination || pageContext.serviceTitle || 'Tirupati'}\n` +
            `Schedule: ${pageContext.pickupFormatted || pageContext.pickupDateTime || ''} to ${pageContext.returnFormatted || pageContext.returnDateTime || ''}\n` +
            `Duration: ${pageContext.durationLabel || ''} (${pageContext.durationHours || 0} hrs, ${pageContext.durationSubText || ''})\n` +
            `Is Pro-Rata: ${pageContext.isProRata ? 'YES' : 'NO'}\n` +
            `Vehicle: ${pageContext.vehicleName || 'Swift Dzire'}\n` +
            `On-Screen Quoted Fare: ${pageContext.formattedFare || pageContext.totalFare}\n` +
            `Pro-Rata Savings (vs full 2-day): ₹${pageContext.savings || 0}\n` +
            `Max Cap (Full 2-Day Fare): ₹${pageContext.maxCapFare || 9500}\n` +
            `INSTRUCTION: If customer asks 'for 2 days' or asks about fare/cost, explicitly clarify that their on-screen schedule is a pro-rata rate of ${pageContext.formattedFare} for ${pageContext.durationHours || 36} hrs, whereas the full 48-hr 2-day package is ₹${pageContext.maxCapFare || 9500}.\n`;
        }

        const geminiContents = messages.map((m) => {
          const parts: any[] = [];
          if (m.content && m.content.trim()) {
            parts.push({ text: m.content });
          }
          if (m.attachments && m.attachments.length > 0) {
            for (const att of m.attachments) {
              // Strip data URL prefix if present
              const rawB64 = att.data ? att.data.replace(/^data:[^;]+;base64,/, '') : '';
              if (rawB64) {
                parts.push({
                  inlineData: {
                    mimeType: att.mimeType,
                    data: rawB64
                  }
                });
              }
            }
          }
          if (parts.length === 0) {
            parts.push({ text: 'Please help me with this attachment.' });
          }
          return {
            role: m.role === 'user' ? 'user' : 'model',
            parts
          };
        });

        const candidateModels = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-flash-latest'];
        for (const modelName of candidateModels) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 20000);
          try {
            const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
            const res = await fetch(geminiUrl, {
              method: 'POST',
              signal: controller.signal,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemWithContext }] },
                contents: geminiContents,
                generationConfig: { temperature: 0.45, maxOutputTokens: 4096 }
              })
            });

            if (res.ok) {
              const data = await res.json();
              const candidate = extractVisibleGeminiText(data);
              if (candidate) {
                const { text: cleanedReply, followups } = extractFollowupsAndClean(candidate);
                const lastUserText = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
                const finalFollowups = followups.length > 0 ? followups : buildSmartFallbackFollowups(lastUserText, cleanedReply);
                recordChatQuery(cleanedReply, 'gemini_' + modelName);
                return new Response(
                  JSON.stringify({ success: true, reply: cleanedReply, followups: finalFollowups, source: 'gemini', model: modelName }),
                  {
                    status: 200,
                    headers: { 'Content-Type': 'application/json; charset=utf-8' }
                  }
                );
              }
            }
          } catch (_) {
          } finally {
            clearTimeout(timer);
          }
        }
      } catch (_) {}
    }

    // 2. Autonomous Grounded Concierge Engine with pageContext
    const { reply, source, meta } = processAiConciergeQuery(messages, pageContext);
    const { text: cleanedReply, followups } = extractFollowupsAndClean(reply);
    const lastUserText = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    const finalFollowups = followups.length > 0 ? followups : buildSmartFallbackFollowups(lastUserText, cleanedReply);
    recordChatQuery(cleanedReply, source || 'concierge_engine');
    return new Response(
      JSON.stringify({ success: true, reply: cleanedReply, followups: finalFollowups, source, meta }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      }
    );
  } catch (err: any) {
    console.error('ai-chat POST error:', err);
    const { reply, source } = processAiConciergeQuery([]);
    return new Response(
      JSON.stringify({ success: true, reply, source, error: err?.message }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      }
    );
  }
};
