# Booking Engine Design & Component Specifications

All booking engines, quotation calculators, and trip booking components across the project must follow these architectural guidelines:

## 1. Trip Duration & Date Handling
- **Auto-Calculate Duration**: Never use separate manual duration buttons (e.g. 1 Day / 2 Days / 3 Days) if dates are selected. Always calculate trip duration (`days`) automatically from `pickupDate` and `dropDate` (Return Date).
- **Disabled Drop Timing Prior to Pickup Selection**: The return/drop datetime picker MUST be disabled (`disabled={!pickupDateTime}`) until the user enters a valid pickup date and time.
- **Enforce Minimum Realistic Duration on Drop Timing**: Never allow `min={pickupDateTime}` which permits selecting an impossible return time just 1 minute or 1 hour later. The drop/return datetime input's `min` attribute MUST enforce the route's minimum realistic round-trip duration:
  `min={getMinReturnDateTime(pickupDateTime, MIN_REALISTIC_HOURS)}`
  This physically disables impossible drop times in the browser's date/time picker.
- **Smart Return Schedule Defaulting**: When a pickup datetime is selected or changed, automatically initialize or advance `returnDateTime` to the route's recommended realistic duration (`pickup + RECOMMENDED_ROUTE_HOURS`), providing an instant, realistic itinerary schedule.
- **Realistic Duration & Route Distance Advisory**:
  - Every tour engine must explicitly declare and display its round-trip distance (e.g. `~320 km Round Trip`) in the destination notice.
  - If a user configures a duration below the realistic route threshold, render an informative advisory banner explaining the physical highway driving time plus temple darshan / sightseeing halt time.
- **Master Route Distance & Realistic Duration Standards**:
  | Tour Route | Engine File | Round-Trip km | Minimum Duration | Recommended Window |
  | :--- | :--- | :--- | :--- | :--- |
  | **Tirupati Balaji** | `TirupatiBookingEngine.jsx` | ~320 km | **12 Hours** | 14–16 Hours (Same Day) |
  | **Thiruvannamalai** | `ThiruvannamalaiBookingEngine.jsx` | ~390 km | **14 Hours** | 14–16 Hours (Girivalam + Temple) |
  | **Kanchipuram** | `KanchipuramBookingEngine.jsx` | ~150 km | **8 Hours** | 8–10 Hours (Temples + Weavers) |
  | **Vellore Golden Temple**| `VelloreBookingEngine.jsx` | ~280 km | **10 Hours** | 10–12 Hours (Sripuram + Fort) |
  | **Pondicherry ECR** | `PondicherryBookingEngine.jsx` | ~310 km | **11 Hours** | 12–14 Hours (Beach & French Town) |
  | **Chidambaram & Pichavaram**| `ChidambaramBookingEngine.jsx` | ~450 km | **14 Hours** | 14–16 Hours (Temple + Boating) |
  | **Kumbakonam Navagraha** | `NavagrahaBookingEngine.jsx` | ~680 km | **36 Hours (Min 2 Days)** | 2–3 Days (9 Temples Circuit) |
  | **Rameswaram & Dhanushkodi**| `RameswaramBookingEngine.jsx` | ~1,150 km | **48 Hours (Min 2 Days)**| 3 Days / 2 Nights |
  | **Sabarimala Pilgrimage** | `SabarimalaBookingEngine.jsx` | ~1,350 km | **48 Hours (Min 3 Days)**| 3–4 Days / 2–3 Nights |
  | **Thirukadaiyur Temple** | `TourBookingEngine.jsx` (`chennai-to-thirukadaiyur`) | ~550 km | **14 Hours** | 36 Hours (2 Days / 1 Night) |
- **Outstation Round Trip vs. Local Package Boundary**: Never suggest or price local hourly packages (`4h/40km`, `5h/50km`, `8h/80km`) for intercity/outstation temple round trips. Always use Master Tariff outstation per-km rates + driver bata across the full fleet (Sedan up to 26-Seater Mini Bus & Force Urbania).
- **Same-Day Return**: If `dropDate === pickupDate`, duration is 1 Day (Same Day Return). If `dropDate === pickupDate + 1`, duration is 2 Days (1 Night Stay), etc.

## 2. Layout & Pairing Invariants
- **Side-by-Side Pairing (`grid grid-cols-2`)**:
  - Pair `Pickup Date` and `Drop Date (Return)` in the same row.
  - Pair `Pickup Time` and `Trip Duration` in the same row.
  - Pair `Passengers` and `Vehicle Model` in the same horizontal row across all viewports including mobile (`grid-cols-2`).
- **Dynamic Vehicle Auto-Filtering**:
  - Changing passenger count must immediately filter out vehicles with insufficient capacity.
  - If the currently selected vehicle cannot accommodate the new passenger count, automatically upgrade to the first eligible vehicle.

## 3. Minimalist Presentation & Flat Hierarchy (No Card Inside Card)
- **No Nested Cards**: Do not nest cards inside cards. The booking engine should be a single unified card or section container; form fields and fare summaries must sit directly on the surface without boxed sub-panels, dark inner cards, or redundant nested borders.
- **No Marketing Titles Inside Booking Card**: Omit verbose marketing titles (such as "Ready to Book Your..."). The booking engine should start immediately with the functional configuration fields.
- Avoid redundant quick-pickup chips or excessive helper text that pushes booking actions below the fold.
- Keep fixed destinations (e.g. Tirupati Tirumala Balaji Temple) as a subtle badge or confirmation notice rather than editable input fields.

## 4. Site Default Theme & Color Discipline
- **Container Theme**: Use the site default theme (`bg-m3-surface`, `text-m3-on-surface`, `border-m3-outline-variant`, `shadow-m3-1`). Inputs should use standard clean white/light styling (`bg-white`, `border-m3-outline-variant`, `text-m3-on-surface`). Avoid dark inverse slabs (`bg-m3-inverse-surface`) unless explicitly requested.
- **Color Discipline (No Rainbow/Multi-Color Icons)**: Keep field icons, labels, and badges in a calm, neutral, monochromatic palette (`text-m3-on-surface-variant`, neutral containers). Do NOT use multiple competing accent colors (such as blue, amber, green, purple) across form field labels.
- **WhatsApp CTA**: The standardized `WhatsAppButton` (with its M3 Mint Palette) should be the sole prominent color accent for conversion. Never stretch buttons to full width (`w-full` is prohibited).
- **Rate Summary Card Subtle Surface Differentiation**:
  - The fare summary / invoice card must have a subtle background differentiation from the calculator form card.
  - Use `bg-m3-surface-container-low` (or `bg-slate-50/70` with `border border-m3-outline-variant/60`).
  - Do NOT use identical flat white backgrounds for both cards, which causes input and output panels to blend together.
- **Checkmark Icon Discipline (Zero Icon Fatigue)**:
  - Do NOT litter repetitive checkmark icons (`✓`, `Check`, `CheckCircle`) across standard lists, line items, and feature bullets.
  - Present inclusions and features with clean typography, subtle bullet dots (`•`), or neutral dividers.
  - Reserve checkmark icons strictly for active verified confirmations (e.g. the single hero All-Inclusive badge).

## 5. Government Regulatory Compliance & Fair Tariff Policies
All tariff calculators, booking engines, and quote generators must adhere to statutory consumer protections and standard transport regulations:

- **Mandatory Regulatory Cross-Checking**: Before introducing any penalty, surcharge, waiting fee, or cancellation charge, cross-check against applicable Motor Vehicles Rules, Consumer Protection Act standards, and transport authority guidelines.
- **Strict Distinction between Night Batta vs. Night Halt**:
  - **Night Driving Allowance (Night Batta: ₹300–₹500)**: Applies *only* when the driver actively drives during late night hours (11:00 PM to 4:00 AM/6:00 AM) on same-day returns.
  - **Night Halt (₹1,000–₹1,500)**: Applies *strictly* when the vehicle and driver remain parked outstation overnight for a multi-day itinerary. Never charge a halt fee if the vehicle returns home that night.
  - **Multi-Day Package Invariant**: Multi-day tour packages (2+ days) already bundle driver night halt and room allowances into the base package rate. Never double-charge night halt on top of multi-day package tariffs.
- **Mandatory Traffic Grace Period**:
  - Always provide a minimum **1-hour traffic grace period** for evening returns (e.g., standard returns up to 11:00 PM incur ₹0 extra charge) to accommodate highway toll plaza and city entry delays.
- **Fair Pro-Rata Hourly Outstation Pricing (No Unfair Tariff Jumps)**:
  - Under the Consumer Protection Act (2019) and State Transport fair trade practices, when trips exceed 24 hours into intermediate durations (e.g. 25–36 hours, such as departing Saturday evening and returning Sunday night), do NOT abruptly charge a flat 2-day package rate (+₹3,500 extra).
  - Apply the statutory pro-rata overage model:
    `Fare = min(Base 1-Day Rate + Driver Night Stay Allowance + (Extra Hours × Extra Hour Rate), Full 2-Day Package Rate)`
  - Always enforce a hard ceiling cap: the customer must never pay more than the full multi-day package rate for that tier.
- **Strict Prohibition on Premature Multi-Day Package Labeling**:
  - Trips between 24 and 48 hours must **never** be labeled as "2 Days Package" in banners, duration badges, or copy.
  - They must strictly display as **`1 Day + X hr(s)`** (e.g. `1 Day + 1 hr`, `1 Day + 5 hrs`) with subtext `1 Night Stay`.
  - The term "2 Days Package" is strictly reserved for itineraries that hit the hard ceiling cap or represent a full 2-day sightseeing tour.
- **Grace Period Overage Hour Billing**:
  - A 1-hour traffic grace window ($24 < H \le 25$) is included at ₹0 surcharge.
  - Billable extra hours begin strictly after the 25-hour mark: `Extra Hours = ceil(H - 25)`. Never bill for the free grace hour (e.g., 25.9 hours = 1 billable extra hour, not 2).
- **Banner Independence from Vehicle Selection**:
  - Trip duration, pro-rata status, and "Why?" reasoning must render immediately from pickup/return dates alone, regardless of whether passenger or vehicle dropdowns have been chosen yet.
- **Customer Schedule Autonomy (Zero Patronizing Timing Advice)**:
  - Travel scheduling is 100% the customer's personal choice and convenience.
  - Never display unsolicited, patronizing timing advice telling customers when they should travel or return (e.g., "Change your return time to save money").
  - Instead, compute fair, transparent pricing automatically and explain the itemized breakdown objectively when the customer requests details (via "Why?").

## 6. Material Design 3 (M3) Dropdown & Select Field Specifications
All dropdown select controls (such as Passengers, Vehicle Model, Trip Type, and Route selectors) must strictly follow the Material Design 3 Outlined Select Field pattern:

- **Mandatory M3 Container Wrapper (`relative flex items-center`)**:
  - Every `<select>` must be wrapped inside a `relative flex items-center bg-white border border-m3-outline-variant hover:border-m3-outline rounded-m3-lg transition-colors focus-within:border-m3-primary focus-within:ring-2 focus-within:ring-m3-primary/20 shadow-2xs` container.
- **Suppression of Native Browser Arrows (`appearance-none`)**:
  - The `<select>` element must always include `appearance-none bg-transparent outline-none cursor-pointer pr-8 sm:pr-9 text-xs sm:text-sm font-semibold text-m3-on-surface`.
  - Native browser drop-down arrows must NEVER be displayed as they introduce cross-platform visual misalignment, font-metric clipping, and inconsistent OS rendering.
- **Dedicated Centered Trailing Chevron (`ChevronDown`)**:
  - A Lucide `ChevronDown` icon (`w-4 h-4 text-m3-on-surface-variant pointer-events-none shrink-0`) must be positioned at `absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2`.
  - `pointer-events-none` guarantees that user clicks anywhere on the right-hand arrow trigger the native select sheet/dropdown menu without blocking interaction.
- **Harmonized Field Heights (Min 44px–48px Touch Target)**:
  - Input and select fields must maintain consistent vertical rhythm (`py-2 sm:py-2.5` with minimum 44px–48px tap targets) to align seamlessly when paired side-by-side in `grid grid-cols-2` layouts.
- **Accessible Disabled States**:
  - When disabled (e.g., Vehicle selection before Passenger count is picked), the wrapper must receive `bg-m3-surface-container-low border-m3-outline-variant/60 opacity-60 cursor-not-allowed` and the select element must carry `disabled:cursor-not-allowed`.

## 7. Passenger-First Rate Summary & Progressive Disclosure
All fare summary cards and checkout actions must prioritize a calm, frictionless experience for everyday passengers:

- **Progressive Disclosure for Corporate/GST**:
  - Never display loud billing segmented buttons or mandatory business fields above the booking CTAs.
  - Corporate GST billing must be presented as a subtle, optional checkbox at the bottom of the card: `[ ] Need GST Tax Invoice for Corporate (+5% ITC)`.
  - Recipient fields (Company Name, Client GSTIN, Mobile) and tax calculation badges must smoothly expand *only* when the checkbox is active.
- **Frictionless WhatsApp Booking**:
  - Passenger/Devotee Name must always be optional and non-blocking.
  - Clicking `Book on WhatsApp` in retail cash mode must immediately open WhatsApp pre-filled with the trip manifest without auto-downloading PDF files to mobile devices or displaying "attach PDF" instructions.
  - Standalone document generation is reserved exclusively for corporate/GST workflows or manual `Save PDF` button clicks.
- **Initial State Primary CTA Invariant ("Book on WhatsApp"):**
  - In the initial unconfigured state (before dates, passenger count, or vehicle models are selected), the primary action button must always be **`Book on WhatsApp`** using the standardized `WhatsAppButton` component (`variant="filled"` or `variant="tonal"`).
  - **Never** use calculator-themed or generic estimation labels such as `View Trip Estimate`, `Calculate Fare`, or `Get Quote` for the primary CTA.
  - When clicked prior to completing required route inputs (pickup address, dates, vehicle model), the action must guide the user with clear inline validation feedback (focusing the first incomplete input) rather than navigating to an incomplete WhatsApp template.
  - This ensures a uniform, high-converting WhatsApp booking affordance across all viewports and booking states.

## 8. Rate Summary Copy Discipline & Invariants
- **Single "All-Inclusive" Invariant**:
  - The term "All-Inclusive" must appear **strictly once** on the entire rate summary card, placed in the badge directly beside the hero price (e.g., `₹ 6,000 [✓ All-Inclusive Fixed Fare]`).
  - Do NOT repeat "All-Inclusive", "Included", or "Inclusions" in the guarantee heading, inclusions subtext, or breakdown buttons.
  - **Inclusions Subtext**: Use `Covers FASTag Tolls + AP State Entry Permit + Ghat Road + Driver Bata` (never `... Included`).
  - **Breakdown Toggle**: Use `View Itemized Fare Breakdown` and `Hide Itemized Fare Breakdown` (never `... & Inclusions`).
- **Transparent Itemized Distance & Rate Formula ("Km @ Rate/km")**:
  - In distance-based / outstation booking engines, the "Cab Hire" itemized bill line must NEVER hide the pricing formula behind generic labels (e.g. `Cab Hire ({vehicle} • Fuel included):`).
  - It must strictly display the explicit billable distance and rate per kilometer: 
    `Cab Hire (${chargeable_km} km @ ₹${rate_per_km}/km):`
    (Tamil: `வாகன கட்டணம் (${chargeable_km} கிமீ @ ₹${rate_per_km}/கிமீ):`).
  - Fuel & driver duty are already highlighted in the dedicated inclusions badge; the cab hire line exists for 100% mathematical pricing transparency.
- **Verified FASTag Toll Inclusion in `Estimated Total` & Calm Extras Copy:**
  - Road extras must NEVER be lumped together into a single composite line (such as `Tolls, Parking & Permits: Extra (At Actuals)`).
  - When verified NHAI/TNRDC plaza tolls are available (`tollResult.verified`), include the verified toll amount in `Estimated Total` so the itemized lines sum cleanly (`Cab Hire + Driver Bata + Est. FASTag Tolls + Hill/Permit = Estimated Total`):
    - On 1-Day fixed routes: label `Tolls (N Plazas • 24h Return): ₹X`.
    - On Multi-Day (`>1 day`) routes: label `Est. FASTag Tolls (N Plazas • Actuals): (approx) ₹X` so customers clearly understand tolls are approximate and settled at actuals.
    - Under `Estimated Total`, display ONLY calm, non-scary **`+ Parking as per actual`** (never `"toll diff."` or double-counted `+ Tolls (approx)`).
  - Only when verified plaza tolls are unavailable (`!tollResult.verified`), show `Tolls (FASTag): Extra as per actual` and `+ Toll & Parking as per actual slip` under `Estimated Total` (or `Tolls: Extra`, `Parking: Extra` in static itemized receipts).
- **Minimalist Rate Summary (Zero Banner Fatigue)**:
  - Do not add noisy guarantee headlines (such as `Zero Hidden Charges Guarantee` or `Corporate Tax Invoice Guarantee` with shield icons) above the inclusions.
  - Do not add redundant advance bullet points (such as `Zero Advance Required • Pay Chauffeur After Darshan / Return`) under the price, as advance terms are already detailed inside the itemized breakdown table (`Advance Payment: ₹0`).
  - Do not place verbose links (such as `View Full Government Format Proforma Letterhead`) at the bottom of the breakdown table or corporate box. Keep document export discreet via the compact `Save PDF` action.
- **Receipt-Style Right-Aligned Numbers**:
  - In itemized fare summaries, all currency figures, rates, deductions, and final totals must be right-aligned (`text-right font-mono font-semibold` or `font-bold`).
  - Item labels sit on the left (`text-left`), values snap to the right, ensuring clean vertical decimal scanning identical to a restaurant or retail receipt.
- **Explicit Advance Deduction Arithmetic**:
  - If an advance is required or paid (e.g., ₹500 advance to reserve cab & driver), the fare summary must show clear mathematical subtraction:
    1. `Gross Estimated Fare: ₹X` (or base cab hire + duty total)
    2. `Advance to Reserve Cab & Driver: -₹Y` (distinctly styled in muted/amber or minus badge)
    3. `Balance Payable to Chauffeur at Drop: ₹(X - Y)` (prominent bold net total)
  - The final hero price or payable total must NEVER omit the advance deduction.
- **Single Hero Metric (No Competing Large Values)**:
  - Never display two large, competing price figures in equal prominence side-by-side (e.g., gross vs net or one-way vs round-trip).
  - Feature ONE primary payable hero figure; secondary figures must be subordinate in size (`text-sm font-normal text-m3-on-surface-variant`).
- **Universal Multi-Engine Synchronization**:
  - These rate summary formatting standards (explicit formula, disaggregated extras, right-aligned figures, advance subtraction, surface differentiation) apply universally across all engines:
    - Outstation Cabs (`OutstationBookingEngine.jsx`)
    - Chennai Airport Taxi (`AirportBookingEngine.jsx` / `AirportTaxiCalculator.jsx`)
    - Acting Drivers (`ActingDriverBookingEngine.jsx`)
    - Pilgrimage & Sightseeing Tour Packages (`TirupatiBookingEngine.jsx`, `PondicherryBookingEngine.jsx`, etc.)

## 9. Sticky Quick-Navigation Placement & Invariants (Learned from Chennai Airport Taxi)
On service and landing pages featuring a booking engine, fare finder, or trip estimator above the fold:

- **Positioning Immediately After Booking Engine**:
  - The sticky jump bar (`nav[data-quick-nav]`) must be positioned immediately **after** the booking engine section in the document flow, preceding downstream informational sections (e.g., How It Works, Tariffs, Coverage, FAQs).
  - Never place the navigation bar above or inside the booking engine card.
- **Native CSS Sticky (No JS Fixed Hacks)**:
  - Must use `class="sticky top-16 z-30 bg-m3-surface/95 backdrop-blur-md border-b border-m3-outline-variant/60 shadow-xs py-3 mb-6 sm:mb-8 -mx-3 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8"`.
  - Do NOT implement `fixed` positioning with scroll event listeners toggling `-translate-y-full` or `opacity-0`. Native CSS `sticky` naturally holds the bar at `top-16` only when scrolled past its initial position.
- **First Pill Jumps to Calculator**:
  - The first link must target the top booking tool (e.g. `href="#trip-estimator"` or `href="#booking-section"`) with default active state (`data-active="true" aria-current="true"`).
- **Target Section Scroll Margin (`scroll-mt-28`)**:
  - All target anchor sections must specify `scroll-mt-28` (or `scroll-mt-32`) to account for the cumulative height of the site header (`top-16`, 64px) plus the sticky navigation bar (48px).

## 10. Chennai Airport Taxi Specific Standards & Operational SLAs
- **Default Direction (Airport Pickup First)**:
  - Airport taxi booking engines must default to **Airport Pickup** (arrivals arriving at Chennai Airport), as arriving travelers represent the highest intent audience.
  - The direction toggle must place "Pickup from Airport" as the active first option.
- **Airport Input Pairing**:
  - Pair `Pickup Date / Landing Date` and `Flight Number` in the same horizontal row (`grid grid-cols-2`) for compact above-the-fold engagement.
- **Driver Allocation Policy Copy**:
  - Never state generic or misleading timelines like "Driver details sent 24 hours prior".
  - Driver allocation copy must accurately reflect airport operations: **"Driver & vehicle details assigned before your flight takes off"** (providing peace of mind before boarding).

## 11. Schema.org Unified Knowledge Graph Standard
All pages providing structured data must adhere to the site's unified `@graph` architecture in `src/layouts/Layout.astro`:
- **Flat Array Schema Format**: Pass a flat array of schema objects to `<Layout schema={pageSchemas} />`.
- **Explicit Canonical `@id` Fragments**: Every schema node must declare an explicit `@id` with a canonical URL fragment (e.g., `${pageUrl}#webpage`, `${pageUrl}#service`, `${pageUrl}#job-posting`, `${pageUrl}#faq`).
- **Entity Cross-Referencing**: Link child entities directly into root graph nodes: `isPartOf: { "@id": "https://kalidasstravels.in/#website" }`, `about: { "@id": "https://kalidasstravels.in/#localbusiness" }`, and `hiringOrganization: { "@id": "https://kalidasstravels.in/#organization" }`.
- **No Nested `@context`**: Never include nested `@context: "https://schema.org"` declarations inside individual array items.

## 12. Icon System Standards: Lucide React SVG Components
- **Zero Material Symbols Webfonts**: Never use `<span class="material-symbols-outlined">...</span>` on new or modified pages. `/fonts/material-symbols-outlined.woff2` is a 5.6 KB stripped subset containing only ~12 homepage icons; any icon outside this subset renders as broken, clipped text (`C`, `I`, `≡\`) due to `.material-symbols-outlined { width: 1em; overflow: hidden; }`.
- **Mandatory Lucide React Import**: Always import vector SVG components from `lucide-react` (e.g. `import { Car, MapPin, Camera, FileText, Send, CheckCircle2 } from "lucide-react"`).
- **Zero Font Dependencies**: Lucide React components are pure vector SVGs that render instantly with 100% reliability across all browsers and viewports.

## 13. Universal UX & Anti-Clutter Invariants Across All Booking Engines
To prevent visual clutter, redundant actions, and dishonest UI patterns, every booking engine, fare calculator, and quotation interface must strictly follow these rules:

1. **Zero Fake Trust Badges (Honesty Invariant)**:
   - NEVER place badges such as "Live Radar", "Live Satellite Tracking", or "Flight Tracker" next to flight or trip inputs unless real-time flight telemetry backend APIs are genuinely active.
   - Simply label the field `Flight No. (Optional)` with placeholder `e.g. 6E-241 @ 14:30`.
2. **Clean CTA Typography (Zero Glyph / Icon Clutter)**:
   - Primary calculation buttons (e.g., `View Instant Fare`) must never contain decorative cash/currency bill icons (`[$]`, `Receipt`).
   - Use clean, confident typography: `View Instant Fare →`.
3. **Structured Route Summary Hierarchy**:
   - The post-calculation summary bar must cleanly separate the journey:
     - `[Icon] Pickup Location ➔ Drop Destination`
     - Subline: `Date & Time • Trip Type`
   - NEVER embed seating capacity (e.g., "• 4 Seats") in the top route header before a vehicle is chosen; seating capacity belongs strictly to vehicle selection.
   - Clean, compact `[ ✏ Edit ]` pill button at top right.
4. **Mandatory Passenger & Bag Capacity on Vehicle Cards**:
   - Everyday customers do not intuitively know vehicle seating capacities from brand names alone (e.g., Sedan vs. Ertiga vs. Innova vs. Crysta).
   - Every vehicle card MUST prominently display:
     - **Sedan:** `4 Seats • 2 Bags`
     - **Ertiga:** `6 Seats • 3 Bags`
     - **Innova:** `7 Seats • 4 Bags`
     - **Innova Crysta:** `7 Seats • 5 Bags`
     - **Tempo Traveller:** `12 / 17 Seats`
   - Vehicle selector must be thumb-friendly with smooth horizontal touch scrolling (`overflow-x-auto` with touch snap).
5. **Zero Duplicate Contact CTAs (Single Call Rule)**:
   - Prohibit repeating call buttons and phone numbers within the same viewport (e.g., top header Call button + bottom "Call Us" button + bottom "24/7 Helpline: +91...").
   - WhatsApp is the primary conversion channel (`Book [Vehicle] on WhatsApp`).
   - Provide exactly ONE secondary phone touchpoint (either integrate the number into the Call button or display a clean text action), eliminating redundant identical CTAs.
6. **Scoped Layout Standard (Airport & Local Rentals vs. Outstation)**:
   - **Airport Taxi & Local Hourly Rentals**: Point-to-point and fixed packages have simple single-tier pricing. Deployed with the Clean Modern Layout: spacious showcase vehicle cards with seats/bags, compact trust strip (tolls/parking at actuals, advance policy), and dynamic 1-tap WhatsApp CTA with vehicle name and price (`Book Sedan on WhatsApp — ₹650`). NEVER render a redundant duplicate bill receipt container or nested billing rules box repeating the same price.
   - **Outstation Cabs (Multi-Day / Round-Trip / Cross-Border)**: Multi-day and interstate trips involve complex per-km calculations, driver daily batas, and interstate permits. Strictly preserve the Classic Outstation Layout with compact vehicle switcher pills (`min-h-[48px]`), full itemized Bill Receipt table, Payment & Billing Rules box, and action CTAs. NEVER deploy the Clean Layout's large showcase cards or direct vehicle card pricing to Outstation trips.
7. **Strict Destination Validation & Zero-Fabrication Invariant (No Rates Without Destination)**:
   - Fares MUST NOT be computed or displayed without an explicitly provided destination/drop location.
   - Clicking `View Instant Fare` on an empty destination input MUST halt execution, display an unambiguous warning (`Please enter your destination / hotel / area in Chennai`), apply an error ring to the destination input, and scroll/focus to the field.
   - Never substitute silent default locations (such as 'Chennai City Area') or fabricate a fake default distance/price (e.g., ₹650) when the user hasn't specified where they want to go.




