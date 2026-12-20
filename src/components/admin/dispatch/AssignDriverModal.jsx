import React, { useState, useEffect } from 'react';
import { X, Plus, CheckCircle2, Phone, MessageCircle } from 'lucide-react';
import ContactPickerControl from '../ContactPickerControl.jsx';
import { formatIndianPlateNumber, normalizeVehicleCategory } from '../../../data/chennaiFleetStandards.js';
import {
  buildWhatsAppUrl,
  buildTripScheduleLine,
  formatTollSuffix,
  isLocalPackageTrip,
  formatTripRouteDisplay,
  splitPickupAndMap
} from '../../../utils/adminBookingHelper.js';
import { computeTripClosingMath } from './dispatchStore.js';

export default function AssignDriverModal({
  trip,
  drivers,
  onClose,
  onAssign,
  onSaveNewDriverAndAssign,
  savedContacts,
  onImportedContactsChange,
  showToast
}) {
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [officeFuelAdvance, setOfficeFuelAdvance] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('ALL');
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newVehicle, setNewVehicle] = useState('');
  const [newPlate, setNewPlate] = useState('');

  useEffect(() => {
    if (!trip) return;
    setDriverName(trip.driverName || '');
    setDriverPhone(trip.driverPhone || '');
    setVehicleNumber(trip.vehicleNumber || '');
    setOfficeFuelAdvance(Number(trip.officeFuelAdvance) > 0 ? String(trip.officeFuelAdvance) : '');
    setSearchQuery('');
    setVehicleFilter('ALL');
    setShowQuickAdd(false);
    setNewName('');
    setNewPhone('');
    setNewVehicle(trip.vehicle || 'Swift Dzire');
    setNewPlate('');
  }, [trip]);

  if (!trip) return null;

  const isChanging = Boolean(String(trip.driverName || '').trim());
  const math = computeTripClosingMath(trip, { officeFuelAdvance: Number(officeFuelAdvance) || 0 });

  const filteredDrivers = (drivers || []).filter((d) => {
    const cat = d.category || normalizeVehicleCategory(d.vehicle || '');
    if (vehicleFilter !== 'ALL' && cat !== vehicleFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${d.name || ''} ${d.phone || ''} ${d.plate || ''} ${d.vehicle || ''} ${d.area || ''} ${d.pincode || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handlePasteDriverText = (txt) => {
    if (!txt.trim()) return;
    const phoneMatch = txt.match(/(?:\+?91[\s-]?)?([6-9]\d{9})/);
    const plateMatch = txt.match(/\b([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{3,4})\b/i);
    if (phoneMatch) setNewPhone(phoneMatch[1]);
    if (plateMatch) setNewPlate(formatIndianPlateNumber(plateMatch[1]));
    let namePart = txt;
    if (phoneMatch) namePart = namePart.replace(phoneMatch[0], '');
    if (plateMatch) namePart = namePart.replace(plateMatch[0], '');
    namePart = namePart.replace(/[-:|,]+/g, ' ').trim();
    if (namePart) setNewName(namePart);
  };

  const handleQuickAddSubmit = (e) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanPhone = newPhone.replace(/\D/g, '').slice(-10);
    if (!cleanName || cleanPhone.length < 10) {
      showToast?.('Enter Driver Name and 10-digit Mobile.', 'error');
      return;
    }
    const cleanPlate = formatIndianPlateNumber(newPlate) || newPlate.trim().toUpperCase();
    onSaveNewDriverAndAssign({
      name: cleanName,
      phone: cleanPhone,
      vehicle: newVehicle.trim() || trip.vehicle || 'Swift Dzire',
      plate: cleanPlate,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    });
  };

  const handleSendWaOffer = (d) => {
    const offerMath = computeTripClosingMath(trip);
    const bal = offerMath.customerBalanceToCollect;
    const driverMeta = [d.vehicle, d.plate].filter(Boolean).join(' - ');
    const schedLine = buildTripScheduleLine(trip) || `${trip.pickupDate || 'Today'} @ ${trip.pickupTime || 'ASAP'}`;
    const { pickupText } = splitPickupAndMap(trip.pickupLocation, trip.pickupMapUrl);
    const isLocal = isLocalPackageTrip(trip);
    const lines = [
      `*KALIDASS TRAVELS — DUTY CHECK*`,
      `Namaskaram ${d.name}${driverMeta ? ` (${driverMeta})` : ''},`,
      `Are you available?`,
      ``,
      `Date & Time: ${schedLine}`,
      isLocal
        ? formatTripRouteDisplay(trip)
        : `Route: ${formatTripRouteDisplay(trip)}`,
      `Pickup: ${pickupText}`,
      `Collect: *₹${bal.toLocaleString('en-IN')}${formatTollSuffix(trip.tollPolicy)}*`,
      ``,
      `Reply YES to confirm.`
    ];
    window.open(buildWhatsAppUrl(d.phone, lines.join('\n')), '_blank', 'noopener,noreferrer');
  };

  const handleConfirmManual = (e) => {
    e.preventDefault();
    if (!driverName.trim()) {
      showToast?.('Please enter or select a driver.', 'error');
      return;
    }
    const cleanPlate = formatIndianPlateNumber(vehicleNumber) || vehicleNumber.trim().toUpperCase();
    onAssign({
      driverName: driverName.trim(),
      driverPhone: driverPhone.replace(/\D/g, '').slice(-10) || driverPhone.trim(),
      vehicleNumber: cleanPlate,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 pb-safe max-w-2xl w-full shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                #{trip.id}
              </span>
              <h3 className="font-bold text-base text-slate-900">
                {isChanging ? 'Change / Swap Driver' : 'Assign Driver & Cab'}
              </h3>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              <strong>{trip.customerName}</strong> • {trip.vehicle} • {trip.pickupDate} @ {trip.pickupTime}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1-Tap Phone Contact + Paste Driver Info */}
        <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900">Quick Add from Phone / WhatsApp</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <ContactPickerControl
                contacts={savedContacts}
                onImportedContactsChange={onImportedContactsChange}
                showToast={showToast}
                defaultFilter="Phonebook"
                buttonLabel="Pick Phone Contact"
                onSelect={({ name, phone }) => {
                  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
                  if (name) setNewName(name);
                  if (digits) setNewPhone(digits);
                  setShowQuickAdd(true);
                }}
              />
              <button
                type="button"
                onClick={() => setShowQuickAdd((v) => !v)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-blue-800 text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showQuickAdd ? 'Hide' : 'Type New'}</span>
              </button>
            </div>
          </div>

          {showQuickAdd && (
            <form onSubmit={handleQuickAddSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-blue-200/70">
              <input
                type="text"
                placeholder="Paste WhatsApp info (e.g. Ramesh 9876543210 TN09AB1234)"
                onChange={(e) => handlePasteDriverText(e.target.value)}
                className="sm:col-span-2 min-h-[40px] px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] font-medium text-slate-800"
              />
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Driver Name *"
                className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
              <input
                type="tel"
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(-10))}
                placeholder="10-Digit Mobile *"
                className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-medium"
              />
              <input
                type="text"
                value={newVehicle}
                onChange={(e) => setNewVehicle(e.target.value)}
                placeholder="Vehicle (e.g. Swift Dzire)"
                className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
              <input
                type="text"
                value={newPlate}
                onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                onBlur={(e) => setNewPlate(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                placeholder="Plate (e.g. TN 01 AB 1234)"
                className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold uppercase"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[48px] py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Save to Roster &amp; Assign Now</span>
              </button>
            </form>
          )}
        </div>

        {/* Fare & Optional Office Fuel Advance (Internal Only) */}
        <div className="bg-slate-900 text-white rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-slate-400">Fare: </span>
            <strong className="font-mono">₹{math.grossCustomerBill.toLocaleString('en-IN')}</strong>
            <span className="text-slate-400 ml-2">Cust Bal: </span>
            <strong className="font-mono text-emerald-300">
              ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="flex items-center gap-1.5">
            <label htmlFor="assign-office-fuel" className="text-[11px] text-slate-300">
              Office Fuel Adv (₹):
            </label>
            <input
              id="assign-office-fuel"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              value={officeFuelAdvance}
              onChange={(e) => setOfficeFuelAdvance(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              className="w-20 bg-slate-950 text-amber-300 font-mono font-bold text-xs px-2 py-1.5 rounded-lg border border-slate-700 text-center"
            />
          </div>
        </div>

        {/* Saved Roster Search */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'Sedan', 'SUV / Ertiga', 'Innova Crysta', 'Tempo Traveller', 'Acting Driver'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setVehicleFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                  vehicleFilter === cat
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {cat === 'ALL' ? `All (${drivers.length})` : cat}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved driver by name, phone, plate, or area..."
            className="w-full min-h-[42px] text-xs bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
          />

          <div className="max-h-52 overflow-y-auto space-y-2 pr-0.5">
            {filteredDrivers.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                No matching drivers in roster. Use <strong>Pick Phone Contact</strong> or <strong>Type New</strong> above.
              </div>
            ) : (
              filteredDrivers.map((d) => (
                <div
                  key={d.id}
                  className="p-2.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-xs text-slate-900">{d.name}</span>
                      {d.plate && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                          {d.plate}
                        </span>
                      )}
                      <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                        {d.vehicle}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">{d.phone}</div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {d.phone && (
                      <a
                        href={`tel:${d.phone}`}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-800 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSendWaOffer(d)}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Offer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAssign({
                          driverName: d.name,
                          driverPhone: d.phone,
                          vehicleNumber: d.plate,
                          officeFuelAdvance: Number(officeFuelAdvance) || 0
                        })
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Direct Edit / Override */}
        <form onSubmit={handleConfirmManual} className="space-y-2.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold uppercase text-slate-400 block">
            Or Edit Driver Details Directly
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="Driver Name *"
              className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
            />
            <input
              type="tel"
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
            />
            <input
              type="text"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              onBlur={(e) => setVehicleNumber(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
              placeholder="Plate (TN 01 AB 1234)"
              className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold uppercase"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[46px] px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isChanging ? 'Update Driver' : 'Confirm & Assign'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
