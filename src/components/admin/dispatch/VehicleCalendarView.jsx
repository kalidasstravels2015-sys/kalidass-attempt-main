import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Car,
  Wrench,
  X,
  ClipboardPaste,
  Edit3,
  UserCheck,
  ExternalLink,
  Star,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  CalendarRange
} from 'lucide-react';
import {
  getTodayIsoIST,
  addDaysToIsoDate,
  formatShortDate,
  normalizeManifestStatus,
  computeTripDays,
  formatTripRouteDisplay
} from '../../../utils/adminBookingHelper.js';
import {
  TRIP_CATEGORY,
  TRIP_CATEGORY_OPTIONS,
  buildCanonicalRouteString
} from '../../../utils/tripSchema.js';
import {
  DEFAULT_TURNAROUND_BUFFER_MINS,
  TURNAROUND_BUFFER_OPTIONS,
  buildVehicleRoster,
  buildDriverRoster,
  buildDateRange,
  formatCalendarDayParts,
  getVehicleTripsForDate,
  getDriverTripsForDate,
  getUnassignedTripsForDate,
  checkVehicleConflict,
  checkDriverConflict,
  formatGapLabel,
  suggestNextStartTime
} from '../../../utils/vehicleCalendarHelper.js';
import { buildGoogleCalendarUrl } from '../../../utils/googleCalendarHelper';
import {
  formatCompactVehicleChip,
  formatCompactScheduleSpan,
  formatNormalizedTime,
  formatScannableRouteHeadline,
  formatScannableCustomerName
} from './TripCard.jsx';

function getStatusStyles(trip, status) {
  if (trip?.isServiceBlock) {
    return {
      bg: 'bg-slate-100 dark:bg-[#282A2C] border-slate-300 dark:border-[#4A4E52] text-slate-800 dark:text-[#E3E3E3]',
      badge: 'bg-slate-700 text-white',
      label: 'Service'
    };
  }
  switch (status) {
    case 'On Trip':
      return {
        bg: 'bg-slate-50 dark:bg-[#242628] border-slate-300 dark:border-[#4A4E52] text-slate-900 dark:text-[#E3E3E3]',
        badge: 'bg-emerald-700 text-white',
        label: 'On Trip'
      };
    case 'Quotation':
      return {
        bg: 'bg-slate-50 dark:bg-[#242628] border-dashed border-slate-300 dark:border-[#4A4E52] text-slate-800 dark:text-[#E3E3E3]',
        badge: 'bg-slate-200 dark:bg-[#303235] text-slate-800 dark:text-[#E3E3E3]',
        label: 'Hold'
      };
    case 'Completed':
      return {
        bg: 'bg-slate-50 dark:bg-[#242628] border-slate-200 dark:border-[#3C4043] text-slate-500 dark:text-[#9AA0A6]',
        badge: 'bg-slate-200 dark:bg-[#303235] text-slate-600 dark:text-[#C4C7C5]',
        label: 'Closed'
      };
    default:
      return {
        bg: 'bg-slate-50 dark:bg-[#242628] border-slate-300 dark:border-[#4A4E52] text-slate-900 dark:text-[#E3E3E3]',
        badge: 'bg-slate-900 text-white',
        label: 'Booked'
      };
  }
}

function getShortTripHeadline(trip) {
  if (trip?.isServiceBlock) return trip.notes || 'Service / Maintenance';
  const raw = formatTripRouteDisplay(trip) || String(trip?.dropLocation || '').trim() || trip?.tripCategory || 'Trip';
  const scannable = formatScannableRouteHeadline(raw, trip);
  return scannable.length > 34 ? `${scannable.slice(0, 33)}…` : scannable;
}

export default function VehicleCalendarView({
  trips = [],
  drivers = [],
  activeAdmin = 'Admin 1',
  bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS,
  onBufferMinutesChange,
  onSaveTrip,
  onEditTrip,
  onAssignTrip,
  onOpenPasteModal,
  onToggleOwnVehicle,
  onSwapVehiclePriority,
  showToast
}) {
  const todayIso = useMemo(() => getTodayIsoIST(), []);

  // Default to Day View on mobile (< 768px), 7-Day Grid on desktop
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return 'day';
    return '7day';
  });

  const [calendarEntity, setCalendarEntity] = useState('vehicles'); // 'vehicles' | 'drivers'
  const [startDate, setStartDate] = useState(todayIso);
  const [selectedDay, setSelectedDay] = useState(todayIso);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [freeOnly, setFreeOnly] = useState(false);
  const [ownOnly, setOwnOnly] = useState(false);
  const [showUnassignedList, setShowUnassignedList] = useState(false);
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Cell inspection drawer state: { vehicle, isoDate }
  const [inspectCell, setInspectCell] = useState(null);

  // Quick-book / Service-block modal state
  const [quickBookModal, setQuickBookModal] = useState(null);
  const [qbMode, setQbMode] = useState('booking'); // 'booking' | 'service' | 'acting'
  const [qbVehicleKey, setQbVehicleKey] = useState('');
  const [qbDriverKey, setQbDriverKey] = useState('');
  const [qbCustomerName, setQbCustomerName] = useState('');
  const [qbPhone, setQbPhone] = useState('');
  const [qbPickupDate, setQbPickupDate] = useState(todayIso);
  const [qbPickupTime, setQbPickupTime] = useState('06:00 AM');
  const [qbReturnDate, setQbReturnDate] = useState('');
  const [qbReturnTime, setQbReturnTime] = useState('');
  const [qbCategory, setQbCategory] = useState(TRIP_CATEGORY.OUTSTATION_ROUND);
  const [qbPickupLoc, setQbPickupLoc] = useState('Chennai');
  const [qbDropLoc, setQbDropLoc] = useState('');
  const [qbAgreedRate, setQbAgreedRate] = useState('');
  const [qbStatus, setQbStatus] = useState('Confirmed');
  const [qbNotes, setQbNotes] = useState('');
  const [qbAllowOverlap, setQbAllowOverlap] = useState(false);

  const roster = useMemo(() => buildVehicleRoster(drivers, trips), [drivers, trips]);
  const driverRoster = useMemo(() => buildDriverRoster(drivers, trips), [drivers, trips]);

  const filteredDriverRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return driverRoster.filter((d) => {
      if (q) {
        const hay = `${d.name} ${d.phone} ${d.roleType} ${d.attachedPlate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (freeOnly) {
        const booked = getDriverTripsForDate(d.key, selectedDay, trips, bufferMinutes).filter(
          (e) => e.status !== 'Completed'
        );
        if (booked.length > 0) return false;
      }
      return true;
    });
  }, [driverRoster, searchQuery, freeOnly, selectedDay, trips, bufferMinutes]);

  const dayCount = viewMode === '14day' ? 14 : 7;
  const visibleDates = useMemo(() => buildDateRange(startDate, dayCount), [startDate, dayCount]);

  // Keep selectedDay inside visibleDates when jumping dates in day view
  useEffect(() => {
    if (!visibleDates.includes(selectedDay)) {
      setSelectedDay(visibleDates[0] || todayIso);
    }
  }, [visibleDates, selectedDay, todayIso]);

  const categories = useMemo(() => {
    const set = new Set(roster.map((v) => v.category).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [roster]);

  const ownCount = useMemo(() => roster.filter((v) => v.isOwnVehicle).length, [roster]);

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roster.filter((v) => {
      if (ownOnly && !v.isOwnVehicle) return false;
      if (categoryFilter !== 'ALL' && v.category !== categoryFilter) return false;
      if (q) {
        const hay = `${v.vehicle} ${v.plate} ${v.driverName} ${v.driverPhone} ${v.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (freeOnly) {
        const checkDate = viewMode === 'day' ? selectedDay : startDate;
        const booked = getVehicleTripsForDate(v.key, checkDate, trips, bufferMinutes).filter(
          (e) => e.status !== 'Completed'
        );
        if (booked.length > 0) return false;
      }
      return true;
    });
  }, [roster, ownOnly, categoryFilter, searchQuery, freeOnly, viewMode, selectedDay, startDate, trips, bufferMinutes]);

  // Unassigned trips across visible dates
  const unassignedByDate = useMemo(() => {
    const map = {};
    for (const d of visibleDates) {
      map[d] = getUnassignedTripsForDate(d, trips);
    }
    return map;
  }, [visibleDates, trips]);

  const totalUnassignedInRange = useMemo(() => {
    const seen = new Set();
    for (const d of visibleDates) {
      for (const item of unassignedByDate[d] || []) {
        seen.add(item.trip.id);
      }
    }
    return seen.size;
  }, [visibleDates, unassignedByDate]);

  // Day-view summary stats
  const dayStats = useMemo(() => {
    let free = 0;
    let booked = 0;
    let splitDay = 0;
    for (const v of filteredRoster) {
      const items = getVehicleTripsForDate(v.key, selectedDay, trips, bufferMinutes);
      const active = items.filter((e) => e.status !== 'Completed');
      if (active.length === 0) free++;
      else {
        booked++;
        if (items.length >= 2) splitDay++;
      }
    }
    const needsCar = (unassignedByDate[selectedDay] || []).length;
    return { free, booked, splitDay, needsCar };
  }, [filteredRoster, selectedDay, trips, bufferMinutes, unassignedByDate]);

  const shiftRange = (deltaDays) => {
    const nextStart = addDaysToIsoDate(startDate, deltaDays);
    setStartDate(nextStart);
    setSelectedDay(addDaysToIsoDate(selectedDay, deltaDays));
  };

  const jumpToday = () => {
    setStartDate(todayIso);
    setSelectedDay(todayIso);
  };

  const openQuickBook = ({
    vehicle = null,
    driver = null,
    isoDate = selectedDay,
    mode = 'booking',
    suggestedTime = '06:00 AM'
  } = {}) => {
    setQbMode(mode);
    setQbVehicleKey(mode === 'acting' ? '' : vehicle?.key || filteredRoster[0]?.key || roster[0]?.key || '');
    setQbDriverKey(driver?.key || '');
    setQbCustomerName(mode === 'service' ? 'Vehicle Service / Maintenance' : '');
    setQbPhone('');
    setQbPickupDate(isoDate || todayIso);
    setQbPickupTime(mode === 'service' ? '06:00 AM' : suggestedTime);
    setQbReturnDate(isoDate || todayIso);
    setQbReturnTime(mode === 'service' ? '11:00 PM' : '');
    setQbCategory(mode === 'acting' ? TRIP_CATEGORY.ACTING_DRIVER : TRIP_CATEGORY.OUTSTATION_ROUND);
    setQbPickupLoc('Chennai');
    setQbDropLoc('');
    setQbAgreedRate('');
    setQbStatus('Confirmed');
    setQbNotes(mode === 'service' ? 'Scheduled Service / Maintenance' : '');
    setQbAllowOverlap(false);
    setQuickBookModal({ vehicle, driver, isoDate });
  };

  const selectedQuickVehicle = useMemo(
    () => roster.find((v) => v.key === qbVehicleKey) || null,
    [roster, qbVehicleKey]
  );

  const selectedQuickDriver = useMemo(
    () => driverRoster.find((d) => d.key === qbDriverKey) || null,
    [driverRoster, qbDriverKey]
  );

  // Live conflict check inside Quick-Book modal (checks Vehicle AND Driver independently!)
  const quickBookConflict = useMemo(() => {
    if (!quickBookModal || !qbPickupDate) {
      return { level: 'clear', conflicts: [], reason: '' };
    }
    const effectiveDriverName =
      selectedQuickDriver?.name || (!selectedQuickVehicle?.isOwnVehicle ? selectedQuickVehicle?.driverName : '') || '';
    const effectiveDriverPhone =
      selectedQuickDriver?.phone || (!selectedQuickVehicle?.isOwnVehicle ? selectedQuickVehicle?.driverPhone : '') || '';

    const candidate = {
      vehicleNumber: qbMode === 'acting' ? '' : selectedQuickVehicle?.plate || '',
      driverName: effectiveDriverName,
      driverPhone: effectiveDriverPhone,
      pickupDate: qbPickupDate,
      pickupTime: qbPickupTime,
      returnDate: qbReturnDate || qbPickupDate,
      returnTime: qbReturnTime,
      tripCategory: qbMode === 'acting' ? TRIP_CATEGORY.ACTING_DRIVER : qbCategory,
      isServiceBlock: qbMode === 'service'
    };

    const vehRes =
      qbMode !== 'acting' && selectedQuickVehicle
        ? checkVehicleConflict(candidate, trips, { bufferMinutes })
        : { level: 'clear', conflicts: [] };
    const drvRes =
      effectiveDriverName || effectiveDriverPhone
        ? checkDriverConflict(candidate, trips, { bufferMinutes })
        : { level: 'clear', conflicts: [] };

    const rank = { overlap: 3, tight: 2, hold: 1, clear: 0 };
    if (rank[vehRes.level] >= rank[drvRes.level] && vehRes.level !== 'clear') {
      return { ...vehRes, reason: 'Vehicle' };
    }
    if (drvRes.level !== 'clear') {
      return { ...drvRes, reason: `Driver (${effectiveDriverName})` };
    }
    return { level: 'clear', conflicts: [], reason: '' };
  }, [
    quickBookModal,
    selectedQuickVehicle,
    selectedQuickDriver,
    qbPickupDate,
    qbPickupTime,
    qbReturnDate,
    qbReturnTime,
    qbCategory,
    qbMode,
    trips,
    bufferMinutes
  ]);

  const handleQuickBookSubmit = (e) => {
    e.preventDefault();
    const isActing = qbMode === 'acting';
    if (!isActing && !selectedQuickVehicle) {
      showToast?.('Please select a vehicle.', 'error');
      return;
    }
    if (isActing && !selectedQuickDriver) {
      showToast?.('Please select a driver for Acting Duty.', 'error');
      return;
    }
    if (quickBookConflict.level === 'overlap' && !qbAllowOverlap) {
      showToast?.('Time overlap detected! Adjust time or check "Override overlap" to proceed.', 'error');
      return;
    }

    const isService = qbMode === 'service';
    const effectiveCategory = isService
      ? 'Service Block'
      : isActing
      ? TRIP_CATEGORY.ACTING_DRIVER
      : qbCategory;
    const isLocal = effectiveCategory === TRIP_CATEGORY.LOCAL_PACKAGE;
    const effectiveReturnDate = !isLocal && qbReturnDate && qbReturnDate >= qbPickupDate ? qbReturnDate : '';
    const days = effectiveReturnDate ? computeTripDays(qbPickupDate, effectiveReturnDate) : 1;
    const idPrefix = isService ? 'SRV' : isActing ? 'ACT' : 'KT';
    const tripId = `${idPrefix}-${String(Date.now()).slice(-6)}`;

    const assignedDriverName = isService
      ? ''
      : selectedQuickDriver?.name || (!selectedQuickVehicle?.isOwnVehicle ? selectedQuickVehicle?.driverName : '') || '';
    const assignedDriverPhone = isService
      ? ''
      : selectedQuickDriver?.phone || (!selectedQuickVehicle?.isOwnVehicle ? selectedQuickVehicle?.driverPhone : '') || '';

    const newTrip = {
      id: tripId,
      customerName: isService ? 'Vehicle Service / Maintenance' : qbCustomerName.trim() || 'Direct Booking',
      phone: isService ? '' : qbPhone.replace(/\D/g, '').slice(-10),
      pickupDate: qbPickupDate,
      pickupTime: qbPickupTime || '06:00 AM',
      returnDate: effectiveReturnDate,
      returnTime: qbReturnTime.trim(),
      days,
      vehicle: isActing ? 'Acting Driver (Customer Car)' : selectedQuickVehicle?.vehicle || 'Cab',
      vehicleNumber: isActing ? '' : selectedQuickVehicle?.plate || '',
      driverName: assignedDriverName,
      driverPhone: assignedDriverPhone,
      tripCategory: effectiveCategory,
      pickupLocation: isService ? 'Workshop / Garage' : qbPickupLoc.trim() || 'Chennai',
      dropLocation: isService || isLocal ? '' : qbDropLoc.trim(),
      route: isService
        ? qbNotes.trim() || 'Vehicle Service'
        : buildCanonicalRouteString({
            tripCategory: effectiveCategory,
            pickupLocation: qbPickupLoc.trim() || 'Chennai',
            dropLocation: isLocal ? '' : qbDropLoc.trim()
          }),
      agreedRate: isService ? 0 : Math.max(0, Number(qbAgreedRate) || 0),
      advance: 0,
      manifestStatus: isService ? 'Confirmed' : qbStatus,
      isServiceBlock: isService,
      notes: qbNotes.trim(),
      bookedBy: activeAdmin,
      updatedBy: activeAdmin,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    onSaveTrip?.(newTrip);
    setQuickBookModal(null);
    setInspectCell(null);
    showToast?.(
      isService
        ? `Blocked ${selectedQuickVehicle?.plate || selectedQuickVehicle?.vehicle} for Service.`
        : isActing
        ? `Booked Acting Driver ${assignedDriverName} (#${tripId})!`
        : `Booked ${selectedQuickVehicle?.plate || selectedQuickVehicle?.vehicle} (#${tripId})!`
    );
  };

  const handleMarkClosedEarly = (trip) => {
    onSaveTrip?.({
      ...trip,
      manifestStatus: 'Completed',
      completedAt: new Date().toISOString(),
      updatedBy: activeAdmin
    });
    showToast?.(`Marked #${trip.id} Closed — car is now clear for next trip.`);
  };

  // Live items for currently inspected cell
  const inspectItems = useMemo(() => {
    if (!inspectCell) return [];
    return getVehicleTripsForDate(inspectCell.vehicle.key, inspectCell.isoDate, trips, bufferMinutes);
  }, [inspectCell, trips, bufferMinutes]);

  const selectedDayParts = useMemo(
    () => formatCalendarDayParts(viewMode === 'day' ? selectedDay : startDate),
    [viewMode, selectedDay, startDate]
  );
  const activeFilterCount =
    (categoryFilter !== 'ALL' ? 1 : 0) + (searchQuery.trim() ? 1 : 0);

  return (
    <div className="space-y-2.5">
      {/* Google Calendar-Style Minimal Header (1 compact row — zero button clutter) */}
      <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] px-2.5 py-2 shadow-xs space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          {/* Month / Date Stepper */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftRange(viewMode === 'day' ? -7 : -dayCount)}
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-700 dark:text-[#C4C7C5]"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <label className="relative inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#303235] cursor-pointer">
              <span className="font-extrabold text-sm text-slate-900 dark:text-[#E3E3E3]">
                {selectedDayParts.monthShort} {String(selectedDay || startDate).slice(0, 4)}
              </span>
              <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-[#9AA0A6]" />
              <input
                type="date"
                value={viewMode === 'day' ? selectedDay : startDate}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setStartDate(v);
                  setSelectedDay(v);
                }}
                className="sr-only"
                aria-label="Jump to date"
              />
            </label>
            <button
              type="button"
              onClick={() => shiftRange(viewMode === 'day' ? 7 : dayCount)}
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-700 dark:text-[#C4C7C5]"
              aria-label="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Right Minimal Controls: Today · Grid Toggle · Filter/Pin Sheet */}
          <div className="flex items-center gap-1">
            {selectedDay !== todayIso && (
              <button
                type="button"
                onClick={jumpToday}
                className="h-8 px-2.5 rounded-full bg-blue-50 dark:bg-[#0842A0]/35 text-blue-700 dark:text-[#A8C7FA] text-[11px] font-extrabold"
              >
                Today
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'day' ? '7day' : 'day'))}
              className={`h-8 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 border transition ${
                viewMode !== 'day'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-[#A8C7FA] dark:text-[#062E6F] dark:border-[#A8C7FA]'
                  : 'bg-slate-50 dark:bg-[#242628] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
              }`}
              title={viewMode === 'day' ? 'Switch to 7-Day Grid' : 'Switch to Day View'}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>{viewMode === 'day' ? 'Grid' : 'Day'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowFilterSheet(true)}
              className={`relative w-8 h-8 rounded-full flex items-center justify-center border transition ${
                activeFilterCount > 0
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-[#A8C7FA] dark:text-[#062E6F] dark:border-[#A8C7FA]'
                  : 'bg-slate-50 dark:bg-[#242628] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
              }`}
              aria-label="Calendar Filters & Options"
              title="Calendar Filters & Options"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-slate-900 border border-white" />
              )}
            </button>
          </div>
        </div>

        {/* 7-Day Horizontal Date Strip (calm slate theme) */}
        {viewMode === 'day' && (
          <div className="grid grid-cols-7 gap-1 pt-0.5">
            {visibleDates.slice(0, 7).map((iso) => {
              const parts = formatCalendarDayParts(iso);
              const isSelected = iso === selectedDay;
              const isToday = iso === todayIso;
              const busyCount =
                calendarEntity === 'drivers'
                  ? filteredDriverRoster.reduce(
                      (acc, d) =>
                        acc + (getDriverTripsForDate(d.key, iso, trips, bufferMinutes).length > 0 ? 1 : 0),
                      0
                    )
                  : filteredRoster.reduce(
                      (acc, v) =>
                        acc + (getVehicleTripsForDate(v.key, iso, trips, bufferMinutes).length > 0 ? 1 : 0),
                      0
                    );
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDay(iso)}
                  className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition ${
                    isSelected
                      ? 'bg-slate-900 text-white dark:bg-[#A8C7FA] dark:text-[#062E6F]'
                      : isToday
                      ? 'bg-slate-100 dark:bg-[#282A2C] text-slate-900 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52]'
                      : 'hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-600 dark:text-[#C4C7C5]'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase opacity-75">{parts.weekday}</span>
                  <span className="text-sm font-extrabold leading-none">{parts.dayNum}</span>
                  <span className="flex items-center gap-0.5 h-1">
                    {busyCount > 0 &&
                      Array.from({ length: Math.min(3, busyCount) }).map((_, i) => (
                        <span
                          key={i}
                          className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white dark:bg-[#062E6F]' : 'bg-slate-500 dark:bg-[#9AA0A6]'}`}
                        />
                      ))}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Calm 2-Entity Switch (Vehicles vs Drivers/Acting) + Minimal Filter Chips */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex bg-slate-200/70 dark:bg-[#282A2C] p-0.5 rounded-xl border border-transparent dark:border-[#3C4043]">
          <button
            type="button"
            onClick={() => setCalendarEntity('vehicles')}
            className={`h-8 px-3 rounded-lg text-xs font-bold transition ${
              calendarEntity === 'vehicles' ? 'bg-white dark:bg-[#0842A0]/75 text-slate-900 dark:text-[#D3E3FD] shadow-xs' : 'text-slate-600 dark:text-[#C4C7C5]'
            }`}
          >
            Vehicles ({roster.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setCalendarEntity('drivers');
              setViewMode('day');
            }}
            className={`h-8 px-3 rounded-lg text-xs font-bold transition ${
              calendarEntity === 'drivers' ? 'bg-white dark:bg-[#0842A0]/75 text-slate-900 dark:text-[#D3E3FD] shadow-xs' : 'text-slate-600 dark:text-[#C4C7C5]'
            }`}
          >
            Drivers / Acting ({driverRoster.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {calendarEntity === 'vehicles' && (
            <button
              type="button"
              onClick={() => setOwnOnly((prev) => !prev)}
              className={`h-8 px-2.5 rounded-full text-xs font-bold whitespace-nowrap border transition ${
                ownOnly
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-[#A8C7FA] dark:text-[#062E6F] dark:border-[#A8C7FA]'
                  : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
              }`}
            >
              Company ({ownCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => setFreeOnly((prev) => !prev)}
            className={`h-8 px-2.5 rounded-full text-xs font-bold whitespace-nowrap border transition ${
              freeOnly
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-[#A8C7FA] dark:text-[#062E6F] dark:border-[#A8C7FA]'
                : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
            }`}
          >
            Free Only
          </button>
        </div>
      </div>

      {/* Compact 1-Line Unassigned Bar (expands only on tap) */}
      {totalUnassignedInRange > 0 && (
        <div className="bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowUnassignedList((v) => !v)}
            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-[#282A2C] transition"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              <span className="text-xs font-bold text-slate-900 dark:text-[#E3E3E3] truncate">
                {totalUnassignedInRange} {totalUnassignedInRange === 1 ? 'trip needs' : 'trips need'} a car
              </span>
            </div>
            <span className="text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] shrink-0">
              {showUnassignedList ? 'Hide ▲' : 'Assign ▼'}
            </span>
          </button>

          {showUnassignedList && (
            <div className="px-3 pb-3 pt-1 border-t border-slate-100 dark:border-[#2E3134] space-y-2">
              {Array.from(
                new Map(
                  visibleDates
                    .flatMap((d) => unassignedByDate[d] || [])
                    .map((item) => [item.trip.id, item])
                ).values()
              ).map(({ trip }) => {
                const { datePart, durationTag } = formatCompactScheduleSpan(trip);
                const vehChip = formatCompactVehicleChip(trip.vehicle, trip.paxCount);
                const routeLine = formatScannableRouteHeadline(
                  formatTripRouteDisplay(trip) || trip.dropLocation || trip.tripCategory || 'Trip',
                  trip
                );
                const custName = formatScannableCustomerName(trip.customerName, routeLine);
                return (
                  <div
                    key={trip.id}
                    className="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl p-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                        <span className="font-bold text-[var(--md-sys-color-on-surface)]">{datePart}</span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] font-semibold">
                          {durationTag}
                        </span>
                        <span className="font-mono text-[var(--md-sys-color-on-surface)]">
                          {formatNormalizedTime(trip.pickupTime)}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] font-semibold border border-[var(--md-sys-color-outline-variant)]/70">
                          {vehChip}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[var(--md-sys-color-on-surface)] truncate">
                        {routeLine}
                      </div>
                      <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                        {custName} · #{trip.id}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAssignTrip?.(trip)}
                      className="shrink-0 min-h-[40px] px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] text-xs font-semibold"
                    >
                      Assign
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Empty Fleet State */}
      {calendarEntity === 'drivers' ? (
        /* ==================== DRIVERS & ACTING DUTIES VIEW ==================== */
        <div className="space-y-2">
          {filteredDriverRoster.length === 0 ? (
            <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] p-6 text-center text-xs text-slate-500 dark:text-[#9AA0A6]">
              No drivers match this filter.
            </div>
          ) : (
            filteredDriverRoster.map((d) => {
              const items = getDriverTripsForDate(d.key, selectedDay, trips, bufferMinutes);
              const isFree = items.filter((e) => e.status !== 'Completed').length === 0;
              return (
                <div
                  key={d.key}
                  className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 dark:text-[#E3E3E3]">{d.name}</span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5]">
                          {d.roleType}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#9AA0A6] mt-0.5 font-mono">
                        {d.phone || 'No phone'}
                        {d.attachedPlate ? ` · ${d.attachedPlate}` : ''}
                      </div>
                    </div>

                    {isFree ? (
                      <button
                        type="button"
                        onClick={() =>
                          openQuickBook({ driver: d, isoDate: selectedDay, mode: 'acting' })
                        }
                        className="shrink-0 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-900 dark:text-[#E3E3E3] border border-slate-200 dark:border-[#3C4043] text-xs font-bold flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Acting Duty</span>
                      </button>
                    ) : (
                      <span className="shrink-0 px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold">
                        {items.length} {items.length === 1 ? 'Duty' : 'Duties'}
                      </span>
                    )}
                  </div>

                  {items.length > 0 && (
                    <div className="space-y-1.5">
                      {items.map((entry, idx) => {
                        const style = getStatusStyles(entry.trip, entry.status);
                        const isActingTrip =
                          entry.trip.tripCategory === TRIP_CATEGORY.ACTING_DRIVER ||
                          !entry.trip.vehicleNumber;
                        return (
                          <div
                            key={entry.trip.id || idx}
                            onClick={() => onEditTrip?.(entry.trip)}
                            className={`cursor-pointer p-2.5 rounded-xl border ${style.bg}`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                              <span>
                                {entry.window.startTimeLabel} → {entry.window.endTimeLabel}
                              </span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] text-slate-700 dark:text-[#C4C7C5]">
                                {isActingTrip
                                  ? 'Acting Duty (Customer Car)'
                                  : `Driving ${entry.trip.vehicleNumber}`}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-slate-800 dark:text-[#E3E3E3] mt-0.5 truncate">
                              {getShortTripHeadline(entry.trip)} · {entry.trip.customerName}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : roster.length === 0 ? (
        <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] p-8 text-center space-y-2">
          <Car className="w-8 h-8 text-slate-400 dark:text-[#9AA0A6] mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-[#E3E3E3]">No vehicles in your fleet roster yet</p>
          <p className="text-xs text-slate-500 dark:text-[#9AA0A6] max-w-md mx-auto">
            Add your vehicles and drivers in the <strong>Drivers</strong> tab (or assign a car number on any trip) and they will automatically appear as rows on this calendar.
          </p>
        </div>
      ) : viewMode === 'day' ? (
        /* ==================== MOBILE / DAY VIEW ==================== */
        <div className="space-y-2">

          {/* Vehicle Cards for Selected Day (Calm Monochrome) */}
          <div className="space-y-2">
            {filteredRoster.map((v, vIdx) => {
              const items = getVehicleTripsForDate(v.key, selectedDay, trips, bufferMinutes);
              const isFree = items.filter((e) => e.status !== 'Completed').length === 0;
              const prevIsOwn = vIdx > 0 ? filteredRoster[vIdx - 1].isOwnVehicle : null;
              const showCompanyHeader = v.isOwnVehicle && vIdx === 0;
              const showAttachedHeader = !v.isOwnVehicle && (vIdx === 0 || prevIsOwn === true);
              return (
                <React.Fragment key={v.key}>
                  {showCompanyHeader && (
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9AA0A6] px-1 pt-0.5">
                      Company Vehicles (Priority)
                    </div>
                  )}
                  {showAttachedHeader && (
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-[#9AA0A6] px-1 pt-2">
                      Attached Owner-Drivers
                    </div>
                  )}
                  <div
                    className={`rounded-2xl border p-3 space-y-2 ${
                      v.isOwnVehicle
                        ? 'bg-white dark:bg-[#1E1F20] border-slate-400 dark:border-[#5F6368] shadow-xs'
                        : 'bg-white dark:bg-[#1E1F20] border-slate-200 dark:border-[#3C4043]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {v.isOwnVehicle && (
                            <span className="text-[9px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-900 text-white dark:bg-[#A8C7FA] dark:text-[#062E6F]">
                              Company
                            </span>
                          )}
                          <span
                            title={v.vehicle}
                            className="font-bold text-sm text-slate-900 dark:text-[#E3E3E3]"
                          >
                            {formatCompactVehicleChip(v.vehicle)}
                          </span>
                          {v.plate && (
                            <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043]">
                              {v.plate}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#9AA0A6] mt-0.5">
                          {v.isOwnVehicle
                            ? 'Rotating company drivers (assign per trip)'
                            : `${v.driverName || 'Owner-Driver'}${v.driverPhone ? ` · ${v.driverPhone}` : ''}`}
                        </div>
                      </div>

                      {isFree ? (
                        <button
                          type="button"
                          onClick={() => openQuickBook({ vehicle: v, isoDate: selectedDay })}
                          className="shrink-0 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-900 dark:text-[#E3E3E3] border border-slate-200 dark:border-[#3C4043] text-xs font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Book</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setInspectCell({ vehicle: v, isoDate: selectedDay })}
                          className="shrink-0 px-2.5 py-1 rounded-xl bg-slate-900 text-white dark:bg-[#A8C7FA] dark:text-[#062E6F] text-[11px] font-bold"
                        >
                          {items.length >= 2 ? `${items.length} Trips` : 'Details'}
                        </button>
                      )}
                    </div>

                    {items.length > 0 && (
                      <div className="space-y-1.5">
                        {items.map((entry, idx) => {
                          const style = getStatusStyles(entry.trip, entry.status);
                          return (
                            <React.Fragment key={entry.trip.id || idx}>
                              {idx > 0 && (
                                <div
                                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${
                                    entry.gapStatus === 'overlap'
                                      ? 'bg-red-50 dark:bg-red-950/45 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60'
                                      : entry.gapStatus === 'tight'
                                      ? 'bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60'
                                      : 'bg-slate-50 dark:bg-[#242628] text-slate-600 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043]'
                                  }`}
                                >
                                  {entry.gapStatus === 'overlap'
                                    ? `Overlap by ${formatGapLabel(Math.abs(entry.gapBeforeMinutes))}`
                                    : entry.gapStatus === 'tight'
                                    ? `Tight turnaround: ${formatGapLabel(entry.gapBeforeMinutes)} gap`
                                    : `${formatGapLabel(entry.gapBeforeMinutes)} turnaround gap`}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => setInspectCell({ vehicle: v, isoDate: selectedDay })}
                                className={`w-full text-left p-2.5 rounded-xl border ${style.bg} transition hover:bg-slate-100 dark:hover:bg-[#303235]`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                                  <span>
                                    {entry.role === 'end'
                                      ? `↙ Closes ${entry.window.endTimeLabel}`
                                      : entry.role === 'middle'
                                      ? '↔ Multi-Day Trip'
                                      : entry.role === 'start'
                                      ? `↗ Starts ${entry.window.startTimeLabel}`
                                      : `${entry.window.startTimeLabel} → ${entry.window.endTimeLabel}`}
                                  </span>
                                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${style.badge}`}>
                                    {style.label}
                                  </span>
                                </div>
                                <div className="text-xs font-semibold mt-0.5 truncate">
                                  {getShortTripHeadline(entry.trip)} · {entry.trip.customerName}
                                </div>
                                {(entry.trip.driverName || entry.trip.bookedBy) && (
                                  <div className="text-[10px] text-slate-500 dark:text-[#9AA0A6] mt-0.5 flex items-center justify-between gap-2">
                                    <span>
                                      {entry.trip.driverName ? `Driver: ${entry.trip.driverName}` : 'Driver not assigned'}
                                    </span>
                                    {entry.trip.bookedBy && <span>by {entry.trip.bookedBy}</span>}
                                  </div>
                                )}
                              </button>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      ) : (
        /* ==================== 7-DAY / 14-DAY MATRIX GRID ==================== */
        <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left min-w-[760px]">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="sticky left-0 z-20 bg-slate-900 px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider w-[190px] min-w-[190px] border-r border-slate-700">
                    Vehicle / Driver
                  </th>
                  {visibleDates.map((iso) => {
                    const p = formatCalendarDayParts(iso);
                    const isToday = iso === todayIso;
                    return (
                      <th
                        key={iso}
                        className={`px-2 py-2 text-center border-r border-slate-800 min-w-[130px] ${
                          isToday ? 'bg-blue-700 text-white' : p.isWeekend ? 'bg-slate-800' : ''
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase opacity-80">
                          {p.weekday} · {p.monthShort}
                        </div>
                        <div className="text-sm font-extrabold leading-tight">
                          {p.dayNum}
                          {isToday && (
                            <span className="ml-1 text-[9px] bg-white dark:bg-[#1E1F20] text-blue-700 dark:text-[#A8C7FA] px-1 py-0.2 rounded font-extrabold">
                              TODAY
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#3C4043]">
                {filteredRoster.map((v, vIdx) => (
                  <tr
                    key={v.key}
                    className={v.isOwnVehicle ? 'bg-amber-50/35 hover:bg-amber-50/60 dark:bg-amber-950/25 dark:hover:bg-amber-950/40' : 'hover:bg-slate-50/70 dark:hover:bg-[#282A2C]/70'}
                  >
                    {/* Sticky Vehicle Info Cell */}
                    <td
                      className={`sticky left-0 z-10 px-3 py-2.5 border-r border-slate-200 dark:border-[#3C4043] align-top ${
                        v.isOwnVehicle ? 'bg-amber-50 dark:bg-amber-950/45' : 'bg-white dark:bg-[#1E1F20]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="font-extrabold text-xs text-slate-900 dark:text-[#E3E3E3] leading-snug flex items-center gap-1 flex-wrap">
                          {v.isOwnVehicle && (
                            <span className="text-[9px] font-extrabold uppercase px-1 py-0.2 rounded bg-slate-900 text-white">
                              Company
                            </span>
                          )}
                          <span>{v.vehicle}</span>
                        </div>
                      </div>
                      {v.plate && (
                        <div className="text-[11px] font-mono font-bold text-blue-700 dark:text-[#A8C7FA] mt-0.5">{v.plate}</div>
                      )}
                      {v.driverName && (
                        <div className="text-[10px] text-slate-500 dark:text-[#9AA0A6] truncate mt-0.5">{v.driverName}</div>
                      )}
                    </td>

                    {/* Date Cells */}
                    {visibleDates.map((iso) => {
                      const items = getVehicleTripsForDate(v.key, iso, trips, bufferMinutes);
                      const isToday = iso === todayIso;

                      if (items.length === 0) {
                        return (
                          <td
                            key={iso}
                            className={`p-1.5 border-r border-slate-100 dark:border-[#2E3134] align-middle text-center ${
                              isToday ? 'bg-blue-50/30 dark:bg-[#0842A0]/20' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openQuickBook({ vehicle: v, isoDate: iso })}
                              className="w-full min-h-[58px] rounded-xl border border-dashed border-slate-200 dark:border-[#3C4043] hover:border-emerald-400 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 text-[11px] font-bold text-slate-400 dark:text-[#9AA0A6] hover:text-emerald-700 flex items-center justify-center gap-1 transition"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Free</span>
                            </button>
                          </td>
                        );
                      }

                      return (
                        <td
                          key={iso}
                          className={`p-1.5 border-r border-slate-100 dark:border-[#2E3134] align-top ${
                            isToday ? 'bg-blue-50/30 dark:bg-[#0842A0]/20' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setInspectCell({ vehicle: v, isoDate: iso })}
                            className="w-full text-left space-y-1 focus:outline-none"
                          >
                            {items.length >= 2 && (
                              <div className="flex items-center justify-between text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-200">
                                <span>{items.length} TRIPS</span>
                                {items.some((e) => e.gapStatus === 'overlap') ? (
                                  <span className="text-red-700 dark:text-red-300">🔴 OVERLAP</span>
                                ) : items.some((e) => e.gapStatus === 'tight') ? (
                                  <span className="text-amber-800 dark:text-amber-200">⚠ TIGHT</span>
                                ) : (
                                  <span className="text-emerald-700 dark:text-emerald-300">🟢 SAFE</span>
                                )}
                              </div>
                            )}

                            {items.map((entry, idx) => {
                              const style = getStatusStyles(entry.trip, entry.status);
                              return (
                                <div
                                  key={entry.trip.id || idx}
                                  className={`p-1.5 rounded-lg border text-[10px] leading-tight ${style.bg}`}
                                >
                                  <div className="flex items-center justify-between gap-1 font-extrabold">
                                    <span className="truncate">
                                      {entry.role === 'end'
                                        ? `↙ ${entry.window.endTimeLabel}`
                                        : entry.role === 'middle'
                                        ? '↔ All Day'
                                        : entry.role === 'start'
                                        ? `↗ ${entry.window.startTimeLabel}`
                                        : `${entry.window.startTimeLabel}`}
                                    </span>
                                    {entry.trip.bookedBy && (
                                      <span className="text-[9px] opacity-75 shrink-0">
                                        {entry.trip.bookedBy.slice(0, 6)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="font-bold truncate mt-0.5">
                                    {getShortTripHeadline(entry.trip)}
                                  </div>
                                  {!entry.trip.isServiceBlock && (
                                    <div className="text-[9px] opacity-80 truncate">
                                      {entry.trip.customerName}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== FILTER, SEARCH & PIN DIALOG ==================== */}
      {showFilterSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setShowFilterSheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--md-sys-color-surface-container-low)] w-full sm:max-w-sm rounded-[28px] p-5 shadow-2xl space-y-4 border border-[var(--md-sys-color-outline-variant)]"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[var(--md-sys-color-outline-variant)]">
              <h3 className="font-semibold text-base text-[var(--md-sys-color-on-surface)]">Calendar options</h3>
              <button
                type="button"
                onClick={() => setShowFilterSheet(false)}
                className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center"
                aria-label="Close options"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#9AA0A6] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search car, plate, or driver..."
                className="w-full min-h-[42px] pl-9 pr-3 bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs font-medium"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-[#9AA0A6] mb-1">Car Category</label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs font-bold text-slate-800 dark:text-[#E3E3E3]"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? `All (${roster.length})` : c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-[#9AA0A6] mb-1">Turnaround Buffer</label>
                <select
                  value={bufferMinutes}
                  onChange={(e) => onBufferMinutesChange?.(Number(e.target.value))}
                  className="w-full min-h-[40px] px-2.5 bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs font-bold text-slate-800 dark:text-[#E3E3E3]"
                >
                  {TURNAROUND_BUFFER_OPTIONS.map((mins) => (
                    <option key={mins} value={mins}>
                      {formatGapLabel(mins)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              {(categoryFilter !== 'ALL' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] text-xs font-bold"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFilterSheet(false)}
                className="flex-1 min-h-[42px] rounded-xl bg-slate-900 text-white text-xs font-extrabold"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VEHICLE DAY DETAIL DIALOG ==================== */}
      {inspectCell && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setInspectCell(null)}
        >
          <div
            className="bg-[var(--md-sys-color-surface-container-low)] rounded-[28px] border border-[var(--md-sys-color-outline-variant)] max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-[#2E3134] pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 title={inspectCell.vehicle.vehicle} className="font-extrabold text-base text-slate-900 dark:text-[#E3E3E3]">
                    {formatCompactVehicleChip(inspectCell.vehicle.vehicle)}
                  </h3>
                  {inspectCell.vehicle.plate && (
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-[#0842A0]/35 text-blue-700 dark:text-[#A8C7FA] border border-blue-200 dark:border-[#A8C7FA]/30">
                      {inspectCell.vehicle.plate}
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-slate-600 dark:text-[#C4C7C5] mt-0.5">
                  {formatShortDate(inspectCell.isoDate, true)}
                  {inspectCell.vehicle.driverName ? ` · Driver: ${inspectCell.vehicle.driverName}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectCell(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-600 dark:text-[#C4C7C5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspectItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#9AA0A6] text-center py-4">
                This vehicle is completely free on {formatShortDate(inspectCell.isoDate)}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {inspectItems.map((entry, idx) => {
                  const style = getStatusStyles(entry.trip, entry.status);
                  const gcalUrl = buildGoogleCalendarUrl(entry.trip);
                  return (
                    <React.Fragment key={entry.trip.id || idx}>
                      {idx > 0 && (
                        <div
                          className={`text-xs font-bold px-3 py-1.5 rounded-xl text-center ${
                            entry.gapStatus === 'overlap'
                              ? 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 border border-red-300 dark:border-red-700/60'
                              : entry.gapStatus === 'tight'
                              ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700/60'
                              : 'bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60'
                          }`}
                        >
                          {entry.gapStatus === 'overlap'
                            ? `Time Overlap (${formatGapLabel(Math.abs(entry.gapBeforeMinutes))}) — Change Car or Time`
                            : entry.gapStatus === 'tight'
                            ? `Tight Turnaround Gap: ${formatGapLabel(entry.gapBeforeMinutes)}`
                            : `${formatGapLabel(entry.gapBeforeMinutes)} Safe Turnaround Gap`}
                        </div>
                      )}

                      <div className={`rounded-2xl border p-3 space-y-2 ${style.bg}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold">
                            {entry.role === 'end'
                              ? `↙ Closing Trip · Ends ${entry.window.endTimeLabel}${entry.window.isEstimatedEnd ? ' (est.)' : ''}`
                              : entry.role === 'start'
                              ? `↗ Starting Multi-Day · ${entry.window.startTimeLabel}`
                              : entry.role === 'middle'
                              ? `↔ Multi-Day Trip (Day in progress)`
                              : `${entry.window.startTimeLabel} → ${entry.window.endTimeLabel}${entry.window.isEstimatedEnd ? ' (est.)' : ''}`}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${style.badge}`}>
                            {style.label}
                          </span>
                        </div>

                        <div className="text-xs font-bold">
                          {formatScannableRouteHeadline(
                            formatTripRouteDisplay(entry.trip) || entry.trip.route || entry.trip.notes || 'Trip',
                            entry.trip
                          )}
                        </div>
                        <div className="text-[11px] opacity-90">
                          {formatScannableCustomerName(entry.trip.customerName, entry.trip.route || '')} · #{entry.trip.id}
                          {entry.trip.phone ? ` · ${entry.trip.phone}` : ''}
                        </div>
                        <div className="flex items-center justify-between text-[10px] opacity-80">
                          <span>
                            {formatShortDate(entry.window.startIso)}
                            {entry.window.isMultiDay ? ` → ${formatShortDate(entry.window.endIso)}` : ''}
                          </span>
                          <span>
                            {entry.trip.bookedBy ? `Booked by ${entry.trip.bookedBy}` : ''}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {entry.status !== 'Completed' && !entry.trip.isServiceBlock && (
                            <button
                              type="button"
                              onClick={() => handleMarkClosedEarly(entry.trip)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Mark Closed</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setInspectCell(null);
                              onEditTrip?.(entry.trip);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-[#1E1F20]/90 hover:bg-white dark:hover:bg-[#282A2C] text-slate-800 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52] text-[11px] font-bold flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          {!entry.trip.isServiceBlock && (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectCell(null);
                                onAssignTrip?.(entry.trip);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-[#1E1F20]/90 hover:bg-white dark:hover:bg-[#282A2C] text-slate-800 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52] text-[11px] font-bold"
                            >
                              Swap Car
                            </button>
                          )}
                          {gcalUrl && (
                            <a
                              href={gcalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-[#1E1F20]/90 hover:bg-white dark:hover:bg-[#282A2C] text-blue-700 dark:text-[#A8C7FA] border border-blue-200 dark:border-[#A8C7FA]/30 text-[11px] font-bold flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>GCal</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            {/* Footer actions: Add 2nd trip on same day or block service */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-[#2E3134]">
              <button
                type="button"
                onClick={() => {
                  const lastClosing = inspectItems[inspectItems.length - 1]?.trip;
                  const suggested = lastClosing
                    ? suggestNextStartTime(lastClosing, bufferMinutes)
                    : '06:00 AM';
                  openQuickBook({
                    vehicle: inspectCell.vehicle,
                    isoDate: inspectCell.isoDate,
                    mode: 'booking',
                    suggestedTime: suggested
                  });
                }}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Another Trip on {formatShortDate(inspectCell.isoDate)}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openQuickBook({
                    vehicle: inspectCell.vehicle,
                    isoDate: inspectCell.isoDate,
                    mode: 'service'
                  })
                }
                className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-800 dark:text-[#E3E3E3] text-xs font-bold flex items-center gap-1"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Service</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== QUICK BOOK / SERVICE BLOCK DIALOG ==================== */}
      {quickBookModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setQuickBookModal(null)}
        >
          <form
            onSubmit={handleQuickBookSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--md-sys-color-surface-container-low)] rounded-[28px] border border-[var(--md-sys-color-outline-variant)] max-w-lg w-full p-5 space-y-3.5 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#2E3134] pb-2.5">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-[#E3E3E3]">
                  {qbMode === 'service' ? 'Block Vehicle for Service' : 'Quick Vehicle Booking'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#9AA0A6]">
                  Booking as <strong className="text-slate-800 dark:text-[#E3E3E3]">{activeAdmin}</strong>
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setQbMode(qbMode === 'service' ? 'booking' : 'service')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#282A2C] text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] hover:bg-slate-200 dark:hover:bg-[#383B3F]"
                >
                  {qbMode === 'service' ? 'Switch to Trip' : '🔧 Service Block'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuickBookModal(null)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-600 dark:text-[#C4C7C5]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Vehicle Selector (hidden for Acting Driver duty) */}
            {qbMode !== 'acting' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Vehicle &amp; Plate</label>
                <select
                  required
                  value={qbVehicleKey}
                  onChange={(e) => {
                    setQbVehicleKey(e.target.value);
                    setQbAllowOverlap(false);
                  }}
                  className="w-full min-h-[42px] px-3 bg-slate-50 dark:bg-[#242628] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold text-slate-900 dark:text-[#E3E3E3]"
                >
                  {roster.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.isOwnVehicle ? '[Company] ' : ''}
                      {v.vehicle} {v.plate ? `(${v.plate})` : ''}
                      {!v.isOwnVehicle && v.driverName ? ` — ${v.driverName}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Driver Selector (required for Acting Duty; optional rotating driver for Company Car) */}
            {(qbMode === 'acting' || selectedQuickVehicle?.isOwnVehicle) && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                  {qbMode === 'acting' ? 'Acting Driver *' : 'Assign Rotating Driver (Optional)'}
                </label>
                <select
                  required={qbMode === 'acting'}
                  value={qbDriverKey}
                  onChange={(e) => {
                    setQbDriverKey(e.target.value);
                    setQbAllowOverlap(false);
                  }}
                  className="w-full min-h-[42px] px-3 bg-slate-50 dark:bg-[#242628] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold text-slate-900 dark:text-[#E3E3E3]"
                >
                  <option value="">
                    {qbMode === 'acting' ? 'Select Driver...' : 'Decide driver later (Unassigned)'}
                  </option>
                  {driverRoster.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.name} {d.phone ? `(${d.phone})` : ''} — {d.roleType}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Dates & Times */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={qbPickupDate}
                  onChange={(e) => {
                    setQbPickupDate(e.target.value);
                    if (!qbReturnDate || qbReturnDate < e.target.value) setQbReturnDate(e.target.value);
                  }}
                  className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Start Time</label>
                <input
                  type="text"
                  value={qbPickupTime}
                  onChange={(e) => setQbPickupTime(e.target.value)}
                  placeholder="06:00 AM"
                  className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Return / End Date</label>
                <input
                  type="date"
                  value={qbReturnDate}
                  min={qbPickupDate}
                  onChange={(e) => setQbReturnDate(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Expected Closing Time</label>
                <input
                  type="text"
                  value={qbReturnTime}
                  onChange={(e) => setQbReturnTime(e.target.value)}
                  placeholder="e.g. 08:00 PM (auto if blank)"
                  className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold"
                />
              </div>
            </div>

            {/* Live Conflict Detection Banner */}
            {quickBookConflict.level === 'clear' ? (
              <div className="bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-800/60 rounded-xl px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Vehicle is available with safe turnaround buffer.</span>
              </div>
            ) : quickBookConflict.level === 'tight' ? (
              <div className="bg-amber-50 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-700/60 rounded-xl px-3 py-2 text-xs text-amber-950 dark:text-amber-200 space-y-1">
                <div className="font-extrabold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                  <span>
                    Tight Turnaround ({formatGapLabel(quickBookConflict.conflicts[0].gapMinutes)} gap)
                  </span>
                </div>
                <p className="text-[11px]">
                  {quickBookConflict.conflicts[0].direction === 'after_closing' ? 'Closes' : 'Starts'} near{' '}
                  <strong>{quickBookConflict.conflicts[0].trip.customerName}</strong> (
                  {quickBookConflict.conflicts[0].window.startTimeLabel}–{quickBookConflict.conflicts[0].window.endTimeLabel}
                  {quickBookConflict.conflicts[0].trip.bookedBy
                    ? `, by ${quickBookConflict.conflicts[0].trip.bookedBy}`
                    : ''}
                  ). You can still confirm if drop &amp; pickup are nearby.
                </p>
              </div>
            ) : quickBookConflict.level === 'hold' ? (
              <div className="bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                <strong>Note:</strong> Unconfirmed Quote/Hold exists for{' '}
                {quickBookConflict.conflicts[0].trip.customerName} around this time.
              </div>
            ) : (
              <div className="bg-red-50 dark:bg-red-950/45 border border-red-300 dark:border-red-700/60 rounded-xl px-3 py-2.5 text-xs text-red-900 dark:text-red-200 space-y-1.5">
                <div className="font-extrabold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-300 shrink-0" />
                  <span>Time Overlap Detected — Double Booking Risk!</span>
                </div>
                <p className="text-[11px]">
                  Already booked for <strong>{quickBookConflict.conflicts[0].trip.customerName}</strong> (
                  {formatShortDate(quickBookConflict.conflicts[0].window.startIso)}{' '}
                  {quickBookConflict.conflicts[0].window.startTimeLabel} →{' '}
                  {quickBookConflict.conflicts[0].window.endTimeLabel}
                  {quickBookConflict.conflicts[0].trip.bookedBy
                    ? ` · by ${quickBookConflict.conflicts[0].trip.bookedBy}`
                    : ''}
                  ).
                </p>
                <label className="flex items-center gap-2 text-[11px] font-bold text-red-800 dark:text-red-200 pt-0.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qbAllowOverlap}
                    onChange={(e) => setQbAllowOverlap(e.target.checked)}
                    className="rounded border-red-400"
                  />
                  <span>Override conflict and book anyway</span>
                </label>
              </div>
            )}

            {qbMode === 'booking' ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Guest Name</label>
                    <input
                      type="text"
                      required
                      value={qbCustomerName}
                      onChange={(e) => setQbCustomerName(e.target.value)}
                      placeholder="Customer Name"
                      className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Mobile</label>
                    <input
                      type="tel"
                      value={qbPhone}
                      onChange={(e) => setQbPhone(e.target.value)}
                      placeholder="10-digit number"
                      className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Trip Type</label>
                    <select
                      value={qbCategory}
                      onChange={(e) => setQbCategory(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold bg-white dark:bg-[#1E1F20]"
                    >
                      {TRIP_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Status</label>
                    <select
                      value={qbStatus}
                      onChange={(e) => setQbStatus(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold bg-white dark:bg-[#1E1F20]"
                    >
                      <option value="Confirmed">Confirmed</option>
                      <option value="Quotation">Hold / Enquiry</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Pickup</label>
                    <input
                      type="text"
                      value={qbPickupLoc}
                      onChange={(e) => setQbPickupLoc(e.target.value)}
                      placeholder="Chennai / Area"
                      className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
                    />
                  </div>
                  {qbCategory !== TRIP_CATEGORY.LOCAL_PACKAGE && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Destination</label>
                      <input
                        type="text"
                        value={qbDropLoc}
                        onChange={(e) => setQbDropLoc(e.target.value)}
                        placeholder="e.g. Tirupati / Airport"
                        className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Agreed Fare (₹)</label>
                    <input
                      type="number"
                      value={qbAgreedRate}
                      onChange={(e) => setQbAgreedRate(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Notes</label>
                    <input
                      type="text"
                      value={qbNotes}
                      onChange={(e) => setQbNotes(e.target.value)}
                      placeholder="Flight no / remark"
                      className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Service / Workshop Note</label>
                <input
                  type="text"
                  required
                  value={qbNotes}
                  onChange={(e) => setQbNotes(e.target.value)}
                  placeholder="e.g. Oil service, FC renewal, Tyre change"
                  className="w-full min-h-[40px] px-2.5 border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
                />
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuickBookModal(null)}
                className="min-h-[44px] px-4 rounded-xl text-xs font-bold text-slate-600 dark:text-[#C4C7C5] hover:bg-slate-100 dark:hover:bg-[#303235]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={quickBookConflict.level === 'overlap' && !qbAllowOverlap}
                className="flex-1 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-extrabold"
              >
                {qbMode === 'service' ? 'Save Service Block' : 'Save Vehicle Booking'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
