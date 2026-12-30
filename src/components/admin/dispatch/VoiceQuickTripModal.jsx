import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Mic,
  MicOff,
  CheckCircle2,
  MessageCircle,
  Sparkles,
  RotateCcw
} from 'lucide-react';
import {
  parseVoiceCallNote,
  buildQuickAdvanceRequestWA
} from '../../../utils/voiceTripParser.js';
import {
  getTodayIsoIST,
  addDaysToIsoDate,
  normalizePhoneNumber,
  buildWhatsAppUrl
} from '../../../utils/adminBookingHelper.js';
import {
  TRIP_CATEGORY,
  getStandardAdvanceForVehicle,
  buildCanonicalRouteString
} from '../../../utils/tripSchema.js';

const QUICK_VEHICLES = [
  'Swift Dzire (Sedan)',
  'Maruti Ertiga',
  'Toyota Innova',
  'Innova Crysta',
  'Tempo Traveller (12 Seats)',
  'Tempo Traveller (17 Seats)',
  'Force Urbania (16 Seats)'
];

export default function VoiceQuickTripModal({
  isOpen,
  autoStartMic = false,
  onClose,
  onSaveTrip,
  showToast
}) {
  const dialogRef = useRef(null);
  const recognitionRef = useRef(null);
  const textareaRef = useRef(null);

  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  // Editable parsed fields (auto-filled from voice/text, user can tweak any field in 1 tap)
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('Chennai');
  const [dropLocation, setDropLocation] = useState('');
  const [pickupDate, setPickupDate] = useState(() => addDaysToIsoDate(getTodayIsoIST(0), 1));
  const [pickupTime, setPickupTime] = useState('06:00 AM');
  const [days, setDays] = useState(1);
  const [vehicle, setVehicle] = useState('Swift Dzire (Sedan)');
  const [tripCategory, setTripCategory] = useState(TRIP_CATEGORY.OUTSTATION);
  const [agreedRate, setAgreedRate] = useState('');
  const [advancePaid, setAdvancePaid] = useState(false);
  const [manualEdits, setManualEdits] = useState({});

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      setSpeechSupported(Boolean(SR));
    }
  }, []);

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch (_) {}
    recognitionRef.current = null;
    setIsListening(false);
    setInterimText('');
  };

  const startListening = () => {
    if (typeof window === 'undefined') return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showToast?.('Tap the text box and use your Android keyboard mic.', 'error');
      textareaRef.current?.focus();
      return;
    }

    stopListening();
    try {
      const rec = new SR();
      rec.lang = 'en-IN';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onstart = () => {
        setIsListening(true);
      };

      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalChunk += `${piece} `;
          } else {
            interimChunk += piece;
          }
        }
        if (finalChunk.trim()) {
          setTranscript((prev) => `${prev ? `${prev.trim()} ` : ''}${finalChunk.trim()}`);
        }
        setInterimText(interimChunk);
      };

      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          showToast?.('Allow mic permission in Chrome, or use keyboard mic.', 'error');
        }
        setIsListening(false);
        setInterimText('');
      };

      rec.onend = () => {
        setIsListening(false);
        setInterimText('');
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (_) {
      setIsListening(false);
      showToast?.('Could not start mic — use Android keyboard mic.', 'error');
    }
  };

  // Native <dialog> open/close + auto-start mic on Android
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (isOpen) {
      if (!dlg.open) {
        try {
          dlg.showModal();
        } catch (_) {}
      }
      if (autoStartMic) {
        const t = setTimeout(() => startListening(), 150);
        return () => clearTimeout(t);
      }
    } else {
      stopListening();
      if (dlg.open) {
        try {
          dlg.close();
        } catch (_) {}
      }
    }
  }, [isOpen, autoStartMic]);

  useEffect(() => () => stopListening(), []);

  // Re-parse live whenever spoken/typed text changes (preserving any field the user manually edited)
  const combinedRaw = `${transcript}${interimText ? ` ${interimText}` : ''}`.trim();
  useEffect(() => {
    if (!combinedRaw) return;
    const p = parseVoiceCallNote(combinedRaw);
    if (!manualEdits.customerName && p.customerName) setCustomerName(p.customerName);
    if (!manualEdits.phone && p.phone) setPhone(p.phone);
    if (!manualEdits.pickupLocation && p.pickupLocation) setPickupLocation(p.pickupLocation);
    if (!manualEdits.dropLocation && p.dropLocation) setDropLocation(p.dropLocation);
    if (!manualEdits.pickupDate && p.pickupDate) setPickupDate(p.pickupDate);
    if (!manualEdits.pickupTime && p.pickupTime) setPickupTime(p.pickupTime);
    if (!manualEdits.days && p.days) setDays(p.days);
    if (!manualEdits.vehicle && p.vehicle) setVehicle(p.vehicle);
    if (!manualEdits.tripCategory && p.tripCategory) setTripCategory(p.tripCategory);
    if (!manualEdits.agreedRate && p.agreedRate > 0) setAgreedRate(String(p.agreedRate));
    if (!manualEdits.advancePaid) setAdvancePaid(Boolean(p.advancePaid));
  }, [combinedRaw]);

  const suggestedAdvance = useMemo(() => getStandardAdvanceForVehicle(vehicle), [vehicle]);

  const resetAll = () => {
    stopListening();
    setTranscript('');
    setInterimText('');
    setCustomerName('');
    setPhone('');
    setPickupLocation('Chennai');
    setDropLocation('');
    setPickupDate(addDaysToIsoDate(getTodayIsoIST(0), 1));
    setPickupTime('06:00 AM');
    setDays(1);
    setVehicle('Swift Dzire (Sedan)');
    setTripCategory(TRIP_CATEGORY.OUTSTATION);
    setAgreedRate('');
    setAdvancePaid(false);
    setManualEdits({});
  };

  const buildTripObject = () => {
    const cleanPhone = normalizePhoneNumber(phone);
    const numDays = Math.max(1, Number(days) || 1);
    const returnDate = numDays > 1 ? addDaysToIsoDate(pickupDate, numDays - 1) : pickupDate;
    const fareNum = Math.max(0, parseInt(String(agreedRate || '').replace(/[^\d]/g, ''), 10) || 0);
    const advNum = advancePaid ? suggestedAdvance : 0;
    const id = `KT-${String(Date.now()).slice(-5)}`;

    return {
      id,
      customerName: customerName.trim() || (cleanPhone ? `Customer (${cleanPhone.slice(-4)})` : 'Call Enquiry'),
      phone: cleanPhone,
      pickupDate,
      returnDate,
      pickupTime: pickupTime.trim() || '06:00 AM',
      days: numDays,
      pickupLocation: pickupLocation.trim() || 'Chennai',
      dropLocation: dropLocation.trim() || 'Outstation',
      route: buildCanonicalRouteString({
        pickupLocation: pickupLocation.trim() || 'Chennai',
        dropLocation: dropLocation.trim() || 'Outstation',
        tripCategory
      }),
      vehicle,
      tripCategory,
      agreedRate: fareNum,
      quotedFare: fareNum,
      suggestedAdvance,
      advance: advNum,
      manifestStatus: advancePaid ? 'Confirmed' : 'Quotation',
      notes: combinedRaw ? `Call note: ${combinedRaw}` : '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  };

  const handleSave = (openAdvanceWA = false) => {
    stopListening();
    if (!dropLocation.trim() && !combinedRaw) {
      showToast?.('Speak or enter at least a destination or call note.', 'error');
      return;
    }
    const trip = buildTripObject();
    onSaveTrip?.(trip);

    if (openAdvanceWA) {
      const msg = buildQuickAdvanceRequestWA(trip);
      if (trip.phone) {
        window.open(buildWhatsAppUrl(trip.phone, msg), '_blank', 'noopener,noreferrer');
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
      }
    }

    resetAll();
    onClose?.();
  };

  const markManual = (field) => setManualEdits((prev) => ({ ...prev, [field]: true }));

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      onClose={() => {
        stopListening();
        onClose?.();
      }}
      className="m3-centered-dialog w-[min(460px,calc(100vw-24px))] max-h-[90dvh] rounded-[28px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] shadow-[0_24px_60px_rgba(0,0,0,0.4)] text-[var(--md-sys-color-on-surface)] overflow-hidden p-0"
    >
      <div className="flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-5 h-5 text-[var(--md-sys-color-primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-semibold text-[16px] leading-snug truncate">
                5-Sec Voice Call Capture
              </h2>
              <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                Speak after a call — auto-fills trip &amp; WhatsApp advance
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {combinedRaw && (
              <button
                type="button"
                onClick={resetAll}
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center transition"
                title="Clear"
                aria-label="Clear voice note"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopListening();
                onClose?.();
              }}
              className="min-h-[44px] min-w-[44px] -mr-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center transition"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* Big Fat-Thumb Mic Control + Live Transcript */}
          <div className="flex items-stretch gap-2.5">
            <button
              type="button"
              onClick={isListening ? stopListening : startListening}
              className={`min-h-[64px] w-[72px] shrink-0 rounded-2xl flex flex-col items-center justify-center gap-1 font-semibold text-[11px] transition active:scale-95 ${
                isListening
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] ring-4 ring-[var(--md-sys-color-primary)]/25 animate-pulse'
                  : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] hover:brightness-105'
              }`}
              aria-label={isListening ? 'Stop listening' : 'Start voice capture'}
            >
              {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
              <span>{isListening ? 'Stop' : 'Speak'}</span>
            </button>

            <textarea
              ref={textareaRef}
              rows={3}
              value={combinedRaw}
              onChange={(e) => {
                setTranscript(e.target.value);
                setInterimText('');
              }}
              placeholder={
                speechSupported
                  ? 'Tap Speak and say: "Ramesh 98401xxxxx tomorrow 5am Velachery to Tirupati Innova 1 day 8500"'
                  : 'Tap here & use Android keyboard mic: "Ramesh 98401xxxxx tomorrow 5am Velachery to Tirupati Innova 8500"'
              }
              className="flex-1 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)] resize-none"
            />
          </div>

          {/* Instant Parsed Fields Grid (Editable in 1 tap) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Customer Name
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  markManual('customerName');
                  setCustomerName(e.target.value);
                }}
                placeholder="Caller name"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Phone (10 digits)
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => {
                  markManual('phone');
                  setPhone(e.target.value);
                }}
                placeholder="98401 XXXXX"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Pickup
              </label>
              <input
                type="text"
                value={pickupLocation}
                onChange={(e) => {
                  markManual('pickupLocation');
                  setPickupLocation(e.target.value);
                }}
                placeholder="e.g. Velachery"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Drop / Destination
              </label>
              <input
                type="text"
                value={dropLocation}
                onChange={(e) => {
                  markManual('dropLocation');
                  setDropLocation(e.target.value);
                }}
                placeholder="e.g. Tirupati"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Date
              </label>
              <input
                type="date"
                value={pickupDate}
                onChange={(e) => {
                  markManual('pickupDate');
                  setPickupDate(e.target.value);
                }}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                  Time
                </label>
                <input
                  type="text"
                  value={pickupTime}
                  onChange={(e) => {
                    markManual('pickupTime');
                    setPickupTime(e.target.value);
                  }}
                  placeholder="06:00 AM"
                  className="w-full min-h-[42px] px-2.5 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                  Days
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={days}
                  onChange={(e) => {
                    markManual('days');
                    setDays(Math.max(1, Number(e.target.value) || 1));
                  }}
                  className="w-full min-h-[42px] px-2.5 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Vehicle
              </label>
              <select
                value={vehicle}
                onChange={(e) => {
                  markManual('vehicle');
                  setVehicle(e.target.value);
                }}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              >
                {QUICK_VEHICLES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Fare (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={agreedRate}
                onChange={(e) => {
                  markManual('agreedRate');
                  setAgreedRate(e.target.value);
                }}
                placeholder="e.g. 8500"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              />
            </div>
          </div>

          {/* Advance Status Toggle Pill */}
          <button
            type="button"
            onClick={() => {
              markManual('advancePaid');
              setAdvancePaid((v) => !v);
            }}
            className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition ${
              advancePaid
                ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-transparent'
                : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
            }`}
          >
            <span>
              {advancePaid
                ? `Advance ₹${suggestedAdvance.toLocaleString('en-IN')} Paid (Confirmed)`
                : `Advance Pending (₹${suggestedAdvance.toLocaleString('en-IN')} via UPI)`}
            </span>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* Bottom 1-Tap Action Bar */}
        <div className="p-4 pt-3 border-t border-[var(--md-sys-color-outline-variant)] flex flex-col gap-2">
          {!advancePaid ? (
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="w-full min-h-[48px] px-4 rounded-full bg-[var(--md-sys-color-primary)] hover:brightness-105 text-[var(--md-sys-color-on-primary)] text-sm font-semibold flex items-center justify-center gap-2 transition active:scale-[0.985]"
            >
              <MessageCircle className="w-[18px] h-[18px] shrink-0" />
              <span>Save &amp; Ask ₹{suggestedAdvance.toLocaleString('en-IN')} Advance (WA)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="w-full min-h-[48px] px-4 rounded-full bg-[var(--md-sys-color-primary)] hover:brightness-105 text-[var(--md-sys-color-on-primary)] text-sm font-semibold flex items-center justify-center gap-2 transition active:scale-[0.985]"
            >
              <CheckCircle2 className="w-[18px] h-[18px] shrink-0" />
              <span>Save Confirmed Booking</span>
            </button>
          )}

          {!advancePaid && (
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="w-full min-h-[44px] px-4 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] text-sm font-medium transition"
            >
              Save to Pending Quotes Only
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
