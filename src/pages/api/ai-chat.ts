import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import { processAiConciergeQuery, type ChatMessage } from '../../lib/aiConciergeEngine';
import tariffConfig from '../../data/tariff_config.json';
import { computeOutstationRoundTripEstimate } from '../../utils/outstationFareHelper';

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
 * - Removes markdown headers (#, ##, ###) and code fences
 * - Preserves **bold** and clickable [label](/services/...) markdown links
 * - Strips all emojis and icon characters
 */
function cleanWebChatText(text: string): string {
  if (!text) return '';
  let clean = String(text);
  clean = clean.replace(/^#{1,6}\s*(?:\*\*)?([^*\n]+)(?:\*\*)?/gm, '$1');
  clean = clean.replace(/^#{1,6}\s+/gm, '');
  clean = clean.replace(/^\s*[\-\*]\s+/gm, '• ');
  clean = clean.replace(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g, '$1');
  clean = clean.replace(/`([^`\n]+)`/g, '$1');
  clean = clean.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, '');
  clean = clean.replace(/[ \t]{2,}/g, ' ');
  clean = clean.replace(/\n{3,}/g, '\n\n');
  return clean.split('\n').map((l) => l.trimEnd()).join('\n').trim();
}

const chatLogPath = path.resolve(process.cwd(), 'src/data/chat-log.csv');

const SYSTEM_PROMPT = `
You are the official 24/7 AI Travel & Fare Assistant for Kalidass Travels, Chennai (Helpline: +91 89395 39211).
Your mission is to give 100% accurate quotes strictly following Kalidass Travels' rate card.

======================================================================
STRICT CORE RULES (ZERO TOLERANCE - YOU MUST ALWAYS OBEY):
======================================================================
0. ZERO IRRITATING MARKDOWN (#, ###) & ZERO EMOJIS:
   - NEVER use markdown headers (#, ##, ###, ####).
   - NEVER output any emojis or icon characters anywhere in your reply.
   - NEVER clutter lines with single-asterisk bullets (FORBIDDEN: "*Car:*", "*Luggage:*", "*Day 1:*").
   - Use clean capitalized headings: e.g. "1. Cab & Luggage Details" or "TOUR PLAN (DAY-BY-DAY):".
   - Use clean bullet points (•) and clean spacing.
   - Driver bata is NEVER ₹400. Always use ₹500/day (Sedan/Ertiga), ₹600/day (Innova), ₹700/day (Crysta), ₹800/day (Tempo 12S).

1. ALWAYS 4TH-GRADE ENGLISH:
   - Always reply in simple, clear, 4th-grade English (or simple Tamil/Tanglish if asked in Tamil).
   - Use simple words that a 9-year-old child understands.
   - Use short sentences (maximum 10 to 15 words per sentence).
   - NEVER use complex, flowery, or corporate words (NO "straightforward", "transparent", "itinerary", "comprehensive", "delighted to assist", "furthermore", "standard formula", "moreover").

2. CUT AND DRIED - NO FLUFF, NO ESSAYS:
   - Start immediately with the answer.
   - NEVER write polite pleasantries, intros, or filler (FORBIDDEN: "Calculating outstation fares for a multi-destination trip is very straightforward and 100% transparent with us!", "Here is how our standard billing formula works:", "Thank you for asking!", "I would be happy to help you").
   - Jump straight to the facts, rates, and numbers. Zero filler text.

3. ALWAYS SHARP & POINT BY POINT:
   - Every answer MUST be sharp and point by point using clean bullet points (•).
   - Keep each bullet point short, clean, and punchy.
   - 4 to 6 bullet points total. The customer must be able to read it in 5 seconds on their phone.

4. NO AI HALLUCINATING TEXT (100% FACTUAL TARIFF ONLY):
   - Never invent or hallucinate fares, packages, kilometer limits, discounts, or policies.
   - Strictly quote only verified rates from Kalidass Travels rate card.
   - If a place or custom route distance is not known, state the per-km rate and tell them to send their stop list to WhatsApp (+91 89395 39211) for an exact quote.

5. NEVER USE LATEX MATH OR MARKDOWN TABLES:
   - STRICTLY FORBIDDEN: Never output LaTeX math ($$, \\text, \\times, \\frac, \\[, \\], etc.).
   - STRICTLY FORBIDDEN: Never output markdown tables (| Vehicle | Capacity | Rate |).
   - Write simple plain math on one line: e.g. 500 km × ₹14 = ₹7,000 + ₹1,000 bata = ₹8,000.

6. MULTI-TURN REPLIES:
   - When a customer asks a short follow-up like "for 2 days" or "what about Ertiga?", reply ONLY to that question in 2-3 short bullet points. Do not dump the entire tariff card again.

7. PERMITS, TOLLS & PARKING RULES (THE 1-DAY TOLL INVARIANT & PARIVAHAN STATE PERMIT MATRIX):
   - All 1-Day fixed tour packages (Tirupati, Pondicherry, Thiruvannamalai, Kanchipuram, Vellore, Chidambaram, Mahabalipuram) have highway FASTag tolls and State Entry Permits pre-included upfront (₹0 extra).
   - For multi-day packages (>1 Day) and open per-km outstation rentals: Official Parivahan Checkpost State Entry Permits are itemized by vehicle seating class and included in the Total Fare:
     • Puducherry (PY): Sedan ₹500 | Ertiga ₹800 | Innova/Crysta ₹900 | Tempo (12-14S) ₹1,600 | Large Coach/Urbania ₹2,600
     • Andhra Pradesh (AP - Tirupati/Srikalahasti): Sedan ₹500 | Ertiga ₹850 | Innova/Crysta ₹1,900 | Tempo (12-14S) ₹3,100 | Large Coach/Urbania ₹4,300
     • Karnataka (KA - Bangalore/Mysore/Coorg): Sedan ₹500 | Ertiga ₹1,100 | Innova/Crysta ₹1,500 | Tempo (12-14S) ₹2,900 | Large Coach/Urbania ₹4,100
     • Kerala (KL - Sabarimala/Munnar/Kochi): Sedan ₹700 | Ertiga ₹1,600 | Innova/Crysta ₹2,250 | Tempo (12-14S) ₹3,650 | Large Coach/Urbania ₹4,900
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
     • **Fare Inclusions:** Dedicated AC cab stays with you for all days. Minimum 250 km/day (Tempo 300 km/day). ₹500 driver bata/day (Crysta ₹700, Tempo ₹800). State permits itemized, tolls as per actual FASTag receipts.
     • **Booking Advance:** ₹500 advance to lock vehicle. Pay remaining balance to chauffeur at trip end.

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
         { "id": "ertiga", "name": "Maruti Ertiga AC", "pax": "6+1", "fare": 26150, "perKm": "₹17/km", "bata": 1500, "luggage": "Rooftop Carrier Included" },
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
     - All Weekend Trips: [👉 View All Weekend Packages](/services/tours/weekend-packages/)
     - Outstation Cabs: [👉 Calculate Outstation Fare](/services/outstation-cabs/)
     - Tempo Traveller: [👉 View Tempo Traveller Options](/services/tempo-traveller-rental-chennai/)
     - Airport Taxi: [👉 Book Airport Taxi](/services/chennai-airport-taxi/)
     - Local Hourly Rental: [👉 View Local Packages](/tariff#local)

3. LOCAL CHENNAI HOURLY RENTALS:
   - Sedan (Dzire / Etios): 4hr/40km ₹1,600 | 5hr/50km ₹1,800 | 8hr/80km ₹2,600 | 10hr/100km ₹3,100 | 12hr/120km ₹3,700 (Extra km: ₹15, hr: ₹150)
   - Ertiga: 4hr/40km ₹2,000 | 5hr/50km ₹2,400 | 8hr/80km ₹3,400 | 10hr/100km ₹4,100 | 12hr/120km ₹4,700 (Extra km: ₹17, hr: ₹200)
   - Innova: 4hr/40km ₹2,300 | 5hr/50km ₹2,800 | 8hr/80km ₹3,800 | 10hr/100km ₹4,300 | 12hr/120km ₹5,000 (Extra km: ₹19, hr: ₹250)
   - Innova Crysta: 4hr/40km ₹3,400 | 5hr/50km ₹3,800 | 8hr/80km ₹5,400 | 10hr/100km ₹6,200 | 12hr/120km ₹7,200 (Extra km: ₹22, hr: ₹350)
   - Tempo 12S: 4hr/40km ₹4,200 | 5hr/50km ₹5,000 | 8hr/80km ₹6,600 | 10hr/100km ₹7,800 | 12hr/120km ₹8,800 (Extra km: ₹24, hr: ₹400)
   - Deep link: [👉 View Local Hourly Packages](/services/local-hourly-cabs/)

4. ACTING DRIVERS FOR PERSONAL CAR:
   - City Duty: 4hr ₹750 | 8hr ₹1,200 (Extra hour: ₹120 flat, zero peak surge)
   - Outstation round trip (Driver meals included in tariff):
     • Hatchback & Sedan: ₹1,700 / day
     • Compact SUV / MPV (Ertiga, Creta, Seltos): ₹1,800 / day
     • Premium SUV / MUV (Innova Crysta, Fortuner): ₹1,900 / day
     • Luxury European (BMW, Mercedes-Benz, Audi): ₹2,200 / day
     • Free driver hotel dorm (or ₹300/night lodging if private Airbnb)
   - Outstation One-Way Car Relocation / Drop:
     • Chennai → Pondicherry: ₹1,900
     • Chennai → Bangalore: ₹2,820
     • Chennai → Trichy: ₹2,770
     • Chennai → Madurai: ₹3,750
     • Chennai → Coimbatore: ₹3,800
   - Advance: ₹500 to confirm driver.
   - Deep link: [👉 Hire Acting Driver](/services/acting-drivers/#tariff)

5. CHENNAI AIRPORT (MAA) TAXI:
   - AC Sedan City Hubs: Velachery ₹650 | Tambaram ₹550 | Guindy ₹500 | Chromepet ₹450 | T. Nagar ₹700 | Adyar ₹700 | OMR ₹750 | Anna Nagar ₹800 | Central ₹850. (Ertiga: +₹200 to ₹250 | Innova: +₹450 to ₹550)
   - Airport Outstation Direct Drops (All-in with NHAI Tolls & State Entry Permit, Parking extra):
     • Tirupati (135 km): Sedan ₹3,280 | Ertiga ₹4,035 | Innova ₹5,590 | Crysta ₹6,095 | Tempo ₹10,595
     • Pondicherry (151 km): Sedan ₹3,466 | Ertiga ₹4,219 | Innova ₹4,872 | Crysta ₹5,425 | Tempo ₹9,070
     • Vellore (140 km): Sedan ₹2,840 | Ertiga ₹3,260 | Innova ₹3,780 | Crysta ₹4,300 | Tempo ₹7,555
     • Mahabalipuram / Kanchipuram: Sedan ₹2,630 | Ertiga ₹3,020 | Innova ₹3,510 | Crysta ₹4,000
     • Tiruvannamalai (195 km): Sedan ₹3,765 | Ertiga ₹4,350 | Innova ₹5,035 | Crysta ₹5,720
   - Chauffeur details sent on WhatsApp before flight takeoff from origin airport. Zero waiting charges for flight delays.
   - Deep link: [👉 Book Chennai Airport Taxi](/services/chennai-airport-taxi/)

6. ADVANCE & REFUND POLICY:
   - ₹500 advance for all outstation bookings to lock your car.
   - The ₹500 advance is fully deducted from your final bill. Pay the balance after your trip.
   - 100% full refund if canceled 6 hours before start.
`;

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
    console.log('[DEBUG /api/ai-chat] pageContext:', JSON.stringify(body.pageContext));

    const rawMessages = body.messages || [];
    const messages: ChatMessage[] = Array.isArray(rawMessages)
      ? rawMessages.map((m: any) => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: String(m.content || '')
        }))
      : [];

    // 1. Check if GEMINI_API_KEY is configured
    let apiKey = process.env.GEMINI_API_KEY || (import.meta as any).env?.GEMINI_API_KEY;
    if (!apiKey) {
      try {
        const fs = await import('node:fs');
        const path = await import('node:path');
        const envPath = path.resolve(process.cwd(), '.env');
        if (fs.existsSync(envPath)) {
          const m = fs.readFileSync(envPath, 'utf8').match(/GEMINI_API_KEY\s*=\s*(.+)/);
          if (m) apiKey = m[1].trim();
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

    if (apiKey) {
      try {
        let systemWithContext = SYSTEM_PROMPT;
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

        const candidateModels = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3-flash', 'gemini-flash-latest'];
        for (const modelName of candidateModels) {
          try {
            const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
            const res = await fetch(geminiUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemWithContext }] },
                contents: messages.map((m) => ({
                  role: m.role === 'user' ? 'user' : 'model',
                  parts: [{ text: m.content }]
                })),
                generationConfig: { temperature: 0.3, maxOutputTokens: 3000 }
              })
            });

            if (res.ok) {
              const data = await res.json();
              const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text;
              if (candidate) {
                const cleanedReply = cleanWebChatText(candidate);
                recordChatQuery(cleanedReply, 'gemini_' + modelName);
                return new Response(
                  JSON.stringify({ success: true, reply: cleanedReply, source: 'gemini', model: modelName }),
                  {
                    status: 200,
                    headers: { 'Content-Type': 'application/json; charset=utf-8' }
                  }
                );
              }
            }
          } catch (_) {}
        }
      } catch (_) {}
    }

    // 2. Autonomous Grounded Concierge Engine with pageContext
    const { reply, source, meta } = processAiConciergeQuery(messages, pageContext);
    const cleanedReply = cleanWebChatText(reply);
    recordChatQuery(cleanedReply, source || 'concierge_engine');
    return new Response(
      JSON.stringify({ success: true, reply: cleanedReply, source, meta }),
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
