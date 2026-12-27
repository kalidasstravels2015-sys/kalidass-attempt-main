import React, { useState, useEffect } from 'react';
import { X, ClipboardPaste, CheckCircle2, MapPin, Check } from 'lucide-react';
import ContactPickerControl from '../ContactPickerControl.jsx';
import CustomerOfferControl from './CustomerOfferControl.jsx';
import {
  parseWhatsAppBookingText,
  getTodayIsoIST,
  normalizePhoneNumber,
  computeTripDays,
  findLastCustomerOffer
} from '../../../utils/adminBookingHelper.js';
import {
  TRIP_CATEGORY,
  TRIP_CATEGORY_OPTIONS,
  LOCAL_PACKAGE_PRESETS,
  normalizeTripCategory,
  isLocalPackageTrip,
  formatLocalPackageLabel,
  extractCleanLocationAndMap,
  buildCanonicalRouteString,
  getStandardAdvanceForVehicle
} from '../../../utils/tripSchema.js';
import { ALL_STANDARDIZED_MODELS } from '../../../data/chennaiFleetStandards.js';

export default function PasteQuoteModal({
  isOpen,
  initialText = '',
  onClose,
  onSaveTrip,
  savedContacts,
  trips = [],
  onImportedContactsChange,
  showToast
}) {
  const [rawText, setRawText] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupDate, setPickupDate] = useState(getTodayIsoIST());
  const [returnDate, setReturnDate] = useState('');
  const [returnTime, setReturnTime] = useState('');
  const [pickupTime, setPickupTime] = useState('06:00 AM');
  const [vehicle, setVehicle] = useState('');
  const [tripCategory, setTripCategory] = useState(TRIP_CATEGORY.OUTSTATION_ROUND);
  const [pickupLocation, setPickupLocation] = useState('Chennai');
  const [pickupMapUrl, setPickupMapUrl] = useState('');
  const [dropLocation, setDropLocation] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [terminal, setTerminal] = useState('');
  const [agreedRate, setAgreedRate] = useState('');
  const [quotedFare, setQuotedFare] = useState('');
  const [offer, setOffer] = useState({
    discountType: 'none',
    discountValue: 0,
    discountKm: 0,
    discountAmount: 0,
    discountLabel: ''
  });
  const [advance, setAdvance] = useState('');
  const [suggestedAdvance, setSuggestedAdvance] = useState(0);
  const [includedHrs, setIncludedHrs] = useState('');
  const [includedKm, setIncludedKm] = useState('');
  const [packageLabel, setPackageLabel] = useState('');
  const [extraKmRate, setExtraKmRate] = useState('');
  const [extraHrRate, setExtraHrRate] = useState('');
  const [tollPolicy, setTollPolicy] = useState('Extra at Actuals');
  const [manifestStatus, setManifestStatus] = useState('Confirmed');
  const [notes, setNotes] = useState('');
  const [quoteRef, setQuoteRef] = useState('');
  const [extraTerms, setExtraTerms] = useState({});
  const [formError, setFormError] = useState('');
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);

  const resetAllFields = () => {
    setRawText('');
    setCustomerName('');
    setPhone('');
    setPickupDate(getTodayIsoIST());
    setReturnDate('');
    setReturnTime('');
    setPickupTime('06:00 AM');
    setVehicle('');
    setTripCategory(TRIP_CATEGORY.OUTSTATION_ROUND);
    setPickupLocation('Chennai');
    setPickupMapUrl('');
    setDropLocation('');
    setFlightNumber('');
    setTerminal('');
    setAgreedRate('');
    setQuotedFare('');
    setOffer({
      discountType: 'none',
      discountValue: 0,
      discountKm: 0,
      discountAmount: 0,
      discountLabel: ''
    });
    setAdvance('');
    setSuggestedAdvance(0);
    setIncludedHrs('');
    setIncludedKm('');
    setPackageLabel('');
    setExtraKmRate('');
    setExtraHrRate('');
    setTollPolicy('Extra at Actuals');
    setManifestStatus('Confirmed');
    setNotes('');
    setQuoteRef('');
    setExtraTerms({});
    setFormError('');
    setDuplicateConfirmed(false);
  };

  // Reset form every time modal opens so previous customer data never leaks; auto-parse initialText if passed
  useEffect(() => {
    if (!isOpen) return;
    resetAllFields();
    if (initialText && String(initialText).trim()) {
      applyParsedText(String(initialText));
    }
  }, [isOpen, initialText]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isLocal = tripCategory === TRIP_CATEGORY.LOCAL_PACKAGE;
  const isAirport = tripCategory === TRIP_CATEGORY.AIRPORT_TRANSFER;

  const applyParsedText = (text) => {
    setRawText(text);
    setFormError('');
    setDuplicateConfirmed(false);
    if (!text.trim()) {
      resetAllFields();
      return;
    }
    const res = parseWhatsAppBookingText(text);
    const p = res?.parsed || res || {};

    const detectedCategory =
      normalizeTripCategory(p.tripCategory, p) || TRIP_CATEGORY.OUTSTATION_ROUND;
    const { text: cleanPickup, mapUrl } = extractCleanLocationAndMap(
      p.pickupLocation || '',
      p.pickupMapUrl || ''
    );

    setPickupDate(p.pickupDate || getTodayIsoIST());
    setReturnDate(detectedCategory === TRIP_CATEGORY.LOCAL_PACKAGE ? '' : p.returnDate || '');
    setReturnTime(detectedCategory === TRIP_CATEGORY.LOCAL_PACKAGE ? '' : p.returnTime || '');
    setPickupTime(p.pickupTime || '06:00 AM');
    setVehicle(p.vehicle || '');
    setTripCategory(detectedCategory);
    setPickupLocation(cleanPickup || 'Chennai');
    setPickupMapUrl(mapUrl || '');
    setDropLocation(detectedCategory === TRIP_CATEGORY.LOCAL_PACKAGE ? '' : p.dropLocation || '');
    setFlightNumber(p.flightNumber || '');
    setTerminal(p.terminal || '');
    setAgreedRate(p.agreedRate ? String(p.agreedRate) : '');
    setQuotedFare(p.quotedFare ? String(p.quotedFare) : p.agreedRate ? String(p.agreedRate) : '');
    setOffer({
      discountType: 'none',
      discountValue: 0,
      discountKm: 0,
      discountAmount: 0,
      discountLabel: ''
    });

    // Only pre-fill Advance Received when text explicitly confirms payment (never auto-book unpaid suggestedAdvance!)
    setAdvance(p.advance !== undefined && p.advance !== '' ? String(p.advance) : '');
    setSuggestedAdvance(Number(p.suggestedAdvance) || 0);

    setIncludedHrs(p.includedHrs ? String(p.includedHrs) : '');
    setIncludedKm(p.includedKm ? String(p.includedKm) : '');
    setPackageLabel(p.packageLabel || '');
    setExtraKmRate(p.extraKmRate ? String(p.extraKmRate) : '');
    setExtraHrRate(p.extraHrRate ? String(p.extraHrRate) : '');
    setTollPolicy(p.tollPolicy || 'Extra at Actuals');
    setQuoteRef(p.quoteRef || '');
    if (p.bookingStatus === 'Quotation') {
      setManifestStatus('Quotation');
    }

    // Always overwrite customer fields on re-paste so previous customer info never leaks
    setCustomerName(p.customerName || '');
    setPhone(p.phone || '');
    setNotes(p.notes || '');

    setExtraTerms({
      ...(p.driverBata ? { driverBata: p.driverBata } : {}),
      ...(p.statePermit ? { statePermit: p.statePermit } : {}),
      ...(p.hillCharge ? { hillCharge: p.hillCharge } : {}),
      ...(p.nightStayCharge ? { nightStayCharge: p.nightStayCharge } : {}),
      ...(p.gstApplicable ? { gstApplicable: true, gstAmount: p.gstAmount || 0 } : {}),
      ...(p.companyGstin ? { companyGstin: p.companyGstin } : {}),
      ...(p.guestName ? { guestName: p.guestName } : {}),
      ...(p.guestPhone ? { guestPhone: p.guestPhone } : {}),
      ...(p.paxCount ? { paxCount: p.paxCount } : {}),
      ...(p.hotelName ? { hotelName: p.hotelName } : {}),
      ...(p.tourKey ? { tourKey: p.tourKey } : {}),
      ...(p.driverName ? { driverName: p.driverName } : {}),
      ...(p.driverPhone ? { driverPhone: p.driverPhone } : {}),
      ...(Array.isArray(p.dayPlan) && p.dayPlan.length > 0 ? { dayPlan: p.dayPlan } : {})
    });
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip) {
        showToast?.('Clipboard is empty.', 'error');
        return;
      }
      applyParsedText(clip);
      showToast?.('Quotation parsed! Review & tap Save.');
    } catch (_) {
      showToast?.('Long-press the box below and tap Paste.', 'error');
    }
  };

  const handlePickupChange = (val) => {
    const { text: cleanLoc, mapUrl, hasExplicitMap } = extractCleanLocationAndMap(val, '');
    if (hasExplicitMap && mapUrl) {
      setPickupLocation(cleanLoc || 'Google Maps Pin');
      setPickupMapUrl(mapUrl);
    } else {
      setPickupLocation(val);
    }
  };

  const handleSelectLocalPreset = (preset) => {
    setIncludedHrs(String(preset.hrs));
    setIncludedKm(String(preset.km));
    setPackageLabel(preset.label);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError('');
    if (!customerName.trim() && !phone.trim()) {
      setFormError('Enter Customer Name or Mobile number.');
      return;
    }
    if (!vehicle.trim()) {
      setFormError('Enter or verify Vehicle (never left blank or defaulted).');
      return;
    }
    if (!pickupDate) {
      setFormError('Select Pickup Date.');
      return;
    }
    if (!isLocal && !dropLocation.trim()) {
      setFormError('Enter Drop / Destination (or switch Trip Type to Local Package).');
      return;
    }
    const fareNum = Number(agreedRate) || 0;
    if (agreedRate === '' || fareNum <= 0) {
      setFormError('Enter Final Agreed Fare (₹).');
      return;
    }

    const tripId = quoteRef || `KT-${Date.now().toString().slice(-6)}`;
    const existingDuplicate = quoteRef
      ? (trips || []).find((t) => String(t.id || '').trim().toLowerCase() === quoteRef.trim().toLowerCase())
      : null;
    if (existingDuplicate && !duplicateConfirmed) {
      setDuplicateConfirmed(true);
      setFormError(
        `Ref #${quoteRef} already exists (${existingDuplicate.customerName}). Tap Save Booking again to overwrite, or edit the Ref.`
      );
      return;
    }

    const advNum = Number(advance) || 0;
    const cleanPhone = normalizePhoneNumber(phone) || phone.trim();
    const days = !isLocal && returnDate && pickupDate ? computeTripDays(pickupDate, returnDate) : 1;
    const { text: cleanPickup, mapUrl: extractedMap } = extractCleanLocationAndMap(pickupLocation, pickupMapUrl);
    const finalPickup = cleanPickup || 'Chennai';
    const finalMapUrl = extractedMap || pickupMapUrl.trim();
    const finalDrop = isLocal ? '' : dropLocation.trim();
    const hrsNum = Number(includedHrs) || 0;
    const kmNum = Number(includedKm) || 0;
    const finalPkgLabel = isLocal
      ? formatLocalPackageLabel({ includedHrs: hrsNum, includedKm: kmNum, packageLabel })
      : packageLabel.trim();

    const draftTrip = {
      id: tripId,
      quoteRef: quoteRef || '',
      customerName: customerName.trim() || 'Customer',
      phone: cleanPhone,
      pickupDate: pickupDate || getTodayIsoIST(),
      returnDate: isLocal ? '' : returnDate || '',
      returnTime: isLocal ? '' : returnTime.trim(),
      days,
      pickupTime: pickupTime.trim() || '06:00 AM',
      vehicle: vehicle.trim(),
      tripCategory,
      pickupLocation: finalPickup,
      pickupMapUrl: finalMapUrl,
      dropLocation: finalDrop,
      flightNumber: flightNumber.trim(),
      terminal: terminal.trim(),
      packageLabel: finalPkgLabel,
      includedHrs: hrsNum,
      includedKm: kmNum,
      extraKmRate: Number(extraKmRate) || 0,
      extraHrRate: Number(extraHrRate) || 0,
      agreedRate: fareNum,
      quotedFare: offer.discountAmount > 0 ? Number(quotedFare) || fareNum + offer.discountAmount : 0,
      discountType: offer.discountAmount > 0 ? offer.discountType : 'none',
      discountValue: offer.discountAmount > 0 ? Number(offer.discountValue) || 0 : 0,
      discountKm: offer.discountAmount > 0 ? Number(offer.discountKm) || 0 : 0,
      discountAmount: offer.discountAmount > 0 ? Number(offer.discountAmount) || 0 : 0,
      discountLabel: offer.discountAmount > 0 ? offer.discountLabel || '' : '',
      suggestedAdvance: suggestedAdvance || getStandardAdvanceForVehicle(vehicle),
      advance: advNum,
      balance: Math.max(0, fareNum - advNum),
      tollPolicy: tollPolicy || 'Extra at Actuals',
      manifestStatus,
      commissionPct: '',
      ...extraTerms,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    draftTrip.route = buildCanonicalRouteString(draftTrip);
    onSaveTrip(draftTrip);
    onClose();
  };

  const fareNum = Number(agreedRate) || 0;
  const advNum = Number(advance) || 0;
  const balancePreview = Math.max(0, fareNum - advNum);
  const quickAdvanceAmt = suggestedAdvance || getStandardAdvanceForVehicle(vehicle);

  return (
    <div
      data-hide-contact-dock
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[28px] p-5 sm:p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] pb-3">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-[#E3E3E3]">Paste WhatsApp Quotation</h3>
            <p className="text-[11px] text-slate-500 dark:text-[#9AA0A6]">Paste customer quote, verify trip type &amp; rates, save directly.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5] hover:bg-slate-200 dark:hover:bg-[#383B3F] flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-bold uppercase text-slate-600 dark:text-[#C4C7C5]">WhatsApp Quote Text</label>
            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-blue-50 dark:bg-[#0842A0]/35 hover:bg-blue-100 dark:hover:bg-[#0842A0]/75 text-blue-700 dark:text-[#A8C7FA] border border-blue-200 dark:border-[#A8C7FA]/30 text-xs font-bold flex items-center gap-1.5"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Paste Clipboard</span>
            </button>
          </div>
          <textarea
            rows={3}
            value={rawText}
            onChange={(e) => applyParsedText(e.target.value)}
            placeholder="Paste the WhatsApp quotation message here..."
            className="w-full text-xs bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl p-2.5 text-slate-800 dark:text-[#E3E3E3] focus:outline-none focus:border-blue-500 dark:focus:border-[#A8C7FA]"
          />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          {/* Canonical Trip Category Selector (M3 Filled Tonal pills) */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1.5">Trip Type</label>
            <div className="flex flex-wrap gap-1.5">
              {[
                TRIP_CATEGORY.LOCAL_PACKAGE,
                TRIP_CATEGORY.OUTSTATION_ROUND,
                TRIP_CATEGORY.OUTSTATION_ONEWAY,
                TRIP_CATEGORY.AIRPORT_TRANSFER,
                TRIP_CATEGORY.TOUR_PACKAGE
              ].map((cat) => {
                const active = tripCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setTripCategory(cat);
                      if (cat === TRIP_CATEGORY.LOCAL_PACKAGE) {
                        setDropLocation('');
                        setReturnDate('');
                      }
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 border transition ${
                      active
                        ? 'bg-blue-50 dark:bg-[#0842A0]/35 text-blue-900 dark:text-[#D3E3FD] border-blue-300 dark:border-[#A8C7FA]/45 ring-1 ring-blue-200'
                        : 'bg-slate-50 dark:bg-[#242628] text-slate-600 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043] hover:bg-slate-100 dark:hover:bg-[#303235]'
                    }`}
                  >
                    {active && <Check className="w-3 h-3 text-blue-700 dark:text-[#A8C7FA]" />}
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Local Package Quick Presets */}
          {isLocal && (
            <div className="bg-blue-50/60 dark:bg-[#0842A0]/30 border border-blue-200/80 dark:border-[#A8C7FA]/30 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-blue-950 dark:text-[#D3E3FD]">Local Hourly Package</span>
                {packageLabel && (
                  <span className="text-[11px] font-mono font-bold text-blue-800 dark:text-[#D3E3FD]">{packageLabel}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LOCAL_PACKAGE_PRESETS.map((preset) => {
                  const selected = Number(includedHrs) === preset.hrs && Number(includedKm) === preset.km;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectLocalPreset(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        selected
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043] hover:border-blue-300 dark:hover:border-[#A8C7FA]/55'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5]">Customer Name *</label>
                <ContactPickerControl
                  contacts={savedContacts}
                  onImportedContactsChange={onImportedContactsChange}
                  showToast={showToast}
                  defaultFilter="Customer"
                  buttonLabel="Contacts"
                  compact
                  onSelect={({ name, phone: p }) => {
                    if (name) setCustomerName(name);
                    if (p) setPhone(normalizePhoneNumber(p));
                  }}
                />
              </div>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer Name"
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Customer Mobile</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 / International mobile"
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Pickup Date *</label>
              <input
                type="date"
                required
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Pickup Time</label>
              <input
                type="text"
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                placeholder="06:00 AM"
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Vehicle *</label>
              <input
                type="text"
                required
                list="clean-paste-vehicle-list"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
                placeholder="e.g. Swift Dzire / 25-Seater Mini Bus AC"
                className={`w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border rounded-xl text-xs font-medium ${
                  rawText.trim() && !vehicle.trim()
                    ? 'border-amber-500 ring-2 ring-amber-200'
                    : 'border-slate-300 dark:border-[#4A4E52]'
                }`}
              />
              {rawText.trim() && !vehicle.trim() && (
                <p className="mt-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Vehicle not detected in quote — enter manually.
                </p>
              )}
              <datalist id="clean-paste-vehicle-list">
                {ALL_STANDARDIZED_MODELS.map((m) => (
                  <option key={m.model} value={m.model} />
                ))}
              </datalist>
            </div>

            {!isLocal && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Return Date (if multi-day)</label>
                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
                />
              </div>
            )}

            <div className={isLocal ? 'sm:col-span-2' : ''}>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Pickup Location / Address</label>
              <input
                type="text"
                value={pickupLocation}
                onChange={(e) => handlePickupChange(e.target.value)}
                placeholder="Landmark, area, or paste Google Maps link"
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
              />
              {pickupMapUrl && (
                <div className="mt-1 flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-800/60 text-[10px] text-emerald-800 dark:text-emerald-200">
                  <span className="flex items-center gap-1 truncate font-medium">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{pickupMapUrl}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickupMapUrl('')}
                    className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-950 font-bold shrink-0"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {!isLocal && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Drop / Destination *</label>
                <input
                  type="text"
                  required
                  value={dropLocation}
                  onChange={(e) => setDropLocation(e.target.value)}
                  placeholder="e.g. Tirupati / Pondicherry"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
                />
              </div>
            )}

            {isAirport && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Terminal</label>
                  <select
                    value={terminal}
                    onChange={(e) => setTerminal(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium text-slate-800 dark:text-[#E3E3E3]"
                  >
                    <option value="">Select Terminal</option>
                    <option value="T1 Domestic">T1 Domestic</option>
                    <option value="T4 Domestic">T4 Domestic</option>
                    <option value="T2 Intl">T2 International</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Flight Number</label>
                  <input
                    type="text"
                    value={flightNumber}
                    onChange={(e) => setFlightNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. 6E 512 / EK 544"
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono uppercase"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Final Agreed Fare (₹) *</label>
              <input
                type="number"
                required
                min="0"
                value={agreedRate}
                onChange={(e) => {
                  setAgreedRate(e.target.value);
                  setQuotedFare(e.target.value);
                  if (offer.discountType !== 'none') {
                    setOffer({
                      discountType: 'none',
                      discountValue: 0,
                      discountKm: 0,
                      discountAmount: 0,
                      discountLabel: ''
                    });
                  }
                }}
                placeholder="e.g. 1800"
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-bold"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5]">Advance Received (₹)</label>
                {Number(advance) <= 0 && quickAdvanceAmt > 0 && (
                  <button
                    type="button"
                    onClick={() => setAdvance(String(quickAdvanceAmt))}
                    className="text-[10px] font-bold text-blue-700 dark:text-[#A8C7FA] hover:underline"
                  >
                    + Mark ₹{quickAdvanceAmt} Paid
                  </button>
                )}
              </div>
              <input
                type="number"
                min="0"
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
                placeholder="0 (if unpaid)"
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-bold"
              />
            </div>
          </div>

          <CustomerOfferControl
            baseFare={Number(quotedFare) || Number(agreedRate) || 0}
            includedKm={Number(includedKm) || 0}
            discountType={offer.discountType}
            discountValue={offer.discountValue}
            discountKm={offer.discountKm}
            suggestedOffer={findLastCustomerOffer(trips, phone, customerName)}
            onChange={(calc) => {
              if (!quotedFare && agreedRate) setQuotedFare(agreedRate);
              setOffer(calc);
              if (calc.finalFare > 0 || calc.quotedFare > 0) {
                setAgreedRate(String(calc.finalFare));
              }
            }}
          />

          <div className={`grid grid-cols-2 ${isLocal ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-2.5`}>
            {isLocal && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Included Hrs</label>
                <input
                  type="number"
                  min="0"
                  value={includedHrs}
                  onChange={(e) => {
                    setIncludedHrs(e.target.value);
                    if (e.target.value && includedKm) {
                      setPackageLabel(`${e.target.value} Hr / ${includedKm} km`);
                    }
                  }}
                  placeholder="e.g. 5"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-medium"
                />
              </div>
            )}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Included KM</label>
              <input
                type="number"
                min="0"
                value={includedKm}
                onChange={(e) => {
                  setIncludedKm(e.target.value);
                  if (isLocal && includedHrs && e.target.value) {
                    setPackageLabel(`${includedHrs} Hr / ${e.target.value} km`);
                  }
                }}
                placeholder={isLocal ? 'e.g. 50' : 'e.g. 300'}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-medium"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Extra KM (₹/km)</label>
              <input
                type="number"
                min="0"
                value={extraKmRate}
                onChange={(e) => setExtraKmRate(e.target.value)}
                placeholder="e.g. 15"
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-medium"
              />
            </div>
            {isLocal ? (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Extra Hr (₹/hr)</label>
                <input
                  type="number"
                  min="0"
                  value={extraHrRate}
                  onChange={(e) => setExtraHrRate(e.target.value)}
                  placeholder="e.g. 150"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-medium"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Toll Policy</label>
                <select
                  value={tollPolicy}
                  onChange={(e) => setTollPolicy(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium text-slate-800 dark:text-[#E3E3E3]"
                >
                  <option value="Extra at Actuals">Toll &amp; Parking Extra</option>
                  <option value="Toll Included, Parking Extra">Toll Included, Parking Extra</option>
                  <option value="All-Inclusive">All-Inclusive</option>
                </select>
              </div>
            )}
          </div>

          {isLocal && (
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Toll &amp; Parking Policy</label>
              <select
                value={tollPolicy}
                onChange={(e) => setTollPolicy(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium text-slate-800 dark:text-[#E3E3E3]"
              >
                <option value="Extra at Actuals">Toll &amp; Parking Extra</option>
                <option value="Toll Included, Parking Extra">Toll Included, Parking Extra</option>
                <option value="All-Inclusive">All-Inclusive</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-between bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl px-3 py-2 text-xs">
            <span className="text-slate-600 dark:text-[#C4C7C5] font-medium">
              Balance: <strong className="font-mono text-slate-900 dark:text-[#E3E3E3]">₹{balancePreview.toLocaleString('en-IN')}</strong>
            </span>
            <select
              value={manifestStatus}
              onChange={(e) => setManifestStatus(e.target.value)}
              className="bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-lg px-2 py-1 text-xs font-bold text-slate-800 dark:text-[#E3E3E3]"
            >
              <option value="Confirmed">Save to 2. Confirmed</option>
              <option value="Quotation">Save to 1. Quotation</option>
            </select>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes (e.g. Hindi speaking driver, landmark)..."
            className="w-full min-h-[42px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs"
          />

          {formError && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs font-bold">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-[#C4C7C5] hover:bg-slate-100 dark:hover:bg-[#303235]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-1 sm:flex-none px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save Booking</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
