/**
 * whatsappOpsStore.js
 * Manages Quick Replies and Custom Outbound Webhooks for Operations Control.
 * All default templates strictly follow Kalidass Travels tariff & tone rules.
 */

import { GOOGLE_REVIEW_URL } from './dispatchStore.js';

export const QUICK_REPLIES_KEY = 'kt_ops_quick_replies_v1';
export const CUSTOM_WEBHOOK_CONFIG_KEY = 'kt_ops_custom_webhook_v1';
export const CUSTOM_WEBHOOK_LOGS_KEY = 'kt_ops_custom_webhook_logs_v1';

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
    title: 'Thiruvannamalai 1-Day Package (₹6,185)',
    category: '1-Day Tours',
    body: `*KALIDASS TRAVELS — THIRUVANNAMALAI 1-DAY*
Route: Chennai ➔ Thiruvannamalai ➔ Chennai
Vehicle: Sedan AC (4 Seats • 2 Bags)
*Package Fare: ₹6,185 Flat*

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

export const DEFAULT_WEBHOOK_CONFIG = {
  enabled: false,
  url: '',
  secretHeader: '',
  events: {
    trip_created: true,
    driver_assigned: true,
    trip_completed: true,
    trip_cancelled: true
  }
};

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

export function loadWebhookConfig() {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_WEBHOOK_CONFIG;
  try {
    const raw = localStorage.getItem(CUSTOM_WEBHOOK_CONFIG_KEY);
    if (!raw) return DEFAULT_WEBHOOK_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_WEBHOOK_CONFIG,
      ...parsed,
      events: {
        ...DEFAULT_WEBHOOK_CONFIG.events,
        ...(parsed?.events || {})
      }
    };
  } catch (_) {
    return DEFAULT_WEBHOOK_CONFIG;
  }
}

export function saveWebhookConfig(cfg) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(CUSTOM_WEBHOOK_CONFIG_KEY, JSON.stringify(cfg));
  } catch (_) {}
}

export function loadWebhookLogs() {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(CUSTOM_WEBHOOK_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function appendWebhookLog(entry) {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  const next = [entry, ...loadWebhookLogs()].slice(0, 20);
  try {
    localStorage.setItem(CUSTOM_WEBHOOK_LOGS_KEY, JSON.stringify(next));
  } catch (_) {}
  return next;
}

export function clearWebhookLogs() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.removeItem(CUSTOM_WEBHOOK_LOGS_KEY);
  } catch (_) {}
}

export function buildWebhookEventPayload(eventName, trip = null) {
  return {
    event: eventName,
    timestamp: new Date().toISOString(),
    source: 'kalidass_operations_control',
    trip: trip
      ? {
          id: trip.id || '',
          status: trip.manifestStatus || '',
          customerName: trip.customerName || '',
          phone: trip.phone || '',
          pickup: trip.pickupLocation || trip.pickupAddress || '',
          drop: trip.dropLocation || trip.dropAddress || '',
          pickupDate: trip.pickupDate || '',
          pickupTime: trip.pickupTime || '',
          vehicle: trip.vehicle || trip.vehicleName || '',
          agreedRate: Number(trip.agreedRate ?? trip.estimatedFare ?? 0),
          advance: Number(trip.advance ?? trip.advancePaid ?? 0),
          driverName: trip.driverName || '',
          driverPhone: trip.driverPhone || '',
          vehicleNumber: trip.vehicleNumber || '',
          notes: trip.notes || ''
        }
      : null
  };
}

/**
 * Fires a custom outbound webhook if enabled & subscribed to the event.
 * Uses same-origin /api/admin/webhook-relay for https:// URLs to bypass browser CORS,
 * with direct fetch fallback for local/dev endpoints.
 */
export async function fireCustomWebhook(eventName, trip = null, options = {}) {
  const cfg = options.configOverride || loadWebhookConfig();
  const isTest = eventName === 'webhook_test';

  if (!isTest) {
    if (!cfg.enabled || !cfg.url) return { skipped: true };
    if (cfg.events && cfg.events[eventName] === false) return { skipped: true };
  }

  const targetUrl = String(cfg.url || '').trim();
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    return { ok: false, error: 'Invalid webhook URL' };
  }

  const payload = buildWebhookEventPayload(eventName, trip);
  const secret = cfg.secretHeader && String(cfg.secretHeader).trim() ? String(cfg.secretHeader).trim() : '';

  const logAndReturn = (ok, status, error = '') => {
    const logEntry = {
      id: `wh_${Date.now()}`,
      event: eventName,
      tripId: trip?.id || '',
      status,
      ok,
      timestamp: new Date().toISOString(),
      error: ok ? '' : error || `HTTP ${status}`
    };
    appendWebhookLog(logEntry);
    return { ok, status, error: logEntry.error, logEntry };
  };

  if (/^https:\/\//i.test(targetUrl) && typeof window !== 'undefined') {
    try {
      const relayRes = await fetch('/api/admin/webhook-relay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl, secret, payload })
      });
      if (relayRes.status !== 404) {
        const data = await relayRes.json().catch(() => ({}));
        if (typeof data.ok === 'boolean') {
          return logAndReturn(data.ok, data.status || relayRes.status, data.error || '');
        }
      }
    } catch (_) {
      // Fall through to direct fetch if relay is unreachable
    }
  }

  const headers = { 'Content-Type': 'application/json' };
  if (secret) headers['X-Kalidass-Secret'] = secret;

  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    return logAndReturn(res.ok, res.status, res.ok ? '' : `HTTP ${res.status}`);
  } catch (err) {
    return logAndReturn(false, 0, err?.message || 'Network / CORS error');
  }
}
