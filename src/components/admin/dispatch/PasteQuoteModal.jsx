import React, { useState, useEffect } from 'react';
import { X, ClipboardPaste, CheckCircle2 } from 'lucide-react';
import ContactPickerControl from '../ContactPickerControl.jsx';
import CustomerOfferControl from './CustomerOfferControl.jsx';
import {
  parseWhatsAppBookingText,
  getTodayIsoIST,
  normalizePhoneNumber,
  computeTripDays,
  computeCustomerDiscount,
  findLastCustomerOffer
} from '../../../utils/adminBookingHelper.js';
import { ALL_STANDARDIZED_MODELS } from '../../../data/chennaiFleetStandards.js';

export default function PasteQuoteModal({
  isOpen,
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
  const [pickupTime, setPickupTime] = useState('06:00 AM');
  const [vehicle, setVehicle] = useState('');
  const [tripCategory, setTripCategory] = useState('Outstation Round Trip');
  const [pickupLocation, setPickupLocation] = useState('Chennai');
  const [dropLocation, setDropLocation] = useState('');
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
  const [includedKm, setIncludedKm] = useState('');
  const [extraKmRate, setExtraKmRate] = useState('');
  const [tollPolicy, setTollPolicy] = useState('Extra at Actuals');
  const [manifestStatus, setManifestStatus] = useState('Confirmed');
  const [notes, setNotes] = useState('');
  const [quoteRef, setQuoteRef] = useState('');
  const [extraTerms, setExtraTerms] = useState({});
  const [formError, setFormError] = useState('');

  // Reset form every time modal opens so previous customer data never leaks
  useEffect(() => {
    if (!isOpen) return;
    setRawText('');
    setCustomerName('');
    setPhone('');
    setPickupDate(getTodayIsoIST());
    setReturnDate('');
    setPickupTime('06:00 AM');
    setVehicle('');
    setTripCategory('Outstation Round Trip');
    setPickupLocation('Chennai');
    setDropLocation('');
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
    setIncludedKm('');
    setExtraKmRate('');
    setTollPolicy('Extra at Actuals');
    setManifestStatus('Confirmed');
    setNotes('');
    setQuoteRef('');
    setExtraTerms({});
    setFormError('');
  }, [isOpen]);

  if (!isOpen) return null;

  const applyParsedText = (text) => {
    setRawText(text);
    setFormError('');
    if (!text.trim()) {
      setPickupDate(getTodayIsoIST());
      setReturnDate('');
      setPickupTime('06:00 AM');
      setVehicle('');
      setTripCategory('Outstation Round Trip');
      setPickupLocation('Chennai');
      setDropLocation('');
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
      setIncludedKm('');
      setExtraKmRate('');
      setTollPolicy('Extra at Actuals');
      setQuoteRef('');
      setExtraTerms({});
      return;
    }
    const res = parseWhatsAppBookingText(text);
    const p = res?.parsed || res || {};

    // Cleanly reset quote-derived fields so stale values from an earlier paste never leak in
    setPickupDate(p.pickupDate || getTodayIsoIST());
    setReturnDate(p.returnDate || '');
    setPickupTime(p.pickupTime || '06:00 AM');
    setVehicle(p.vehicle || '');
    setTripCategory(p.tripCategory || 'Outstation Round Trip');
    setPickupLocation(p.pickupLocation || 'Chennai');
    setDropLocation(p.dropLocation || '');
    setAgreedRate(p.agreedRate ? String(p.agreedRate) : '');
    setQuotedFare(p.agreedRate ? String(p.agreedRate) : '');
    setOffer({
      discountType: 'none',
      discountValue: 0,
      discountKm: 0,
      discountAmount: 0,
      discountLabel: ''
    });
    const advVal = p.advance ?? p.suggestedAdvance;
    setAdvance(advVal !== undefined && advVal !== '' ? String(advVal) : '');
    setIncludedKm(p.includedKm ? String(p.includedKm) : '');
    setExtraKmRate(p.extraKmRate ? String(p.extraKmRate) : '');
    setTollPolicy(p.tollPolicy || 'Extra at Actuals');
    setQuoteRef(p.quoteRef || '');
    if (p.customerName) setCustomerName(p.customerName);
    if (p.phone) setPhone(p.phone);
    if (p.notes) setNotes(p.notes);
    setExtraTerms({
      ...(p.driverBata ? { driverBata: p.driverBata } : {}),
      ...(p.statePermit ? { statePermit: p.statePermit } : {}),
      ...(p.driverName ? { driverName: p.driverName } : {}),
      ...(p.driverPhone ? { driverPhone: p.driverPhone } : {}),
      ...(p.dayPlan ? { dayPlan: p.dayPlan } : {})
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
    const fareNum = Number(agreedRate) || 0;
    if (agreedRate === '' || fareNum <= 0) {
      setFormError('Enter Final Agreed Fare (₹).');
      return;
    }
    const advNum = Number(advance) || 0;
    const cleanPhone = normalizePhoneNumber(phone) || phone.trim();
    const days = returnDate && pickupDate ? computeTripDays(pickupDate, returnDate) : 1;
    const finalDrop = dropLocation.trim() || tripCategory.trim() || 'Outstation';

    onSaveTrip({
      id: quoteRef || `KT-${Date.now().toString().slice(-6)}`,
      quoteRef: quoteRef || '',
      customerName: customerName.trim() || 'Customer',
      phone: cleanPhone,
      pickupDate: pickupDate || getTodayIsoIST(),
      returnDate: returnDate || '',
      days,
      pickupTime: pickupTime.trim() || '06:00 AM',
      vehicle: vehicle.trim(),
      tripCategory: tripCategory.trim() || 'Outstation',
      pickupLocation: pickupLocation.trim() || 'Chennai',
      dropLocation: finalDrop,
      route: `${pickupLocation.trim() || 'Chennai'} -> ${finalDrop}`,
      agreedRate: fareNum,
      quotedFare: offer.discountAmount > 0 ? Number(quotedFare) || fareNum + offer.discountAmount : 0,
      discountType: offer.discountAmount > 0 ? offer.discountType : 'none',
      discountValue: offer.discountAmount > 0 ? Number(offer.discountValue) || 0 : 0,
      discountKm: offer.discountAmount > 0 ? Number(offer.discountKm) || 0 : 0,
      discountAmount: offer.discountAmount > 0 ? Number(offer.discountAmount) || 0 : 0,
      discountLabel: offer.discountAmount > 0 ? offer.discountLabel || '' : '',
      advance: advNum,
      balance: Math.max(0, fareNum - advNum),
      includedKm: Number(includedKm) || 0,
      extraKmRate: Number(extraKmRate) || 0,
      tollPolicy: tollPolicy || 'Extra at Actuals',
      manifestStatus,
      commissionPct: '',
      ...extraTerms,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    onClose();
  };

  const fareNum = Number(agreedRate) || 0;
  const advNum = Number(advance) || 0;
  const balancePreview = Math.max(0, fareNum - advNum);

  return (
    <div
      data-hide-contact-dock
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 pb-safe max-w-lg w-full shadow-2xl space-y-3.5 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div>
            <h3 className="font-bold text-base text-slate-900">Paste WhatsApp Quotation</h3>
            <p className="text-[11px] text-slate-500">Paste customer quote, verify fare &amp; advance, save directly.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-bold uppercase text-slate-600">WhatsApp Quote Text</label>
            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold flex items-center gap-1.5"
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
            className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 focus:outline-none focus:border-blue-500"
          />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-slate-600">Customer Name *</label>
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
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Customer Mobile</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 / International mobile"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pickup Date *</label>
              <input
                type="date"
                required
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pickup Time</label>
              <input
                type="text"
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                placeholder="06:00 AM"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Vehicle *</label>
              <input
                type="text"
                required
                list="clean-paste-vehicle-list"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
                placeholder="e.g. Swift Dzire / 25-Seater Mini Bus AC"
                className={`w-full min-h-[44px] px-3 py-2 bg-white border rounded-xl text-xs font-medium ${
                  rawText.trim() && !vehicle.trim()
                    ? 'border-amber-500 ring-2 ring-amber-200'
                    : 'border-slate-300'
                }`}
              />
              {rawText.trim() && !vehicle.trim() && (
                <p className="mt-1 text-[10px] font-semibold text-amber-700">
                  Vehicle not detected in quote — enter manually.
                </p>
              )}
              <datalist id="clean-paste-vehicle-list">
                {ALL_STANDARDIZED_MODELS.map((m) => (
                  <option key={m.model} value={m.model} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Return Date (if multi-day)</label>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pickup Location</label>
              <input
                type="text"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                placeholder="Chennai"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Drop / Destination *</label>
              <input
                type="text"
                required
                value={dropLocation}
                onChange={(e) => setDropLocation(e.target.value)}
                placeholder="e.g. Tirupati / Pondicherry"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Final Agreed Fare (₹) *</label>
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
                placeholder="e.g. 5500"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Advance Received (₹)</label>
              <input
                type="number"
                min="0"
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
                placeholder="0"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Included KM</label>
              <input
                type="number"
                min="0"
                value={includedKm}
                onChange={(e) => setIncludedKm(e.target.value)}
                placeholder="e.g. 390"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-medium"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Extra KM (₹/km)</label>
              <input
                type="number"
                min="0"
                value={extraKmRate}
                onChange={(e) => setExtraKmRate(e.target.value)}
                placeholder="e.g. 14"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-medium"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Toll Policy</label>
              <select
                value={tollPolicy}
                onChange={(e) => setTollPolicy(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800"
              >
                <option value="Extra at Actuals">Toll &amp; Parking Extra</option>
                <option value="Toll Included, Parking Extra">Toll Included, Parking Extra</option>
                <option value="All-Inclusive">All-Inclusive</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
            <span className="text-slate-600 font-medium">
              Balance: <strong className="font-mono text-slate-900">₹{balancePreview.toLocaleString('en-IN')}</strong>
            </span>
            <select
              value={manifestStatus}
              onChange={(e) => setManifestStatus(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800"
            >
              <option value="Confirmed">Save to 2. Confirmed</option>
              <option value="Quotation">Save to 1. Quotation</option>
            </select>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes (e.g. Hindi speaking driver, toll extra)..."
            className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
          />

          {formError && (
            <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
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
