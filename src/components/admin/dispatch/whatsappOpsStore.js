/**
 * whatsappOpsStore.js
 * Manages Quick Replies for Operations Control.
 * All default templates strictly follow Kalidass Travels tariff & tone rules.
 */

import { GOOGLE_REVIEW_URL } from './dispatchStore.js';

export const QUICK_REPLIES_KEY = 'kt_ops_quick_replies_v1';

export const DEFAULT_QUICK_REPLIES = [
  {
    id: 'qr_advance_cab',
    shortcut: '/advance',
    title: 'Confirm Cab (₹500 Advance)',
    category: 'Booking',
    body: `*KALIDASS TRAVELS*
Vehicle is available.

To confirm your cab:
1. Share Pickup Address / Google Maps pin
2. Please scan and transfer ₹500 advance using the official QR scanner attached below
3. Balance payable to driver after trip

Call: +91 89395 39211`
  },
  {
    id: 'qr_advance_tempo',
    shortcut: '/tempoadvance',
    title: 'Confirm Tempo / Urbania (₹1,000 Advance)',
    category: 'Booking',
    body: `*KALIDASS TRAVELS*
Tempo Traveller is available.

To confirm your booking:
1. Share Pickup Address / Google Maps pin
2. Please scan and transfer ₹1,000 advance using the official QR scanner attached below
3. 100% credited to final bill (refundable up to 6 hrs prior)

Call: +91 89395 39211`
  },
  {
    id: 'qr_pondy',
    shortcut: '/pondy',
    title: 'Pondicherry 1-Day Package (₹4,500)',
    category: '1-Day Tours',
    body: `*KALIDASS TRAVELS — PONDICHERRY 1-DAY*
Route: Chennai ➔ Pondicherry ➔ Chennai
Vehicle: Sedan AC (4 Seats • 2 Bags)
*Package Fare: ₹4,500 Flat*

Included:
• ECR Highway FASTag Tolls
• Pondicherry State Entry Permit
• Driver Bata
(Monument parking extra at actuals)

To Confirm:
Please scan and transfer ₹500 advance using the official QR scanner attached below.
Call: +91 89395 39211`
  },
  {
    id: 'qr_tirupati',
    shortcut: '/tirupati',
    title: 'Tirupati 1-Day Package (₹4,835)',
    category: '1-Day Tours',
    body: `*KALIDASS TRAVELS — TIRUPATI 1-DAY*
Route: Chennai ➔ Tirupati ➔ Chennai
Vehicle: Sedan AC (4 Seats • 2 Bags)
*Package Fare: ₹4,835 Flat*

Included:
• Highway FASTag Tolls (₹185)
• Andhra Pradesh State Permit (₹370)
• Driver Bata
(Darshan tickets & temple parking extra)

To Confirm:
Please scan and transfer ₹500 advance using the official QR scanner attached below.
Call: +91 89395 39211`
  },
  {
    id: 'qr_kanchi',
    shortcut: '/kanchi',
    title: 'Kanchipuram 1-Day Package (₹4,075)',
    category: '1-Day Tours',
    body: `*KALIDASS TRAVELS — KANCHIPURAM 1-DAY*
Route: Chennai ➔ Kanchipuram ➔ Chennai
Vehicle: Sedan AC (4 Seats • 2 Bags)
*Package Fare: ₹4,075 Flat*

Included:
• Highway FASTag Tolls (₹75) & Driver Bata
(Temple parking extra at actuals)

To Confirm:
Please scan and transfer ₹500 advance using the official QR scanner attached below.
Call: +91 89395 39211`
  },
  {
    id: 'qr_tvmalai',
    shortcut: '/tvmalai',
    title: 'Thiruvannamalai 1-Day Package (₹6,280)',
    category: '1-Day Tours',
    body: `*KALIDASS TRAVELS — THIRUVANNAMALAI 1-DAY*
Route: Chennai ➔ Thiruvannamalai ➔ Chennai
Vehicle: Sedan AC (4 Seats • 2 Bags)
*Package Fare: ₹6,280 Flat*

Included:
• Highway FASTag Tolls & Driver Bata
(Parking extra at actuals)

To Confirm:
Please scan and transfer ₹500 advance using the official QR scanner attached below.
Call: +91 89395 39211`
  },
  {
    id: 'qr_outstation',
    shortcut: '/outstation',
    title: 'Outstation Round-Trip Rate Card',
    category: 'Tariff',
    body: `*KALIDASS TRAVELS — OUTSTATION RATES*
Round Trip (Per-Km + Driver Bata):
• Sedan (4+1): ₹14/km + ₹500/day bata (Min 250 km/day)
• Ertiga (6+1): ₹17/km + ₹700/day bata (Min 250 km/day)
• Kia Carens (6+1): ₹19/km + ₹700/day bata (Min 250 km/day)
• Innova (7+1): ₹20/km + ₹700/day bata (Min 250 km/day)
• Crysta (7+1): ₹22/km + ₹700/day bata (Min 250 km/day)
• Tempo 12S: ₹24/km + ₹800/day bata (Min 300 km/day)

Tolls, State Permit & Parking: Extra (at actuals as per slip)
Details: kalidasstravels.in
Call: +91 89395 39211`
  },
  {
    id: 'qr_review',
    shortcut: '/review',
    title: '5-Star Google Review Request',
    category: 'Post-Trip',
    body: `*KALIDASS TRAVELS*
Thank you for travelling with us.
Please share your 5-star feedback on Google:
${GOOGLE_REVIEW_URL}

Call anytime: +91 89395 39211`
  }
];

export function loadQuickReplies() {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_QUICK_REPLIES;
  try {
    const raw = localStorage.getItem(QUICK_REPLIES_KEY);
    if (!raw) return DEFAULT_QUICK_REPLIES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_QUICK_REPLIES;
  } catch (_) {
    return DEFAULT_QUICK_REPLIES;
  }
}

export function saveQuickReplies(list) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(QUICK_REPLIES_KEY, JSON.stringify(list));
  } catch (_) {}
}
