import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Plus,
  Check,
  Phone,
  MessageCircle,
  Search,
  ArrowLeft,
  Fuel,
  Edit3,
  ClipboardPaste,
  Link2
} from 'lucide-react';
import ContactPickerControl from '../ContactPickerControl.jsx';
import { parseDriverPasteText } from '../../../utils/fastDispatchHelpers.js';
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

const ATTACHED_CATEGORIES = ['ALL', 'Sedan', 'SUV / Ertiga', 'Innova Crysta', 'Tempo Traveller'];

const CONFLICT_RANK = { clear: 0, hold: 1, tight: 2, overlap: 3 };

export default function AssignDriverModal({
  trip,
  drivers,
  trips = [],
  bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS,
  onClose,
  onAssign,
  onSaveNewDriverAndAssign,
  onSaveNewDriverOnly,
  onRequestBrokerCar,
  savedContacts,
  onImportedContactsChange,
  showToast
}) {
  const dialogRef = useRef(null);
  const searchInputRef = useRef(null);
  const fuelInputRef = useRef(null);

  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [officeFuelAdvance, setOfficeFuelAdvance] = useState('');
  const [assignMode, setAssignMode] = useState('company'); // 'company' | 'attached' | 'acting'
  const [activeSubView, setActiveSubView] = useState('list'); // 'list' | 'quickAdd' | 'manual'
  const [selectedCompanyCarId, setSelectedCompanyCarId] = useState('');
  const [selectedRotatingDriverId, setSelectedRotatingDriverId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('ALL');
  const [freeOnly, setFreeOnly] = useState(false);
  const [showFuelAdv, setShowFuelAdv] = useState(false);

  const [quickAddType, setQuickAddType] = useState('owner'); // 'company' | 'owner' | 'acting'
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newVehicle, setNewVehicle] = useState('');
  const [newPlate, setNewPlate] = useState('');
  const [smartPasteRaw, setSmartPasteRaw] = useState('');

  // Open/close native <dialog> via showModal() for top-layer rendering, Esc/back-gesture dismiss & scroll containment
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (trip) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Fallback if already open or unsupported in test env
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [trip]);

  // Safari fallback for closedby="any" light dismiss (requires press AND release outside dialog bounds)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !trip) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [trip]);

  const companyCars = useMemo(
    () =>
      (drivers || [])
        .filter((d) => Boolean(d?.isOwnVehicle))
        .sort((a, b) => (Number(a.priorityRank) || 9999) - (Number(b.priorityRank) || 9999)),
    [drivers]
  );

  const attachedOwners = useMemo(
    () => (drivers || []).filter((d) => !d?.isOwnVehicle && !isActingOrDriverOnlyRecord(d)),
    [drivers]
  );

  const actingPoolCount = useMemo(
    () => (drivers || []).filter((d) => isActingOrDriverOnlyRecord(d)).length,
    [drivers]
  );

  useEffect(() => {
    if (!trip) return;
    setDriverName(trip.driverName || '');
    setDriverPhone(trip.driverPhone || '');
    setVehicleNumber(trip.vehicleNumber || '');
    setOfficeFuelAdvance(Number(trip.officeFuelAdvance) > 0 ? String(trip.officeFuelAdvance) : '');
    setSearchQuery('');
    setVehicleFilter('ALL');
    setFreeOnly(false);
    setActiveSubView('list');
    setShowFuelAdv(false);
    setNewName('');
    setNewPhone('');
    setNewVehicle(trip.vehicle || 'Swift Dzire');
    setNewPlate('');
    setSmartPasteRaw('');
    if (trip.tripCategory === TRIP_CATEGORY.ACTING_DRIVER) {
      setAssignMode('acting');
    } else if (companyCars.length > 0) {
      setAssignMode('company');
      setSelectedCompanyCarId(companyCars[0]?.id || '');
    } else {
      setAssignMode('attached');
    }
    setSelectedRotatingDriverId('');
  }, [trip, companyCars.length]);

  const tripCategoryNormalized = useMemo(
    () => normalizeVehicleCategory(trip?.vehicle || ''),
    [trip?.vehicle]
  );

  // Pre-compute conflict map for drivers in the current trip
  const companyCarEntries = useMemo(() => {
    if (!trip) return [];
    return companyCars.map((car) => ({
      car,
      conflict: checkVehicleConflict(
        { ...trip, vehicleNumber: car.plate, driverName: '', driverPhone: '' },
        trips,
        { bufferMinutes }
      )
    }));
  }, [trip, companyCars, trips, bufferMinutes]);

  const rotatingDriverEntries = useMemo(() => {
    if (!trip) return [];
    const q = searchQuery.trim().toLowerCase();
    return (drivers || [])
      .map((d) => ({
        driver: d,
        isDedicated: isActingOrDriverOnlyRecord(d) || Boolean(d.isOwnVehicle),
        conflict: checkDriverConflict(
          { ...trip, driverName: d.name, driverPhone: d.phone, vehicleNumber: '' },
          trips,
          { bufferMinutes }
        )
      }))
      .filter(({ driver, conflict }) => {
        if (freeOnly && conflict.level === 'overlap') return false;
        if (q) {
          const hay = `${driver.name || ''} ${driver.phone || ''} ${driver.vehicle || ''} ${driver.area || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Free first, then tight, then busy
        const cDiff = (CONFLICT_RANK[a.conflict.level] ?? 9) - (CONFLICT_RANK[b.conflict.level] ?? 9);
        if (cDiff !== 0) return cDiff;
        // Dedicated / acting / company drivers before attached owners
        if (a.isDedicated !== b.isDedicated) return a.isDedicated ? -1 : 1;
        return String(a.driver.name || '').localeCompare(String(b.driver.name || ''));
      });
  }, [trip, drivers, trips, bufferMinutes, searchQuery, freeOnly]);

  const attachedDriverEntries = useMemo(() => {
    if (!trip) return [];
    const q = searchQuery.trim().toLowerCase();
    return attachedOwners
      .map((d) => {
        const cat = d.category || normalizeVehicleCategory(d.vehicle || '');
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
        return {
          driver: d,
          category: cat,
          matchesTripVehicle: Boolean(tripCategoryNormalized && cat === tripCategoryNormalized),
          conflict
        };
      })
      .filter(({ driver, category, conflict }) => {
        if (vehicleFilter !== 'ALL' && category !== vehicleFilter) return false;
        if (freeOnly && conflict.level === 'overlap') return false;
        if (q) {
          const hay = `${driver.name || ''} ${driver.phone || ''} ${driver.plate || ''} ${driver.vehicle || ''} ${driver.area || ''} ${driver.pincode || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Free drivers first
        const cDiff = (CONFLICT_RANK[a.conflict.level] ?? 9) - (CONFLICT_RANK[b.conflict.level] ?? 9);
        if (cDiff !== 0) return cDiff;
        // Matching vehicle category to trip next
        if (a.matchesTripVehicle !== b.matchesTripVehicle) {
          return a.matchesTripVehicle ? -1 : 1;
        }
        const rA = Number(a.driver.priorityRank) || 9999;
        const rB = Number(b.driver.priorityRank) || 9999;
        if (rA !== rB) return rA - rB;
        return String(a.driver.name || '').localeCompare(String(b.driver.name || ''));
      });
  }, [trip, attachedOwners, trips, bufferMinutes, vehicleFilter, searchQuery, freeOnly, tripCategoryNormalized]);

  if (!trip) return null;

  const isChanging = Boolean(String(trip.driverName || '').trim());
  const math = computeTripClosingMath(trip, { officeFuelAdvance: Number(officeFuelAdvance) || 0 });
  const selectedCompanyCar = companyCars.find((c) => c.id === selectedCompanyCarId) || null;
  const selectedRotatingDriver = (drivers || []).find((d) => d.id === selectedRotatingDriverId) || null;

  const handleDialogClose = () => {
    onClose?.();
  };

  const parsedBrokerPaste = useMemo(() => parseDriverPasteText(smartPasteRaw), [smartPasteRaw]);

  const handleClipboardSmartPaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip || !clip.trim()) {
        showToast?.('Clipboard is empty.', 'error');
        return;
      }
      setSmartPasteRaw(clip.trim());
    } catch (_) {
      showToast?.('Long-press the box and tap Paste.', 'error');
    }
  };

  const handleSmartPasteAssign = (saveToFleet = true) => {
    const p = parsedBrokerPaste;
    if (!p.driverName && !p.phone && !p.plate) {
      showToast?.('Paste car plate, driver name, or mobile number first.', 'error');
      return;
    }
    const finalName = p.driverName || (p.plate ? `Driver (${p.plate})` : 'Driver');
    const finalPhone = p.phone || '';
    const finalPlate = p.plate || '';
    const finalVehicle = p.vehicle || trip.vehicle || 'Swift Dzire';

    if (saveToFleet && finalPhone.length >= 10 && onSaveNewDriverAndAssign) {
      onSaveNewDriverAndAssign({
        name: finalName,
        phone: finalPhone,
        vehicle: finalVehicle,
        plate: finalPlate,
        driverType: 'owner',
        officeFuelAdvance: Number(officeFuelAdvance) || 0
      });
      return;
    }

    onAssign({
      driverName: finalName,
      driverPhone: finalPhone,
      vehicleNumber: finalPlate,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    });
  };

  const handlePasteDriverText = (txt) => {
    if (!txt.trim()) return;
    const p = parseDriverPasteText(txt);
    if (p.phone) setNewPhone(p.phone);
    if (p.plate) setNewPlate(p.plate);
    if (p.vehicle) setNewVehicle(p.vehicle);
    if (p.driverName) setNewName(p.driverName);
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
    setActiveSubView('list');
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

  const handleConfirmCompanyAssign = () => {
    if (!selectedCompanyCar) {
      showToast?.('Select a Company Vehicle first.', 'error');
      return;
    }
    if (!selectedRotatingDriver) {
      showToast?.('Select which driver will drive this trip.', 'error');
      return;
    }
    const vConf = checkVehicleConflict(
      { ...trip, vehicleNumber: selectedCompanyCar.plate, driverName: '', driverPhone: '' },
      trips,
      { bufferMinutes }
    );
    const dConf = checkDriverConflict(
      { ...trip, driverName: selectedRotatingDriver.name, driverPhone: selectedRotatingDriver.phone, vehicleNumber: '' },
      trips,
      { bufferMinutes }
    );
    if (vConf.level === 'overlap' || dConf.level === 'overlap') {
      const msg =
        vConf.level === 'overlap'
          ? `${selectedCompanyCar.vehicle} (${selectedCompanyCar.plate}) has an overlapping booking. Assign anyway?`
          : `Driver ${selectedRotatingDriver.name} already has an overlapping duty. Assign anyway?`;
      if (!window.confirm(msg)) return;
    }
    onAssign({
      driverName: selectedRotatingDriver.name,
      driverPhone: selectedRotatingDriver.phone,
      vehicleNumber: selectedCompanyCar.plate,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    });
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

  const renderStatusBadge = (conflict, inverted = false) => {
    const firstC = conflict.conflicts[0];
    if (conflict.level === 'overlap') {
      const label = firstC?.trip?.customerName
        ? `Busy (${firstC.trip.customerName})`
        : 'Busy';
      return (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800/60 shrink-0 max-w-[150px] truncate">
          {label}
        </span>
      );
    }
    if (conflict.level === 'tight') {
      return (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 shrink-0">
          Tight ({formatGapLabel(firstC?.gapMinutes)})
        </span>
      );
    }
    if (conflict.level === 'hold') {
      return (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 shrink-0 max-w-[130px] truncate">
          Hold: {firstC?.trip?.customerName || 'Trip'}
        </span>
      );
    }
    return (
      <span
        className={`text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
          inverted
            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
            : 'bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
        }`}
      >
        Free
      </span>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="assign-driver-dialog-title"
      onClose={handleDialogClose}
      className="m-auto w-[calc(100%-16px)] sm:w-full max-w-2xl h-[86dvh] sm:max-h-[780px] p-0 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[28px] shadow-2xl open:flex flex-col overflow-hidden text-[var(--md-sys-color-on-surface)]"
    >
      {/* PINNED TOP HEADER */}
      <div className="shrink-0 px-5 py-4 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043]">
                #{trip.id}
              </span>
              <h1 id="assign-driver-dialog-title" className="font-bold text-base text-slate-900 dark:text-[#E3E3E3] leading-tight">
                {activeSubView === 'quickAdd'
                  ? 'Add New Vehicle / Driver'
                  : activeSubView === 'manual'
                  ? 'Manual Driver Entry'
                  : isChanging
                  ? 'Change / Swap Driver'
                  : 'Assign Car & Driver'}
              </h1>
            </div>
            <div className="flex items-center justify-between gap-2 mt-1 text-xs text-slate-600 dark:text-[#C4C7C5] flex-wrap">
              <span className="truncate">
                <strong className="text-slate-900 dark:text-[#E3E3E3]">{trip.customerName}</strong> • {trip.vehicle} • {trip.pickupDate} @ {trip.pickupTime}
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-[#E3E3E3] shrink-0">
                Bal ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] hover:bg-slate-200 dark:hover:bg-[#383B3F] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-view Back Bar OR Main 3-Mode Tab Bar */}
        {activeSubView !== 'list' ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setActiveSubView('list')}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-800 dark:text-[#E3E3E3] text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Driver List</span>
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {/* 3-Mode Switcher (M3 Tonal Segmented Control) */}
            <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-[#282A2C] p-1 rounded-xl" role="tablist" aria-label="Assignment mode">
              {[
                { id: 'company', label: `Company (${companyCars.length})` },
                { id: 'attached', label: `Attached (${attachedOwners.length})` },
                { id: 'acting', label: actingPoolCount > 0 ? `Acting (${actingPoolCount})` : 'Acting' }
              ].map((tab) => {
                const isActive = assignMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setAssignMode(tab.id);
                      setSearchQuery('');
                    }}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 ${
                      isActive
                        ? 'bg-white dark:bg-[#1E1F20] text-slate-950 dark:text-[#E3E3E3] shadow-xs ring-1 ring-slate-200'
                        : 'text-slate-600 dark:text-[#C4C7C5] hover:text-slate-900 dark:hover:text-[#E3E3E3]'
                    }`}
                  >
                    {isActive && <Check className="w-3.5 h-3.5 text-blue-700 dark:text-[#A8C7FA] shrink-0" />}
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Pinned Search + Free-Only Toggle (Shared across all 3 modes!) */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 dark:text-[#9AA0A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    assignMode === 'attached'
                      ? 'Search name, phone, plate, or area…'
                      : 'Search driver by name or phone…'
                  }
                  className="w-full min-h-[42px] text-sm bg-slate-50 dark:bg-[#242628] border border-slate-300 dark:border-[#4A4E52] focus:border-blue-500 dark:focus:border-[#A8C7FA] focus:bg-white rounded-xl pl-9 pr-9 py-2 outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus({ preventScroll: true });
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-slate-200 dark:bg-[#303235] text-slate-700 dark:text-[#C4C7C5] flex items-center justify-center"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFreeOnly((prev) => !prev)}
                aria-pressed={freeOnly}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-bold border transition shrink-0 flex items-center gap-1 ${
                  freeOnly
                    ? 'bg-emerald-50 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200 border-emerald-400'
                    : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-300 dark:border-[#4A4E52] hover:bg-slate-50 dark:hover:bg-[#282A2C]'
                }`}
              >
                {freeOnly && <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />}
                <span>Free only</span>
              </button>
            </div>

            {/* Single-Row Horizontal Category Chips for Attached Mode (Never Wraps!) */}
            {assignMode === 'attached' && (
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
                {ATTACHED_CATEGORIES.map((cat) => {
                  const isActive = vehicleFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setVehicleFilter(cat)}
                      className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold border transition shrink-0 inline-flex items-center gap-1 ${
                        isActive
                          ? 'bg-blue-50 dark:bg-[#0842A0]/35 text-blue-900 dark:text-[#D3E3FD] border-blue-400'
                          : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043] hover:bg-slate-50 dark:hover:bg-[#282A2C]'
                      }`}
                    >
                      {isActive && <Check className="w-3.5 h-3.5 text-blue-700 dark:text-[#A8C7FA]" />}
                      <span>{cat === 'ALL' ? `All (${attachedOwners.length})` : cat}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SINGLE FULL-HEIGHT SCROLLABLE BODY (NO NESTED SCROLLBOXES!) */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 space-y-3 bg-slate-50/70 dark:bg-[#242628]/70">
        {/* 0ms 1-Box Smart Driver Paste Strip (Always 1 tap away for outside/broker cars!) */}
        {activeSubView === 'list' && (
          <div className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-3 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={smartPasteRaw}
                onChange={(e) => setSmartPasteRaw(e.target.value)}
                placeholder="Paste broker text: TN09DQ7988 Manikandan 9840998877 Crysta"
                aria-label="Paste driver details in one line"
                className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] text-xs text-slate-900 dark:text-[#E3E3E3] focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleClipboardSmartPaste}
                className="min-h-[40px] px-3 rounded-xl bg-blue-50 dark:bg-[#0842A0]/35 hover:bg-blue-100 text-blue-800 dark:text-[#D3E3FD] border border-blue-200 dark:border-[#A8C7FA]/40 text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste</span>
              </button>
              {smartPasteRaw && (
                <button
                  type="button"
                  onClick={() => setSmartPasteRaw('')}
                  className="min-h-[40px] min-w-[36px] rounded-xl bg-slate-100 dark:bg-[#282A2C] text-slate-500 flex items-center justify-center shrink-0"
                  aria-label="Clear pasted driver text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {parsedBrokerPaste.hasAny && (
              <div className="space-y-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {parsedBrokerPaste.plate && (
                    <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#282A2C] text-slate-900 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52]">
                      {parsedBrokerPaste.plate}
                    </span>
                  )}
                  {parsedBrokerPaste.driverName && (
                    <span className="font-semibold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-[#0842A0]/35 text-blue-900 dark:text-[#D3E3FD]">
                      {parsedBrokerPaste.driverName}
                    </span>
                  )}
                  {parsedBrokerPaste.phone && (
                    <span className="font-mono font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200">
                      {parsedBrokerPaste.phone}
                    </span>
                  )}
                  {parsedBrokerPaste.vehicle && (
                    <span className="font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5]">
                      {parsedBrokerPaste.vehicle}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSmartPasteAssign(true)}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-[#A8C7FA] dark:text-[#062E6F] text-white text-xs font-bold transition"
                  >
                    {parsedBrokerPaste.phone ? 'Save to Fleet & Assign' : 'Assign Now'}
                  </button>
                  {parsedBrokerPaste.phone && (
                    <button
                      type="button"
                      onClick={() => handleSmartPasteAssign(false)}
                      className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 text-slate-800 dark:text-[#E3E3E3] text-xs font-semibold transition"
                    >
                      Once Only
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MAIN LIST VIEW */}
        {activeSubView === 'list' && assignMode === 'company' && (
          <>
            {companyCars.length === 0 ? (
              <div className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700 dark:text-[#C4C7C5]">No Company Vehicles pinned yet.</p>
                <p className="text-xs text-slate-500 dark:text-[#9AA0A6]">
                  Pin your company cars in <strong>Calendar → Options</strong> or add one using <strong>+ Add New</strong> below.
                </p>
              </div>
            ) : (
              <>
                {/* Step 1: Compact 2-Column Company Vehicles */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9AA0A6]">
                    1. Select Company Vehicle
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {companyCarEntries.map(({ car, conflict }) => {
                      const isSel = selectedCompanyCarId === car.id;
                      return (
                        <button
                          key={car.id}
                          type="button"
                          onClick={() => setSelectedCompanyCarId(car.id)}
                          className={`p-3 rounded-2xl border text-left transition ${
                            isSel
                              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                              : 'bg-white dark:bg-[#1E1F20] text-slate-900 dark:text-[#E3E3E3] border-slate-200 dark:border-[#3C4043] hover:border-slate-400 dark:hover:border-[#8E918F]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="font-bold text-xs leading-snug line-clamp-2">{car.vehicle}</span>
                            {isSel && <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
                          </div>
                          <div className={`text-[11px] font-mono mt-1 ${isSel ? 'text-slate-300' : 'text-slate-500 dark:text-[#9AA0A6]'}`}>
                            {car.plate || 'No Plate'}
                          </div>
                          <div className="mt-1.5">
                            {renderStatusBadge(conflict, isSel)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Full-Height Driver Selection */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9AA0A6]">
                      2. Select Driver ({rotatingDriverEntries.length})
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-[#9AA0A6]">Free drivers shown first</span>
                  </div>

                  {rotatingDriverEntries.length === 0 ? (
                    <div className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-5 text-center text-xs text-slate-500 dark:text-[#9AA0A6]">
                      No matching drivers found. Clear filters or tap <strong>+ Add New</strong> below.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {rotatingDriverEntries.map(({ driver: d, isDedicated, conflict }) => {
                        const isSel = selectedRotatingDriverId === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setSelectedRotatingDriverId(d.id)}
                            className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition ${
                              isSel
                                ? 'bg-blue-50 dark:bg-[#0842A0]/35 border-blue-500 ring-1 ring-blue-500'
                                : conflict.level === 'overlap'
                                ? 'bg-red-50/40 dark:bg-red-950/35 border-red-200 dark:border-red-800/60'
                                : 'bg-white dark:bg-[#1E1F20] border-slate-200 dark:border-[#3C4043] hover:border-slate-400 dark:hover:border-[#8E918F]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isSel && (
                                  <span className="w-4 h-4 rounded-full bg-blue-600 text-white inline-flex items-center justify-center shrink-0">
                                    <Check className="w-3 h-3" />
                                  </span>
                                )}
                                <span className="text-sm font-bold text-slate-900 dark:text-[#E3E3E3] truncate">{d.name}</span>
                                {!isDedicated && d.vehicle && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5]">
                                    {d.vehicle}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-mono text-slate-500 dark:text-[#9AA0A6] mt-0.5">{d.phone || 'No phone'}</div>
                            </div>
                            {renderStatusBadge(conflict)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {activeSubView === 'list' && assignMode === 'attached' && (
          <>
            {attachedDriverEntries.length === 0 ? (
              <div className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-[#9AA0A6] space-y-1">
                <p className="font-semibold text-slate-700 dark:text-[#C4C7C5]">No matching attached drivers.</p>
                <p>Try clearing search/filters or tap <strong>+ Add New</strong> below.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {attachedDriverEntries.map(({ driver: d, matchesTripVehicle, conflict }) => {
                  const firstC = conflict.conflicts[0];
                  return (
                    <div
                      key={d.id}
                      className={`p-3.5 rounded-2xl border space-y-2.5 shadow-2xs ${
                        conflict.level === 'overlap'
                          ? 'border-red-300 dark:border-red-700/60 bg-red-50/40 dark:bg-red-950/35'
                          : conflict.level === 'tight'
                          ? 'border-amber-300 dark:border-amber-700/60 bg-amber-50/40 dark:bg-amber-950/35'
                          : 'border-slate-200 dark:border-[#3C4043] bg-white dark:bg-[#1E1F20]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 dark:text-[#E3E3E3]">{d.name}</span>
                            {matchesTripVehicle && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-[#0842A0]/35 text-blue-800 dark:text-[#D3E3FD] border border-blue-200 dark:border-[#A8C7FA]/30">
                                Match
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            {d.plate && (
                              <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/45 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60">
                                {d.plate}
                              </span>
                            )}
                            {d.vehicle && (
                              <span className="text-[11px] font-semibold text-slate-700 dark:text-[#C4C7C5] bg-slate-100 dark:bg-[#282A2C] px-1.5 py-0.5 rounded">
                                {d.vehicle}
                              </span>
                            )}
                            {d.phone && (
                              <span className="text-xs font-mono text-slate-500 dark:text-[#9AA0A6]">{d.phone}</span>
                            )}
                          </div>
                        </div>
                        {renderStatusBadge(conflict)}
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-0.5">
                        {d.phone ? (
                          <a
                            href={`tel:${d.phone}`}
                            className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-800 dark:text-[#E3E3E3] text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </a>
                        ) : (
                          <span className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#242628] text-slate-400 dark:text-[#9AA0A6] text-xs font-semibold flex items-center justify-center">
                            No Phone
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSendWaOffer(d)}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/45 hover:bg-emerald-100 dark:hover:bg-emerald-950/85 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold flex items-center justify-center gap-1.5"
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
                          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-white text-xs font-bold flex items-center justify-center ${
                            conflict.level === 'overlap'
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-slate-900 hover:bg-slate-800'
                          }`}
                        >
                          {conflict.level === 'overlap' ? 'Override' : 'Assign'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeSubView === 'list' && assignMode === 'acting' && (
          <>
            <div className="text-xs text-slate-600 dark:text-[#C4C7C5] bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl px-3 py-2">
              Customer&apos;s own car — driver assigned without vehicle plate.
            </div>
            {rotatingDriverEntries.length === 0 ? (
              <div className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-[#9AA0A6]">
                No matching drivers found. Tap <strong>+ Add New</strong> below to add an acting driver.
              </div>
            ) : (
              <div className="space-y-2.5">
                {rotatingDriverEntries.map(({ driver: d, conflict }) => (
                  <div
                    key={d.id}
                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                      conflict.level === 'overlap'
                        ? 'border-red-300 dark:border-red-700/60 bg-red-50/40 dark:bg-red-950/35'
                        : 'border-slate-200 dark:border-[#3C4043] bg-white dark:bg-[#1E1F20]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 dark:text-[#E3E3E3] truncate">{d.name}</div>
                        <div className="text-xs text-slate-500 dark:text-[#9AA0A6] font-mono mt-0.5">{d.phone || 'No phone'}</div>
                      </div>
                      {renderStatusBadge(conflict)}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {d.phone ? (
                        <a
                          href={`tel:${d.phone}`}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-800 dark:text-[#E3E3E3] text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </a>
                      ) : (
                        <span className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#242628] text-slate-400 dark:text-[#9AA0A6] text-xs font-semibold flex items-center justify-center">
                          No Phone
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSendWaOffer(d)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/45 hover:bg-emerald-100 dark:hover:bg-emerald-950/85 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Offer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (conflict.level === 'overlap') {
                            if (!window.confirm(`${d.name} already has an overlapping duty. Assign anyway?`)) return;
                          }
                          onAssign({
                            driverName: d.name,
                            driverPhone: d.phone,
                            vehicleNumber: '',
                            officeFuelAdvance: Number(officeFuelAdvance) || 0
                          });
                        }}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl text-white text-xs font-bold flex items-center justify-center ${
                          conflict.level === 'overlap'
                            ? 'bg-red-600 hover:bg-red-700'
                            : 'bg-slate-900 hover:bg-slate-800'
                        }`}
                      >
                        {conflict.level === 'overlap' ? 'Override' : 'Assign'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* DEDICATED FULL-HEIGHT SUB-VIEW: ADD NEW VEHICLE / DRIVER */}
        {activeSubView === 'quickAdd' && (
          <form id="assign-quick-add-form" onSubmit={handleQuickAddSubmit} className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-[#C4C7C5]">Driver / Vehicle Type</span>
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

            <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-[#282A2C] p-1 rounded-xl">
              {[
                { id: 'company', label: 'Company Car' },
                { id: 'owner', label: 'Owner-Driver' },
                { id: 'acting', label: 'Acting Driver' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setQuickAddType(t.id)}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition ${
                    quickAddType === t.id ? 'bg-white dark:bg-[#1E1F20] text-slate-950 dark:text-[#E3E3E3] shadow-xs' : 'text-slate-600 dark:text-[#C4C7C5] hover:text-slate-900 dark:hover:text-[#E3E3E3]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-[#9AA0A6] mb-1">
                Quick Paste (Optional)
              </label>
              <input
                type="text"
                placeholder="Paste WhatsApp line (e.g. Ramesh 9876543210 TN09AB1234)"
                onChange={(e) => handlePasteDriverText(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 bg-slate-50 dark:bg-[#242628] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">
                  {quickAddType === 'company'
                    ? 'Label / Default Driver *'
                    : quickAddType === 'acting'
                    ? 'Driver Name *'
                    : 'Owner-Driver Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter name"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">
                  {quickAddType === 'company' ? 'Phone (Optional)' : '10-Digit Mobile *'}
                </label>
                <input
                  type="tel"
                  required={quickAddType !== 'company'}
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(-10))}
                  placeholder="9876543210"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono"
                />
              </div>

              {quickAddType !== 'acting' && (
                <>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Vehicle Model</label>
                    <input
                      type="text"
                      list="assign-drv-models"
                      value={newVehicle}
                      onChange={(e) => setNewVehicle(e.target.value)}
                      placeholder="e.g. Innova Crysta"
                      className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm"
                    />
                    <datalist id="assign-drv-models">
                      {ALL_STANDARDIZED_MODELS.map((m) => (
                        <option key={m.model} value={m.model} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Registration Plate</label>
                    <input
                      type="text"
                      value={newPlate}
                      onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                      onBlur={(e) => setNewPlate(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                      placeholder="TN 01 AB 1234"
                      className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono uppercase"
                    />
                  </div>
                </>
              )}
            </div>
          </form>
        )}

        {/* DEDICATED FULL-HEIGHT SUB-VIEW: MANUAL ENTRY */}
        {activeSubView === 'manual' && (
          <form id="assign-manual-form" onSubmit={handleConfirmManual} className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-4 space-y-3">
            <p className="text-xs text-slate-600 dark:text-[#C4C7C5]">
              One-off assignment without adding to your saved fleet roster.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Driver Name *</label>
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Enter driver name"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Vehicle Plate (Optional)</label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                    onBlur={(e) => setVehicleNumber(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                    placeholder="TN 01 AB 1234"
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono uppercase"
                  />
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* PINNED STICKY FOOTER */}
      <div className="shrink-0 bg-white dark:bg-[#1E1F20] border-t border-slate-200 dark:border-[#3C4043] px-4 py-3 sm:px-5 pb-safe space-y-2.5">
        {/* Inline Office Fuel Advance Strip (When Toggled) */}
        {showFuelAdv && (
          <div className="bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <label htmlFor="assign-office-fuel" className="font-bold text-amber-950 dark:text-amber-200">
              Office Fuel Advance (₹)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                ref={fuelInputRef}
                id="assign-office-fuel"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="0"
                value={officeFuelAdvance}
                onChange={(e) => setOfficeFuelAdvance(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                className="w-24 bg-white dark:bg-[#1E1F20] text-slate-900 dark:text-[#E3E3E3] font-mono font-bold text-sm px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/60 text-center"
              />
              <button
                type="button"
                onClick={() => setShowFuelAdv(false)}
                className="min-h-[34px] px-2.5 rounded-lg bg-amber-900 text-white text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {/* Primary CTA for Company Mode, Quick Add, or Manual Entry */}
        {activeSubView === 'list' && assignMode === 'company' && companyCars.length > 0 && (
          <button
            type="button"
            onClick={handleConfirmCompanyAssign}
            disabled={!selectedCompanyCar || !selectedRotatingDriver}
            className={`w-full min-h-[46px] px-4 rounded-xl text-sm font-bold transition ${
              selectedCompanyCar && selectedRotatingDriver
                ? 'bg-slate-900 hover:bg-slate-800 text-white shadow-sm'
                : 'bg-slate-200 dark:bg-[#303235] text-slate-500 dark:text-[#9AA0A6] cursor-not-allowed'
            }`}
          >
            {selectedCompanyCar && selectedRotatingDriver
              ? `Assign ${selectedCompanyCar.vehicle} + ${selectedRotatingDriver.name}`
              : !selectedCompanyCar
              ? 'Select a Company Vehicle above'
              : `Select a Driver for ${selectedCompanyCar.vehicle}`}
          </button>
        )}

        {activeSubView === 'quickAdd' && (
          <div className="flex gap-2">
            {onSaveNewDriverOnly && (
              <button
                type="button"
                onClick={handleQuickAddSaveOnly}
                className="flex-1 min-h-[46px] py-2 px-3 bg-white dark:bg-[#1E1F20] hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-900 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52] text-xs font-bold rounded-xl"
              >
                Save to Fleet Only
              </button>
            )}
            <button
              type="submit"
              form="assign-quick-add-form"
              className="flex-1 min-h-[46px] py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold rounded-xl"
            >
              Save &amp; Assign Now
            </button>
          </div>
        )}

        {activeSubView === 'manual' && (
          <button
            type="submit"
            form="assign-manual-form"
            className="w-full min-h-[46px] bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-bold"
          >
            {isChanging ? 'Update Driver' : 'Confirm & Assign'}
          </button>
        )}

        {/* Compact Secondary Utility Row (Always 1 tap away) */}
        {activeSubView === 'list' && (
          <div className={`grid ${onRequestBrokerCar ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5`}>
            <button
              type="button"
              onClick={() => {
                setQuickAddType(
                  assignMode === 'company' ? 'company' : assignMode === 'acting' ? 'acting' : 'owner'
                );
                setActiveSubView('quickAdd');
              }}
              className="min-h-[38px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold border bg-slate-50 dark:bg-[#242628] hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043] flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">New</span>
            </button>
            {onRequestBrokerCar && (
              <button
                type="button"
                onClick={() => onRequestBrokerCar(trip)}
                className="min-h-[38px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold border bg-blue-50 dark:bg-[#0842A0]/35 hover:bg-blue-100 text-blue-800 dark:text-[#D3E3FD] border-blue-200 dark:border-[#A8C7FA]/40 flex items-center justify-center gap-1"
                title="Send 10-second car allotment link to vendor/broker on WhatsApp"
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Vendor</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowFuelAdv((prev) => {
                  const next = !prev;
                  if (next) {
                    window.requestAnimationFrame(() => fuelInputRef.current?.focus({ preventScroll: true }));
                  }
                  return next;
                });
              }}
              className={`min-h-[38px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 ${
                showFuelAdv || Number(officeFuelAdvance) > 0
                  ? 'bg-amber-50 dark:bg-amber-950/45 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700/60'
                  : 'bg-slate-50 dark:bg-[#242628] hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
              }`}
            >
              <Fuel className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {Number(officeFuelAdvance) > 0 ? `₹${officeFuelAdvance}` : 'Fuel'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('manual')}
              className="min-h-[38px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold border bg-slate-50 dark:bg-[#242628] hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043] flex items-center justify-center gap-1"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Manual</span>
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
