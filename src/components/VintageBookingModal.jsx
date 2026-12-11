import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  MapPin,
  Calendar,
  ChevronDown,
  CheckCircle2,
  ShieldCheck,
  Phone,
  AlertCircle,
  LocateFixed,
  Loader2,
} from 'lucide-react';
import WhatsAppIcon from './react/WhatsAppIcon.jsx';
import LocationPicker from './LocationPicker.jsx';
import { loadGoogleMaps } from '../lib/googleMapsLoader';
import { resolveCurrentLocation } from '../utils/currentLocationHelper';
import { formatPickedPlaceName } from '../utils/placeFormatter';
import { WHATSAPP_CONFIG, buildWhatsAppUrl } from '../utils/whatsapp';
import { VINTAGE_EVENT_FLEET, VINTAGE_BOOKING_TERMS } from '../data/vintageFleet.js';

function getLocalMinDateTime() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function getDefaultEventDateTime() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T08:00`;
}

function formatCompactDateTime(isoStr) {
  if (!isoStr || typeof isoStr !== 'string' || !isoStr.includes('T')) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  const day = dt.getDate();
  const mon = dt.toLocaleString('en-IN', { month: 'short' });
  let h = dt.getHours();
  const m = String(dt.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${day} ${mon}, ${h}:${m} ${ampm}`;
}

export default function VintageBookingModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [carId, setCarId] = useState(VINTAGE_EVENT_FLEET[0].id);
  const [duration, setDuration] = useState('6h');
  const [venue, setVenue] = useState('');
  const [eventDateTime, setEventDateTime] = useState('');
  const [needGst, setNeedGst] = useState(false);
  const [companyGstin, setCompanyGstin] = useState('');
  const [validationError, setValidationError] = useState('');
  const [mapPickerOpen, setMapPickerOpen] = useState(false);

  const venueInputRef = useRef(null);
  const autocompleteAttachedRef = useRef(false);

  const car = VINTAGE_EVENT_FLEET.find((c) => c.id === carId) || VINTAGE_EVENT_FLEET[0];
  const is8h = duration === '8h';
  const packageHours = is8h ? 8 : 6;
  const packageKm = is8h ? 80 : 60;
  const baseFare = is8h ? car.base8hPrice : car.base6hPrice;
  const gstAmount = needGst ? Math.round(baseFare * 0.05) : 0;
  const totalFare = baseFare + gstAmount;
  const advanceAmount = Number(VINTAGE_BOOKING_TERMS.advanceInr || 5000);
  const balanceFare = Math.max(0, totalFare - advanceAmount);
  const minDateTime = typeof window !== 'undefined' ? getLocalMinDateTime() : '';

  const dismissPlacesDropdown = useCallback(() => {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.pac-container').forEach((pac) => {
      pac.style.display = 'none';
    });
  }, []);

  const attachAutocomplete = useCallback(() => {
    const el = venueInputRef.current;
    if (!el || autocompleteAttachedRef.current) return;
    if (!window.google?.maps?.places?.Autocomplete) return;

    try {
      const chennaiBounds = window.google.maps.LatLngBounds
        ? new window.google.maps.LatLngBounds(
            { lat: 12.6, lng: 79.9 },
            { lat: 13.35, lng: 80.35 }
          )
        : undefined;

      const ac = new window.google.maps.places.Autocomplete(el, {
        componentRestrictions: { country: 'in' },
        bounds: chennaiBounds,
        fields: ['name', 'formatted_address', 'address_components', 'geometry'],
      });

      ac.addListener('place_changed', () => {
        const place = ac.getPlace();
        const addr = formatPickedPlaceName(place) || place?.formatted_address || el.value;
        if (addr) {
          setVenue(addr);
          setValidationError('');
        }
        try {
          el.blur();
        } catch (_) {}
      });

      el.addEventListener('blur', () => {
        setTimeout(() => {
          if (document.activeElement !== el) {
            dismissPlacesDropdown();
          }
        }, 220);
      });

      autocompleteAttachedRef.current = true;
    } catch (_) {}
  }, [dismissPlacesDropdown]);

  // Listen for open-modal custom events from the Astro catalog cards
  useEffect(() => {
    const onOpen = (e) => {
      const detail = e?.detail || {};
      if (detail.carId) setCarId(detail.carId);
      if (detail.duration === '8h' || detail.duration === '6h') {
        setDuration(detail.duration);
      }
      setValidationError('');
      setEventDateTime((prev) => prev || getDefaultEventDateTime());
      autocompleteAttachedRef.current = false;
      setIsOpen(true);
    };

    window.addEventListener('kt:open-vintage-booking', onOpen);
    return () => window.removeEventListener('kt:open-vintage-booking', onOpen);
  }, []);

  // Load Google Maps & bind Autocomplete whenever modal opens
  useEffect(() => {
    if (!isOpen) {
      dismissPlacesDropdown();
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let cancelled = false;
    const init = () => {
      if (!cancelled) attachAutocomplete();
    };

    if (window.google?.maps?.places?.Autocomplete) {
      setTimeout(init, 40);
    } else {
      loadGoogleMaps()
        .then(() => setTimeout(init, 40))
        .catch(() => {});
      window.addEventListener('google-maps-loaded', init);
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !mapPickerOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('google-maps-loaded', init);
      window.removeEventListener('keydown', onKeyDown);
      dismissPlacesDropdown();
    };
  }, [isOpen, mapPickerOpen, attachAutocomplete, dismissPlacesDropdown]);

  const handleVenueFocus = () => {
    if (window.google?.maps?.places?.Autocomplete) {
      attachAutocomplete();
    } else {
      loadGoogleMaps()
        .then(() => attachAutocomplete())
        .catch(() => {});
    }
  };

  const [locatingVenue, setLocatingVenue] = useState(false);

  const handleUseCurrentVenue = async () => {
    if (locatingVenue) return;
    setLocatingVenue(true);
    setValidationError('');
    dismissPlacesDropdown();
    try {
      const { address } = await resolveCurrentLocation();
      setVenue(address);
    } catch (err) {
      setValidationError(err?.message || 'Unable to fetch current location. Please type your venue.');
    } finally {
      setLocatingVenue(false);
    }
  };

  // Build standardized BookingEngine.jsx *Rate Summary* WhatsApp message
  const buildWhatsAppMessage = () => {
    const cleanVenue = venue.trim() || 'Chennai';
    const formattedDate = formatCompactDateTime(eventDateTime);
    const lines = [
      '*KALIDASS TRAVELS — VINTAGE & WEDDING CAR*',
      `Vehicle: ${car.name} (${car.seating})`,
      `Package: ${packageHours} Hrs / ${packageKm} Km (Shed-to-Shed)`,
      ...(formattedDate ? [`Event Date & Time: ${formattedDate}`] : []),
      `Venue: ${cleanVenue}`,
      '',
      '*Rate Summary*',
      `• ${car.shortName} (${packageHours} Hrs / ${packageKm} Km): ₹${baseFare.toLocaleString('en-IN')}`,
      '• Chauffeur & Fuel (Within Block): Included',
      ...(needGst
        ? [
            `• GST (5% ITC Invoice): +₹${gstAmount.toLocaleString('en-IN')}`,
            ...(companyGstin.trim() ? [`• Billing GSTIN / Company: ${companyGstin.trim()}`] : []),
          ]
        : []),
      `*Estimated Total: ₹${totalFare.toLocaleString('en-IN')} + Extra*`,
      '• Extra (as per actual): Car decorations, Tolls & Parking',
      '',
      '*Over-limit (Only if exceeded)*',
      `• Extra Time: ₹${car.extraHourRate.toLocaleString('en-IN')} / hr`,
      `• Extra Distance: ₹${car.extraKmRate} / km`,
      '',
      '*Booking & Payment*',
      `• Advance: ₹${advanceAmount.toLocaleString('en-IN')} (UPI: ${VINTAGE_BOOKING_TERMS.upiId})`,
      `• Balance at Event: ₹${balanceFare.toLocaleString('en-IN')} + Extra`,
      '',
      'Please confirm vehicle availability.',
    ];
    return lines.join('\n');
  };

  const waHref = buildWhatsAppUrl(buildWhatsAppMessage());

  const handleConfirmWhatsApp = (e) => {
    if (!venue.trim()) {
      e.preventDefault();
      setValidationError('Please enter your event venue, hotel, mandapam, or area in Chennai.');
      venueInputRef.current?.focus();
      venueInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setValidationError('');
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        id="vintage-booking-modal"
        data-hide-contact-dock
        role="dialog"
        aria-modal="true"
        aria-labelledby="vintage-modal-title"
        className="fixed inset-0 z-[9980] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsOpen(false);
        }}
      >
        <div className="bg-white dark:bg-m3-surface w-full max-w-lg rounded-t-m3-2xl sm:rounded-m3-2xl shadow-2xl border border-m3-outline-variant overflow-hidden flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="px-4 py-3 sm:px-5 border-b border-m3-outline-variant/70 flex items-center justify-between gap-3 bg-m3-surface shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <img
                id="sheet-car-img"
                src={car.image}
                alt={car.shortName}
                width="80"
                height="56"
                className="w-16 h-11 rounded-m3-md object-cover shrink-0 bg-slate-900 border border-m3-outline-variant/50"
              />
              <div className="min-w-0">
                <h2
                  id="vintage-modal-title"
                  className="font-heading text-sm sm:text-base font-bold text-m3-on-surface leading-tight truncate"
                >
                  {car.name}
                </h2>
                <p className="text-xs font-semibold text-m3-on-surface-variant mt-0.5 truncate">
                  {car.seating} • {packageHours} Hrs / {packageKm} Km (Shed-to-Shed)
                </p>
              </div>
            </div>

            <button
              id="booking-sheet-close"
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close booking summary"
              className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container text-m3-on-surface transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
            {/* 1. Booking Engine Style Inputs: Venue (Google Places + Map Pin) & Event Date/Time */}
            <div className="space-y-3">
              {/* Venue Input with Google Places Autocomplete & Map Pin */}
              <div>
                <label
                  htmlFor="sheet-venue"
                  className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant mb-1"
                >
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Event Venue / Pickup Location in Chennai *</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="sheet-venue"
                    ref={venueInputRef}
                    type="text"
                    data-autocomplete-input="true"
                    autoComplete="off"
                    required
                    aria-invalid={Boolean(validationError && !venue.trim()) || undefined}
                    aria-errormessage="sheet-venue-error"
                    value={venue}
                    onFocus={handleVenueFocus}
                    onChange={(e) => {
                      setVenue(e.target.value);
                      if (e.target.value.trim()) setValidationError('');
                    }}
                    placeholder="Search hotel, mandapam, studio or area..."
                    className={`w-full pl-3.5 pr-28 min-h-[48px] text-xs sm:text-sm border rounded-m3-sm font-medium transition-all ${
                      validationError && !venue.trim()
                        ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 focus:border-red-600'
                        : 'border-m3-outline-variant/80 focus:border-blue-600 focus:bg-white bg-m3-surface-container-low text-m3-on-surface placeholder-slate-400'
                    }`}
                  />
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                    {venue && (
                      <button
                        type="button"
                        onClick={() => {
                          dismissPlacesDropdown();
                          setVenue('');
                          venueInputRef.current?.focus();
                        }}
                        aria-label="Clear venue"
                        className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer text-xs"
                      >
                        ✕
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleUseCurrentVenue}
                      disabled={locatingVenue}
                      aria-label="Use current location for venue"
                      title="Use current location"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                    >
                      {locatingVenue ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <LocateFixed className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapPickerOpen(true)}
                      aria-label="Pick venue on Google Maps"
                      title="Pick venue on Google Maps"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      <MapPin className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {validationError && !venue.trim() && (
                  <p
                    id="sheet-venue-error"
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-semibold text-red-600 mt-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{validationError}</span>
                  </p>
                )}
              </div>

              {/* Event Date & Reporting Time (Exact BookingEngine.jsx kt-datetime-input) */}
              <div>
                <label
                  htmlFor="sheet-date"
                  className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant mb-1"
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Event Date &amp; Reporting Time</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="sheet-date"
                    type="datetime-local"
                    value={eventDateTime}
                    min={minDateTime}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker?.();
                      } catch (_) {}
                    }}
                    onChange={(e) => {
                      setEventDateTime(e.target.value);
                      try {
                        e.currentTarget.blur();
                      } catch (_) {}
                    }}
                    className="kt-datetime-input w-full px-3 min-h-[46px] text-xs sm:text-sm bg-m3-surface-container-low border border-m3-outline-variant/80 rounded-m3-sm text-m3-on-surface font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white transition-all cursor-pointer"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 px-3 flex items-center justify-between gap-2 overflow-hidden"
                  >
                    <span
                      className={`text-xs sm:text-sm truncate select-none ${
                        formatCompactDateTime(eventDateTime)
                          ? 'font-semibold text-m3-on-surface'
                          : 'font-medium text-slate-400'
                      }`}
                    >
                      {formatCompactDateTime(eventDateTime) || 'Select event date & time'}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Standardized BookingEngine.jsx Rate Breakdown Card */}
            <div className="p-3.5 rounded-m3-lg border border-m3-outline-variant/80 space-y-2 bg-white shadow-m3-0">
              <div className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                <div className="flex justify-between items-center py-0.5">
                  <span id="sheet-fare-label" className="font-medium text-slate-800">
                    {car.shortName} ({packageHours} Hrs / {packageKm} Km Package)
                  </span>
                  <span id="sheet-base-fare" className="font-bold text-slate-900 font-mono tabular-nums">
                    ₹{baseFare.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex justify-between items-center py-0.5 text-slate-600">
                  <span>Chauffeur &amp; Fuel (Within Block)</span>
                  <span className="font-semibold text-slate-800">Included</span>
                </div>

                <div className="flex justify-between items-center py-0.5 text-slate-600">
                  <span>Car Decorations</span>
                  <span className="font-semibold">Extra</span>
                </div>

                <div className="flex justify-between items-center py-0.5 text-slate-600">
                  <span>Tolls</span>
                  <span className="font-semibold">Extra</span>
                </div>

                <div className="flex justify-between items-center py-0.5 text-slate-600">
                  <span>Parking</span>
                  <span className="font-semibold">Extra</span>
                </div>

                {needGst && gstAmount > 0 && (
                  <div className="flex justify-between items-center py-0.5 text-blue-700 font-medium">
                    <span>GST Tax (5% ITC Invoice)</span>
                    <span className="font-bold font-mono tabular-nums">+₹{gstAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {/* GST Tax Invoice Progressive Disclosure Toggle (Exact BookingEngine.jsx) */}
                <div className="pt-2 pb-1 border-t border-dashed border-m3-outline-variant/70">
                  <label className="flex items-center gap-2.5 cursor-pointer group select-none">
                    <input
                      type="checkbox"
                      checked={needGst}
                      onChange={(e) => setNeedGst(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                    />
                    <span className="text-xs sm:text-sm font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                      Need GST Invoice (+5%)
                    </span>
                  </label>

                  {needGst && (
                    <div className="mt-2">
                      <input
                        type="text"
                        value={companyGstin}
                        onChange={(e) => setCompanyGstin(e.target.value)}
                        placeholder="Company Name / GSTIN (Optional)"
                        aria-label="Company Name / GSTIN (Optional)"
                        className="w-full text-xs px-2.5 py-2 rounded-m3-md border border-m3-outline-variant/80 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}
                </div>

                {/* Solid Total Line */}
                <div className="pt-2.5 border-t border-m3-outline-variant/80 flex justify-between items-baseline">
                  <div>
                    <span className="text-xs sm:text-sm font-bold text-slate-900 block">
                      Estimated Total
                    </span>
                    {needGst && (
                      <span className="text-[10px] text-slate-500">Includes 5% GST</span>
                    )}
                  </div>
                  <div className="text-right">
                    <span
                      id="sheet-total-fare"
                      className="text-lg sm:text-2xl font-black text-slate-900 font-heading block tabular-nums"
                    >
                      ₹{totalFare.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 mt-0.5 block">
                      + Car decor, Toll &amp; Parking as per actual
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Standalone Over-limit Rates Card (Exact BookingEngine.jsx) */}
            <div className="p-3 rounded-m3-lg bg-slate-50 border border-m3-outline-variant/70 text-[11px] sm:text-xs space-y-1">
              <div className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">
                Over-limit Rates (Only if you exceed package)
              </div>
              <div className="space-y-0.5 text-slate-700">
                <div>• Extra Distance: ₹{car.extraKmRate} / km</div>
                <div>• Extra Time: ₹{car.extraHourRate.toLocaleString('en-IN')} / hr</div>
              </div>
            </div>

            {/* 4. Standalone Booking & Payment Card (Exact BookingEngine.jsx) */}
            <div className="p-3 rounded-m3-lg bg-slate-50/70 border border-m3-outline-variant/60 text-[11px] sm:text-xs space-y-1">
              <div className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">
                Booking &amp; Payment
              </div>
              <div className="space-y-0.5 text-slate-700">
                <div className="text-emerald-700 font-semibold">
                  • Zero advance to check availability.
                </div>
                <div>
                  • ₹{advanceAmount.toLocaleString('en-IN')} advance after you confirm (100% deducted from final bill).
                </div>
                <div>
                  • Balance <strong id="sheet-balance-fare" className="text-slate-900">₹{balanceFare.toLocaleString('en-IN')}</strong> at event (UPI, Card, Cash).
                </div>
              </div>
            </div>

            {/* 5. Trust Strip + Confirm on WhatsApp CTA + Call Fallback (Exact BookingEngine.jsx) */}
            <div className="pt-0.5 space-y-2">
              <div
                aria-label="Service guarantees"
                className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-1.5 px-2.5 rounded-m3-md bg-emerald-50/80 border border-emerald-200/80 text-[11px] font-semibold text-emerald-900"
              >
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Chauffeur-Driven</span>
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Shed-to-Shed Billing</span>
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Free Cancel 24h+</span>
                </span>
              </div>

              <a
                id="sheet-wa-btn"
                href={waHref}
                target="_blank"
                rel="noopener noreferrer nofollow"
                data-direct-whatsapp="true"
                onClick={handleConfirmWhatsApp}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-m3-full bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold text-sm shadow-m3-1 hover:shadow-m3-2 transition-all active:scale-[0.98] cursor-pointer border border-[#20bd5a]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#25D366]"
              >
                <WhatsAppIcon variant="white" className="w-5 h-5 shrink-0" />
                <span>Confirm on WhatsApp</span>
              </a>

              <div className="text-center pt-0.5">
                <a
                  href={`tel:+${WHATSAPP_CONFIG.phone}`}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors py-1 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Need help? Call {WHATSAPP_CONFIG.formattedPhone}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Exact Reusable Google Maps Pinpoint LocationPicker */}
      <LocationPicker
        isOpen={mapPickerOpen}
        onClose={() => setMapPickerOpen(false)}
        onConfirm={(pickedAddr) => {
          if (pickedAddr) {
            setVenue(pickedAddr);
            setValidationError('');
          }
          setMapPickerOpen(false);
        }}
        type="pickup"
        initialAddress={venue}
      />
    </>
  );
}
