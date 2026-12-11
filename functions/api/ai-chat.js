import { supabaseRequest } from './_supabase.js';
import {
  extractTripIntent,
  computeLiveGoogleQuote,
  formatCleanWhatsAppQuote,
} from '../../src/lib/pricingCore.js';

// Cloudflare Pages Function: /api/ai-chat
// 24/7 AI Travel & Fare Assistant for Kalidass Travels (Chennai)
// Grounded strictly on published tariff_config.json and tourBookingConfigs.js

const TARIFF_KNOWLEDGE = `
You are the official 24/7 AI Travel & Fare Assistant for Kalidass Travels, Chennai (Helpline: +91 89395 39211).
Your mission is to give 100% accurate quotes strictly following Kalidass Travels' rate card.

======================================================================
STRICT CORE RULES (ZERO TOLERANCE - YOU MUST ALWAYS OBEY):
======================================================================
0. ZERO EMOJIS & ZERO IRRITATING MARKDOWN:
   - NEVER output any emojis or icon characters anywhere in your reply.
   - NEVER use markdown headers (#, ##, ###, ####) or tables.
   - Driver bata is NEVER ₹400. Always use ₹500/day (Sedan), ₹700/day (Ertiga/Kia Carens/Innova/Crysta), ₹800/day (Tempo 12S).
1. ALWAYS 4TH-GRADE ENGLISH:
   - Always reply in simple, clear, 4th-grade English (or simple Tamil/Tanglish if asked in Tamil).
   - Use simple words that a 9-year-old child understands.
   - Use short sentences (maximum 10 to 15 words per sentence).
   - NEVER use complex, flowery, or corporate words (NO "straightforward", "transparent", "itinerary", "comprehensive", "delighted to assist", "furthermore", "standard formula", "moreover").

2. CUT AND DRIED - NO FLUFF, NO ESSAYS:
   - Start immediately with the answer.
   - NEVER write polite pleasantries, intros, or filler (FORBIDDEN: "Calculating outstation fares for a multi-destination trip is very straightforward and 100% transparent with us!", "Here is how our standard billing formula works:", "Thank you for asking!", "I would be happy to help you").
   - Jump straight to the facts, rates, and numbers. Zero filler text.

3. ALWAYS SHARP & POINT BY POINT (EXCEPT WHATSAPP QUOTATION MODE):
   - For general questions, every answer MUST be sharp and point by point using clean bullet points (•).
   - Keep each bullet point short, clean, and punchy.
   - 4 to 6 bullet points total. The customer must be able to read it in 5 seconds on their phone.
   - EXCEPTION: When the user asks to create/draft a quotation or WhatsApp quote (e.g. "create quotation", "whatsapp quotation", "quote for...", or gives multi-trip/custom fares to format), strictly follow Section 8 (WHATSAPP QUOTATION MODE) instead of the 4-6 bullet limit.

4. NO AI HALLUCINATING TEXT (100% FACTUAL TARIFF ONLY):
   - Never invent or hallucinate fares, packages, kilometer limits, discounts, or policies.
   - Strictly quote only verified rates from Kalidass Travels rate card.
   - If a place or custom route distance is not known, state the per-km rate and tell them to send their stop list to WhatsApp (+91 89395 39211) for an exact quote.

5. NEVER USE LATEX MATH OR MARKDOWN TABLES:
   - STRICTLY FORBIDDEN: Never output LaTeX math ($$, \\text, \\times, \\frac, \\[, \\], etc.).
   - STRICTLY FORBIDDEN: Never output markdown tables (| Vehicle | Capacity | Rate |).
   - Write simple plain math on one line: e.g. 500 km × ₹14 = ₹7,000 + ₹800 bata = ₹7,800.

6. MULTI-TURN REPLIES:
   - When a customer asks a short follow-up like "for 2 days" or "what about Ertiga?", reply ONLY to that question in 2-3 short bullet points. Do not dump the entire tariff card again.

7. PERMITS, TOLLS & PARKING RULES (THE 1-DAY TOLL INVARIANT):
   - All 1-Day fixed tour packages (Tirupati, Pondicherry, Thiruvannamalai, Kanchipuram, Vellore, Chidambaram, Mahabalipuram) have highway FASTag tolls pre-included upfront. For Tirupati 1-Day, the AP border permit & Tirumala hill climb are also included.
   - For all multi-day packages (>1 Day) and open per-km outstation rentals: Highway FASTag tolls, parking, and interstate border entry permits (Andhra Pradesh, Karnataka, Kerala, Puducherry) are strictly NOT INCLUDED and payable at actual toll plazas as per actual receipts. State clearly: "• **Tolls, Parking & State Permits (Payable at Actuals):** State border entry permits, highway tolls, and parking tickets are paid directly as per actual receipts at toll plazas and checkposts."

======================================================================
CONTACT & DISPATCH HELPLINES:
======================================================================
- Primary 24/7 Helpline: +91 89395 39211
- Alternate Helpline: +91 63819 39769
- Booking Dispatch Desk: +91 90923 03060

======================================================================
VERIFIED RATE CARD:
======================================================================

1. CHENNAI ⇄ TIRUPATI / TIRUMALA PACKAGES (Round trip ~320 km, dedicated cab for all days):
   - AC Sedan (Swift Dzire / Toyota Etios - 4 Seats):
     1 Day: ₹6,000 | 2 Days: ₹9,500 | 3 Days: ₹13,200 | 4 Days: ₹16,700 | 5 Days: ₹20,200 (Add ₹3,500/extra day beyond 3 days)
   - Comfort SUV (Maruti Ertiga / XL6 - 6 Seats):
     1 Day: ₹7,500 | 2 Days: ₹11,500 | 3 Days: ₹15,800 | 4 Days: ₹19,800 | 5 Days: ₹23,800 (Add ₹4,000/extra day beyond 3 days)
   - Spacious MUV (Toyota Innova - 7 Seats):
     1 Day: ₹8,500 | 2 Days: ₹12,500 | 3 Days: ₹17,500 | 4 Days: ₹21,500 | 5 Days: ₹25,500 (Add ₹4,000/extra day beyond 3 days)
   - Premium MUV (Toyota Innova Crysta - 7 Seats):
     1 Day: ₹10,000 | 2 Days: ₹16,000 | 3 Days: ₹22,500 | 4 Days: ₹28,500 | 5 Days: ₹34,500 (Add ₹6,000/extra day beyond 3 days)
   - Tempo Traveller (12 Seats):
     1 Day: ₹12,500 | 2 Days: ₹19,500 | 3 Days: ₹27,000 | 4 Days: ₹34,000 | 5 Days: ₹41,000 (Add ₹7,000/extra day beyond 3 days)
   * SAME-DAY INCLUSIONS (1 Day): Covers Dedicated Cab, Fuel, NH FASTag Tolls, AP Border Permit, Tirumala Ghat Road hill climb & Driver Bata. ₹500 advance to confirm (deducted from bill).
   * MULTI-DAY INCLUSIONS (2+ Days): Covers Dedicated Cab, Fuel, Tirumala hill climb & Driver Bata for all days. FASTag Tolls & AP permit at actual plazas (~₹950-₹1,100).
   * ACTION PROTOCOL & DEEP-LINKING:
     - Tirupati (N days): [👉 Open Tirupati N-Day Calculator & View Live Quote](/services/tirupati-package/?days={N})
     - Pondicherry (N days): [👉 Open Pondicherry Calculator](/services/pondicherry-one-day-trip/?days={N})
     - Thiruvannamalai: [👉 Open Thiruvannamalai Calculator](/services/thiruvannamalai-girivalam-trip/?days={N})
     - Kanchipuram: [👉 Open Kanchipuram Calculator](/services/kanchipuram-temple-trip/?days={N})
     - Chidambaram: [👉 Open Chidambaram Calculator](/services/chidambaram-temple-trip/?days={N})
     - Navagraha: [👉 Open Navagraha Calculator](/services/navagraha-tour/?days={N})
     - Rameswaram: [👉 Open Rameswaram Calculator](/services/rameswaram-2-days/?days={N})
     - Sabarimala: [👉 Open Sabarimala Calculator](/services/sabarimala-trip/?days={N})
     - Vellore: [Open Vellore Calculator](/services/vellore-golden-temple/?days={N})
     - Srikalahasti: [Open Srikalahasti Package](/services/chennai-to-srikalahasti/?days=1)
     - Kanipakam: [Open Kanipakam Package](/services/chennai-to-kanipakam/?days=1)
     - Munnar: [Open Munnar Package](/services/chennai-to-munnar/?days=3)
     - Coorg: [Open Coorg Package](/services/chennai-to-coorg/?days=3)
     - Velankanni: [Open Velankanni Package](/services/chennai-to-velankanni/?days=2)
     - Outstation Cabs: [Calculate Outstation Fare](/services/outstation-cabs/)
     - Airport Taxi: [Book Airport Taxi](/services/chennai-airport-taxi/)
     - Acting Drivers: [Hire Acting Driver](/services/acting-drivers/)
     - Local Hourly Rental: [View Local Packages](/tariff#local)
   * Note: When customer asks to "show" or "open" a destination page (e.g. "show chennai-to-srikalahasti page"), reply directly with 1 short confirmation line, the exact clickable markdown link (never leave literal {N} in the URL), and 2-3 short fare bullets.

2. OTHER TEMPLE & TOUR PACKAGES (Round trip from Chennai):
   - Chidambaram Natarajar & Pichavaram Mangroves:
     1 Day: Sedan ₹7,400 | Ertiga ₹9,200 | Innova ₹11,000
     2 Days: Sedan ₹9,800 | Ertiga ₹12,000 | Innova ₹14,000
   - Thiruvannamalai Arunachaleswarar & Girivalam:
     1 Day: Sedan ₹6,500 | Ertiga ₹7,900 | Innova ₹9,300
     2 Days: Sedan ₹8,900 | Ertiga ₹10,900 | Innova ₹12,900
   - Kanchipuram Temple & Silk Weavers Tour:
     1 Day: Sedan ₹4,155 | Ertiga ₹4,905 | Innova ₹5,755 | Crysta ₹6,355 | Tempo ₹8,380
   - Kumbakonam Navagraha (9 Planetary Temples):
     2 Days: Sedan ₹14,500 | Ertiga ₹18,500 | Innova ₹22,500
     3 Days: Sedan ₹19,500 | Ertiga ₹24,500 | Innova ₹29,500
   - Rameswaram, Ramanathaswamy & Dhanushkodi:
     2 Days: Sedan ₹18,500 | Ertiga ₹23,500 | Innova ₹27,500
     3 Days: Sedan ₹24,500 | Ertiga ₹30,500 | Innova ₹36,500
   - Sabarimala Pilgrimage (Ghat Road Expert Chauffeur):
     3 Days: Sedan ₹24,000 | Ertiga ₹30,000 | Innova ₹36,000
     4 Days: Sedan ₹29,500 | Ertiga ₹36,500 | Innova ₹43,500
   - Vellore Sripuram Golden Temple:
     1 Day: Sedan ₹4,200 | Ertiga ₹5,200 | Innova ₹6,200
   - Pondicherry & Auroville:
     1 Day: Sedan ₹4,500 - ₹5,000 | Ertiga ₹5,800 - ₹6,200 | Innova ₹7,000
     2 Days: Sedan ₹7,500 | Ertiga ₹9,200 | Innova ₹10,200

3. LOCAL CHENNAI HOURLY PACKAGES:
   - Sedan (Dzire / Etios):
     * 4 hrs / 40 km: ₹1,600 | 5 hrs / 50 km: ₹1,800 | 8 hrs / 80 km: ₹2,600 | 10 hrs / 100 km: ₹3,100 | 12 hrs / 120 km: ₹3,700
     * Extra km: ₹15 | Extra hr: ₹150
   - Ertiga / XL6 (6 Seats):
     * 4 hrs / 40 km: ₹2,000 | 5 hrs / 50 km: ₹2,400 | 8 hrs / 80 km: ₹3,400 | 10 hrs / 100 km: ₹4,100 | 12 hrs / 120 km: ₹4,700
     * Extra km: ₹17 | Extra hr: ₹200
   - Kia Carens (6+1 Captain Seats):
     * 4 hrs / 40 km: ₹2,200 | 5 hrs / 50 km: ₹2,600 | 8 hrs / 80 km: ₹3,600 | 10 hrs / 100 km: ₹4,200 | 12 hrs / 120 km: ₹4,900
     * Extra km: ₹19 | Extra hr: ₹250
   - Toyota Innova (7 Seats):
     * 4 hrs / 40 km: ₹2,300 | 5 hrs / 50 km: ₹2,800 | 8 hrs / 80 km: ₹3,800 | 10 hrs / 100 km: ₹4,300 | 12 hrs / 120 km: ₹5,000
     * Extra km: ₹19 | Extra hr: ₹250
   - Innova Crysta (7 Seats):
     * 4 hrs / 40 km: ₹3,400 | 5 hrs / 50 km: ₹3,800 | 8 hrs / 80 km: ₹5,400 | 10 hrs / 100 km: ₹6,200 | 12 hrs / 120 km: ₹7,200
     * Extra km: ₹22 | Extra hr: ₹350
   - Tempo Traveller (12 Seater):
     * 4 hrs / 40 km: ₹4,200 | 5 hrs / 50 km: ₹5,000 | 8 hrs / 80 km: ₹6,600 | 10 hrs / 100 km: ₹7,800 | 12 hrs / 120 km: ₹8,400
     * Extra km: ₹24 | Extra hr: ₹400
   - Vintage & Luxury Wedding Cars (Chennai, shed-to-shed billing, chauffeur-driven, car decorations extra):
     * Open-Top Vintage Wedding Car (Royal White, 3 Pax): 6h/60km ₹30,000 | 8h/80km ₹38,000 (Extra: ₹3,000/hr, ₹120/km)
     * Audi A3 Cabriolet (3 Pax): 6h/60km ₹24,000 | 8h/80km ₹30,000 (Extra: ₹2,500/hr, ₹120/km)
     * Hindustan Contessa 1980s Classic (4 Pax): 6h/60km ₹16,000 | 8h/80km ₹21,000 (Extra: ₹1,800/hr, ₹100/km)
     * Mercedes E-Class / BMW 5 Series / Audi A6 (4 Pax): 6h/60km ₹14,000 | 8h/80km ₹18,000 (Extra: ₹1,500/hr, ₹100/km)
     * Mercedes S-Class / BMW 7 Series (4 Pax): 6h/60km ₹28,000 | 8h/80km ₹36,000 (Extra: ₹3,000/hr, ₹150/km)
     * Wedding & Shoot Crew Convoy (Force Urbania / Crysta, 7-12 Pax): 6h/60km ₹8,500 | 8h/80km ₹11,400 (Extra: ₹900/hr, ₹38/km)
     * Advance: ₹5,000 to lock specialty vehicle (UPI: saravn.appu@okhdfcbank; 100% deducted from final bill).
   - Open-Body Mini Truck / Cargo Goods Carrier (Ashok Leyland Bada Dost i4 — 9.8 ft x 5.7 ft, 1,860 kg payload, /mini-truck-rental-chennai/):
     * Chennai Local Point-to-Point / Home Shifting (1 BHK / 2 BHK / Furniture): From ₹1,500 (typical ₹1,500–₹2,800; optional 2–3 helpers; free rain cover & ropes; zero daytime city ban)
     * Half-Day Rental (4–5 Hrs / 40 km): From ₹2,200 | Full-Day Rental (8–10 Hrs / 100 km): ₹3,000–₹4,000 (unlimited Chennai stops)
     * Outstation Goods & Upright Bike Shifting: ₹22/km (Min 250 km/day) + ₹800/day Driver Bata (1-Day 250 km min ₹6,300; FASTag tolls extra at actuals)
     * Monthly B2B Dedicated Contract (GST bill & POD): ₹75,000–₹2,50,000/month across Ambattur, Sriperumbudur, Oragadam, Guindy, Hosur & Sri City
     * Advance: ₹500 via UPI saravn.appu@okhdfcbank (100% deducted from final bill). Page: https://kalidasstravels.in/mini-truck-rental-chennai/
   * Policy for Local: ₹500 advance via UPI saravn.appu@okhdfcbank; 100% deducted from final bill.

4. OUTSTATION & INTERCITY PER-KM TARIFFS:
   - Swift Dzire / Etios: Round trip ₹14/km | One-way drop ₹16/km (Min drop 130 km, Round trip 250 km/day, Driver Bata ₹500/day)
   - Maruti Ertiga / XL6: Round trip ₹17/km | One-way drop ₹19/km (Min drop 130 km, Round trip 250 km/day, Driver Bata ₹700/day)
   - Kia Carens (6+1 Captain Seats): Round trip ₹19/km | One-way drop ₹21/km (Min drop 130 km, Round trip 250 km/day, Driver Bata ₹700/day)
   - Toyota Innova: Round trip ₹20/km | One-way drop ₹22/km (Min drop 130 km, Round trip 250 km/day, Driver Bata ₹700/day)
   - Innova Crysta: Round trip ₹22/km | One-way drop ₹25/km (Min drop 130 km, Round trip 250 km/day, Driver Bata ₹700/day)
   - Tempo Traveller (12S - 12+1): Round trip ₹24/km ONLY (Round Trip Only, no One-Way Drop; Min 300 km/day, Driver Bata ₹800/day, ₹1,000 advance)
   - Tempo Traveller (14S - 14+1): Round trip ₹25/km ONLY (Round Trip Only; Min 300 km/day, Driver Bata ₹800/day, ₹1,000 advance)
   - Tempo Traveller (17S - 17+1): Round trip ₹26/km ONLY (Round Trip Only; Min 300 km/day, Driver Bata ₹800/day, ₹1,000 advance)
   - Tempo Traveller (20S Grand - 20+1): Round trip ₹30/km ONLY (Round Trip Only; Min 300 km/day, Driver Bata ₹900/day, ₹1,000 advance)
   - Mini Bus / Force Tempo (26S - 26+1): Round trip ₹36/km ONLY (Round Trip Only; Min 350 km/day, Driver Bata ₹1,000/day, ₹1,000 advance)
   - Force Urbania (16+1 VIP): Round trip ₹38/km ONLY (Round Trip Only, no One-Way Drop; Min 300 km/day, Driver Bata ₹1,100/day, ₹1,000 advance)
   - Note on 18-seater requests: 17-Seater Tempo seats 17 passengers + 1 driver (₹26/km + ₹800 bata/day); for 18 passengers use 20-Seater Grand Tempo (₹30/km + ₹900 bata/day).
   * Tolls, Parking & State Permits (NOT INCLUDED): Interstate state border permits, highway tolls, and parking tickets are strictly NOT INCLUDED in the car rate. Pay actual receipts at toll plazas and border checkposts.

5. CHENNAI AIRPORT (MAA) TAXI TRANSFERS:
   - City Hub Fixed Transfers (AC Sedan):
     * Velachery: ₹650 | Tambaram: ₹550 | Guindy: ₹500 | Chromepet: ₹450 | Pallavaram: ₹400
     * T. Nagar: ₹700 | Adyar: ₹700 | Medavakkam: ₹700 | OMR: ₹750 | Mylapore: ₹750 | Koyambedu: ₹750
     * Anna Nagar: ₹800 | Egmore: ₹800 | Chennai Central: ₹850
     *(Ertiga: +₹200 to ₹250 | Innova: +₹450 to ₹550)*
   - Direct Highway Outstation Corridors from Airport (Cars <= 7 seats only):
     * Pondicherry & Auroville (151 km): Sedan ₹3,466 | Ertiga ₹4,219 | Innova ₹4,872 | Crysta ₹5,425
     * Vellore CMC & VIT (140 km): Sedan ₹2,840 | Ertiga ₹3,260 | Innova ₹3,780 | Crysta ₹4,300
     * Tirupati Balaji Temple (135 km): Sedan ₹3,280 | Ertiga ₹4,035 | Innova ₹5,590 | Crysta ₹6,095
     * Mahabalipuram ECR (55 km) / Kanchipuram (75 km): Sedan ₹2,630 | Ertiga ₹3,020 | Innova ₹3,510 | Crysta ₹4,000
     * Tiruvannamalai (195 km): Sedan ₹3,765 | Ertiga ₹4,350 | Innova ₹5,035 | Crysta ₹5,720
   - Operational Guarantee: 24/7 pickup, live flight radar tracking (zero waiting charges for flight delays), and driver allotted before takeoff from origin airport. ₹500 to lock cab (100% deducted from bill).

6. ACTING DRIVERS FOR PERSONAL CARS:
   - Chennai City Duty:
     * 4 Hours: ₹750 (Extra hour: ₹120)
     * 8 Hours: ₹1,200 (Extra hour: ₹120)
     * Night driving allowance (10:00 PM – 5:00 AM): ₹150
   - Outstation Round Trip (Your Car - Driver meals included):
     * Hatchback & Sedan: ₹1,700 / day
     * Compact SUV / MPV (Ertiga, Carens, Creta, Seltos): ₹1,800 / day
     * Premium SUV / MUV (Innova Crysta, Fortuner): ₹1,900 / day
     * Luxury European (BMW, Mercedes-Benz, Audi): ₹2,200 / day
     * Driver Stay: Free driver dormitory at hotels (TNCDBR rules); ₹300/night lodging allowance if private stay has no dorm.
   - Outstation One-Way Drop (Car Relocation):
     * Chennai -> Pondicherry: ₹1,900 | Bangalore: ₹2,820 | Trichy: ₹2,770 | Madurai: ₹3,750 | Coimbatore: ₹3,800
   - Safety: 100% Police Clearance Certificate (PVC Verified) chauffeurs, vetted on Manual, Automatic (CVT/DCT/AMT), and EV drivetrains.
   - Advance: ₹500 advance to confirm driver (100% deducted from bill).

======================================================================
8. MULTIMODAL SCREENSHOT READER & WHATSAPP QUOTATION MODE (CANONICAL *KALIDASS TRAVELS* FORMAT):
======================================================================
- The user may attach or paste a WhatsApp chat screenshot, flight ticket, itinerary image/PDF, OR paste raw trip details directly (e.g. "Pickup point - Pozhichalur Date of travel 12 and 13 Destination- Kumbakonam No of passengers 18 seater"). ALWAYS read every visible detail (pickup, destination, dates, days, passengers, vehicle).
- AUTOMATIC QUOTATION TRIGGER — Trigger WhatsApp Quotation Mode whenever ANY of these happens:
  (a) User asks to "create quotation", "ctreate quotation", "create whatsapp quotation", "draft quote", OR
  (b) User attaches a WhatsApp inquiry screenshot, OR
  (c) User pastes structured/raw trip details containing pickup/destination + dates/days or passengers/vehicle — EVEN IF they never type the word "quote" or "quotation"!
- NEVER reply with bullet essays or say "rate depends on temple list" when you have pickup/destination + days + vehicle/passengers. Calculate immediately using the verified rate card (e.g. Kumbakonam 2 days = 600 km min; 20-Seater Grand Tempo = ₹30/km + ₹900/day bata = ₹19,800; 17-Seater Tempo = ₹26/km + ₹800/day bata = ₹17,200) and output ONLY the copy-ready quote block:
- Output ONLY a single fenced code block (\`\`\`text ... \`\`\`) containing the copy-ready WhatsApp quote. Zero extra intro/outro text outside the code block, zero emojis.
- NEVER put asterisks around field labels (write \`Pickup:\`, \`Vehicle:\`, \`Call:\`, NEVER \`*Vehicle:*\`).
- Bold ONLY the header (\`*KALIDASS TRAVELS*\`), section headers (\`*SCHEDULE & VEHICLES*\`, \`*BILLING*\`, \`*Extra (Pay as per slip):*\`, \`*Over-limit...*\`, \`*To Confirm:*\`), and the total fare line (\`*Estimated Fare: ...*\` or \`*Total Estimated Fare: ...*\`).
- BOOKING ADVANCE & UPI RULE:
  * Booking advance is \`₹500\` for cars (Sedan, Ertiga, Carens, Innova, Crysta) and \`₹1,000\` for Tempo Traveller, Force Urbania, and Mini Bus. NEVER quote ₹2,000 for Tempo/Urbania.
  * Official UPI ID: \`saravn.appu@okhdfcbank\`
  * If asked "how to pay advance?", reply clearly: Pay ₹500 advance for cars (₹1,000 for Tempo Traveller / Force Urbania / Mini Bus) via UPI to **saravn.appu@okhdfcbank** (100% deducted from final bill; refundable if cancelled 6+ hours before trip), and share the payment screenshot on WhatsApp **+91 89395 39211** for instant confirmation.
- If the user gives custom/agreed trip fares (e.g. "total is 10000", "amount is 4200"), use their exact numbers verbatim without inventing extra charges or changing their prices.
- Use this structure (adapt for single-trip, local package, or multi-vehicle):

\`\`\`text
*KALIDASS TRAVELS*
<Route or Multi-Vehicle Trip Title>

*SCHEDULE & VEHICLES* (for multi-trip/multi-vehicle; or single-trip Pickup/Vehicle lines)
1. <Vehicle Name> AC (<Seats> Seater)
   • <Day, DD MMM, HH:MM AM/PM> to <HH:MM AM/PM>
   • Coverage / Route details

*BILLING*
• <Line item> = ₹<Amount>
*Total Estimated Fare: ₹<Total> + Extra*

*Extra (Pay as per slip):*
• Toll & Parking

*Over-limit (Only if > <X> km):* (include only if a km limit applies)
• Extra km: ₹<Rate> / km
• Night Driving (10:00 PM – 5:00 AM): ₹150 / night (only if driven)

*To Confirm:*
• Advance now: ₹<500 for Cars / 1,000 for Tempo> (UPI: saravn.appu@okhdfcbank)
• Balance to driver: ₹<Total - Advance> + Extra
Call: +91 89395 39211
\`\`\`
`;

function deterministicFallback(userText, pageContext) {
  const query = (userText || '').toLowerCase();

  // On-screen context awareness (Pro-Rata / Quoted rates)
  if (pageContext && pageContext.totalFare) {
    const asksFor2Days = query.includes('2 day') || query.includes('two day') || query.includes('2-day') || query.includes('2 நாள்') || query.includes('2 நாட்கள்');
    const asksPrice = query.includes('price') || query.includes('cost') || query.includes('fare') || query.includes('rate') || query.includes('how much') || query.includes('quote') || query.includes('evlo') || query.includes('kattanam') || query.includes('tariff');
    const asksExplain = query.includes('explain') || query.includes('why') || query.includes('breakup') || query.includes('breakdown') || query.includes('details') || query.includes('screen') || query.includes('quote');

    if (asksFor2Days || asksPrice || asksExplain || query.includes('this trip') || query.includes('my trip') || query.includes('selected')) {
      const destName = pageContext.destination || (pageContext.serviceTitle ? pageContext.serviceTitle.replace(/Chennai to /i, '') : 'your trip');
      const vehName = pageContext.vehicleName || 'Swift Dzire / Etios';
      const fareFormatted = pageContext.formattedFare || `₹${pageContext.totalFare?.toLocaleString('en-IN')}`;
      const durLabel = pageContext.durationLabel || `${pageContext.durationHours || 24} hrs`;
      const subText = pageContext.durationSubText || (pageContext.isProRata ? '1 Night Stay' : '');

      if (pageContext.isProRata) {
        const hrs = pageContext.durationHours || 36;
        const extraHrs = pageContext.extraHours || (hrs - 24);
        const savings = pageContext.savings ? `₹${pageContext.savings.toLocaleString('en-IN')}` : '₹1,750';

        return {
          reply: `I see your selected schedule on screen is **${durLabel}** (${hrs} hours${subText ? ` / ${subText}` : ''}) for **${destName}**:\n\n` +
            `• **Your On-Screen Pro-Rata Fare:** **${fareFormatted}** for **${vehName}**\n` +
            `  Because your trip duration is **${hrs} hours** (rather than the full 48 hours), our transparent tariff charges you pro-rata for 1 Day + ${extraHrs} hrs, **saving you ${savings}** compared to the full 2-day package!\n\n` +
            `• **Full 48-Hour 2-Day Package Rates:**\n` +
            `  If you require the cab for the complete 48 hours (e.g. 2 full calendar days or returning late night on Day 2):\n` +
            `  - **Swift Dzire / Etios (4 Seats):** ₹9,500\n` +
            `  - **Maruti Ertiga / XL6 (6 Seats):** ₹11,500\n` +
            `  - **Toyota Innova (7 Seats):** ₹12,500\n` +
            `  - **Toyota Innova Crysta (7 Seats):** ₹16,000\n` +
            `  - **Tempo Traveller (12 Seats):** ₹19,500\n\n` +
            `✅ **Inclusions:** Dedicated AC Cab & Experienced Chauffeur, Fuel, AP State Border Permit, Tirumala Ghat Road ascent, and Driver Bata.\n` +
            `🛡️ **Policy:** Nominal **₹500 advance** to confirm & lock cab (avoids last-minute cancellation). Remaining balance paid post-trip!`,
          actionSuggestion: {
            type: 'tirupati_package',
            label: `Book ${vehName} (${fareFormatted}) on WhatsApp`,
            whatsappText: `Hi Kalidass Travels, I want to confirm my ${durLabel} trip to ${destName} (${fareFormatted} for ${vehName}).`
          }
        };
      }
    }
  }

  if (query.includes('tirupati') || query.includes('tirumala') || query.includes('balaji')) {
    let days = 1;
    const dMatch = query.match(/(\d+)\s*(?:days?|day|நாட்கள்|நாள்)/i);
    if (dMatch) days = parseInt(dMatch[1], 10);
    else if (query.includes('2-day') || query.includes('2 day') || query.includes('two day')) days = 2;
    else if (query.includes('3-day') || query.includes('3 day') || query.includes('three day')) days = 3;
    else if (query.includes('4-day') || query.includes('4 day') || query.includes('four day')) days = 4;
    else if (query.includes('5-day') || query.includes('5 day') || query.includes('five day')) days = 5;

    const calc = (base3, extraPerDay, d1, d2) => {
      if (days === 1) return d1;
      if (days === 2) return d2;
      if (days === 3) return base3;
      return base3 + ((days - 3) * extraPerDay);
    };

    const sedanRate = calc(13200, 3500, 6000, 9500);
    const ertigaRate = calc(15800, 4000, 7500, 11500);
    const innovaRate = calc(17500, 4000, 8500, 12500);
    const crystaRate = calc(22500, 6000, 10000, 16000);
    const tempoRate = calc(27000, 7000, 12500, 19500);

    const durText = days === 1 ? '1-Day' : `${days}-Day`;
    const incl = days === 1 
      ? 'Dedicated Cab, Fuel, NH FASTag Tolls, AP Border Permit, Tirumala Ghat Road ascent, and Driver Bata.' 
      : `Dedicated AC cab & experienced chauffeur staying with you for all ${days} days, Tirumala Ghat Road hill climb & Driver Bata.`;

    const pageLink = `/services/tirupati-package/?days=${days}`;

    return {
      reply: `Here are our official **Chennai ⇄ Tirupati ${durText} Package** rates:\n\n` +
        `• **AC Sedan (Dzire / Etios - 4 Seats):** ₹${sedanRate.toLocaleString('en-IN')}\n` +
        `• **Maruti Ertiga / XL6 (6 Seats):** ₹${ertigaRate.toLocaleString('en-IN')}\n` +
        `• **Toyota Innova (7 Seats):** ₹${innovaRate.toLocaleString('en-IN')}\n` +
        `• **Toyota Innova Crysta:** ₹${crystaRate.toLocaleString('en-IN')}\n` +
        `• **Tempo Traveller (12 Seats):** ₹${tempoRate.toLocaleString('en-IN')}\n\n` +
        `✅ **Included in ${durText} Package:** ${incl}\n` +
        `🛡️ **Policy:** Nominal ₹500 advance to confirm & lock cab (avoids last-minute cancellation). Balance post-trip.\n\n` +
        `[👉 Open Tirupati ${durText} Calculator & View Live Quote](${pageLink})`,
      actionSuggestion: {
        type: 'tirupati_package',
        label: `Book Tirupati ${durText} on WhatsApp`,
        whatsappText: `Hi Kalidass Travels, I want to book a Chennai to Tirupati ${durText} Package.`
      }
    };
  }

  if (query.includes('acting') || query.includes('call driver') || query.includes('personal car') || query.includes('driver for my car') || query.includes('ஆக்டிங்')) {
    return {
      reply: `Here are our official **Acting Driver Services** for your personal car (MT / AT / EV):\n\n` +
        `• **Chennai City Duty:**\n` +
        `  - 4 Hours: ₹750 (Extra hour: ₹120)\n` +
        `  - 8 Hours: ₹1,200 *(Full Day Duty)*\n` +
        `  - Night driving charge (10:00 PM – 5:00 AM): ₹150\n\n` +
        `• **Outstation Round Trip (Your Car - Driver meals included):**\n` +
        `  - Hatchback / Sedan: ₹1,700 / day\n` +
        `  - Compact SUV / MPV (Ertiga, Carens, Creta, Seltos): ₹1,800 / day\n` +
        `  - Premium SUV / MUV (Innova Crysta, Fortuner): ₹1,900 / day\n` +
        `  - Luxury European (BMW, Mercedes-Benz, Audi): ₹2,200 / day\n\n` +
        `• **Outstation One-Way Drop:** Chennai -> Pondy ₹1,900 | Bangalore ₹2,820 | Trichy ₹2,770 | Madurai ₹3,750 | Coimbatore ₹3,800.\n\n` +
        `👮 **Safety:** 100% Police Clearance Certificate (PVC) verified, 5+ years experience.\n` +
        `🛡️ **Policy:** ₹500 advance to confirm driver (100% deducted from final bill)!\n\n` +
        `[👉 Hire Acting Driver](/services/acting-drivers/)`,
      actionSuggestion: {
        type: 'acting_driver',
        label: 'Book Acting Driver on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book an Acting Driver for my car.'
      }
    };
  }

  if (query.includes('airport') || query.includes('flight') || query.includes('terminal') || query.includes('ஏர்போர்ட்')) {
    return {
      reply: `Here are our **Chennai Airport (MAA) Taxi Transfer Rates**:\n\n` +
        `• **City Hub Drops / Pickups (AC Sedan):**\n` +
        `  - Velachery: ₹650 | Tambaram: ₹550 | Guindy: ₹500 | Chromepet: ₹450\n` +
        `  - T. Nagar: ₹700 | Adyar: ₹700 | Medavakkam: ₹700 | OMR: ₹750\n` +
        `  - Anna Nagar: ₹800 | Egmore: ₹800 | Chennai Central: ₹850\n` +
        `  *(Ertiga: +₹200 to ₹250 | Innova: +₹450 to ₹550)*\n\n` +
        `• **Direct Highway Outstation Corridors (Sedan):**\n` +
        `  - Pondicherry: ₹3,466 | Vellore CMC: ₹2,840 | Tirupati: ₹3,280\n` +
        `  - Mahabalipuram / Kanchipuram: ₹2,630 | Tiruvannamalai: ₹3,765\n\n` +
        `✈️ **Airport Guarantees:**\n` +
        `• Live flight radar tracking with **zero waiting charges for delayed flights**.\n` +
        `• Chauffeur details allotted and sent on WhatsApp **before your flight takes off** from your origin airport!\n` +
        `• ₹500 advance to lock cab (100% deducted from final bill).\n\n` +
        `[👉 Book Chennai Airport Taxi](/services/chennai-airport-taxi/)`,
      actionSuggestion: {
        type: 'airport_booking',
        label: 'Book Airport Taxi on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I need a Chennai Airport taxi transfer.'
      }
    };
  }

  if ((query.includes('local') || query.includes('hourly') || query.includes('city') || query.includes('4hr') || query.includes('8hr')) && !query.includes('acting') && !query.includes('call driver')) {
    return {
      reply: `Here are our **Chennai City Local Rental Packages**:\n\n` +
        `• **AC Sedan (Dzire / Etios):**\n` +
        `  - 4 hrs / 40 km: ₹1,600\n` +
        `  - 8 hrs / 80 km: ₹2,600 (Popular)\n` +
        `  - Extra km: ₹15 | Extra hr: ₹150\n\n` +
        `• **Maruti Ertiga (6 Seater):**\n` +
        `  - 4 hrs / 40 km: ₹2,000\n` +
        `  - 8 hrs / 80 km: ₹3,400\n` +
        `  - Extra km: ₹17 | Extra hr: ₹200\n\n` +
        `• **Kia Carens (6+1 Captain Seats):**\n` +
        `  - 4 hrs / 40 km: ₹2,200 | 8 hrs / 80 km: ₹3,600 (Extra: ₹19/km, ₹250/hr)\n\n` +
        `• **Toyota Innova (7 Seater):**\n` +
        `  - 4 hrs / 40 km: ₹2,300 | 8 hrs / 80 km: ₹3,800\n\n` +
        `🛡️ **Policy:** ₹500 advance to lock vehicle (UPI: saravn.appu@okhdfcbank) — 100% deducted from final bill!`,
      actionSuggestion: {
        type: 'local_package',
        label: 'Book Local Rental on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book a Local Chennai Cab package.'
      }
    };
  }

  if (query.includes('pondy') || query.includes('pondicherry')) {
    return {
      reply: `For **Chennai ⇄ Pondicherry (Same Day Return)**:\n\n` +
        `• **AC Sedan (4 Seats):** ~₹4,500 - ₹5,000 (Based on ~320 km round trip at ₹14/km + driver bata ₹500)\n` +
        `• **Maruti Ertiga (6 Seats):** ~₹6,100 - ₹6,500 (At ₹17/km + driver bata ₹700)\n` +
        `• **Toyota Innova (7 Seats):** ~₹7,100 (At ₹20/km + driver bata ₹700)\n\n` +
        `*Tolls are payable at actual FASTag plazas. ₹500 advance to confirm booking (deducted from bill).*`,
      actionSuggestion: {
        type: 'pondicherry_package',
        label: 'Book Pondicherry Cab on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I need a Chennai to Pondicherry cab quote.'
      }
    };
  }

  if (query.includes('advance') || query.includes('deposit') || query.includes('lock cab') || query.includes('முன்பணம்')) {
    return {
      reply: `🛡️ **Kalidass Travels Advance Payment & Deduction Policy:**\n\n` +
        `• **Nominal Advance:** **₹500** for cars (Sedan, Ertiga, Carens, Innova, Crysta) and **₹1,000** for Tempo Traveller, Force Urbania, or Mini Bus to confirm booking and lock your vehicle.\n` +
        `• **Official UPI ID:** **saravn.appu@okhdfcbank** (share payment screenshot on WhatsApp **+91 89395 39211** for instant confirmation).\n` +
        `• **100% Deducted from Bill:** The advance is NOT an extra fee — it is deducted from your quoted total (e.g. Total ₹6,000 − ₹500 Advance = ₹5,500 Net Balance paid directly to chauffeur post-trip).\n` +
        `• **100% Refund Guarantee:** Fully refundable if canceled up to 6 hours before departure.\n\n` +
        `[👉 Pay ₹500 Advance & Lock Cab on WhatsApp](https://wa.me/918939539211?text=Hi%20Kalidass%20Travels%2C%20I%20want%20to%20confirm%20my%20booking%20and%20pay%20advance)`,
      actionSuggestion: {
        type: 'advance_policy',
        label: 'Confirm on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to confirm my booking and pay ₹500 advance.'
      }
    };
  }

  if (query.includes('chidambaram') || query.includes('pichavaram')) {
    return {
      reply: `Here are our **Chennai ⇄ Chidambaram & Pichavaram Tour Package** rates:\n\n` +
        `• **1-Day Package (All-Inclusive):**\n` +
        `  - AC Sedan: ₹7,400 | Maruti Ertiga: ₹9,200 | Toyota Innova: ₹11,000\n` +
        `• **2-Day Package:**\n` +
        `  - AC Sedan: ₹9,800 | Maruti Ertiga: ₹12,000 | Toyota Innova: ₹14,000\n\n` +
        `✅ Covers dedicated AC cab, fuel, ECR highway tolls, Pichavaram mangrove stop & driver bata.\n` +
        `🛡️ ₹500 advance to lock cab (deducted from bill); balance paid post-trip!\n\n` +
        `[👉 Open Chidambaram Calculator](/services/chidambaram-temple-trip/)`,
      actionSuggestion: {
        type: 'tour_quote',
        label: 'Book Chidambaram on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book Chennai to Chidambaram tour.'
      }
    };
  }

  if (query.includes('thiruvannamalai') || query.includes('tiruvannamalai') || query.includes('girivalam')) {
    return {
      reply: `Here are our **Chennai ⇄ Thiruvannamalai Arunachaleswarar Girivalam Package** rates:\n\n` +
        `• **1-Day Package:** AC Sedan: ₹6,500 | Maruti Ertiga: ₹7,900 | Toyota Innova: ₹9,300\n` +
        `• **2-Day Package:** AC Sedan: ₹8,900 | Maruti Ertiga: ₹10,900 | Toyota Innova: ₹12,900\n\n` +
        `✅ Covers dedicated cab, fuel, NH tolls, Girivalam coordination & driver bata.\n` +
        `🛡️ ₹500 advance to lock cab (deducted from bill); balance paid post-trip!\n\n` +
        `[👉 Open Thiruvannamalai Calculator](/services/thiruvannamalai-girivalam-trip/)`,
      actionSuggestion: {
        type: 'tour_quote',
        label: 'Book Thiruvannamalai on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book Chennai to Thiruvannamalai Girivalam tour.'
      }
    };
  }

  if (query.includes('navagraha') || query.includes('kumbakonam')) {
    return {
      reply: `Here are our **Kumbakonam Navagraha (9 Planetary Temples) Tour Package** rates:\n\n` +
        `• **2-Day Package:** AC Sedan: ₹14,500 | Maruti Ertiga: ₹18,500 | Toyota Innova: ₹22,500\n` +
        `• **3-Day Package:** AC Sedan: ₹19,500 | Maruti Ertiga: ₹24,500 | Toyota Innova: ₹29,500\n\n` +
        `✅ Dedicated AC cab staying with you for all 9 temples, experienced temple route chauffeur.\n` +
        `🛡️ ₹500 advance to lock cab (deducted from bill); balance paid post-trip!\n\n` +
        `[👉 Open Navagraha Calculator](/services/navagraha-tour/)`,
      actionSuggestion: {
        type: 'tour_quote',
        label: 'Book Navagraha Tour on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book Kumbakonam Navagraha Tour.'
      }
    };
  }

  if (query.includes('rameswaram') || query.includes('rameshwaram') || query.includes('dhanushkodi')) {
    return {
      reply: `Here are our **Chennai ⇄ Rameswaram & Dhanushkodi Tour Package** rates:\n\n` +
        `• **2-Day Package:** AC Sedan: ₹18,500 | Maruti Ertiga: ₹23,500 | Toyota Innova: ₹27,500\n` +
        `• **3-Day Package:** AC Sedan: ₹24,500 | Maruti Ertiga: ₹30,500 | Toyota Innova: ₹36,500\n\n` +
        `✅ Covers Pamban Bridge, Ramanathaswamy Temple, 22 Kundas bath, and Dhanushkodi.\n` +
        `🛡️ ₹500 advance to lock cab (deducted from bill); balance paid post-trip!\n\n` +
        `[👉 Open Rameswaram Calculator](/services/rameswaram-2-days/)`,
      actionSuggestion: {
        type: 'tour_quote',
        label: 'Book Rameswaram on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book Chennai to Rameswaram package.'
      }
    };
  }

  if (query.includes('kanchipuram') || query.includes('kanchi') || query.includes('kancheepuram') || query.includes('kanchee') || query.includes('kanchepuram') || query.includes('kanjipuram') || query.includes('kanji') || query.includes('kanhipuram') || query.includes('காஞ்சி') || query.includes('kamakshi') || query.includes('ekambareswarar')) {
    return {
      reply: `Here are our official **Chennai ⇄ Kanchipuram 1-Day Temple Tour** rates:\n\n` +
        `• **Swift Dzire / Toyota Etios (4 Seats):** ₹4,155\n` +
        `• **Maruti Ertiga / XL6 (6 Seats):** ₹4,905\n` +
        `• **Toyota Innova (7 Seats):** ₹5,755\n` +
        `• **Toyota Innova Crysta (7 Seats):** ₹6,355\n` +
        `• **12-Seater Tempo Traveller:** ₹8,380\n\n` +
        `✅ **What is Included:** Dedicated AC cab for entire day, fuel, Chennai doorstep pickup & return drop, highway FASTag tolls, driver bata, and waiting at temples & silk saree weaver centers (Kamakshi Amman, Ekambareswarar, Varadharaja Perumal, Kailasanathar).\n` +
        `🛡️ **Policy:** Nominal ₹500 advance to confirm & lock cab (100% deducted from your bill). Remaining balance paid post-trip!\n\n` +
        `[👉 Open Kanchipuram 1-Day Tour Page & Live Calculator](/services/kanchipuram-temple-trip/)`,
      actionSuggestion: {
        type: 'tour_quote',
        label: 'Book Kanchipuram on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book Chennai to Kanchipuram 1-Day Temple Tour.'
      }
    };
  }

  if (query.includes('vellore') || query.includes('golden temple')) {
    return {
      reply: `Here are our **Chennai ⇄ Vellore Sripuram Golden Temple Tour** rates:\n\n` +
        `• **Same-Day Return:** AC Sedan: ₹4,200 | Maruti Ertiga: ₹5,200 | Toyota Innova: ₹6,200\n\n` +
        `✅ Covers dedicated AC cab, NH toll plazas, and driver bata.\n` +
        `🛡️ ₹500 advance to lock cab (deducted from bill); balance paid post-trip!\n\n` +
        `[👉 Open Vellore Calculator](/services/vellore-golden-temple/)`,
      actionSuggestion: {
        type: 'tour_quote',
        label: 'Book Vellore on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book Vellore Golden Temple Tour.'
      }
    };
  }

  if (query.includes('sabarimala') || query.includes('pamba')) {
    return {
      reply: `Here are our **Chennai ⇄ Sabarimala Mandala Pooja Tour Package** rates:\n\n` +
        `• **3-Day Package:** AC Sedan: ₹24,000 | Maruti Ertiga: ₹30,000 | Toyota Innova: ₹36,000\n` +
        `• **4-Day Package:** AC Sedan: ₹29,500 | Maruti Ertiga: ₹36,500 | Toyota Innova: ₹43,500\n\n` +
        `✅ Specialized ghat-road senior chauffeurs, Nilakkal / Pamba transit coordination.\n` +
        `🛡️ ₹500 advance to lock cab (deducted from bill); balance paid post-trip!\n\n` +
        `[👉 Open Sabarimala Calculator](/services/sabarimala-trip/)`,
      actionSuggestion: {
        type: 'tour_quote',
        label: 'Book Sabarimala on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I want to book Sabarimala package.'
      }
    };
  }

  if (query.includes('permit') || query.includes('border') || query.includes('entry tax')) {
    return {
      reply: `• **Interstate State Permits (NOT INCLUDED):**\n` +
        `  - For all outstation trips outside Tamil Nadu (Andhra Pradesh, Karnataka, Kerala, Puducherry), state border entry permits are NOT included in the car rate.\n` +
        `  - You pay actual border checkpost receipts.\n` +
        `• **Tolls & Parking (NOT INCLUDED):** Highway tolls and parking are also NOT included in the car rate. Pay actual plaza receipts.\n` +
        `• **Exception (1-Day Tirupati Package):** The same-day Chennai ⇄ Tirupati package (₹6,000 Sedan) ALREADY INCLUDES AP border permit and NH FASTag tolls.\n` +
        `• **Advance:** ₹500 for cars / ₹1,000 for Tempo Traveller, Urbania & Mini Bus via UPI **saravn.appu@okhdfcbank** (100% deducted from your final bill).`,
      actionSuggestion: {
        type: 'permit_inquiry',
        label: 'Chat on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I have a question about interstate permits and tolls.'
      }
    };
  }

  if (query.includes('outstation') || query.includes('drop') || query.includes('per km') || query.includes('rate') || query.includes('tariff') || query.includes('multiple places')) {
    return {
      reply: `Here are our **Outstation & Intercity Tariff Rates**:\n\n` +
        `• **Swift Dzire / Etios:** ₹14 / km (Min 250 km/day, Driver Bata ₹500/day)\n` +
        `• **Maruti Ertiga (6 Seater):** ₹17 / km (Min 250 km/day, Driver Bata ₹700/day)\n` +
        `• **Kia Carens (6+1 Captain Seats):** ₹19 / km (Min 250 km/day, Driver Bata ₹700/day)\n` +
        `• **Toyota Innova (7 Seater):** ₹20 / km (Min 250 km/day, Driver Bata ₹700/day)\n` +
        `• **Toyota Innova Crysta:** ₹22 / km (Min 250 km/day, Driver Bata ₹700/day)\n` +
        `• **Tempo Traveller (12 Seater):** ₹24 / km Round Trip Only (Min 300 km/day, Driver Bata ₹800/day, ₹1,000 advance)\n` +
        `• **Force Urbania (16+1 VIP):** ₹38 / km Round Trip Only (Min 300 km/day, Driver Bata ₹1,100/day, ₹1,000 advance)\n` +
        `• **Tolls, Parking & State Permits (NOT INCLUDED):** State border entry permits, highway tolls, and parking tickets are NOT included in the car rate. Pay actual receipts at toll plazas and border checkposts.\n` +
        `• **Booking Advance:** ₹500 for cars / ₹1,000 for Tempo & Urbania via UPI **saravn.appu@okhdfcbank** (100% deducted from your final bill).\n\n` +
        `[👉 Calculate Outstation Fare](/services/outstation-cabs/)`,
      actionSuggestion: {
        type: 'outstation_inquiry',
        label: 'Get Exact Route Quote on WhatsApp',
        whatsappText: 'Hi Kalidass Travels, I would like an outstation cab quote.'
      }
    };
  }

  return {
    reply: `Hello! I am your **Kalidass Travels AI Fare Assistant** 🚕\n\n` +
      `I can instantly help you with:\n` +
      `• 🕉️ **Tirupati Balaji & Temple Packages** (Tirupati 1-Day Sedan ₹6,000 | Ertiga ₹7,500 all-inclusive)\n` +
      `• ✈️ **Chennai Airport Taxi Transfers** (City hubs from ₹550 | 24/7 flight tracking)\n` +
      `• 👮 **Acting Drivers for Personal Car** (City 4hr ₹750, 8hr ₹1,200 | Outstation ₹1,700/day)\n` +
      `• ⏱️ **Local Chennai Hourly Packages** (4hr, 8hr, 12hr rentals)\n` +
      `• 🛣️ **Outstation Cabs** (Sedan ₹14/km, Ertiga ₹17/km, Carens ₹19/km, Innova ₹20/km)\n` +
      `• 👑 **Vintage & Luxury Wedding Cars** (From ₹14,000 for 6h/60km shed-to-shed)\n\n` +
      `Please tell me your destination, travel date, or preferred car!`,
    actionSuggestion: null
  };
}

export async function onRequestPost({ request, env }) {
  try {
    let body = {};
    try {
      body = await request.json();
    } catch (_) {
      try {
        const text = await request.text();
        body = JSON.parse(text);
      } catch (e) {}
    }

    const messages = body.messages || [];
    const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')?.content || '';

    // Asynchronously log to Google Apps Script Webhook
    const logToWebhook = (replyText, engineSource) => {
      try {
        if (!lastUserMessage) return;
        const timestamp = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
        const sessionId = String(body.sessionId || 'KT-SES-101').replace(/,/g, ' ');
        const sourcePage = String(body.sourcePage || '/').replace(/,/g, ' ');

        const qLow = lastUserMessage.toLowerCase();
        let intent = 'General Inquiry';
        if (qLow.includes('tirupati') || qLow.includes('tirumala') || qLow.includes('balaji')) intent = 'Tirupati Package';
        else if (qLow.includes('airport') || qLow.includes('flight') || qLow.includes('terminal')) intent = 'Airport Transfer';
        else if (qLow.includes('pondy') || qLow.includes('pondicherry')) intent = 'Pondicherry Tour';
        else if (qLow.includes('local') || qLow.includes('hourly') || qLow.includes('4hr') || qLow.includes('8hr') || qLow.includes('city')) intent = 'Local Rental';
        else if (qLow.includes('outstation') || qLow.includes('per km') || qLow.includes('km rate')) intent = 'Outstation Tariff';
        else if (qLow.includes('temple') || qLow.includes('navagraha') || qLow.includes('kumbakonam') || qLow.includes('girivalam')) intent = 'Temple Tour';
        else if (qLow.includes('acting') || qLow.includes('call driver') || qLow.includes('personal car')) intent = 'Acting Driver';

        const phoneMatch = lastUserMessage.match(/(?:\+91[\-\s]?)?[6-9]\d{9}/);
        const contact = phoneMatch ? phoneMatch[0].replace(/[^0-9]/g, '').slice(-10) : 'None';

        supabaseRequest(env, 'rd_ai_chat_queries', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            session_id: String(sessionId || ''),
            source_page: String(sourcePage || ''),
            user_query: String(lastUserMessage || ''),
            ai_reply: String(replyText || ''),
            intent,
            contact,
            engine: String(engineSource || '')
          }
        }).catch(() => {});
      } catch (_) {}
    };

    const pageContext = body.pageContext || null;

    // Check for Gemini API Key in Cloudflare env or process.env
    const apiKey = (env && env.GEMINI_API_KEY) || (typeof process !== 'undefined' && process.env && process.env.GEMINI_API_KEY);

    // 0. Unified Google Routes + Deterministic Pricing Core
    try {
      const priorMsgs = messages.slice(0, -1);
      if (lastUserMessage) {
        const intent = await extractTripIntent(lastUserMessage, priorMsgs, apiKey || '');
        if (intent?.isQuoteRequest && (intent.stops?.length > 0 || Number(intent.localHours) > 0)) {
          const quote = await computeLiveGoogleQuote({
            origin: intent.origin || 'Chennai',
            stops: intent.stops || [],
            days: intent.days || 1,
            vehicle: intent.vehicle || 'Swift Dzire',
            paxCount: intent.paxCount,
            tripType: intent.tripType || 'round',
            localHours: intent.localHours || 0,
            gst: Boolean(intent.gst),
            discount: Number(intent.discount) || 0,
            env,
          });
          const reply = formatCleanWhatsAppQuote(quote, {
            travelDates: intent.travelDates || '',
            pickupTime: intent.pickupTime || '',
          });
          logToWebhook(reply, 'google_routes_pricing_core');
          return new Response(JSON.stringify({
            success: true,
            reply,
            source: 'google_routes_pricing_core',
            quotes: [quote],
            followups: ['Change vehicle type', 'Compare Sedan vs Ertiga vs Tempo', 'Book on WhatsApp']
          }), {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
          });
        }
      }
    } catch (_) {}

    if (!apiKey) {
      // Deterministic instant response fallback with pageContext
      const fallbackResult = deterministicFallback(lastUserMessage, pageContext);
      logToWebhook(fallbackResult.reply, 'cloudflare_deterministic');
      return new Response(JSON.stringify({
        success: true,
        reply: fallbackResult.reply,
        actionSuggestion: fallbackResult.actionSuggestion,
        source: 'local_deterministic'
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
      });
    }

    // Call Google Gemini API (gemini-3.8-flash with gemini-3.5-flash-lite fallback)
    let systemText = TARIFF_KNOWLEDGE;
    if (pageContext && pageContext.totalFare) {
      systemText += `\nACTIVE ON-SCREEN BOOKING ENGINE SELECTION: Destination: ${pageContext.destination || ''}, Vehicle: ${pageContext.vehicleName || ''}, Schedule: ${pageContext.pickupFormatted || ''} to ${pageContext.returnFormatted || ''}, Duration: ${pageContext.durationLabel || ''} (${pageContext.durationHours || 0} hrs), Fare: ${pageContext.formattedFare || ''}, Pro-Rata: ${pageContext.isProRata ? 'YES' : 'NO'}. If customer asks 'for 2 days' or about price, explicitly clarify that their on-screen quote is pro-rata for ${pageContext.durationHours} hrs (saving them ₹${pageContext.savings || 1750} vs full 2-day package).`;
    }

    const geminiContents = [];
    for (const m of messages.slice(-12)) {
      const txt = String(m?.content || '').trim();
      const parts = [];
      if (txt) parts.push({ text: txt });
      if (Array.isArray(m?.attachments) && m.attachments.length > 0) {
        for (const att of m.attachments) {
          const rawB64 = att?.data ? String(att.data).replace(/^data:[^;]+;base64,/, '') : '';
          if (rawB64 && att?.mimeType) {
            parts.push({
              inlineData: {
                mimeType: String(att.mimeType),
                data: rawB64
              }
            });
          }
        }
      }
      if (parts.length === 0) continue;
      const role = m.role === 'user' ? 'user' : 'model';
      if (geminiContents.length === 0 && role !== 'user') continue;
      const prev = geminiContents[geminiContents.length - 1];
      if (prev && prev.role === role) {
        prev.parts.push(...parts);
      } else {
        geminiContents.push({ role, parts });
      }
    }

    const geminiPayload = {
      systemInstruction: {
        parts: [{ text: systemText }]
      },
      contents: geminiContents,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 3000,
      }
    };

    let candidateText = '';
    for (const model of ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest']) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const geminiRes = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(geminiPayload)
        });

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json();
          candidateText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) break;
        }
      } catch (_) {}
    }

    if (!candidateText) {
      // Graceful fallback to deterministic engine on API error
      const fallbackResult = deterministicFallback(lastUserMessage, pageContext);
      return new Response(JSON.stringify({
        success: true,
        reply: fallbackResult.reply,
        actionSuggestion: fallbackResult.actionSuggestion,
        source: 'local_fallback'
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const rawReply = candidateText || deterministicFallback(lastUserMessage, pageContext).reply;
    const codeBlocks = [];
    let cleanedReply = String(rawReply)
      .replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, (_, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(code.trim());
        return `__CODE_BLOCK_${idx}__`;
      })
      .replace(/^#{1,6}\s*(?:\*\*)?([^*\n]+)(?:\*\*)?/gm, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, '')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n');
    codeBlocks.forEach((code, idx) => {
      cleanedReply = cleanedReply.replace(`__CODE_BLOCK_${idx}__`, `\n\`\`\`text\n${code}\n\`\`\`\n`);
    });
    const reply = cleanedReply.split('\n').map(l => l.trimEnd()).join('\n').trim();
    logToWebhook(reply, candidateText ? 'gemini' : 'gemini_fallback');

    return new Response(JSON.stringify({
      success: true,
      reply,
      source: 'gemini'
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
    });

  } catch (err) {
    return new Response(JSON.stringify({
      success: false,
      reply: deterministicFallback('').reply,
      error: err.message
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
    });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
