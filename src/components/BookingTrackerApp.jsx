import React, { useState, useEffect, useCallback } from 'react';
import {
  Check,
  Car,
  Users,
  Luggage,
  MapPin,
  Phone,
  MessageCircle,
  Download,
  Copy,
  RefreshCw,
  Calendar,
  Clock,
  ShieldCheck,
  Star,
  Plane,
  Search,
  Sun,
  Moon,
  Route,
  Receipt,
  AlertCircle,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';

const GOOGLE_REVIEW_URL = 'https://share.google/1IOq41QwMkhDJvrLY';
const DISPATCH_PHONE_DISPLAY = '+91 89395 39211';
const DISPATCH_PHONE_TEL = '+918939539211';
const OFFICIAL_UPI = 'saravn.appu@okhdfcbank';

const PROGRESS_STEPS = [
  { key: 'quote', label: 'Quote' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'assigned', label: 'Driver assigned' },
  { key: 'ontrip', label: 'On trip' },
  { key: 'completed', label: 'Completed' }
];

const DEMO_BOOKING = {
  id: 'KT-2027-DEMO',
  status: 'On Trip',
  stepIndex: 3,
  statusBadge: 'Trip in Progress',
  customerName: 'Guest Preview',
  maskedPhone: '+91 ••••• 9211',
  tripCategory: 'One Way Drop',
  tripType: 'One Way',
  pickupDate: '2027-01-01',
  pickupTime: '12:30 PM',
  returnDate: '',
  days: 1,
  pickupLocation: 'Chennai International Airport (MAA), Meenambakkam',
  dropLocation: 'Arunachaleswarar Temple, Tiruvannamalai',
  route: 'Chennai Airport (MAA) → Tiruvannamalai',
  stops: [],
  flightNumber: '6E 512',
  terminal: 'T1 Domestic',
  hotelName: '',
  vehicle: 'Maruti Swift Dzire AC',
  seatsLabel: '4+1 Seats',
  bagsLabel: '2 Bags',
  paxCount: '2 Passengers',
  packageLabel: '',
  includedKm: 185,
  includedHrs: 0,
  extraKmRate: 14,
  extraHrRate: 0,
  startKm: 48210,
  closeKm: 0,
  totalKm: 185,
  tollPolicy: 'Tolls & Parking Extra at Actuals',
  agreedRate: 3090,
  grossFare: 3090,
  driverBata: 500,
  tollCharges: 0,
  permitCharges: 0,
  parkingCharges: 0,
  otherExtras: 0,
  advancePaid: 500,
  customerFuelAdvance: 0,
  balanceDue: 2590,
  hasDriver: true,
  driver: {
    name: 'Designated Chauffeur',
    phone: '+91 89395 39211',
    vehicleNumber: 'TN 14 AK 4743',
    vehicleModel: 'Maruti Swift Dzire AC'
  },
  dayPlan: [],
  notes: 'Doorstep odometer reading. Free cancellation up to 6 hours prior.',
  updatedAt: new Date().toISOString()
};

function formatDisplayDate(rawDate) {
  const s = String(rawDate || '').trim();
  if (!s) return 'Date Confirmed';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    }
  }
  return s;
}

function formatInr(amount) {
  const n = Math.round(Number(amount) || 0);
  return `₹${n.toLocaleString('en-IN')}`;
}

function formatPdfInr(amount) {
  const n = Math.round(Number(amount) || 0);
  return `Rs. ${n.toLocaleString('en-IN')}`;
}

function sanitizePdfText(val) {
  return String(val || '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[→➔]/g, 'to')
    .replace(/•/g, '|')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildWhatsAppSupportUrl(bookingId) {
  const msg = bookingId
    ? `Hi Kalidass Travels Dispatch, I need assistance with my booking ${bookingId}.`
    : 'Hi Kalidass Travels Dispatch, I need assistance with my cab booking.';
  return `https://wa.me/918939539211?text=${encodeURIComponent(msg)}`;
}

function buildDriverWhatsAppUrl(phone, bookingId) {
  const digits = String(phone || '').replace(/\D/g, '');
  const full = digits.length === 10 ? `91${digits}` : digits;
  const msg = `Hi, I am your passenger for Kalidass Travels booking ${bookingId}.`;
  return `https://wa.me/${full}?text=${encodeURIComponent(msg)}`;
}

function statusSubtitle(stepIndex) {
  switch (stepIndex) {
    case 0:
      return 'Your quotation is ready. Confirm anytime to lock your cab.';
    case 1:
      return 'Your cab is reserved. Chauffeur details will be shared before pickup.';
    case 2:
      return 'Your chauffeur is assigned and ready for your scheduled pickup.';
    case 3:
      return 'Sit back and enjoy a safe, comfortable ride with Kalidass Travels.';
    case 4:
      return 'Thank you for travelling with Kalidass Travels. Your receipt is ready below.';
    default:
      return 'This booking is no longer active. Contact our 24/7 Dispatch Desk for help.';
  }
}

export default function BookingTrackerApp() {
  const [theme, setTheme] = useState('light');
  const [lookupInput, setLookupInput] = useState('');
  const [touchedInput, setTouchedInput] = useState(false);

  const [booking, setBooking] = useState(null);
  const [otherBookings, setOtherBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isDemo, setIsDemo] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [copyStatusText, setCopyStatusText] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Sync theme attribute on document root
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('kt_tracker_theme');
      if (saved === 'light' || saved === 'dark') setTheme(saved);
    } catch (_) {}
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-tracker-theme', theme);
    try {
      window.localStorage.setItem('kt_tracker_theme', theme);
    } catch (_) {}
  }, [theme]);

  const fetchBooking = useCallback(async (queryValue, { silent = false, byIdOnly = false } = {}) => {
    const cleanVal = String(queryValue || '').trim();
    if (!cleanVal) return;

    if (silent) setRefreshing(true);
    else {
      setLoading(true);
      setErrorMsg('');
    }

    try {
      const params = new URLSearchParams(byIdOnly ? { id: cleanVal } : { q: cleanVal });
      const res = await fetch(`/api/booking-tracker?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.booking) {
        if (!silent) {
          setBooking(null);
          setOtherBookings([]);
          setErrorMsg(data.error || 'Could not find this booking. Please check your Booking ID or 10-digit mobile number.');
        }
        return;
      }
      setBooking(data.booking);
      if (Array.isArray(data.otherBookings) && data.otherBookings.length > 0) {
        setOtherBookings(data.otherBookings);
      } else if (!byIdOnly) {
        setOtherBookings([]);
      }
      setIsDemo(false);
      setErrorMsg('');
    } catch (_) {
      if (!silent) {
        setErrorMsg('Network error while checking live status. Please try again or call +91 89395 39211.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Read clean path (/KT-1042) or URL params (?id=..., ?q=..., ?m=..., ?demo=1) on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const demo = params.get('demo');
    if (demo === '1' || demo === 'true') {
      setBooking(DEMO_BOOKING);
      setIsDemo(true);
      return;
    }

    const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '');
    const reservedPaths = new Set(['', 'booking', 'bookings', 'track']);
    const pathId =
      rawPath && !reservedPaths.has(rawPath.toLowerCase())
        ? rawPath
            .split('/')
            .map((seg) => {
              try {
                return decodeURIComponent(seg);
              } catch (_) {
                return seg;
              }
            })
            .join('/')
            .trim()
        : '';

    const urlId = (params.get('id') || params.get('bookingId') || params.get('ref') || pathId || '').trim();
    const urlQ = (params.get('q') || '').trim();
    const urlMobile = (params.get('m') || params.get('mobile') || params.get('phone') || '').trim();

    if (urlId) {
      setLookupInput(urlId);
      fetchBooking(urlId, { byIdOnly: true });
    } else if (urlQ) {
      setLookupInput(urlQ);
      fetchBooking(urlQ);
    } else if (urlMobile) {
      setLookupInput(urlMobile);
      fetchBooking(urlMobile);
    }
  }, [fetchBooking]);

  // Auto-refresh quietly when customer returns to the tab
  useEffect(() => {
    if (!booking || isDemo) return;
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        fetchBooking(booking.id, { silent: true, byIdOnly: true });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [booking, isDemo, fetchBooking]);

  const handleLookupSubmit = (e) => {
    e.preventDefault();
    setTouchedInput(true);
    const val = lookupInput.trim();
    if (!val) {
      setErrorMsg('Please enter your Booking ID (e.g. KT-1042) or 10-digit Mobile Number.');
      return;
    }
    const isBookingSubdomain = /^(?:booking|bookings)\.kalidasstravels\.in$/i.test(window.location.hostname);
    const looksLikeId = /[a-zA-Z]/.test(val);
    if (isBookingSubdomain && looksLikeId) {
      const cleanSlug = val
        .replace(/^#+/, '')
        .replace(/[\/\s]+/g, '-')
        .replace(/[^A-Za-z0-9_-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
      window.history.replaceState({}, '', `/${cleanSlug}`);
    } else {
      const nextParams = new URLSearchParams({ q: val });
      window.history.replaceState({}, '', `${window.location.pathname}?${nextParams.toString()}`);
    }
    fetchBooking(val);
  };

  const handleCopyText = async (text, key, label) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setCopyStatusText(`${label} copied`);
      setTimeout(() => {
        setCopiedKey('');
        setCopyStatusText('');
      }, 2200);
    } catch (_) {
      setCopyStatusText('Copy failed');
      setTimeout(() => setCopyStatusText(''), 2200);
    }
  };

  const handleDownloadPdf = async () => {
    if (!booking || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 44;
      let y = 48;

      // Load official Kalidass Travels logo (fallback to text if unavailable)
      let logoDataUrl = '';
      try {
        const logoRes = await fetch('/images/logo.png');
        if (logoRes.ok) {
          const blob = await logoRes.blob();
          logoDataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(blob);
          });
        }
      } catch (_) {}

      // Clean Official Header Bar matching kalidasstravels.in
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, pageWidth, 94, 'F');
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 92, pageWidth, 3, 'F');

      if (logoDataUrl) {
        doc.addImage(logoDataUrl, 'PNG', margin, 18, 154, 27);
      } else {
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(17);
        doc.text('KALIDASS TRAVELS', margin, 38);
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text('24/7 Outstation, Airport & Temple Cabs | Chennai', margin, 57);
      doc.text('GSTIN: 33COVPM0531D1Z4 | MSME: UDYAM-TN-08-0018345', margin, 70);
      doc.text('24/7 Dispatch: +91 89395 39211', margin, 83);

      // Right Document Tag
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      const docTitle = booking.status === 'Completed' ? 'FINAL TRIP RECEIPT' : 'BOOKING VOUCHER';
      doc.text(docTitle, pageWidth - margin, 36, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      doc.text(sanitizePdfText(`Ref: ${booking.id}`), pageWidth - margin, 53, { align: 'right' });
      doc.text(sanitizePdfText(`Status: ${booking.statusBadge}`), pageWidth - margin, 68, { align: 'right' });

      y = 116;

      const drawSectionHeader = (title) => {
        doc.setFillColor(241, 245, 249);
        doc.roundedRect(margin, y, pageWidth - margin * 2, 24, 4, 4, 'F');
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.text(sanitizePdfText(title), margin + 10, y + 16);
        y += 36;
      };

      const drawRow = (label, value) => {
        if (!value) return;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(71, 85, 105);
        doc.text(sanitizePdfText(label), margin + 8, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(15, 23, 42);
        const wrapped = doc.splitTextToSize(sanitizePdfText(value), pageWidth - margin * 2 - 150);
        doc.text(wrapped, margin + 145, y);
        y += Math.max(18, wrapped.length * 14 + 4);
      };

      // Trip Details
      drawSectionHeader('TRIP & PASSENGER DETAILS');
      drawRow('Passenger Name', booking.customerName);
      if (booking.maskedPhone) drawRow('Registered Mobile', booking.maskedPhone.replace(/•/g, 'X'));
      drawRow('Trip Type', booking.tripCategory || booking.tripType || 'Outstation');
      drawRow('Pickup Schedule', `${formatDisplayDate(booking.pickupDate)}${booking.pickupTime ? ` at ${booking.pickupTime}` : ''}`);
      if (booking.returnDate) drawRow('Return Date', formatDisplayDate(booking.returnDate));
      drawRow('Pickup Location', booking.pickupLocation || 'Chennai');
      if (booking.dropLocation) drawRow('Drop Location', booking.dropLocation);
      if (booking.route && !booking.dropLocation) drawRow('Route', booking.route);
      if (booking.flightNumber || booking.terminal) {
        drawRow('Flight / Terminal', [booking.terminal, booking.flightNumber].filter(Boolean).join(' | '));
      }
      drawRow('Vehicle & Capacity', `${booking.vehicle} (${booking.seatsLabel} | ${booking.bagsLabel})`);
      if (booking.paxCount) drawRow('Passengers', booking.paxCount);
      if (booking.totalKm > 0) {
        const kmText =
          booking.startKm > 0 && booking.closeKm > booking.startKm
            ? `${booking.totalKm.toLocaleString('en-IN')} km (Odometer: ${booking.startKm.toLocaleString('en-IN')} to ${booking.closeKm.toLocaleString('en-IN')})`
            : `${booking.totalKm.toLocaleString('en-IN')} km`;
        drawRow('Distance', kmText);
      }

      y += 8;
      drawSectionHeader('ASSIGNED CHAUFFEUR & VEHICLE');
      if (booking.driver) {
        drawRow('Chauffeur Name', booking.driver.name);
        drawRow('Vehicle Plate No.', booking.driver.vehicleNumber || 'Shared before pickup');
        drawRow('Chauffeur Contact', booking.driver.phone || DISPATCH_PHONE_DISPLAY);
      } else {
        drawRow('Assignment Status', 'Chauffeur details will be assigned & sent on WhatsApp before pickup.');
      }

      if (booking.grossFare > 0) {
        y += 8;
        drawSectionHeader('TRANSPARENT FARE SUMMARY');
        drawRow('Quoted / Base Fare', formatPdfInr(booking.agreedRate || booking.grossFare));
        if (booking.tollCharges > 0) drawRow('FASTag Highway Tolls', formatPdfInr(booking.tollCharges));
        if (booking.permitCharges > 0) drawRow('State Entry Permit', formatPdfInr(booking.permitCharges));
        if (booking.parkingCharges > 0) drawRow('Parking Charges', formatPdfInr(booking.parkingCharges));
        if (booking.otherExtras > 0) drawRow('Other Extras', formatPdfInr(booking.otherExtras));
        if (booking.tollPolicy) drawRow('Toll & Permit Policy', booking.tollPolicy);
        drawRow('Total Fare', formatPdfInr(booking.grossFare));
        if (booking.advancePaid > 0) {
          drawRow('Advance Paid (Deducted)', `- ${formatPdfInr(booking.advancePaid)}`);
        }
        if (booking.customerFuelAdvance > 0) {
          drawRow('Mid-Trip Cash/Fuel Paid', `- ${formatPdfInr(booking.customerFuelAdvance)}`);
        }

        // Net Balance Highlight Box
        y += 4;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(margin, y, pageWidth - margin * 2, 34, 6, 6, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text('NET BALANCE PAYABLE TO CHAUFFEUR', margin + 12, y + 21);
        doc.setFontSize(13);
        doc.text(formatPdfInr(booking.balanceDue), pageWidth - margin - 12, y + 21, { align: 'right' });
        y += 48;
      }

      // Footer
      const footerY = doc.internal.pageSize.getHeight() - 56;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, footerY - 12, pageWidth - margin, footerY - 12);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Doorstep-to-doorstep odometer billing | Advance 100% deducted from final bill | Free cancellation up to 6 hours prior.',
        margin,
        footerY
      );
      doc.text(
        `Registered Office: Medavakkam, Chennai - 600100 | Web: https://kalidasstravels.in | 24/7 Dispatch: ${DISPATCH_PHONE_DISPLAY}`,
        margin,
        footerY + 14
      );

      const safeFileId = String(booking.id || 'Voucher').replace(/[^a-zA-Z0-9_-]/g, '');
      doc.save(`KalidassTravels-${safeFileId}.pdf`);
    } catch (_) {
      setErrorMsg('Unable to generate PDF right now. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const isDark = theme === 'dark';

  // Surface tokens (strictly no red for status pulses or rates!)
  const pageBg = isDark ? 'bg-[#0B0F17] text-slate-100' : 'bg-[#F4F6FA] text-slate-900';
  const cardBg = isDark
    ? 'bg-[#131926] border border-white/10 shadow-xl shadow-black/30'
    : 'bg-white border border-slate-200/90 shadow-sm';
  const subCardBg = isDark ? 'bg-[#1A2233] border border-white/8' : 'bg-slate-50 border border-slate-200/70';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const labelText = isDark ? 'text-slate-400' : 'text-slate-500';
  const strongText = isDark ? 'text-white' : 'text-[#1A1C1E]';

  const statusPillStyle =
    booking?.stepIndex === 4
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : booking?.stepIndex === 3
        ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
        : booking?.stepIndex === 2
          ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
          : booking?.stepIndex === -1
            ? 'bg-slate-500/15 text-slate-400 border-slate-500/30'
            : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

  const statusPillLightStyle =
    booking?.stepIndex === 4
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : booking?.stepIndex === 3
        ? 'bg-sky-50 text-sky-800 border-sky-200'
        : booking?.stepIndex === 2
          ? 'bg-blue-50 text-blue-800 border-blue-200'
          : booking?.stepIndex === -1
            ? 'bg-slate-100 text-slate-700 border-slate-200'
            : 'bg-amber-50 text-amber-800 border-amber-200';

  return (
    <div className={`min-h-screen ${pageBg} transition-colors duration-200`}>
      {/* Accessible live region for copy feedback */}
      <div className="sr-only" role="status" aria-live="polite">
        {copyStatusText}
      </div>

      {/* Top Navigation Bar (Matches https://kalidasstravels.in/ official logo header) */}
      <header
        className={`sticky top-0 z-30 backdrop-blur-md border-b ${
          isDark ? 'bg-[#0B0F17]/95 border-white/10' : 'bg-white/95 border-slate-200/90 shadow-xs'
        }`}
      >
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <a
            href="https://kalidasstravels.in/"
            aria-label="Kalidass Travels home"
            className="flex items-center gap-2.5 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg"
          >
            <span className={isDark ? 'bg-white/95 px-2 py-1 rounded-lg flex items-center shrink-0' : 'flex items-center shrink-0'}>
              <img
                src="/images/logo.webp?v=2"
                srcSet="/images/logo-180.webp?v=2 1x, /images/logo.webp?v=2 2x"
                alt="Kalidass Travels logo"
                className="h-7 sm:h-8 w-auto object-contain"
                width="273"
                height="48"
                loading="eager"
                decoding="async"
              />
            </span>
          </a>

          <div className="flex items-center gap-2 shrink-0">
            {booking && (
              <div className="flex items-center gap-1">
                <span
                  id="kt-booking-ref"
                  className={`text-xs font-mono font-semibold px-2.5 py-1.5 rounded-lg border ${
                    isDark
                      ? 'bg-[#161E2E] border-white/10 text-slate-200'
                      : 'bg-slate-100 border-slate-200 text-slate-800'
                  }`}
                >
                  {booking.id}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyText(booking.id, 'id', 'Booking ID')}
                  aria-label="Copy Booking ID"
                  className={`min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center border transition ${
                    isDark
                      ? 'bg-[#161E2E] border-white/10 text-slate-300 hover:text-white'
                      : 'bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {copiedKey === 'id' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center border transition ${
                isDark
                  ? 'bg-[#161E2E] border-white/10 text-slate-300 hover:text-white'
                  : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-900'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-5 pb-12 space-y-4">
        {/* Demo Banner */}
        {isDemo && (
          <div className="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-blue-500/15 border border-blue-500/30 text-blue-300 flex items-center justify-between gap-2">
            <span>Preview Mode — showing sample live booking tracker.</span>
            <button
              type="button"
              onClick={() => {
                setBooking(null);
                setIsDemo(false);
                window.history.replaceState({}, '', window.location.pathname);
              }}
              className="underline font-semibold shrink-0"
            >
              Search Real ID
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className={`rounded-2xl p-8 text-center space-y-3 ${cardBg}`}>
            <RefreshCw className="w-7 h-7 mx-auto animate-spin text-blue-500" aria-hidden="true" />
            <p className={`text-sm font-medium ${strongText}`}>Fetching live booking status…</p>
            <p className={`text-xs ${mutedText}`}>Connecting to Kalidass Travels Dispatch Desk</p>
          </div>
        )}

        {/* Lookup Form (shown when no booking loaded yet) */}
        {!loading && !booking && (
          <section className={`rounded-2xl p-5 sm:p-6 space-y-5 ${cardBg}`} aria-label="Track your booking">
            <div className="space-y-1.5">
              <h1 className={`text-xl font-bold tracking-tight ${strongText}`}>Track Your Cab Booking</h1>
              <p className={`text-sm leading-relaxed ${mutedText}`}>
                Enter either your Booking ID or 10-digit Mobile Number to view live trip status, chauffeur details, and download your voucher.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className={`rounded-xl p-3.5 text-xs sm:text-sm flex items-start gap-2.5 border ${
                  isDark
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleLookupSubmit} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="kt-lookup-input" className={`block text-xs font-semibold uppercase tracking-wider ${labelText}`}>
                  Booking ID or Mobile Number
                </label>
                <input
                  id="kt-lookup-input"
                  type="text"
                  required
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  onBlur={() => setTouchedInput(true)}
                  placeholder="e.g. KT-02JAN-01 or 98765 43210"
                  autoComplete="tel"
                  className={`w-full rounded-xl px-3.5 py-3 text-sm font-medium border outline-none transition ${
                    isDark
                      ? 'bg-[#0F1522] border-white/15 text-white placeholder:text-slate-500 focus:border-blue-400'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-600'
                  } ${touchedInput && !lookupInput.trim() ? 'ring-2 ring-amber-500/60' : ''}`}
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#2B59A2] hover:bg-[#234987] text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-md shadow-blue-950/30"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>View Live Booking Status</span>
              </button>
            </form>

            <div className={`pt-3 border-t text-xs flex items-center justify-between ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
              <span className={mutedText}>Opened from WhatsApp? Your link loads automatically.</span>
              <button
                type="button"
                onClick={() => {
                  setBooking(DEMO_BOOKING);
                  setIsDemo(true);
                  setErrorMsg('');
                }}
                className="font-semibold text-blue-400 hover:underline shrink-0 ml-2"
              >
                View Sample
              </button>
            </div>
          </section>
        )}

        {/* Active Booking Tracker Cards */}
        {!loading && booking && (
          <>
            {/* Multi-trip switcher when looked up by mobile number */}
            {otherBookings.length > 1 && (
              <div className={`rounded-2xl p-3.5 space-y-2 ${cardBg}`}>
                <div className={`text-[11px] font-bold uppercase tracking-wider ${labelText}`}>
                  Your Bookings ({otherBookings.length})
                </div>
                <div className="flex gap-2 overflow-x-auto pb-0.5">
                  {otherBookings.map((item) => {
                    const active = item.id === booking.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => fetchBooking(item.id, { byIdOnly: true })}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition shrink-0 ${
                          active
                            ? 'bg-blue-50 text-blue-900 border-blue-300'
                            : isDark
                              ? 'bg-[#1A2233] border-white/10 text-slate-300 hover:bg-white/10'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {item.id} {item.pickupDate ? `• ${formatDisplayDate(item.pickupDate)}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 1. Status Hero Card */}
            <section
              className={`rounded-2xl p-5 relative overflow-hidden ${cardBg}`}
              aria-label="Current booking status"
            >
              {isDark && (
                <div
                  className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-blue-500/15 blur-2xl"
                  aria-hidden="true"
                />
              )}
              <div className="relative flex items-center justify-between gap-2 mb-3.5">
                <span
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border ${
                    isDark ? statusPillStyle : statusPillLightStyle
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      booking.stepIndex === 4
                        ? 'bg-emerald-500'
                        : booking.stepIndex === 3
                          ? 'bg-sky-400'
                          : booking.stepIndex === 2
                            ? 'bg-blue-400'
                            : 'bg-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                  {booking.statusBadge}
                </span>

                {!isDemo && (
                  <button
                    type="button"
                    onClick={() => fetchBooking(booking.id, { silent: true, byIdOnly: true })}
                    aria-label="Refresh booking status"
                    className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition ${
                      isDark
                        ? 'border-white/10 text-slate-300 hover:bg-white/5'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>Refresh</span>
                  </button>
                )}
              </div>

              <h1 className={`text-2xl font-extrabold tracking-tight ${strongText}`}>
                {formatDisplayDate(booking.pickupDate)}
              </h1>
              <div className={`mt-1.5 flex items-center gap-2 text-sm font-medium ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                <Clock className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
                <span>
                  Pickup {booking.pickupTime ? `at ${booking.pickupTime}` : 'time confirmed'}
                  {booking.returnDate ? ` • Return ${formatDisplayDate(booking.returnDate)}` : ''}
                </span>
              </div>
              <p className={`mt-3 text-xs sm:text-sm leading-relaxed ${mutedText}`}>
                {statusSubtitle(booking.stepIndex)}
              </p>
            </section>

            {/* 2. 5-Step Booking Progress Stepper */}
            <section className={`rounded-2xl p-5 ${cardBg}`} aria-label="Booking progress">
              <div className="flex items-center gap-2 mb-4">
                <Route className="w-4 h-4 text-blue-400" aria-hidden="true" />
                <h2 className={`text-xs font-bold uppercase tracking-wider ${labelText}`}>Booking Progress</h2>
              </div>

              <ol className="grid grid-cols-5 gap-1 relative">
                {PROGRESS_STEPS.map((step, idx) => {
                  const isDone = booking.stepIndex > idx || (booking.stepIndex === 4 && idx === 4);
                  const isCurrent = booking.stepIndex === idx && booking.stepIndex < 4;
                  const isUpcoming = booking.stepIndex < idx;

                  return (
                    <li key={step.key} className="flex flex-col items-center text-center relative">
                      {/* Connector line to next step */}
                      {idx < PROGRESS_STEPS.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`absolute top-3.5 left-1/2 w-full h-[2px] ${
                            booking.stepIndex > idx
                              ? 'bg-blue-500'
                              : isDark
                                ? 'bg-white/10'
                                : 'bg-slate-200'
                          }`}
                        />
                      )}

                      <span
                        className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition ${
                          isDone
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : isCurrent
                              ? isDark
                                ? 'bg-[#131926] border-blue-400 text-blue-400 ring-4 ring-blue-500/20'
                                : 'bg-white border-blue-600 text-blue-600 ring-4 ring-blue-500/15'
                              : isDark
                                ? 'bg-[#131926] border-white/20 text-slate-500'
                                : 'bg-white border-slate-300 text-slate-400'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : isCurrent ? (
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-40" />
                        )}
                      </span>

                      <span
                        className={`mt-2 text-[10px] sm:text-[11px] leading-tight font-semibold ${
                          isCurrent
                            ? 'text-blue-400'
                            : isDone
                              ? strongText
                              : isUpcoming
                                ? mutedText
                                : mutedText
                        }`}
                      >
                        {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* 3. Post-Trip Google Review Prompt (Prominent when Completed!) */}
            {booking.stepIndex === 4 && (
              <section
                className={`rounded-2xl p-5 border ${
                  isDark
                    ? 'bg-gradient-to-br from-emerald-950/60 to-[#131926] border-emerald-500/30'
                    : 'bg-emerald-50 border-emerald-200'
                }`}
                aria-label="Leave a Google review"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center shrink-0">
                    <Star className="w-5 h-5 fill-amber-400 text-amber-400" aria-hidden="true" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <h2 className={`text-sm font-bold ${strongText}`}>How was your ride with Kalidass Travels?</h2>
                    <p className={`text-xs leading-relaxed ${mutedText}`}>
                      Your 10-second Google review helps other families travel safely and directly rewards your chauffeur.
                    </p>
                  </div>
                </div>
                <a
                  href={GOOGLE_REVIEW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
                >
                  <Star className="w-4 h-4 fill-white" aria-hidden="true" />
                  <span>Rate Your Ride on Google</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                </a>
              </section>
            )}

            {/* 4. Trip Details Card */}
            <section className={`rounded-2xl p-5 space-y-4 ${cardBg}`} aria-label="Trip details">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-blue-400" aria-hidden="true" />
                <h2 className={`text-xs font-bold uppercase tracking-wider ${labelText}`}>Trip Details</h2>
              </div>

              <div className={`rounded-xl p-3.5 flex items-center justify-between gap-3 ${subCardBg}`}>
                <div>
                  <div className={`text-sm font-bold ${strongText}`}>
                    {booking.tripCategory || booking.tripType || 'Outstation Cab'}
                  </div>
                  <div className={`text-xs mt-0.5 ${mutedText}`}>
                    {booking.packageLabel ||
                      (booking.days > 1 ? `${booking.days} Days Round Trip` : 'Doorstep Pickup & Drop')}
                  </div>
                </div>
                {booking.totalKm > 0 && (
                  <div className="text-right shrink-0">
                    <div className={`text-sm font-bold ${strongText}`}>
                      {booking.totalKm.toLocaleString('en-IN')} km
                    </div>
                    <div className={`text-[11px] ${mutedText}`}>
                      {booking.closeKm > booking.startKm ? 'Actual Run' : 'Est. Distance'}
                    </div>
                  </div>
                )}
              </div>

              <div className={`divide-y ${isDark ? 'divide-white/8' : 'divide-slate-200/80'}`}>
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className={`flex items-center gap-2.5 text-xs sm:text-sm ${mutedText}`}>
                    <Car className="w-4 h-4 shrink-0 text-blue-400" aria-hidden="true" />
                    <span>Vehicle</span>
                  </div>
                  <div className="text-right">
                    <div className={`text-sm font-semibold ${strongText}`}>{booking.vehicle}</div>
                    <div className={`text-xs ${mutedText}`}>
                      {booking.seatsLabel} • {booking.bagsLabel}
                    </div>
                  </div>
                </div>

                {booking.paxCount && (
                  <div className="py-3 flex items-center justify-between gap-3">
                    <div className={`flex items-center gap-2.5 text-xs sm:text-sm ${mutedText}`}>
                      <Users className="w-4 h-4 shrink-0 text-blue-400" aria-hidden="true" />
                      <span>Passengers</span>
                    </div>
                    <div className={`text-sm font-semibold ${strongText}`}>{booking.paxCount}</div>
                  </div>
                )}

                {(booking.flightNumber || booking.terminal) && (
                  <div className="py-3 flex items-center justify-between gap-3">
                    <div className={`flex items-center gap-2.5 text-xs sm:text-sm ${mutedText}`}>
                      <Plane className="w-4 h-4 shrink-0 text-blue-400" aria-hidden="true" />
                      <span>Flight / Terminal</span>
                    </div>
                    <div className={`text-sm font-semibold ${strongText}`}>
                      {[booking.terminal, booking.flightNumber].filter(Boolean).join(' • ')}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 5. Route Card (Clean vertical stepper) */}
            <section className={`rounded-2xl p-5 space-y-4 ${cardBg}`} aria-label="Route details">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-400" aria-hidden="true" />
                <h2 className={`text-xs font-bold uppercase tracking-wider ${labelText}`}>Route</h2>
              </div>

              <div className="relative pl-6 space-y-5">
                <span
                  aria-hidden="true"
                  className={`absolute left-[7px] top-2 bottom-2 w-[2px] border-l-2 border-dashed ${
                    isDark ? 'border-white/20' : 'border-slate-300'
                  }`}
                />

                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-6 top-1 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20"
                  />
                  <div className={`text-[11px] font-bold uppercase tracking-wider ${labelText}`}>Pickup</div>
                  <div className={`text-sm font-semibold mt-0.5 leading-snug ${strongText}`}>
                    {booking.pickupLocation || 'Chennai Doorstep Pickup'}
                  </div>
                </div>

                {booking.stops.length > 0 &&
                  booking.stops.map((stop, idx) => (
                    <div key={`${stop}-${idx}`} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[22px] top-1.5 w-2.5 h-2.5 rounded-full bg-blue-400"
                      />
                      <div className={`text-[11px] font-bold uppercase tracking-wider ${labelText}`}>
                        Stop {idx + 1}
                      </div>
                      <div className={`text-sm font-medium mt-0.5 leading-snug ${strongText}`}>{stop}</div>
                    </div>
                  ))}

                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-6 top-1 w-3.5 h-3.5 rounded-sm bg-blue-500 ring-4 ring-blue-500/20"
                  />
                  <div className={`text-[11px] font-bold uppercase tracking-wider ${labelText}`}>Drop / Destination</div>
                  <div className={`text-sm font-semibold mt-0.5 leading-snug ${strongText}`}>
                    {booking.dropLocation || booking.route || 'As per itinerary'}
                  </div>
                </div>
              </div>
            </section>

            {/* 6. Your Chauffeur Card */}
            <section className={`rounded-2xl p-5 space-y-4 ${cardBg}`} aria-label="Assigned chauffeur">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <h2 className={`text-xs font-bold uppercase tracking-wider ${labelText}`}>Your Chauffeur</h2>
                </div>
                {booking.driver && (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                    Verified
                  </span>
                )}
              </div>

              {booking.driver ? (
                <div className="space-y-4">
                  <div className={`rounded-xl p-4 flex items-center justify-between gap-3 ${subCardBg}`}>
                    <div className="min-w-0">
                      <div className={`text-base font-bold truncate ${strongText}`}>{booking.driver.name}</div>
                      <div className={`text-xs mt-0.5 ${mutedText}`}>{booking.driver.vehicleModel}</div>
                    </div>
                    {booking.driver.vehicleNumber && (
                      <div
                        className={`px-3 py-1.5 rounded-lg font-mono text-xs font-extrabold tracking-wide border shrink-0 ${
                          isDark
                            ? 'bg-amber-400/15 border-amber-400/35 text-amber-300'
                            : 'bg-amber-50 border-amber-300 text-amber-950'
                        }`}
                      >
                        {booking.driver.vehicleNumber}
                      </div>
                    )}
                  </div>

                  {booking.driver.phone && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <a
                        href={`tel:${booking.driver.phone.replace(/[^\d+]/g, '')}`}
                        className="min-h-[44px] rounded-xl bg-[#2B59A2] hover:bg-[#234987] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition"
                      >
                        <Phone className="w-4 h-4" aria-hidden="true" />
                        <span>Call Chauffeur</span>
                      </a>
                      <a
                        href={buildDriverWhatsAppUrl(booking.driver.phone, booking.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 border transition ${
                          isDark
                            ? 'bg-[#1A2233] border-white/15 text-slate-100 hover:bg-white/10'
                            : 'bg-slate-100 border-slate-200 text-slate-900 hover:bg-slate-200'
                        }`}
                      >
                        <MessageCircle className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div className={`rounded-xl p-4 text-xs sm:text-sm leading-relaxed ${subCardBg} ${mutedText}`}>
                  Our Fleet Supervisor is assigning a verified chauffeur for your trip. Driver name, phone number, and yellow-board car number will appear here and on WhatsApp before pickup.
                </div>
              )}
            </section>

            {/* 7. Transparent Fare Summary Card (Tariffs strictly neutral Slate/White — never red) */}
            {booking.grossFare > 0 && (
              <section className={`rounded-2xl p-5 space-y-4 ${cardBg}`} aria-label="Fare summary">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-blue-400" aria-hidden="true" />
                    <h2 className={`text-xs font-bold uppercase tracking-wider ${labelText}`}>Fare Summary</h2>
                  </div>
                  <span className={`text-[11px] font-medium ${mutedText}`}>Doorstep Odometer</span>
                </div>

                <div className={`space-y-2.5 text-sm ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  <div className="flex justify-between gap-3">
                    <span className={mutedText}>Base / Quoted Fare</span>
                    <span className={`font-semibold ${strongText}`}>{formatInr(booking.agreedRate || booking.grossFare)}</span>
                  </div>

                  {booking.tollCharges > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className={mutedText}>FASTag Tolls</span>
                      <span className={`font-semibold ${strongText}`}>{formatInr(booking.tollCharges)}</span>
                    </div>
                  )}

                  {booking.permitCharges > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className={mutedText}>State Permit</span>
                      <span className={`font-semibold ${strongText}`}>{formatInr(booking.permitCharges)}</span>
                    </div>
                  )}

                  {booking.parkingCharges > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className={mutedText}>Parking</span>
                      <span className={`font-semibold ${strongText}`}>{formatInr(booking.parkingCharges)}</span>
                    </div>
                  )}

                  {booking.advancePaid > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-emerald-500 font-medium">Advance Paid (100% Deducted)</span>
                      <span className="text-emerald-500 font-semibold">- {formatInr(booking.advancePaid)}</span>
                    </div>
                  )}

                  {booking.customerFuelAdvance > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-emerald-500 font-medium">Mid-Trip Cash / Fuel Paid</span>
                      <span className="text-emerald-500 font-semibold">- {formatInr(booking.customerFuelAdvance)}</span>
                    </div>
                  )}

                  <div
                    className={`pt-3 mt-2 border-t flex items-center justify-between gap-3 ${
                      isDark ? 'border-white/10' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <div className={`text-sm font-bold ${strongText}`}>Net Balance Payable</div>
                      {booking.tollPolicy && (
                        <div className={`text-[11px] mt-0.5 ${mutedText}`}>{booking.tollPolicy}</div>
                      )}
                    </div>
                    <div className={`text-xl font-extrabold tracking-tight ${strongText}`}>
                      {formatInr(booking.balanceDue)}
                    </div>
                  </div>
                </div>

                {/* Official UPI Copy Row */}
                {booking.balanceDue > 0 && (
                  <div className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs ${subCardBg}`}>
                    <div className="min-w-0">
                      <span className={mutedText}>Official UPI: </span>
                      <span className={`font-mono font-semibold ${strongText}`}>{OFFICIAL_UPI}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText(OFFICIAL_UPI, 'upi', 'UPI ID')}
                      aria-label="Copy official UPI ID"
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border transition shrink-0 ${
                        isDark
                          ? 'border-white/15 text-slate-200 hover:bg-white/10'
                          : 'border-slate-300 text-slate-800 hover:bg-slate-200'
                      }`}
                    >
                      {copiedKey === 'upi' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* 8. Primary Action: Download PDF Voucher / Receipt */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                className="w-full min-h-[48px] rounded-xl bg-[#2B59A2] hover:bg-[#234987] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-md shadow-blue-950/30"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  {downloadingPdf
                    ? 'Generating PDF…'
                    : booking.status === 'Completed'
                      ? 'Download Final Trip Receipt (PDF)'
                      : 'Download Booking Voucher (PDF)'}
                </span>
              </button>

              {booking.stepIndex < 4 && (
                <a
                  href={GOOGLE_REVIEW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 border transition ${
                    isDark
                      ? 'bg-[#131926] border-white/10 text-slate-200 hover:bg-white/5'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Star className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>Enjoying the service? Review us on Google</span>
                </a>
              )}
            </div>
          </>
        )}

        {/* Unified 24/7 Dispatch Support Footer (WhatsApp primary + single Phone secondary) */}
        <footer className={`rounded-2xl p-4 space-y-3 ${cardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className={`text-xs font-bold ${strongText}`}>Need help with your trip?</div>
              <div className={`text-[11px] ${mutedText}`}>24/7 Kalidass Travels Dispatch Desk • Chennai</div>
            </div>
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={buildWhatsAppSupportUrl(booking?.id || '')}
              target="_blank"
              rel="noopener noreferrer"
              className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                isDark
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>WhatsApp Desk</span>
            </a>
            <a
              href={`tel:${DISPATCH_PHONE_TEL}`}
              className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                isDark
                  ? 'bg-[#1A2233] border-white/10 text-slate-200 hover:bg-white/10'
                  : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
              }`}
            >
              <Phone className="w-4 h-4" aria-hidden="true" />
              <span>{DISPATCH_PHONE_DISPLAY}</span>
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
