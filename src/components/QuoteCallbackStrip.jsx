import React, { useState, useId, useEffect, useRef } from 'react';
import { PhoneCall, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';

const SESSION_PHONE_KEY = 'kt_callback_phone_v1';

/**
 * Low-friction lead capture strip rendered right below the primary WhatsApp CTA
 * on BookingEngine fare results. Follows RULES.md M3 tonal button hierarchy
 * (so "Confirm on WhatsApp" stays the single high-emphasis primary CTA) and
 * modern accessible form validation (validate on blur/submit, clear on input).
 */
export default function QuoteCallbackStrip({
  quoteRefId = '',
  tripType = '',
  pickup = '',
  drop = '',
  vehicle = '',
  distanceKm = 'N/A',
  estimatedFare = 0,
  meta = {},
}) {
  const inputId = useId();
  const errorId = useId();
  const headingId = useId();
  const inputRef = useRef(null);

  const [phoneDigits, setPhoneDigits] = useState(() => {
    try {
      return window.sessionStorage?.getItem(SESSION_PHONE_KEY) || '';
    } catch (_) {
      return '';
    }
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedQuoteKey, setSubmittedQuoteKey] = useState('');

  // Key per quote + vehicle + fare so if user switches to a different trip they can request again if needed,
  // while preventing accidental double-submit on the same quote.
  const currentQuoteKey = `${quoteRefId}|${pickup}|${drop}|${vehicle}|${estimatedFare}`;
  const isConfirmed = submittedQuoteKey !== '' && submittedQuoteKey === currentQuoteKey;

  useEffect(() => {
    // Clear stale error when quote context changes
    setErrorMsg('');
  }, [currentQuoteKey]);

  const sanitizeIndianMobile = (raw) => {
    let digits = String(raw || '').replace(/\D/g, '');
    if (digits.length > 10 && digits.startsWith('91')) {
      digits = digits.slice(2);
    }
    if (digits.length > 10 && digits.startsWith('0')) {
      digits = digits.slice(1);
    }
    return digits.slice(0, 10);
  };

  const validateDigits = (digits) => {
    if (!digits) return 'Enter your 10-digit mobile number.';
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return 'Enter a valid 10-digit Indian mobile number.';
    }
    return '';
  };

  const handleChange = (e) => {
    const cleaned = sanitizeIndianMobile(e.target.value);
    setPhoneDigits(cleaned);
    if (errorMsg) {
      setErrorMsg('');
    }
  };

  const handleBlur = () => {
    if (!phoneDigits) return;
    const err = validateDigits(phoneDigits);
    if (err) setErrorMsg(err);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || isConfirmed) return;

    const err = validateDigits(phoneDigits);
    if (err) {
      setErrorMsg(err);
      inputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    const fullPhone = `+91${phoneDigits}`;
    try {
      window.sessionStorage?.setItem(SESSION_PHONE_KEY, phoneDigits);
    } catch (_) {}

    const attr =
      typeof window !== 'undefined' && typeof window.getKtAttribution === 'function'
        ? window.getKtAttribution()
        : {};

    const nowIst = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const isoDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const payload = {
      calculatorEngine: 'Kalidass Unified Booking Engine',
      leadType: 'callback',
      quoteId: quoteRefId || undefined,
      sourcePage: typeof window !== 'undefined' ? window.location.pathname || '/' : '/',
      timestamp: nowIst,
      tripType: tripType || 'Outstation',
      pickup: pickup || 'Chennai',
      drop: drop || 'N/A',
      vehicle: vehicle || 'Cab',
      distanceKm: distanceKm || 'N/A',
      estimatedFare: Number(estimatedFare) || 0,
      phone: fullPhone,
      status: 'Callback Requested',
      meta: {
        ...meta,
        quoteRefId: quoteRefId || meta?.quoteRefId || '',
        phone: fullPhone,
        isoDate,
        utm_source: attr.utm_source || '',
        utm_medium: attr.utm_medium || '',
        utm_campaign: attr.utm_campaign || '',
        utm_term: attr.utm_term || '',
        gclid: attr.gclid || attr.wbraid || attr.gbraid || '',
        has_gclid: Boolean(attr.gclid || attr.wbraid || attr.gbraid),
        landingPage: attr.landingPage || (typeof window !== 'undefined' ? window.location.pathname || '/' : '/'),
      },
    };

    try {
      const res = await fetch('/api/record-calculation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      });

      if (!res.ok) {
        throw new Error('Request failed');
      }

      setSubmittedQuoteKey(currentQuoteKey);

      if (typeof window !== 'undefined' && typeof window.clarity === 'function') {
        if (attr.utm_campaign) window.clarity('set', 'utm_campaign', attr.utm_campaign);
        if (attr.utm_term) window.clarity('set', 'utm_term', attr.utm_term);
        window.clarity('set', 'last_activity', 'Callback Requested');
      }
    } catch (_) {
      setErrorMsg('Could not send right now. Please try again or call +91 89395 39211.');
    } finally {
      setSubmitting(false);
    }
  };

  if (isConfirmed) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mt-2 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3.5 py-3 flex items-start gap-2.5"
      >
        <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-emerald-950 dark:text-emerald-100 leading-snug">
            Got it — our Dispatch Desk will message/call you shortly
          </p>
          <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300 mt-0.5">
            Quote saved for +91 {phoneDigits.slice(0, 5)} {phoneDigits.slice(5)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={headingId}
      className="mt-2 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 space-y-2"
    >
      <div className="flex items-start gap-2">
        <PhoneCall className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
        <label
          id={headingId}
          htmlFor={inputId}
          className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug cursor-pointer"
        >
          Not ready to chat? Get this quote on WhatsApp or a quick callback
        </label>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div
          className={`flex items-center flex-1 min-h-[48px] rounded-xl bg-white dark:bg-slate-900 border transition-colors ${
            errorMsg
              ? 'border-red-500 ring-2 ring-red-500/20'
              : 'border-slate-300 dark:border-slate-600 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20'
          }`}
        >
          <span
            className="pl-3 pr-2 text-sm font-bold text-slate-600 dark:text-slate-300 select-none border-r border-slate-200 dark:border-slate-700"
            aria-hidden="true"
          >
            +91
          </span>
          <input
            ref={inputRef}
            id={inputId}
            name="callback_phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            enterKeyHint="send"
            maxLength={10}
            required
            value={phoneDigits}
            onChange={handleChange}
            onBlur={handleBlur}
            aria-invalid={errorMsg ? 'true' : 'false'}
            aria-describedby={errorMsg ? errorId : undefined}
            placeholder="10-digit mobile number"
            className="w-full min-h-[46px] px-2.5 bg-transparent text-base sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 active:bg-blue-200/80 dark:bg-blue-950/60 dark:hover:bg-blue-900/70 text-blue-900 dark:text-blue-100 border border-blue-200 dark:border-blue-800 font-bold text-xs sm:text-sm whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-600"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Sending...</span>
            </>
          ) : (
            <span>Send Quote / Call Me</span>
          )}
        </button>
      </div>

      {errorMsg && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-semibold text-red-700 dark:text-red-400 flex items-center gap-1.5"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
      )}
    </form>
  );
}
