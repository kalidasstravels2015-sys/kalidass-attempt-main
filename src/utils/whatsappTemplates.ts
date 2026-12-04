/**
 * whatsappTemplates.ts
 * Clean, battle-tested WhatsApp messaging templates for Kalidass Travels dispatch.
 * 100% mirrors the exact real-world operations workflow.
 */

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Replaces numeric DD-MM-YYYY or DD/MM/YYYY dates with written month names (e.g. "01 Nov 2026")
 * so WhatsApp never underlines dates as clickable phone numbers.
 */
export function sanitizeWhatsAppDate(str: string): string {
  if (!str) return '';
  return String(str).replace(/\b(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](20\d{2})\b/g, (_, d, m, y) => {
    const mIdx = parseInt(m, 10) - 1;
    return `${String(d).padStart(2, '0')} ${SHORT_MONTHS[mIdx] || m} ${y}`;
  });
}

export function stripWhatsAppIcons(text: string): string {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, '')
    .replace(/^[ \t]+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
  const encodedText = encodeURIComponent(stripWhatsAppIcons(text));
  if (cleanPhone.length >= 10) {
    const formattedPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    return `https://wa.me/${formattedPhone}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}

function splitPickupAndMapTS(rawPickup?: string): { pickupText: string; mapUrl: string } {
  const loc = String(rawPickup || '').trim();
  if (!loc || /^chennai$/i.test(loc)) {
    return { pickupText: 'Chennai (Location pending)', mapUrl: '' };
  }
  const urlRegex = /(https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.com|www\.google\.com\/maps)[^\s)]*)/i;
  const urlMatch = loc.match(urlRegex);
  if (urlMatch) {
    const mapUrl = urlMatch[1];
    const cleanedText = loc.replace(urlMatch[0], '').replace(/[(),]+/g, ' ').replace(/\s+/g, ' ').trim();
    return { pickupText: cleanedText || 'Google Maps Pin', mapUrl };
  }
  return {
    pickupText: loc,
    mapUrl: `https://maps.google.com/?q=${encodeURIComponent(loc)}`
  };
}

export function buildDriverDutySlipMessage(params: {
  bookingId?: string;
  travelDateTime: string;
  pickupAddress: string;
  dropAddress?: string;
  guestName: string;
  guestPhone: string;
  driverName: string;
  vehicleName: string;
  vehiclePlate: string;
  collectionAmount: number;
}): string {
  const { pickupText, mapUrl } = splitPickupAndMapTS(params.pickupAddress);
  const safePickupTime = sanitizeWhatsAppDate(params.travelDateTime);
  const guestPhone = params.guestPhone.startsWith('+') ? params.guestPhone : `+91 ${params.guestPhone}`;
  const collectLine = params.collectionAmount > 0
    ? `*Collect: ₹${params.collectionAmount.toLocaleString('en-IN')} + Toll & Parking*`
    : `*Collect: ₹0 (Prepaid) + Toll & Parking*`;

  const lines = [
    `*KALIDASS TRAVELS — DUTY SLIP*`,
    ...(params.bookingId ? [`Ref: ${params.bookingId}`] : []),
    ``,
    `*TRIP DETAILS*`,
    `Schedule: ${safePickupTime}`,
    `Pickup: ${pickupText}`,
    ...(mapUrl ? [`Map: ${mapUrl}`] : []),
    ...(params.dropAddress ? [`Drop: ${params.dropAddress}`] : []),
    `Vehicle: ${params.vehicleName}${params.vehiclePlate ? ` (${params.vehiclePlate})` : ''}`,
    ``,
    `*GUEST CONTACT*`,
    `Guest: ${params.guestName} (${guestPhone})`,
    ``,
    `*COLLECTION*`,
    collectLine,
    ``,
    `Dispatch: +91 89395 39211`,
  ];

  return lines.join('\n');
}

export function buildCustomerCabDetailsMessage(params: {
  bookingId?: string;
  driverName: string;
  driverPhone: string;
  vehicleName: string;
  vehiclePlate: string;
  collectionAmount: number;
}): string {
  const driverPhone = `+91 ${String(params.driverPhone || '').replace(/^\+?91\s*/, '')}`;
  const balLine = params.collectionAmount > 0
    ? `*Balance: ₹${params.collectionAmount.toLocaleString('en-IN')} + Toll & Parking*`
    : `*Balance: ₹0 (Prepaid) + Toll & Parking*`;

  const lines = [
    `*KALIDASS TRAVELS — CAB DETAILS*`,
    ...(params.bookingId ? [`Ref: ${params.bookingId}`] : []),
    ``,
    `*CAB & DRIVER*`,
    `Vehicle: ${params.vehicleName}${params.vehiclePlate ? ` (${params.vehiclePlate})` : ''}`,
    `Driver: ${params.driverName} (${driverPhone})`,
    ``,
    `*PAYMENT SUMMARY*`,
    balLine,
    ``,
    `Helpline: +91 89395 39211`,
  ];

  return lines.join('\n');
}

export function buildAdvancePaymentRequestMessage(params: {
  bookingId?: string;
  guestName?: string;
  vehicleCategory?: string;
  advanceAmount?: number;
  balanceAmount?: number;
  upiId?: string;
} = {}): string {
  const adv = params.advanceAmount || 500;
  return `Yes Sir/Mam, vehicle is available.

To confirm booking:
1. Share *Pickup Address*
2. Pay *₹${adv} advance* via attached QR
   UPI: ${params.upiId || 'saravn.appu@okhdfcbank'} (Saravanan K)`;
}

export function buildGoogleReviewMessage(guestName: string = 'Sir/Madam'): string {
  return `Dear ${guestName},
Thank you for traveling with Kalidass Travels!
We hope you had a pleasant and comfortable journey.

Please take 10 seconds to share your 5-star feedback on Google:
https://share.google/1IOq41QwMkhDJvrLY

Thank you,
Kalidass Travels (+91 89395 39211)`;
}
