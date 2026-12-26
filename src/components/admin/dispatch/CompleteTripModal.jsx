import React, { useState, useEffect, useRef } from 'react';
import { X, CheckCircle2, Send, Copy, Check } from 'lucide-react';
import { computeTripClosingMath } from './dispatchStore.js';

function cleanDigits(raw) {
  return String(raw ?? '').replace(/[^\d]/g, '').slice(0, 6);
}

export default function CompleteTripModal({
  trip,
  onClose,
  onConfirmComplete,
  onSendCloseLink,
  onCopyCloseLink
}) {
  const dialogRef = useRef(null);
  const [tollCharges, setTollCharges] = useState('');
  const [parkingCharges, setParkingCharges] = useState('');
  const [otherExtras, setOtherExtras] = useState('');
  const [customerFuelAdvance, setCustomerFuelAdvance] = useState('');
  const [officeFuelAdvance, setOfficeFuelAdvance] = useState('');
  const [extraChargesNote, setExtraChargesNote] = useState('');
  const [paymentCollector, setPaymentCollector] = useState('Driver');
  const [driverSettledOffline, setDriverSettledOffline] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (trip) {
      if (!dlg.open) {
        try {
          dlg.showModal();
        } catch (_) {}
      }
      const m = computeTripClosingMath(trip);
      setTollCharges(m.tollCharges > 0 ? String(m.tollCharges) : '');
      setParkingCharges(m.parkingCharges > 0 ? String(m.parkingCharges) : '');
      setOtherExtras(m.otherExtras > 0 ? String(m.otherExtras) : '');
      setCustomerFuelAdvance(m.customerFuelAdvance > 0 ? String(m.customerFuelAdvance) : '');
      setOfficeFuelAdvance(m.officeFuelAdvance > 0 ? String(m.officeFuelAdvance) : '');
      setExtraChargesNote(trip.extraChargesNote || '');
      setPaymentCollector(trip.paymentCollector === 'Office' ? 'Office' : 'Driver');
      setDriverSettledOffline(Boolean(trip.driverSettledOffline || trip.commissionSettled));
      setCopied(false);
    } else if (dlg.open) {
      dlg.close();
    }
  }, [trip]);

  if (!trip) return null;

  const tollNum = Number(tollCharges) || 0;
  const parkingNum = Number(parkingCharges) || 0;
  const otherNum = Number(otherExtras) || 0;
  const custFuelNum = Number(customerFuelAdvance) || 0;
  const officeFuelNum = Number(officeFuelAdvance) || 0;

  const math = computeTripClosingMath(trip, {
    tollCharges: tollNum,
    parkingCharges: parkingNum,
    otherExtras: otherNum,
    customerFuelAdvance: custFuelNum,
    officeFuelAdvance: officeFuelNum,
    paymentCollector
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    onConfirmComplete({
      ...trip,
      manifestStatus: 'Completed',
      tollCharges: tollNum,
      parkingCharges: parkingNum,
      otherExtras: otherNum,
      extraCharges: math.totalExtras,
      customerFuelAdvance: custFuelNum,
      officeFuelAdvance: officeFuelNum,
      extraChargesNote: extraChargesNote.trim(),
      paymentCollector,
      closedBy: trip.closedBy || 'admin',
      driverCloseLocked: true,
      driverSettledOffline,
      commissionSettled: driverSettledOffline,
      driverSettledAt: driverSettledOffline ? trip.driverSettledAt || nowIso : '',
      commissionSettledAt: driverSettledOffline ? trip.driverSettledAt || nowIso : '',
      finalCollected: math.customerBalanceToCollect,
      balance: 0,
      completedAt: trip.completedAt || nowIso,
      updatedAt: nowIso
    });
  };

  const handleCopy = async () => {
    if (!onCopyCloseLink) return;
    const ok = await onCopyCloseLink(trip);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="close-trip-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="p-0 m-auto bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[28px] max-w-md w-[calc(100%-24px)] sm:w-full shadow-2xl max-h-[90dvh] overflow-y-auto text-[var(--md-sys-color-on-surface)]"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] pb-3">
          <div className="min-w-0">
            <h1 id="close-trip-dialog-title" className="font-semibold text-base text-[var(--md-sys-color-on-surface)]">
              Close customer trip
            </h1>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate">
              #{trip.id} · {trip.customerName} · {trip.driverName || 'Driver'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1-Tap Driver Link Option */}
        <div className="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--md-sys-color-on-surface)]">Let driver fill &amp; collect?</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSendCloseLink?.(trip)}
              className="min-h-[44px] px-4 bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send link</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[44px] px-3.5 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
              title="Copy Driver Close Link"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* 3-Box Customer Extras */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="adm-toll" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                Toll (₹)
              </label>
              <input
                id="adm-toll"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="next"
                placeholder="0"
                value={tollCharges}
                onChange={(e) => setTollCharges(cleanDigits(e.target.value))}
                className="w-full min-h-[48px] px-2.5 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
              />
            </div>
            <div>
              <label htmlFor="adm-parking" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                Parking (₹)
              </label>
              <input
                id="adm-parking"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="next"
                placeholder="0"
                value={parkingCharges}
                onChange={(e) => setParkingCharges(cleanDigits(e.target.value))}
                className="w-full min-h-[48px] px-2.5 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
              />
            </div>
            <div>
              <label htmlFor="adm-other" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                Other / Km (₹)
              </label>
              <input
                id="adm-other"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="next"
                placeholder="0"
                value={otherExtras}
                onChange={(e) => setOtherExtras(cleanDigits(e.target.value))}
                className="w-full min-h-[48px] px-2.5 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
              />
            </div>
          </div>

          {/* Customer Mid-Trip Fuel/Cash Paid to Driver */}
          <div>
            <label htmlFor="adm-cust-fuel" className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">
              Customer Paid Driver (Fuel / Cash on Trip ₹)
            </label>
            <input
              id="adm-cust-fuel"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              enterKeyHint="next"
              placeholder="0"
              value={customerFuelAdvance}
              onChange={(e) => setCustomerFuelAdvance(cleanDigits(e.target.value))}
              className="w-full min-h-[48px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
            />
            <p className="text-[11px] text-slate-500 dark:text-[#9AA0A6] mt-0.5">
              Deducted from customer&apos;s final balance (already collected by driver on the road).
            </p>
          </div>

          <input
            type="text"
            value={extraChargesNote}
            onChange={(e) => setExtraChargesNote(e.target.value)}
            placeholder="Note (optional, e.g. 20 extra km, temple parking)"
            className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl text-sm text-slate-900 dark:text-[#E3E3E3]"
          />

          {/* Payment Collector */}
          <fieldset className="space-y-1.5">
            <legend className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
              Who Collected Customer Balance?
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: 'Driver', label: 'Driver Collected (Cash / UPI)' },
                { value: 'Office', label: 'Office QR / UPI' }
              ].map((opt) => (
                <label
                  key={opt.value}
                  className={`min-h-[48px] px-2.5 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer text-center ${
                    paymentCollector === opt.value
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 dark:bg-[#242628] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
                  }`}
                >
                  <input
                    type="radio"
                    name="adminPaymentCollector"
                    value={opt.value}
                    checked={paymentCollector === opt.value}
                    onChange={() => setPaymentCollector(opt.value)}
                    className="sr-only"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Customer Bill Summary */}
          <div className="bg-slate-900 text-white rounded-xl p-3.5 text-xs space-y-1">
            <div className="flex justify-between text-slate-300">
              <span>Base Fare + Extras:</span>
              <span className="font-mono">
                ₹{math.baseFare.toLocaleString('en-IN')} + ₹{math.totalExtras.toLocaleString('en-IN')} = ₹
                {math.grossCustomerBill.toLocaleString('en-IN')}
              </span>
            </div>
            {math.bookingAdvance > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Less Booking Advance (Office):</span>
                <span className="font-mono">-₹{math.bookingAdvance.toLocaleString('en-IN')}</span>
              </div>
            )}
            {math.customerFuelAdvance > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Less Customer Fuel / Cash to Driver:</span>
                <span className="font-mono">-₹{math.customerFuelAdvance.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between items-center border-t border-slate-700 pt-2 mt-1">
              <span className="font-bold text-slate-200">Customer Balance to Collect:</span>
              <strong className="font-mono text-base text-white">
                ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
              </strong>
            </div>
          </div>

          {/* Internal Admin-Only Office Fuel Advance & Offline Driver Settlement */}
          <div className="bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl p-3 space-y-2.5">
            <div>
              <label htmlFor="adm-office-fuel" className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">
                Office Fuel Advance Given to Driver (₹) — Internal Only
              </label>
              <input
                id="adm-office-fuel"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="done"
                placeholder="0"
                value={officeFuelAdvance}
                onChange={(e) => setOfficeFuelAdvance(cleanDigits(e.target.value))}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
              />
              <p className="text-[11px] text-slate-500 dark:text-[#9AA0A6] mt-0.5">
                Does not change customer bill. Noted for offline driver settlement (Driver total cash: ₹
                {math.totalCashWithDriver.toLocaleString('en-IN')}).
              </p>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-[#C4C7C5] cursor-pointer">
              <input
                type="checkbox"
                checked={driverSettledOffline}
                onChange={(e) => setDriverSettledOffline(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-700"
              />
              <span>Driver already settled offline (leave unchecked to settle later)</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-[#C4C7C5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-1 sm:flex-none px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Close Customer Trip</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
