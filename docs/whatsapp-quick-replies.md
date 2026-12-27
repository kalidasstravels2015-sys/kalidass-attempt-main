# Kalidass Travels — WhatsApp Business Quick Replies

Ready-to-paste templates for **WhatsApp Business → Business Tools → Quick Replies**.
All rates, advance rules, UPI details, airport pickup flows, and formatting strictly follow `src/data/tariff_config.json`, `RULES.md`, and `.agents/rules/communication-tone.md`.

---

## 1. Lead Intake & Qualification

### `/details` — Ask for Trip Details
```text
Please share these details for an exact quote:
1. Pickup location
2. Drop / destination
3. Date & pickup time
4. Number of passengers (or vehicle choice)
```

### `/vehicle` — Ask Passenger Count / Vehicle Choice
```text
How many passengers and big bags?
We have:
- Sedan (4 seats, 2 bags)
- Ertiga / Carens (6 seats, 3 bags)
- Innova / Crysta (7 seats, 4-5 bags)
- Tempo Traveller (12 to 20 seats) / Force Urbania (16 seats)
```

### `/airportinfo` — Ask Chennai Airport (MAA) Arrival Details
```text
Please share your arrival details for Chennai Airport pickup:
1. Flight number & landing date/time
2. Drop address in Chennai / outstation
3. Number of passengers & big suitcases
4. Indian backup phone number (if using a foreign number)
```

---

## 2. Rate Cards (Quick Reference)

### `/outstation` — Outstation Round Trip Rates
```text
*KALIDASS TRAVELS — OUTSTATION RATES*

Round Trip (Per Km + Daily Driver Bata):
- Sedan (4 seats): ₹14/km + ₹500 bata
- Ertiga (6 seats): ₹17/km + ₹700 bata
- Kia Carens (6 seats): ₹19/km + ₹700 bata
- Innova (7 seats): ₹20/km + ₹700 bata
- Innova Crysta (7 seats): ₹22/km + ₹700 bata
- Tempo 12S (12 seats): ₹24/km + ₹800 bata
- Force Urbania (16 seats): ₹38/km + ₹1,100 bata

Min billing: 250 km/day (Cars) | 300 km/day (Tempo / Urbania)
Tolls, parking & state permit: Extra at actuals
Website: kalidasstravels.in
Helpline: +91 89395 39211
```

### `/oneway` — One-Way Drop Rates (Cars Only)
```text
*KALIDASS TRAVELS — ONE-WAY DROP RATES*

- Sedan (4 seats): ₹16/km
- Ertiga (6 seats): ₹19/km
- Kia Carens (6 seats): ₹21/km
- Innova (7 seats): ₹22/km
- Innova Crysta (7 seats): ₹25/km

Min billing: 130 km | Tolls & state permit extra at actuals.
Note: One-way drops are for cars up to 7 seats only. Tempo / Urbania are Round Trip only.
Helpline: +91 89395 39211
```

### `/local` — Chennai Local Hourly Packages
```text
*KALIDASS TRAVELS — LOCAL PACKAGES*

4 Hrs / 40 Km:
Sedan ₹1,600 | Ertiga ₹2,000 | Innova ₹2,300 | Crysta ₹3,400 | Tempo 12S ₹4,200

8 Hrs / 80 Km:
Sedan ₹2,600 | Ertiga ₹3,400 | Innova ₹3,800 | Crysta ₹5,400 | Tempo 12S ₹6,600

12 Hrs / 120 Km:
Sedan ₹3,700 | Ertiga ₹4,700 | Innova ₹5,000 | Crysta ₹7,200 | Tempo 12S ₹8,400

Parking & night driving (10 PM–5 AM, ₹150) extra if applicable.
Helpline: +91 89395 39211
```

### `/1day` — 1-Day Fixed Tour Packages (Sedan)
```text
*KALIDASS TRAVELS — 1-DAY PACKAGES (SEDAN)*

- Tirupati: ₹6,000 flat
- Pondicherry: ₹4,500 flat (ECR tolls & bata included)
- Kanchipuram: ₹3,500 flat
- Thiruvannamalai: ₹6,500 flat

Car & driver only (darshan tickets & parking not included).
Share your date and passenger count to book.
Helpline: +91 89395 39211
```

---

## 3. Payment, Advance & Booking Confirmation

### `/advance` — Request Booking Advance (Cars — ₹500)
```text
*BOOKING ADVANCE — CARS*

Advance now: ₹500 (100% deducted from final bill)
UPI: saravn.appu@okhdfcbank (Saravanan K)
Refund: Full refund if cancelled 6+ hours before pickup

Share the payment screenshot here to confirm your cab.
```

### `/advancetempo` — Request Booking Advance (Tempo / Urbania / Mini Bus — ₹1,000)
```text
*BOOKING ADVANCE — TEMPO / URBANIA*

Advance now: ₹1,000 (100% deducted from final bill)
UPI: saravn.appu@okhdfcbank (Saravanan K)
Refund: Full refund if cancelled 6+ hours before pickup

Share the payment screenshot here to confirm your vehicle.
```

### `/confirmed` — Booking Confirmed Template
```text
*KALIDASS TRAVELS — BOOKING CONFIRMED*

*TRIP DETAILS*
Ref: [REF]
Guest: [Name]
Pax: [Count]
Date & Time: [Day, DD MMM, HH:MM AM/PM]
Pickup: [Address / Terminal]
Destination: [Destination]

*CAB & DRIVER*
Vehicle: [Vehicle AC]
Driver: Shared before pickup

*PAYMENT SUMMARY*
Fare: ₹[Total]
Advance: ₹[500 / 1,000] (Received)
Balance: *₹[Balance] + Parking*
Mode: UPI, Cash, Card, Pay Later & EMI

Helpline: +91 89395 39211
```

### `/cabdetails` — Share Assigned Driver & Cab
```text
*KALIDASS TRAVELS — CAB DETAILS*

Ref: [REF]
Date & Time: [DD MMM, HH:MM AM/PM]
Vehicle: [Model] ([Reg No])
Driver: [Driver Name]
Phone: [Driver Phone]

Helpline: +91 89395 39211
```

---

## 4. Chennai Airport (MAA) Pickup Instructions

### `/t1pickup` — T1 Domestic (IndiGo, Akasa, SpiceJet)
```text
*CHENNAI AIRPORT T1 PICKUP*

1. Call/WhatsApp your driver after collecting bags.
2. Walk straight out to the T1 Cab Pick-Up Plaza (opposite Gate A2, ~30m from exit; no MLCP shuttle needed).

Parking: Actual AAI FASTag receipt only (Cars/SUVs ₹220 est. for 1–2 hr pickup; ₹0 on drop).
Helpline: +91 89395 39211
```

### `/t2t4pickup` — T2 International & T4 Domestic (Air India)
```text
*CHENNAI AIRPORT T2 / T4 PICKUP*

1. Call/WhatsApp your driver after collecting bags.
2. Meet him right outside your T2/T4 arrival exit — he helps with luggage and takes the free airport shuttle with you to West MLCP cab parking.

Parking: Actual AAI FASTag receipt only (Cars/SUVs ₹220 est. for 1–2 hr pickup; ₹0 on drop).
Helpline: +91 89395 39211
```

---

## 5. Operations, Policies & Post-Trip

### `/gst` — GST Invoice & Corporate Billing
```text
GST invoice is available (5% GST; GSTIN: 33COVPM0531D1Z4).
Please share your Company Name, GSTIN, Billing Address, and Email ID.
Note: No GST is charged on official AAI airport parking receipts.
```

### `/cancel` — Cancellation Policy
```text
Cancellation Policy:
- 6+ hours before pickup: 100% full refund of booking advance.
- Under 6 hours before pickup: Advance is non-refundable.
To cancel or reschedule, reply here with your Booking Ref.
```

### `/review` — Post-Trip Google Review Request
```text
Thanks for travelling with Kalidass Travels.
Your review really helps our small business grow. If you have a minute, please share where you travelled, the car you used, and how the trip and driver were:
https://maps.app.goo.gl/i2LdJhWMi2ZgAiCa8

Helpline: +91 89395 39211
Website: kalidasstravels.in
```

### `/dutyslip` — Driver Duty Slip (Internal Dispatch)
```text
*KALIDASS TRAVELS — DUTY SLIP*

*TRIP DETAILS*
Ref: [REF]
Date & Time: [DD MMM, HH:MM AM/PM]
Pickup: [Address / Terminal]
Destination: [Destination]
Vehicle: [Model] ([Reg No])

*GUEST CONTACT*
Guest: [Name]
Phone: [Phone]
Pax: [Count]

*COLLECTION*
Collect: *₹[Balance] + Parking*

Dispatch: +91 89395 39211
```
