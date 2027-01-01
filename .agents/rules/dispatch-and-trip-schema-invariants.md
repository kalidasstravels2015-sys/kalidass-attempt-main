# Dispatch, Trip Schema & 3-Document Parity Invariants

Every edit to Booking Engines, WhatsApp Quote Parsers, Operations/Dispatch Modals, Dispatch Store, or WhatsApp Message Builders MUST obey these invariants:

## 1. Single Canonical Trip Schema (`src/utils/tripSchema.js`)
- **Strict Trip Category Enum:** Always use `TRIP_CATEGORY` (`Local Package`, `Outstation Round Trip`, `Outstation One-Way Drop`, `Airport Transfer`, `Tour Package`, `Multi-Day Custom Itinerary`, `Acting Driver`). Never infer or default `dropLocation` to `tripCategory` (e.g. never emit `-> Outstation Round Trip` when drop is empty).
- **Computed Route Display:** Never store or print raw Google Maps URLs inside `route` or `Route:`. Always separate text address (`pickupLocation`) from URL (`pickupMapUrl`) via `extractCleanLocationAndMap()` and format headlines via `formatTripRouteDisplay()` / `buildCanonicalRouteString()`.
- **Local Package Preservation:** For any `Local Package`, always preserve `packageLabel`, `includedHrs`, `includedKm`, `extraKmRate`, and `extraHrRate` end-to-end across parser → modals → sheet codec → Customer Confirmed WA → Driver Duty Slip WA. Hide `Drop / Destination` and `Return Date` inputs in Ops modals when `Local Package` is selected.

## 2. Financial & Advance Safety
- **Never Auto-Book Unpaid Suggested Advance:** In `parseWhatsAppBookingText` and `PasteQuoteModal`, `Advance: ₹500` in a quotation is `suggestedAdvance` only—NEVER pre-fill `advance` (paid) unless the text explicitly states `Advance Paid:` or `Advance Received:`. Provide a 1-tap `+ Mark ₹X Paid` button instead.
- **Single Balance Formula:** Always compute customer balance via `computeTripClosingMath()` (`agreedRate + tollCharges + parkingCharges + otherExtras - advance - customerFuelAdvance`) across Trip Cards, Edit Modal, Customer Confirmed WA, and Driver Duty Slip WA.
- **Vehicle-Tiered Advance Default:** Use `getStandardAdvanceForVehicle()` (`₹500` cars ≤7 seats, `₹1,000` Tempo/Urbania/Mini Bus)—never hardcode `500`.

## 3. Parser & Phone Safety
- **Word-Boundary & Line-Anchored Regexes:**
  - Match local hourly packages across all shorthands (`5h / 50 km`, `5 Hr / 50 km`, `8 Hours / 80 KM`, `Local:`).
  - Anchor `Ref` (`\b(?:Quote\s*Ref|Ref(?:\s*ID)?)\b\s*[:#-]`) so `Preferred:` / `Refundable` never match.
  - Anchor `Guest/Customer/Passenger/Name:` to start of line (`^`) so `Driver Name:` / `Hotel Name:` never hijack `customerName`.
  - Never match bare `Flat` as a fare (`Flat 204, Adyar` is an address).
  - Anchor `Extra:` rates before fallback scans so base per-km rates never overwrite `extraKmRate`.
- **Phone & Arrow Safety:** Never strip leading `91` from 10-digit Indian numbers (`91xxxxxxxx`). Always convert `➔` (`U+2794`) to `→` before stripping emoji ranges in `stripWhatsAppIcons` / `cleanWhatsAppText`.

## 4. Mandatory Round-Trip Verification
After modifying any booking engine, parser, dispatch modal, or WhatsApp template, run:
1. `node --test tests/booking-dispatch-pipeline.test.mjs tests/test_whatsapp_dispatch_messages.mjs tests/test_customer_offer_discount.mjs`
2. `npm run verify:quote-parser`
3. Verify zero `Outstation Round Trip` leakage, zero duplicate Map URLs, and full `Extra: ₹X/km | ₹Y/hr` preservation on Local Packages.

## 5. Final Trip Bill & Closing Invariants (`CompleteTripModal` & Manual WA Bills)
- **Gross Total vs. Balance Separation:** Never label a post-advance net amount as `Total Fare:`. Always print `*Total Fare: ₹<Gross>*`, then `Advance Paid: -₹<Adv>`, then `Balance: *₹<Net>*` + `UPI: saravn.appu@okhdfcbank`.
- **Dynamic Multi-Day Bata & FASTag Plaza Count:** Scaling `actualDays` in `computeTripClosingMath()` must dynamically scale `driverBata` (`actualDays × perDayBata`) on itemized outstation trips. When closing from a FASTag statement (`fastagStatementParser.js`), sum only `Trip` debits (exclude BBPS/wallet recharges) and render `Tolls (<N> Plazas, FASTag): ₹<Amount>`.
- **TN-Only Permit Guard:** Never carry over an interstate `Permit` charge (`PY`/`AP`/`KA`/`KL`) onto a 100% Tamil Nadu trip.
- **Early Drop + Google Routes Empty Return Km:** When a customer drops off at an outstation stop before the return origin, resolve empty return km via Google Routes API (`/api/route-distance`) and display `Drop Km (<City>)` + `Return (<City> → <Origin>): +<Km> km` so the bill matches the customer's drop-off odometer photo.
