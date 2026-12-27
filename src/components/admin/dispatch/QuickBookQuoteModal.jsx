import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ArrowLeft,
  ClipboardPaste,
  MapPin,
  CheckCircle2,
  Trash2,
  SlidersHorizontal,
  Clock
} from 'lucide-react';
import ContactPickerControl from '../ContactPickerControl.jsx';
import {
  parseContactPasteText,
  extractMapsPinFromText,
  formatRelativeQuoteAge
} from '../../../utils/fastDispatchHelpers.js';
import {
  getTodayIsoIST,
  normalizePhoneNumber,
  computeTripDays,
  formatShortDate
} from '../../../utils/adminBookingHelper.js';
import {
  TRIP_CATEGORY,
  normalizeTripCategory,
  buildCanonicalRouteString,
  getStandardAdvanceForVehicle
} from '../../../utils/tripSchema.js';

export default function QuickBookQuoteModal({
  isOpen,
  initialQuote = null,
  quotes = [],
  savedContacts = [],
  onImportedContactsChange,
  onClose,
  onBookQuote,
  onDismissQuote,
  onOpenFullPaste,
  showToast
}) {
  const dialogRef = useRef(null);
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [advance, setAdvance] = useState('');
  const [pickupMapUrl, setPickupMapUrl] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (isOpen) {
      if (!dlg.open) {
        try {
          dlg.showModal();
        } catch (_) {}
      }
      if (initialQuote) {
        selectForBooking(initialQuote);
      } else {
        setSelectedQuote(null);
        setErrorMsg('');
      }
    } else if (dlg.open) {
      try {
        dlg.close();
      } catch (_) {}
    }
  }, [isOpen, initialQuote]);

  // Safari fallback for closedby="any" light-dismiss
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e) => {
      if (pressedOutside && isOutside(e) && dlg.open) {
        onClose?.();
      }
      pressedOutside = false;
    };
    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);
    return () => {
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    };
  }, [onClose]);

  const selectForBooking = (quote) => {
    setSelectedQuote(quote);
    setCustomerName(quote.customerName || '');
    setPhone(quote.phone || '');
    const stdAdv = Number(quote.suggestedAdvance) || getStandardAdvanceForVehicle(quote.vehicle) || 500;
    setAdvance(String(stdAdv));
    setPickupMapUrl('');
    setPickupNote('');
    setErrorMsg('');
  };

  const handlePasteContact = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip) {
        showToast?.('Clipboard is empty.', 'error');
        return;
      }
      const parsed = parseContactPasteText(clip);
      if (!parsed.hasAny) {
        showToast?.('No name or phone detected in clipboard.', 'error');
        return;
      }
      if (parsed.name) setCustomerName(parsed.name);
      if (parsed.phone) setPhone(parsed.phone);
      showToast?.('Customer contact pasted!');
    } catch (_) {
      showToast?.('Allow clipboard permission or paste directly into the box.', 'error');
    }
  };

  const handlePastePin = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip) {
        showToast?.('Clipboard is empty.', 'error');
        return;
      }
      const { mapUrl, cleanAddress, hasMap } = extractMapsPinFromText(clip);
      if (!hasMap) {
        showToast?.('No Google Maps link found in clipboard.', 'error');
        return;
      }
      setPickupMapUrl(mapUrl);
      if (cleanAddress && !pickupNote) setPickupNote(cleanAddress);
      showToast?.('Google Maps pin attached!');
    } catch (_) {
      showToast?.('Paste the Google Maps link directly into the box.', 'error');
    }
  };

  const handleConfirm = (assignAfter = false) => {
    if (!selectedQuote) return;
    setErrorMsg('');
    if (!customerName.trim() && !phone.trim()) {
      setErrorMsg('Enter Customer Name or Mobile number.');
      return;
    }

    const q = selectedQuote;
    const category = normalizeTripCategory(q.tripCategory, q) || TRIP_CATEGORY.OUTSTATION_ROUND;
    const isLocal = category === TRIP_CATEGORY.LOCAL_PACKAGE;
    const pickupDate = q.pickupDate || getTodayIsoIST();
    const returnDate = isLocal ? '' : q.returnDate || '';
    const days = !isLocal && returnDate && pickupDate ? computeTripDays(pickupDate, returnDate) : 1;
    const fareNum = Math.max(0, Number(q.agreedRate) || 0);
    const advNum = Math.max(0, Number(advance) || 0);
    const cleanPhone = normalizePhoneNumber(phone) || phone.trim();
    const finalPickup = pickupNote.trim() || q.pickupLocation || 'Chennai';
    const finalDrop = isLocal ? '' : q.dropLocation || '';

    const draftTrip = {
      id: q.quoteRef || `KT-${Date.now().toString().slice(-6)}`,
      quoteRef: q.quoteRef || '',
      customerName: customerName.trim() || 'Customer',
      phone: cleanPhone,
      pickupDate,
      returnDate,
      days,
      pickupTime: q.pickupTime || '06:00 AM',
      vehicle: q.vehicle || 'Sedan',
      tripCategory: category,
      pickupLocation: finalPickup,
      pickupMapUrl: pickupMapUrl.trim(),
      dropLocation: finalDrop,
      flightNumber: q.flightNumber || '',
      terminal: q.terminal || '',
      packageLabel: q.packageLabel || '',
      includedHrs: Number(q.includedHrs) || 0,
      includedKm: Number(q.includedKm) || 0,
      extraKmRate: Number(q.extraKmRate) || 0,
      extraHrRate: Number(q.extraHrRate) || 0,
      agreedRate: fareNum,
      suggestedAdvance: Number(q.suggestedAdvance) || getStandardAdvanceForVehicle(q.vehicle) || 500,
      advance: advNum,
      balance: Math.max(0, fareNum - advNum),
      tollPolicy: q.tollPolicy || 'Extra at Actuals',
      ...(q.driverBata ? { driverBata: q.driverBata } : {}),
      ...(q.statePermit ? { statePermit: q.statePermit } : {}),
      ...(q.hillCharge ? { hillCharge: q.hillCharge } : {}),
      ...(q.gstApplicable ? { gstApplicable: true, gstAmount: q.gstAmount || 0 } : {}),
      ...(q.companyGstin ? { companyGstin: q.companyGstin } : {}),
      manifestStatus: 'Confirmed',
      commissionPct: '',
      notes: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    draftTrip.route = buildCanonicalRouteString(draftTrip);

    onBookQuote?.(draftTrip, q.quoteRef, assignAfter);
  };

  if (!isOpen) return null;

  const stdAdv = selectedQuote
    ? Number(selectedQuote.suggestedAdvance) || getStandardAdvanceForVehicle(selectedQuote.vehicle) || 500
    : 500;
  const advChoices = Array.from(new Set([0, 500, 1000, stdAdv])).sort((a, b) => a - b);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="quick-book-vault-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
      }}
      className="m3-centered-dialog w-[min(420px,calc(100vw-24px))] max-h-[88dvh] rounded-[28px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] shadow-[0_24px_60px_rgba(0,0,0,0.38)] text-[var(--md-sys-color-on-surface)] overflow-hidden"
    >
      <div className="flex flex-col max-h-[88dvh]">
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {selectedQuote && (
              <button
                type="button"
                onClick={() => setSelectedQuote(null)}
                className="min-h-[40px] min-w-[40px] -ml-2 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center shrink-0"
                aria-label="Back to recent quotes"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h1 id="quick-book-vault-title" className="font-semibold text-base text-[var(--md-sys-color-on-surface)] truncate">
                {selectedQuote ? `Book #${selectedQuote.quoteRef}` : `Recent Quotes (${quotes.length})`}
              </h1>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate">
                {selectedQuote
                  ? 'Add customer contact, advance & optional map pin'
                  : 'Hidden 7-day vault · Tap Book only when confirmed'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {!selectedQuote ? (
          <div className="p-3 overflow-y-auto space-y-2.5">
            {quotes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--md-sys-color-outline-variant)] p-5 text-center space-y-3">
                <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                  No recent quotes saved yet. Send or copy a quote from <strong>Fast Quote Desk</strong> in Admin and it
                  will appear here automatically, or paste a WhatsApp quote below.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onOpenFullPaste?.('');
                  }}
                  className="min-h-[44px] px-4 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ClipboardPaste className="w-4 h-4" />
                  <span>Paste WhatsApp Quote Manually</span>
                </button>
              </div>
            ) : (
              quotes.map((q) => (
                <div
                  key={q.quoteRef}
                  className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]/60 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                        <span className="font-mono font-semibold text-[var(--md-sys-color-on-surface)]">
                          #{q.quoteRef}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRelativeQuoteAge(q.updatedAt || q.createdAt)}
                        </span>
                      </div>
                      <p className="font-semibold text-sm text-[var(--md-sys-color-on-surface)] truncate mt-0.5">
                        {q.routeSummary || [q.pickupLocation, q.dropLocation].filter(Boolean).join(' → ') || 'Trip Quote'}
                      </p>
                      <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate mt-0.5">
                        {q.pickupDate ? formatShortDate(q.pickupDate) : 'Date TBD'}
                        {q.returnDate && q.returnDate !== q.pickupDate ? `–${formatShortDate(q.returnDate)}` : ''}
                        {q.pickupTime ? ` · ${q.pickupTime}` : ''}
                        {q.vehicle ? ` · ${q.vehicle}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-semibold text-sm text-[var(--md-sys-color-on-surface)]">
                        ₹{(Number(q.agreedRate) || 0).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--md-sys-color-on-surface-variant)]">
                        Adv ₹{(Number(q.suggestedAdvance) || 500).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => selectForBooking(q)}
                      className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Book this quote</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismissQuote?.(q.quoteRef)}
                      className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center shrink-0 transition"
                      aria-label={`Dismiss quote ${q.quoteRef}`}
                      title="Dismiss quote"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="p-4 overflow-y-auto space-y-4">
            {/* Compact Read-Only Quote Summary */}
            <div className="rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-[var(--md-sys-color-on-surface)] truncate">
                  {selectedQuote.routeSummary ||
                    [selectedQuote.pickupLocation, selectedQuote.dropLocation].filter(Boolean).join(' → ')}
                </span>
                <span className="font-mono font-bold text-sm text-[var(--md-sys-color-on-surface)] shrink-0">
                  ₹{(Number(selectedQuote.agreedRate) || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="text-xs text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-between gap-2 flex-wrap">
                <span>
                  {selectedQuote.pickupDate ? formatShortDate(selectedQuote.pickupDate) : 'Today'}
                  {selectedQuote.returnDate && selectedQuote.returnDate !== selectedQuote.pickupDate
                    ? `–${formatShortDate(selectedQuote.returnDate)}`
                    : ''}{' '}
                  · {selectedQuote.pickupTime || '06:00 AM'} · {selectedQuote.vehicle || 'Cab'}
                </span>
                {selectedQuote.rawText && (
                  <button
                    type="button"
                    onClick={() => {
                      const raw = selectedQuote.rawText;
                      onClose?.();
                      onOpenFullPaste?.(raw);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-sys-color-primary)] hover:underline"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Edit all fields</span>
                  </button>
                )}
              </div>
            </div>

            {/* 1. Customer Name & Mobile */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                  1. Customer Contact *
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePasteContact}
                    className="min-h-[32px] px-2.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-semibold text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>Paste</span>
                  </button>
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
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    const val = e.target.value;
                    // Auto-split if user pastes "Name +91 98401 23456" straight into name box
                    if (!phone && val.replace(/\D/g, '').length >= 8) {
                      const parsed = parseContactPasteText(val);
                      if (parsed.phone) {
                        setCustomerName(parsed.name || val);
                        setPhone(parsed.phone);
                        return;
                      }
                    }
                    setCustomerName(val);
                  }}
                  placeholder="Customer Name"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm text-[var(--md-sys-color-on-surface)]"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 Mobile number"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm font-mono text-[var(--md-sys-color-on-surface)]"
                />
              </div>
            </div>

            {/* 2. Advance Received (1-Tap Chips) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="qb-advance-input" className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                  2. Advance Received (₹)
                </label>
                <span className="text-xs font-mono text-[var(--md-sys-color-on-surface-variant)]">
                  Bal: ₹{Math.max(0, (Number(selectedQuote.agreedRate) || 0) - (Number(advance) || 0)).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {advChoices.map((amt) => {
                  const active = Number(advance) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAdvance(String(amt))}
                      className={`min-h-[42px] px-3.5 rounded-full text-xs font-mono font-semibold border transition ${
                        active
                          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-transparent'
                          : 'bg-transparent text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'
                      }`}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  );
                })}
                <input
                  id="qb-advance-input"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={advance}
                  onChange={(e) => setAdvance(e.target.value)}
                  placeholder="Other"
                  className="w-24 min-h-[42px] px-3 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-xs font-mono font-semibold text-[var(--md-sys-color-on-surface)]"
                />
              </div>
            </div>

            {/* 3. Custom Pickup Map Pin (Optional) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                  3. Pickup Map Pin (Optional)
                </label>
                <button
                  type="button"
                  onClick={handlePastePin}
                  className="min-h-[32px] px-2.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-semibold text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Paste Pin</span>
                </button>
              </div>
              <input
                type="text"
                value={pickupMapUrl || pickupNote}
                onChange={(e) => {
                  const val = e.target.value;
                  const { mapUrl, cleanAddress, hasMap } = extractMapsPinFromText(val);
                  if (hasMap) {
                    setPickupMapUrl(mapUrl);
                    if (cleanAddress) setPickupNote(cleanAddress);
                  } else {
                    setPickupMapUrl('');
                    setPickupNote(val);
                  }
                }}
                placeholder="Paste Google Maps link or doorstep landmark"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-xs text-[var(--md-sys-color-on-surface)]"
              />
              {pickupMapUrl && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] text-[11px] font-medium">
                  <span className="flex items-center gap-1.5 truncate">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{pickupMapUrl}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickupMapUrl('')}
                    className="font-bold shrink-0 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleConfirm(false)}
                className="min-h-[48px] px-4 rounded-full bg-[var(--md-sys-color-surface-container-highest)] hover:brightness-105 text-[var(--md-sys-color-on-surface)] text-sm font-semibold transition"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => handleConfirm(true)}
                className="flex-1 min-h-[48px] px-4 rounded-full bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] text-sm font-semibold transition"
              >
                Confirm &amp; assign
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
