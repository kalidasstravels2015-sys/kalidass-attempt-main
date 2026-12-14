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

function isForeignPhone(phone: string): boolean {
  const trimmed = String(phone || '').trim();
  return trimmed.startsWith('+') && !trimmed.startsWith('+91');
}

export function buildDriverDutySlipMessage(params: {
  bookingId?: string;
  route?: string;
  tripType?: string;
  travelDateTime: string;
  returnDateTime?: string;
  pickupAddress: string;
  dropAddress?: string;
  guestName: string;
  guestPhone: string;
  driverName: string;
  vehicleName: string;
  vehiclePlate: string;
  totalFare?: number;
  advancePaid?: number;
  collectionAmount: number;
  includedKm?: number;
  extraKmRate?: number;
  extraLabel?: string;
  isHillStation?: boolean;
  isRoundTrip?: boolean;
  fareLines?: string[];
  flightNumber?: string;
  terminal?: string;
  note?: string;
}): string {
  const { pickupText, mapUrl } = splitPickupAndMapTS(params.pickupAddress);
  const safePickupTime = sanitizeWhatsAppDate(params.travelDateTime);
  const safeReturnTime = params.returnDateTime ? sanitizeWhatsAppDate(params.returnDateTime) : '';
  const guestPhone = params.guestPhone.startsWith('+') ? params.guestPhone : `+91 ${params.guestPhone}`;
  const extraLabel = params.extraLabel || 'Tolls & Parking';
  const totalFare = typeof params.totalFare === 'number' && params.totalFare > 0
    ? params.totalFare
    : (params.collectionAmount || 0) + (params.advancePaid || 0);
  const advancePaid = typeof params.advancePaid === 'number' ? params.advancePaid : 0;
  const collectLine = params.collectionAmount > 0
    ? `*Collect: ₹${params.collectionAmount.toLocaleString('en-IN')} + ${extraLabel}*`
    : `*Collect: ₹0 (Prepaid) + ${extraLabel}*`;

  const autoNotes: string[] = [];
  if (params.note) {
    const rawLines = String(params.note).split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean);
    for (const line of rawLines) {
      const numbered = line.match(/(?:^|\s)\d{1,2}\.\s+[A-Za-z]/g);
      if (numbered && numbered.length >= 2) {
        autoNotes.push(...line.split(/\s+(?=\d{1,2}\.\s+[A-Za-z])/).map((s) => s.trim()).filter(Boolean));
      } else {
        autoNotes.push(line);
      }
    }
  }
  if (isForeignPhone(params.guestPhone) && !/whatsapp/i.test(params.note || '')) {
    const exitLabel = params.terminal ? `${params.terminal} Arrival Exit` : 'Arrival Exit';
    autoNotes.push(`Foreign guest (${guestPhone}) — WhatsApp only`);
    autoNotes.push(`Meet at ${exitLabel} with board: ${params.guestName.toUpperCase()}`);
  }

  const lines = [
    `*KALIDASS TRAVELS — DUTY SLIP*`,
    ...(params.bookingId ? [`Ref: ${params.bookingId}`] : []),
    ``,
    ...(params.route ? [`Route: ${params.route}`] : []),
    ...(params.tripType ? [`Trip: ${params.tripType}`] : []),
    `Pickup: ${safePickupTime}`,
    ...(safeReturnTime ? [`Return: ${safeReturnTime}`] : []),
    ...(params.flightNumber ? [`Flight: ${params.flightNumber}${params.terminal ? ` (${params.terminal})` : ''}`] : []),
    `Address: ${pickupText}`,
    ...(mapUrl ? [`Map: ${mapUrl}`] : []),
    ...(params.dropAddress && !params.route ? [`Drop: ${params.dropAddress}`] : []),
    `Vehicle: ${params.vehicleName}`,
    ...(params.vehiclePlate ? [`Car No: ${params.vehiclePlate}`] : []),
    ...(params.driverName ? [`Driver: ${params.driverName}`] : []),
    `Guest: ${params.guestName}`,
    `Phone: ${guestPhone}`,
    ``,
    `*FARE DETAILS*`,
    ...(Array.isArray(params.fareLines) && params.fareLines.length > 0 ? params.fareLines : []),
    ...(totalFare > 0 ? [`*Total Fare: ₹${totalFare.toLocaleString('en-IN')}*`] : []),
    ``,
    `*IMPORTANT INFO*`,
    ...(params.includedKm ? [`Included: ${params.includedKm} km (Pickup to Drop)`] : []),
    ...(params.extraKmRate ? [`Extra km: ₹${params.extraKmRate}/km (show ODO photo)`] : []),
    ...(params.isRoundTrip ? [`Day limit: Till 11:59 PM`] : []),
    params.isHillStation ? `AC: ON (off on steep climbs)` : `AC: Full trip ON`,
    `${extraLabel}: Show actual slip`,
    ...(autoNotes.length > 0 ? autoNotes : []),
    ``,
    `*PAYMENT*`,
    ...(advancePaid > 0 ? [`Advance Paid: ₹${advancePaid.toLocaleString('en-IN')}`] : []),
    collectLine,
    `Mode: UPI, Cash, Card, Pay Later & EMI`,
    `Card / EMI: Ask Dispatch for link`,
    ``,
    `Dispatch: +91 89395 39211`,
  ];

  return lines.join('\n');
}

export function buildCustomerCabDetailsMessage(params: {
  bookingId?: string;
  route?: string;
  tripType?: string;
  travelDateTime?: string;
  returnDateTime?: string;
  driverName: string;
  driverPhone: string;
  vehicleName: string;
  vehiclePlate: string;
  totalFare?: number;
  advancePaid?: number;
  collectionAmount: number;
  includedKm?: number;
  extraKmRate?: number;
  extraLabel?: string;
  isHillStation?: boolean;
  isRoundTrip?: boolean;
  fareLines?: string[];
  flightNumber?: string;
  terminal?: string;
  pickupCue?: string;
}): string {
  const driverPhone = `+91 ${String(params.driverPhone || '').replace(/^\+?91\s*/, '')}`;
  const extraLabel = params.extraLabel || 'Tolls & Parking';
  const totalFare = typeof params.totalFare === 'number' && params.totalFare > 0
    ? params.totalFare
    : (params.collectionAmount || 0) + (params.advancePaid || 0);
  const advancePaid = typeof params.advancePaid === 'number' ? params.advancePaid : 0;
  const balLine = params.collectionAmount > 0
    ? `*Balance: ₹${params.collectionAmount.toLocaleString('en-IN')} + ${extraLabel}*`
    : `*Balance: ₹0 (Prepaid) + ${extraLabel}*`;

  const safePickupTime = params.travelDateTime ? sanitizeWhatsAppDate(params.travelDateTime) : '';
  const safeReturnTime = params.returnDateTime ? sanitizeWhatsAppDate(params.returnDateTime) : '';

  const exitLabel = params.terminal ? `${params.terminal} Arrival Gate` : 'Arrival Gate';
  const isT2Intl = /t2|intl|international/i.test(params.terminal || '');
  const airportCueLines = params.pickupCue
    ? [`Pickup Point: ${params.pickupCue}`]
    : params.flightNumber
      ? [
          `1. WhatsApp driver after collecting bags`,
          isT2Intl
            ? `2. Meet at ${exitLabel} (free shuttle to MLCP)`
            : `2. Meet at ${exitLabel} (driver guides to cab)`,
        ]
      : [];

  const lines = [
    `*KALIDASS TRAVELS — CONFIRMED*`,
    ...(params.bookingId ? [`Ref: ${params.bookingId}`] : []),
    ``,
    ...(params.route ? [`Route: ${params.route}`] : []),
    ...(params.tripType ? [`Trip: ${params.tripType}`] : []),
    ...(safePickupTime ? [`Pickup: ${safePickupTime}`] : []),
    ...(safeReturnTime ? [`Return: ${safeReturnTime}`] : []),
    ...(params.flightNumber ? [`Flight: ${params.flightNumber}${params.terminal ? ` (${params.terminal})` : ''}`] : []),
    `Vehicle: ${params.vehicleName}`,
    ...(params.vehiclePlate ? [`Car No: ${params.vehiclePlate}`] : []),
    `Driver: ${params.driverName}`,
    `Phone: ${driverPhone}`,
    ``,
    `*FARE DETAILS*`,
    ...(Array.isArray(params.fareLines) && params.fareLines.length > 0 ? params.fareLines : []),
    ...(totalFare > 0 ? [`*Total Fare: ₹${totalFare.toLocaleString('en-IN')}*`] : []),
    ``,
    `*IMPORTANT INFO*`,
    ...(params.includedKm ? [`Included: ${params.includedKm} km (Pickup to Drop)`] : []),
    ...(params.extraKmRate ? [`Extra km: ₹${params.extraKmRate}/km (ODO reading)`] : []),
    ...(params.isRoundTrip ? [`Day limit: Till 11:59 PM`] : []),
    params.isHillStation ? `AC: ON (off on steep climbs)` : `AC: Full trip ON`,
    `${extraLabel}: Actual slip only`,
    ...airportCueLines,
    ``,
    `*PAYMENT*`,
    ...(advancePaid > 0 ? [`Advance Paid: ₹${advancePaid.toLocaleString('en-IN')}`] : []),
    balLine,
    `Mode: UPI, Cash, Card, Pay Later & EMI`,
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
  flightNumber?: string;
  terminal?: string;
} = {}): string {
  const adv = params.advanceAmount || 500;
  const isT2Intl = /t2|intl|international/i.test(params.terminal || '');
  const airportLine = params.flightNumber
    ? isT2Intl
      ? `\n\nPickup (${params.flightNumber}): Our driver will meet you at T2 Arrival Gate, help with your luggage, and take the free airport shuttle with you to the cab in MLCP parking.`
      : `\n\nPickup (${params.flightNumber}): Our driver will meet you at ${params.terminal || 'the Airport'} Arrival Gate and help with your luggage.`
    : '';
  return `Vehicle is available.

Please scan and transfer ₹${adv.toLocaleString('en-IN')} advance using the official QR scanner attached below and share the screenshot.${airportLine}`;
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
