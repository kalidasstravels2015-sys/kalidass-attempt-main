import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, CheckCircle2, Phone, MessageCircle } from 'lucide-react';
import ContactPickerControl from '../ContactPickerControl.jsx';
import {
  ALL_STANDARDIZED_MODELS,
  formatIndianPlateNumber,
  normalizeVehicleCategory
} from '../../../data/chennaiFleetStandards.js';
import {
  buildWhatsAppUrl,
  buildTripScheduleLine,
  formatTollSuffix,
  isLocalPackageTrip,
  formatTripRouteDisplay,
  splitPickupAndMap
} from '../../../utils/adminBookingHelper.js';
import { computeTripClosingMath } from './dispatchStore.js';
import {
  checkVehicleConflict,
  checkDriverConflict,
  isActingOrDriverOnlyRecord,
  DEFAULT_TURNAROUND_BUFFER_MINS,
  formatGapLabel
} from '../../../utils/vehicleCalendarHelper.js';
import { TRIP_CATEGORY } from '../../../utils/tripSchema.js';

export default function AssignDriverModal({
  trip,
  drivers,
  trips = [],
  bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS,
  onClose,
  onAssign,
  onSaveNewDriverAndAssign,
  onSaveNewDriverOnly,
  savedContacts,
  onImportedContactsChange,
  showToast
}) {
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [officeFuelAdvance, setOfficeFuelAdvance] = useState('');
  const [assignMode, setAssignMode] = useState('company'); // 'company' | 'attached' | 'acting'
  const [selectedCompanyCarId, setSelectedCompanyCarId] = useState('');
  const [selectedRotatingDriverId, setSelectedRotatingDriverId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('ALL');
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showManualEdit, setShowManualEdit] = useState(false);
  const [showFuelAdv, setShowFuelAdv] = useState(false);

  const [quickAddType, setQuickAddType] = useState('owner'); // 'company' | 'owner' | 'acting'
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newVehicle, setNewVehicle] = useState('');
  const [newPlate, setNewPlate] = useState('');

  const quickAddRef = useRef(null);
  const manualEditRef = useRef(null);
  const fuelAdvRef = useRef(null);

  const scrollPanelIntoView = (ref) => {
    if (typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
  };

  const companyCars = (drivers || [])
    .filter((d) => Boolean(d?.isOwnVehicle))
    .sort((a, b) => (Number(a.priorityRank) || 9999) - (Number(b.priorityRank) || 9999));

  const attachedOwners = (drivers || []).filter(
    (d) => !d?.isOwnVehicle && !isActingOrDriverOnlyRecord(d)
  );

  const allSelectableDrivers = (drivers || []).slice().sort((a, b) => {
    const aAct = isActingOrDriverOnlyRecord(a) || Boolean(a.isOwnVehicle) ? 0 : 1;
    const bAct = isActingOrDriverOnlyRecord(b) || Boolean(b.isOwnVehicle) ? 0 : 1;
    if (aAct !== bAct) return aAct - bAct;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  useEffect(() => {
    if (!trip) return;
    setDriverName(trip.driverName || '');
    setDriverPhone(trip.driverPhone || '');
    setVehicleNumber(trip.vehicleNumber || '');
    setOfficeFuelAdvance(Number(trip.officeFuelAdvance) > 0 ? String(trip.officeFuelAdvance) : '');
    setSearchQuery('');
    setVehicleFilter('ALL');
    setShowQuickAdd(false);
    setShowManualEdit(false);
    setShowFuelAdv(Number(trip.officeFuelAdvance) > 0);
    setNewName('');
    setNewPhone('');
    setNewVehicle(trip.vehicle || 'Swift Dzire');
    setNewPlate('');
    if (trip.tripCategory === TRIP_CATEGORY.ACTING_DRIVER) {
      setAssignMode('acting');
    } else if (companyCars.length > 0) {
      setAssignMode('company');
      setSelectedCompanyCarId(companyCars[0]?.id || '');
    } else {
      setAssignMode('attached');
    }
    setSelectedRotatingDriverId('');
  }, [trip]);

  if (!trip) return null;

  const isChanging = Boolean(String(trip.driverName || '').trim());
  const math = computeTripClosingMath(trip, { officeFuelAdvance: Number(officeFuelAdvance) || 0 });

  const filteredDrivers = (drivers || [])
    .filter((d) => {
      const cat = d.category || normalizeVehicleCategory(d.vehicle || '');
      if (vehicleFilter !== 'ALL' && cat !== vehicleFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${d.name || ''} ${d.phone || ''} ${d.plate || ''} ${d.vehicle || ''} ${d.area || ''} ${d.pincode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (Boolean(a.isOwnVehicle) !== Boolean(b.isOwnVehicle)) {
        return a.isOwnVehicle ? -1 : 1;
      }
      const rA = Number(a.priorityRank) || 9999;
      const rB = Number(b.priorityRank) || 9999;
      if (rA !== rB) return rA - rB;
      return String(a.name || '').localeCompare(String(b.name || ''));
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

  const buildQuickAddPayload = () => {
    const cleanName = newName.trim();
    const cleanPhone = newPhone.replace(/\D/g, '').slice(-10);
    const isCompany = quickAddType === 'company';
    const isActing = quickAddType === 'acting';
    if (!cleanName || (!isCompany && cleanPhone.length < 10)) {
      showToast?.(
        isCompany ? 'Enter Vehicle / Default Driver Name.' : 'Enter Driver Name and 10-digit Mobile.',
        'error'
      );
      return null;
    }
    const cleanPlate = isActing
      ? ''
      : formatIndianPlateNumber(newPlate) || newPlate.trim().toUpperCase();
    return {
      name: cleanName,
      phone: cleanPhone,
      vehicle: isActing ? 'Acting Driver' : newVehicle.trim() || trip.vehicle || 'Swift Dzire',
      plate: cleanPlate,
      driverType: quickAddType,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    };
  };

  const handleQuickAddSubmit = (e) => {
    e.preventDefault();
    const payload = buildQuickAddPayload();
    if (!payload) return;
    onSaveNewDriverAndAssign(payload);
  };

  const handleQuickAddSaveOnly = () => {
    const payload = buildQuickAddPayload();
    if (!payload) return;
    const saved = onSaveNewDriverOnly?.(payload);
    setNewName('');
    setNewPhone('');
    setNewPlate('');
    setShowQuickAdd(false);
    if (payload.driverType === 'company' && saved?.id) {
      setAssignMode('company');
      setSelectedCompanyCarId(saved.id);
    } else if (payload.driverType === 'acting') {
      setAssignMode('acting');
    } else {
      setAssignMode('attached');
    }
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
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                #{trip.id}
              </span>
              <h3 className="font-bold text-base text-slate-900">
                {isChanging ? 'Change / Swap Driver' : 'Assign Car & Driver'}
              </h3>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              <strong>{trip.customerName}</strong> • {trip.vehicle} • {trip.pickupDate} @ {trip.pickupTime} •{' '}
              <span className="font-mono font-bold text-slate-900">
                Bal ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
              </span>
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

        {/* 3-Mode Assignment Switcher (FIRST THING AT THE TOP!) */}
        <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
          {[
            { id: 'company', label: `Company (${companyCars.length})` },
            { id: 'attached', label: `Attached (${attachedOwners.length})` },
            { id: 'acting', label: 'Acting Driver' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAssignMode(tab.id)}
              className={`min-h-[36px] rounded-lg text-xs font-bold transition ${
                assignMode === tab.id ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* MODE 1: COMPANY CAR (Separate Vehicle + Rotating Driver) */}
        {assignMode === 'company' && (
          <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-2xl p-3">
            {companyCars.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-2">
                No Company Vehicles pinned yet. Pin your 2 company cars in <strong>Calendar → Options</strong> or <strong>Fleet</strong>.
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    1. Select Company Vehicle
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {companyCars.map((car) => {
                      const vConf = checkVehicleConflict(
                        { ...trip, vehicleNumber: car.plate, driverName: '', driverPhone: '' },
                        trips,
                        { bufferMinutes }
                      );
                      const isSel = selectedCompanyCarId === car.id;
                      return (
                        <button
                          key={car.id}
                          type="button"
                          onClick={() => setSelectedCompanyCarId(car.id)}
                          className={`p-2.5 rounded-xl border text-left transition ${
                            isSel
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-900 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-xs truncate">{car.vehicle}</span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                vConf.level === 'overlap'
                                  ? 'bg-red-100 text-red-700'
                                  : vConf.level === 'tight'
                                  ? 'bg-amber-100 text-amber-800'
                                  : isSel
                                  ? 'bg-slate-700 text-emerald-300'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {vConf.level === 'overlap'
                                ? 'Busy'
                                : vConf.level === 'tight'
                                ? `Tight ${formatGapLabel(vConf.conflicts[0]?.gapMinutes)}`
                                : 'Free'}
                            </span>
                          </div>
                          <div className={`text-[11px] font-mono mt-0.5 ${isSel ? 'text-slate-300' : 'text-slate-500'}`}>
                            {car.plate || 'No Plate'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    2. Select Rotating Driver (Hari / Karthik / Mani…)
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-0.5">
                    {allSelectableDrivers.map((d) => {
                      const dConf = checkDriverConflict(
                        { ...trip, driverName: d.name, driverPhone: d.phone, vehicleNumber: '' },
                        trips,
                        { bufferMinutes }
                      );
                      const isSel = selectedRotatingDriverId === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setSelectedRotatingDriverId(d.id)}
                          className={`w-full p-2 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                            isSel
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-900 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{d.name}</div>
                            <div className={`text-[10px] font-mono ${isSel ? 'text-slate-300' : 'text-slate-500'}`}>
                              {d.phone}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                              dConf.level === 'overlap'
                                ? 'bg-red-100 text-red-700'
                                : dConf.level === 'tight'
                                ? 'bg-amber-100 text-amber-800'
                                : isSel
                                ? 'bg-slate-700 text-emerald-300'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {dConf.level === 'overlap'
                              ? `Busy (${dConf.conflicts[0]?.trip?.customerName || 'Trip'})`
                              : dConf.level === 'tight'
                              ? `Tight ${formatGapLabel(dConf.conflicts[0]?.gapMinutes)}`
                              : 'Free'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const car = companyCars.find((c) => c.id === selectedCompanyCarId);
                    const drv = allSelectableDrivers.find((d) => d.id === selectedRotatingDriverId);
                    if (!car) {
                      showToast?.('Select a Company Vehicle first.', 'error');
                      return;
                    }
                    if (!drv) {
                      showToast?.('Select which driver will drive this trip.', 'error');
                      return;
                    }
                    const vConf = checkVehicleConflict(
                      { ...trip, vehicleNumber: car.plate, driverName: '', driverPhone: '' },
                      trips,
                      { bufferMinutes }
                    );
                    const dConf = checkDriverConflict(
                      { ...trip, driverName: drv.name, driverPhone: drv.phone, vehicleNumber: '' },
                      trips,
                      { bufferMinutes }
                    );
                    if (vConf.level === 'overlap' || dConf.level === 'overlap') {
                      const msg =
                        vConf.level === 'overlap'
                          ? `${car.vehicle} (${car.plate}) has an overlapping booking. Assign anyway?`
                          : `Driver ${drv.name} already has an overlapping duty. Assign anyway?`;
                      if (!window.confirm(msg)) return;
                    }
                    onAssign({
                      driverName: drv.name,
                      driverPhone: drv.phone,
                      vehicleNumber: car.plate,
                      officeFuelAdvance: Number(officeFuelAdvance) || 0
                    });
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold"
                >
                  Assign Company Car + Driver
                </button>
              </>
            )}
          </div>
        )}

        {/* MODE 3: ACTING DRIVER ONLY (Customer's Own Car — No Plate) */}
        {assignMode === 'acting' && (
          <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <div className="text-[11px] font-bold text-slate-600">
              Acting Driver Duty (Customer&apos;s own car — no vehicle plate attached)
            </div>
            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
              {allSelectableDrivers.map((d) => {
                const dConf = checkDriverConflict(
                  { ...trip, driverName: d.name, driverPhone: d.phone, vehicleNumber: '' },
                  trips,
                  { bufferMinutes }
                );
                return (
                  <div
                    key={d.id}
                    className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs text-slate-900">{d.name}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            dConf.level === 'overlap'
                              ? 'bg-red-100 text-red-700'
                              : dConf.level === 'tight'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {dConf.level === 'overlap'
                            ? `Busy: ${dConf.conflicts[0]?.trip?.customerName || 'Trip'}`
                            : dConf.level === 'tight'
                            ? `Tight ${formatGapLabel(dConf.conflicts[0]?.gapMinutes)}`
                            : 'Free'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">{d.phone}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (dConf.level === 'overlap') {
                          if (!window.confirm(`${d.name} already has an overlapping duty. Assign anyway?`)) return;
                        }
                        onAssign({
                          driverName: d.name,
                          driverPhone: d.phone,
                          vehicleNumber: '',
                          officeFuelAdvance: Number(officeFuelAdvance) || 0
                        });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold shrink-0"
                    >
                      Assign Driver
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MODE 2: ATTACHED OWNER-DRIVERS (Saved Roster Search) */}
        {assignMode === 'attached' && (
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
              filteredDrivers.map((d) => {
                const conflict = checkVehicleConflict(
                  {
                    ...trip,
                    driverName: d.name,
                    driverPhone: d.phone,
                    vehicleNumber: d.plate
                  },
                  trips,
                  { bufferMinutes }
                );
                const firstC = conflict.conflicts[0];
                return (
                <div
                  key={d.id}
                  className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                    conflict.level === 'overlap'
                      ? 'border-red-300 bg-red-50/40'
                      : conflict.level === 'tight'
                      ? 'border-amber-300 bg-amber-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {d.isOwnVehicle && (
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                          ★ OWN
                        </span>
                      )}
                      <span className="font-bold text-xs text-slate-900">{d.name}</span>
                      {d.plate && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                          {d.plate}
                        </span>
                      )}
                      <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                        {d.vehicle}
                      </span>
                      {conflict.level === 'clear' ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Free
                        </span>
                      ) : conflict.level === 'tight' ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                          ⚠ Tight ({formatGapLabel(firstC?.gapMinutes)} gap)
                        </span>
                      ) : conflict.level === 'hold' ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          Hold: {firstC?.trip?.customerName}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-300">
                          🔴 Busy: {firstC?.trip?.customerName} ({firstC?.window?.startTimeLabel}–{firstC?.window?.endTimeLabel})
                        </span>
                      )}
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
                      onClick={() => {
                        if (conflict.level === 'overlap') {
                          const ok = window.confirm(
                            `${d.name}${d.plate ? ` (${d.plate})` : ''} already has an overlapping trip (${firstC?.trip?.customerName || 'Booked'} ${firstC?.window?.startTimeLabel}–${firstC?.window?.endTimeLabel}). Assign anyway?`
                          );
                          if (!ok) return;
                        }
                        onAssign({
                          driverName: d.name,
                          driverPhone: d.phone,
                          vehicleNumber: d.plate,
                          officeFuelAdvance: Number(officeFuelAdvance) || 0
                        });
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-white text-[11px] font-bold ${
                        conflict.level === 'overlap'
                          ? 'bg-red-600 hover:bg-red-500'
                          : 'bg-blue-600 hover:bg-blue-500'
                      }`}
                    >
                      {conflict.level === 'overlap' ? 'Override' : 'Assign'}
                    </button>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>
        )}

        {/* Secondary Collapsible Controls (Hidden by default — 1 tap when needed) */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowQuickAdd((prev) => {
                  const next = !prev;
                  if (next) {
                    setShowManualEdit(false);
                    setQuickAddType(
                      assignMode === 'company' ? 'company' : assignMode === 'acting' ? 'acting' : 'owner'
                    );
                    scrollPanelIntoView(quickAddRef);
                  }
                  return next;
                });
              }}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${
                showQuickAdd ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Vehicle / Driver</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFuelAdv((prev) => {
                  const next = !prev;
                  if (next) scrollPanelIntoView(fuelAdvRef);
                  return next;
                });
              }}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                showFuelAdv || Number(officeFuelAdvance) > 0
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              Office Fuel Adv{Number(officeFuelAdvance) > 0 ? `: ₹${officeFuelAdvance}` : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowManualEdit((prev) => {
                  const next = !prev;
                  if (next) {
                    setShowQuickAdd(false);
                    scrollPanelIntoView(manualEditRef);
                  }
                  return next;
                });
              }}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                showManualEdit ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              Manual Entry
            </button>
          </div>

          {showFuelAdv && (
            <div
              ref={fuelAdvRef}
              className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs"
            >
              <label htmlFor="assign-office-fuel" className="font-bold text-slate-700">
                Office Fuel Advance to Driver (₹):
              </label>
              <input
                id="assign-office-fuel"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="0"
                value={officeFuelAdvance}
                onChange={(e) => setOfficeFuelAdvance(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                className="w-24 bg-white text-slate-900 font-mono font-bold text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 text-center"
              />
            </div>
          )}

          {showQuickAdd && (
            <form
              ref={quickAddRef}
              onSubmit={handleQuickAddSubmit}
              className="bg-slate-50 border border-slate-200 rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-2"
            >
              <div className="sm:col-span-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700">Add New Vehicle / Driver</span>
                <ContactPickerControl
                  contacts={savedContacts}
                  onImportedContactsChange={onImportedContactsChange}
                  showToast={showToast}
                  defaultFilter="Phonebook"
                  buttonLabel="Phonebook"
                  onSelect={({ name, phone }) => {
                    const digits = String(phone || '').replace(/\D/g, '').slice(-10);
                    if (name) setNewName(name);
                    if (digits) setNewPhone(digits);
                  }}
                />
              </div>
              <div className="sm:col-span-2 grid grid-cols-3 gap-1 bg-white border border-slate-200 p-1 rounded-xl">
                {[
                  { id: 'company', label: 'Company Car' },
                  { id: 'owner', label: 'Owner-Driver' },
                  { id: 'acting', label: 'Acting Driver' }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setQuickAddType(t.id)}
                    className={`min-h-[32px] rounded-lg text-[11px] font-bold transition ${
                      quickAddType === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Paste WhatsApp info (e.g. Ramesh 9876543210 TN09AB1234)"
                onChange={(e) => handlePasteDriverText(e.target.value)}
                className="sm:col-span-2 min-h-[38px] px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-[11px]"
              />
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={
                  quickAddType === 'company'
                    ? 'Label / Default Driver *'
                    : quickAddType === 'acting'
                    ? 'Driver Name *'
                    : 'Owner-Driver Name *'
                }
                className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              />
              <input
                type="tel"
                required={quickAddType !== 'company'}
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(-10))}
                placeholder={quickAddType === 'company' ? 'Phone (Optional)' : '10-Digit Mobile *'}
                className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
              />
              {quickAddType !== 'acting' && (
                <>
                  <input
                    type="text"
                    list="assign-drv-models"
                    value={newVehicle}
                    onChange={(e) => setNewVehicle(e.target.value)}
                    placeholder="Vehicle (e.g. Innova Crysta)"
                    className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                  <datalist id="assign-drv-models">
                    {ALL_STANDARDIZED_MODELS.map((m) => (
                      <option key={m.model} value={m.model} />
                    ))}
                  </datalist>
                  <input
                    type="text"
                    value={newPlate}
                    onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                    onBlur={(e) => setNewPlate(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                    placeholder="Plate (TN 01 AB 1234)"
                    className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono uppercase"
                  />
                </>
              )}
              <div className="sm:col-span-2 flex flex-wrap gap-2">
                {onSaveNewDriverOnly && (
                  <button
                    type="button"
                    onClick={handleQuickAddSaveOnly}
                    className="flex-1 min-h-[44px] py-2 px-3 bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold rounded-xl"
                  >
                    Save to Fleet Only
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl"
                >
                  Save &amp; Assign Now
                </button>
              </div>
            </form>
          )}

          {showManualEdit && (
            <form
              ref={manualEditRef}
              onSubmit={handleConfirmManual}
              className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Driver Name *"
                  className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                />
                <input
                  type="tel"
                  value={driverPhone}
                  onChange={(e) => setDriverPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                />
                <input
                  type="text"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  onBlur={(e) => setVehicleNumber(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                  placeholder="Plate (optional)"
                  className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono uppercase"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[42px] bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold"
              >
                {isChanging ? 'Update Driver' : 'Confirm & Assign'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
