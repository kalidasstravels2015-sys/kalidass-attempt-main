---
name: fastag-slip-audit
description: >-
  Audit driver FASTag PDF statements, toll slips, odometer photos, and customer
  final trip bills against sent quotations and nhaiTollPlazas.json. Use whenever
  the user uploads a FASTag statement or toll receipt, asks to check toll/bill
  corrections, or reconciles an outstation trip settlement (including early drops).
---

# FASTag Slip Audit, Final-Bill Settlement & Toll DB Calibration

## 1. Report Exact Numbers Upfront First
Never defer the user's answer behind a long background `npm run build`. In your very first reply after inspecting the slip & route:
1. State **Actual FASTag Toll Total (`₹`)** and **Plaza Count** (summing **only** `Trip` / plaza debit rows; exclude BBPS/wallet recharge credits).
2. State **Exact Final Trip Total & Balance Due** (`Base + Driver Bata + Actual Tolls + Verified Permit/Parking − Advance Paid`).
3. List every discrepancy found in the quote, manual bill, or codebase toll database.

## 2. Audit Trip Bill & FASTag Statement (6-Point Check)
1. **Quote Total Math:** Check whether the original quote's `Total Fare` accidentally excluded `(approx)` tolls while `Balance` only said `+ Parking`.
2. **Interstate Permit Leak:** Flag/remove any leftover `Permit (PY/AP/KA/KL)` line if the route stayed 100% inside Tamil Nadu.
3. **Inclusive Calendar-Day Bata:** Verify inclusive calendar days from `From Date` to `To Date` (e.g., `26 Dec – 29 Dec = 4 Days`) and confirm `Driver Bata = Days × perDayBata`.
4. **Plaza Count & Posting Cutoff Lag:** Match `Tolls (<N> Plazas, FASTag)` to the statement's `Trip Count`. Check for expected highway plazas missing after the last evening timestamp (2–4 hr bank FASTag posting lag pushing late crossings onto the next calendar day outside `To Date`) or tag-read skips.
5. **Vehicle Plate Cross-Check:** Note if the FASTag statement RC number differs from the cab plate shared in customer photos/dispatch while confirming timestamp & corridor match.
6. **Early Outstation Drop + Empty Return Km:** When a customer drops off at an intermediate stop (e.g., Vellore instead of Chennai), compute the empty return leg (`Drop Stop → Origin`) via **Google Routes API (`computeGoogleRoute`)** and display:
   - `Start Km` → `Drop Km (<City>)` → `Return (<City> → <Origin>): +<Km> km` → `Total Run`
   - Separate `*Total Fare: ₹<Gross>*`, `Advance Paid: -₹<Adv>`, and `Balance: *₹<Net>*` + `UPI: saravn.appu@okhdfcbank`.

## 3. Calibrate Codebase Toll DB & Sync
Whenever a real FASTag slip reveals a plaza rate change, missing crossing, or corridor shift:
1. Run `computeGoogleRoute` (`src/lib/googleRoutes.js`) for the exact trip itinerary and measure polyline distance to every plaza in `src/data/nhaiTollPlazas.json`.
2. Update `src/data/nhaiTollPlazas.json` and `scripts/sync-nhai-tolls.mjs` (rates + exact canopy median coordinates), `KNOWN_DESTINATIONS` + `CACHE_PREFIX` in `src/utils/routeDistanceAndToll.js`, and append the receipt-verified corridor to `src/data/verifiedCorridorTolls.js`.
3. Run `npm run sync:pricing` **twice** (Pass 1 writes `src/data/nhaiTollPlazas.generated.js`; Pass 2 recomputes all tour fares & CSV catalogs with the fresh generated module).
4. Update any impacted tour totals in `scripts/verify-pricing-sync.mjs`, then run:
   ```powershell
   npm run verify:corridor-tolls ; npm run verify:pricing ; npm run simulate:quotes
   ```
