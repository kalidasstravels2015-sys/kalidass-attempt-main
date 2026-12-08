import React, { useState, useEffect, useMemo } from 'react';
import {
  Send,
  Copy,
  Check,
  ShieldCheck,
  Sparkles,
  Clipboard,
  Car,
  User,
  Phone,
  Calendar,
  MapPin,
  Users,
  RefreshCw,
  Clock,
  ArrowRight,
  Wand2,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Edit3
} from 'lucide-react';
import tariffConfig from '../../data/tariff_config.json';
import {
  resolveExactRouteDistance,
  resolveMultiStopRoute,
  resolveCanonicalCityCoords,
  isVehicleEligibleForOneWay,
  ONE_WAY_INELIGIBLE_MESSAGE
} from '../../utils/routeDistanceAndToll';
import {
  parseInquiryTextLocally,
  calculateUnifiedQuoteSync,
  formatWhatsAppQuote,
} from '../../utils/unifiedQuoteEngine';

const POPULAR_DESTINATIONS = [
  { name: 'Puducherry / Pondy', km: 151, short: 'Pondy' },
  { name: 'Tirupati Balaji', km: 135, short: 'Tirupati' },
  { name: 'Bangalore / BLR', km: 346, short: 'Bangalore' },
  { name: 'Vellore Golden Temple', km: 137, short: 'Vellore' },
  { name: 'Chidambaram / Pichavaram', km: 225, short: 'Pichavaram' },
  { name: 'Kumbakonam Temples', km: 298, short: 'Kumbakonam' },
  { name: 'Thiruvannamalai Girivalam', km: 195, short: 'Tiruvannamalai' },
  { name: 'Mahabalipuram ECR', km: 56, short: 'Mahabalipuram' }
];

const QUICK_ADJUSTMENTS = [
  { label: '⚡ ₹300 Off', prompt: 'Give ₹300 special owner discount on the total estimate' },
  { label: '⚡ ₹500 Off', prompt: 'Give ₹500 special owner discount on the total estimate' },
  { label: '⛰️ Include FASTag Tolls (+₹400)', prompt: 'Include highway FASTag tolls (₹400) directly inside the package total' },
  { label: '⏰ Pickup: 4:30 AM', prompt: 'Add morning 4:30 AM sharp pickup reporting time in trip details' },
  { label: '✂️ Shorter & Punchier', prompt: 'Condense this quote to be shorter, punchier, and faster to read on mobile WhatsApp' },
  { label: '🇮🇳 Tamil Greeting', prompt: 'Add polite Tamil & English opening: "வணக்கம் / Hello Sir/Madam, greetings from Kalidass Travels!"' }
];

export default function FastQuoteDesk() {
  // Input states
  const [rawText, setRawText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Core trip parameters (Clean, simple, few)
  const [customerName, setCustomerName] = useState('Guest');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickup, setPickup] = useState('Chennai');
  const [destination, setDestination] = useState('Puducherry');
  const [stops, setStops] = useState(['Puducherry']);
  const [distanceKmOneWay, setDistanceKmOneWay] = useState(151);
  const [days, setDays] = useState(2);
  const [paxCount, setPaxCount] = useState(4);
  const [paxLabel, setPaxLabel] = useState('');
  const [vehicleKey, setVehicleKey] = useState('Innova');
  const [requestedVehicleKeys, setRequestedVehicleKeys] = useState([]);
  const [travelDates, setTravelDates] = useState('');
  const [pickupTime, setPickupTime] = useState('');
  const [tripType, setTripType] = useState('Round Trip');
  const [quoteStyle, setQuoteStyle] = useState('single'); // 'single' (default) | 'multi'
  const [needGst, setNeedGst] = useState(false);
  const [mentionsGst, setMentionsGst] = useState(false);
  const [mentionsNightDriving, setMentionsNightDriving] = useState(false);
  const [nightDrivingNights, setNightDrivingNights] = useState(0);
  const [mentionsLocalSightseeing, setMentionsLocalSightseeing] = useState(false);
  const [mentionsLuggage, setMentionsLuggage] = useState(false);
  const [mentionsAirportPickup, setMentionsAirportPickup] = useState(false);
  const [mentionsMinKmQuestion, setMentionsMinKmQuestion] = useState(false);

  // Editable bill text & Custom Modification tracking
  const [editableBill, setEditableBill] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedLead, setSavedLead] = useState(false);
  const [isCustomEdited, setIsCustomEdited] = useState(false);

  // Interactive AI Instruction & History State
  const [aiInstruction, setAiInstruction] = useState('');
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [adjustMessage, setAdjustMessage] = useState(null);
  const [quoteHistory, setQuoteHistory] = useState([]);

  // Instant Smart Client-Side Parser (powered by Unified Quote Engine — never confuses "7-seater" with 7 pax)
  const parsePastedText = (text) => {
    if (!text || typeof text !== 'string') return;
    const parsed = parseInquiryTextLocally(text);

    if (parsed.pickup) setPickup(parsed.pickup);
    if (Array.isArray(parsed.stops) && parsed.stops.length > 0) {
      setStops(parsed.stops);
      setDestination(parsed.stops.join(' ➔ '));
    }
    if (parsed.explicitDaysProvided && parsed.days > 0) {
      setDays(parsed.days);
    }
    if (parsed.paxCount) {
      setPaxCount(parsed.paxCount);
      setPaxLabel(parsed.paxLabel || String(parsed.paxCount));
    } else {
      setPaxLabel('');
    }
    if (parsed.explicitVehicleProvided && parsed.vehicleKeys.length > 0) {
      setVehicleKey(parsed.vehicleKeys[0]);
      setRequestedVehicleKeys(parsed.vehicleKeys);
      setQuoteStyle(parsed.vehicleKeys.length > 1 ? 'multi' : 'single');
    } else {
      setRequestedVehicleKeys([]);
    }
    setTripType(
      parsed.tripType === 'oneway'
        ? 'One Way Drop'
        : parsed.tripType === 'local'
          ? 'Local Package'
          : 'Round Trip'
    );
    if (parsed.customerPhone) setCustomerPhone(parsed.customerPhone);
    setTravelDates(parsed.travelDates || '');
    setPickupTime(parsed.pickupTime || '');
    setNeedGst(Boolean(parsed.needGst));
    setMentionsGst(Boolean(parsed.mentionsGst));
    setMentionsNightDriving(Boolean(parsed.mentionsNightDriving));
    setNightDrivingNights(Number(parsed.nightDrivingNights) || 0);
    setMentionsLocalSightseeing(Boolean(parsed.mentionsLocalSightseeing));
    setMentionsLuggage(Boolean(parsed.mentionsLuggage));
    setMentionsAirportPickup(Boolean(parsed.mentionsAirportPickup));
    setMentionsMinKmQuestion(Boolean(parsed.mentionsMinKmQuestion));
    setIsCustomEdited(false);
  };

  // 1-Tap Paste from Clipboard
  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setRawText(text);
        parsePastedText(text);
        triggerAiAnalysis(text);
      }
    } catch (_) {}
  };

  // AI Extraction via API
  const triggerAiAnalysis = async (textToAnalyze) => {
    const text = textToAnalyze || rawText;
    if (!text.trim()) return;
    setIsAnalyzing(true);

    try {
      const res = await fetch('/api/quote-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'ai',
          text
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.extracted) {
          const ex = data.extracted;
          if (ex.customerName && ex.customerName !== 'Guest') setCustomerName(ex.customerName);
          if (ex.customerPhone) setCustomerPhone(ex.customerPhone);
          if (ex.pickup) setPickup(ex.pickup);
          if (Array.isArray(ex.stops) && ex.stops.length > 0) {
            setStops(ex.stops);
            setDestination(ex.stops.join(' ➔ '));
          } else if (ex.destination) {
            setStops([ex.destination]);
            setDestination(ex.destination);
          }
          setTravelDates(ex.travelDates || '');
          setPickupTime(ex.pickupTime || '');
          if (ex.days) setDays(Number(ex.days) || 1);
          if (ex.paxCount) {
            setPaxCount(Number(ex.paxCount) || 4);
            setPaxLabel(ex.paxLabel || String(ex.paxCount));
          }
          const nextVeh = ex.vehicleKey || vehicleKey;
          if (ex.vehicleKey) setVehicleKey(ex.vehicleKey);
          if (Array.isArray(ex.vehicleKeys) && ex.vehicleKeys.length > 0) {
            setRequestedVehicleKeys(ex.vehicleKeys);
            setQuoteStyle(ex.vehicleKeys.length > 1 ? 'multi' : 'single');
          }
          if (ex.tripType) {
            const nextTripType =
              ex.tripType === 'One Way Drop' && !isVehicleEligibleForOneWay(nextVeh, tariffConfig.vehicles[nextVeh])
                ? 'Round Trip'
                : ex.tripType;
            setTripType(nextTripType);
          }
          if (ex.estimatedKmOneWay) setDistanceKmOneWay(Number(ex.estimatedKmOneWay) || 150);
          setNeedGst(Boolean(ex.needGst));
          setMentionsGst(Boolean(ex.mentionsGst));
          setMentionsNightDriving(Boolean(ex.mentionsNightDriving));
          setNightDrivingNights(Number(ex.nightDrivingNights) || 0);
          setMentionsLocalSightseeing(Boolean(ex.mentionsLocalSightseeing));
          setMentionsLuggage(Boolean(ex.mentionsLuggage));
          setMentionsAirportPickup(Boolean(ex.mentionsAirportPickup));
          setIsCustomEdited(false);
        }
      }
    } catch (err) {
      console.error('AI analysis error:', err);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const [resolvedRouteData, setResolvedRouteData] = useState(null);

  // Auto-resolve exact single-stop or multi-stop route distance via OSRM (zero paid API calls)
  useEffect(() => {
    const activeStops = Array.isArray(stops) && stops.length > 0 ? stops : (destination ? [destination] : []);
    if (activeStops.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (activeStops.length >= 2) {
        try {
          const res = await resolveMultiStopRoute({
            originText: pickup || 'Chennai',
            originCoords: resolveCanonicalCityCoords(pickup || 'Chennai'),
            stops: activeStops.map((s) => ({ text: s, coords: resolveCanonicalCityCoords(s) })),
            tripType: tripType === 'One Way Drop' ? 'oneway' : 'round',
          });
          if (!cancelled && res && Number(res.totalKm) > 0) {
            setResolvedRouteData(res);
            setDistanceKmOneWay(Math.round(res.totalKm / 2));
          }
        } catch (_) {}
      } else {
        const res = await resolveExactRouteDistance({
          originText: pickup || 'Chennai',
          destText: activeStops[0],
        });
        if (!cancelled && res?.oneWayKm > 0) {
          setResolvedRouteData(res);
          setDistanceKmOneWay(res.oneWayKm);
        }
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pickup, destination, stops, tripType]);

  // Helper for computing vehicle fare (100% Unified Quote Engine)
  const getVehicleCalc = (vKey) => {
    const mappedTripType =
      tripType === 'Local Package'
        ? 'local'
        : tripType === 'One Way Drop'
          ? 'oneway'
          : 'round';

    const quote = calculateUnifiedQuoteSync(
      {
        pickup: pickup || 'Chennai',
        stops: Array.isArray(stops) && stops.length > 0 ? stops : [destination],
        drop: destination,
        vehicleKey: vKey,
        tripType: mappedTripType,
        tripCategory: mappedTripType === 'local' ? 'local' : 'outstation',
        days,
        paxCount,
        paxLabel,
        travelDates,
        pickupTime,
        oneWayKm: distanceKmOneWay,
        routeData: resolvedRouteData,
        needGst,
        mentionsGst,
        mentionsNightDriving,
        nightDrivingNights,
        mentionsLocalSightseeing,
        mentionsLuggage,
        mentionsAirportPickup,
        mentionsMinKmQuestion,
      },
      tariffConfig
    );

    return {
      quote,
      billableKm: quote.billedKm,
      rate: quote.ratePerKm,
      carHire: quote.kmCost,
      dailyBata: quote.dailyBata,
      driverBataTotal: quote.driverBata,
      statePermitEst: quote.statePermit,
      hillChargeEst: quote.hillCharge,
      tollEstimate: quote.tollResult,
      includedToll: quote.includedToll,
      totalFare: quote.totalFare,
      realFuelCost: quote.estFuelCost || 0,
      netProfit: quote.estNetMargin || 0,
    };
  };

  // Primary calculation
  const primaryCalc = useMemo(() => {
    return getVehicleCalc(vehicleKey);
  }, [
    vehicleKey, days, tripType, distanceKmOneWay, pickup, destination, stops, resolvedRouteData,
    paxCount, paxLabel, travelDates, pickupTime, needGst, mentionsGst, mentionsNightDriving,
    nightDrivingNights, mentionsLocalSightseeing, mentionsLuggage, mentionsAirportPickup, mentionsMinKmQuestion
  ]);

  // Synchronize Live WhatsApp Quotation via Single Canonical Formatter
  useEffect(() => {
    if (isCustomEdited) return;

    if (quoteStyle === 'multi') {
      let optionKeys =
        requestedVehicleKeys.length > 1
          ? requestedVehicleKeys
          : paxCount >= 7
            ? ['Innova', 'Innova Crysta', 'Tempo Traveller']
            : paxCount >= 5
              ? ['Maruti Ertiga', 'Innova', 'Innova Crysta']
              : ['Swift Dzire', 'Maruti Ertiga', 'Innova'];
      if (!optionKeys.includes(vehicleKey)) {
        optionKeys = [vehicleKey, ...optionKeys.slice(0, 2)];
      }
      const quotes = optionKeys.map((k) => getVehicleCalc(k).quote);
      setEditableBill(formatWhatsAppQuote(quotes));
    } else {
      setEditableBill(formatWhatsAppQuote(primaryCalc.quote));
    }
  }, [customerName, pickup, destination, stops, vehicleKey, requestedVehicleKeys, travelDates, pickupTime, days, paxCount, paxLabel, tripType, quoteStyle, primaryCalc, isCustomEdited]);

  // AI Adjustment & Natural-Language Correction Engine
  const handleApplyAiAdjustment = async (customPrompt) => {
    const promptToRun = typeof customPrompt === 'string' ? customPrompt : aiInstruction;
    if (!promptToRun.trim() || !editableBill.trim()) return;

    setIsAdjusting(true);
    setAdjustMessage(null);

    // Save to history for 1-click Undo
    setQuoteHistory((prev) => [editableBill, ...prev.slice(0, 4)]);

    try {
      const res = await fetch('/api/quote-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'adjust',
          currentQuote: editableBill,
          instruction: promptToRun,
          tripContext: {
            customerName,
            customerPhone,
            pickup,
            destination,
            days,
            paxCount,
            vehicleKey
          }
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.updatedQuote) {
          setEditableBill(data.updatedQuote);
          setIsCustomEdited(true);
          setAdjustMessage({ type: 'success', text: `✨ Applied: "${promptToRun}"` });
          setAiInstruction('');
          setTimeout(() => setAdjustMessage(null), 4000);
        } else {
          setAdjustMessage({ type: 'error', text: data.error || 'Failed to apply adjustment' });
        }
      } else {
        setAdjustMessage({ type: 'error', text: 'Server error while adjusting quote' });
      }
    } catch (err) {
      console.error('AI Adjustment error:', err);
      setAdjustMessage({ type: 'error', text: 'Network connection issue' });
    } finally {
      setIsAdjusting(false);
    }
  };

  // 1-Click Undo last change
  const handleUndo = () => {
    if (quoteHistory.length > 0) {
      const [previous, ...rest] = quoteHistory;
      setEditableBill(previous);
      setQuoteHistory(rest);
      setAdjustMessage({ type: 'info', text: '↩️ Reverted to previous version' });
      setTimeout(() => setAdjustMessage(null), 3000);
    }
  };

  // Reset to formula auto-sync
  const handleResetToFormula = () => {
    setIsCustomEdited(false);
    setAdjustMessage({ type: 'info', text: '🔄 Re-synced with Quick Tweaks formula' });
    setTimeout(() => setAdjustMessage(null), 3000);
  };

  // Open WhatsApp with message pre-filled
  const handleOpenWhatsApp = () => {
    const cleanPhone = customerPhone.replace(/[^0-9]/g, '').slice(-10);
    const encoded = encodeURIComponent(editableBill);
    if (cleanPhone.length === 10) {
      window.open(`https://wa.me/91${cleanPhone}?text=${encoded}`, '_blank');
    } else {
      window.open(`https://wa.me/?text=${encoded}`, '_blank');
    }
  };

  // Copy to clipboard
  const handleCopy = () => {
    navigator.clipboard.writeText(editableBill);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4 pb-16">
      {/* Top Banner: Dead-Simple Quick Quoter */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <h1 className="text-base sm:text-lg font-bold">Fast Quote Desk</h1>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Paste WhatsApp message ➔ Instant quote with 3-stage payment policy ➔ 1-Tap send
          </p>
        </div>

        {/* 1-Tap Paste Button (Huge & Prominent) */}
        <button
          type="button"
          onClick={handlePasteClipboard}
          className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-md cursor-pointer"
        >
          <Clipboard className="w-4 h-4" />
          <span>📋 1-Tap Paste WhatsApp Text</span>
        </button>
      </div>

      {/* 2-Column Responsive Layout: Inputs on Left, Quote on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Fast Controls (5 Cols) */}
        <div className="lg:col-span-5 space-y-3">
          {/* Box 1: Textarea with Generate Button */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="fq-raw-inquiry" className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                Customer Inquiry Text
              </label>
              {isAnalyzing && (
                <span className="text-[11px] text-blue-600 font-semibold animate-pulse flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Reading...
                </span>
              )}
            </div>

            <textarea
              id="fq-raw-inquiry"
              name="rawInquiry"
              rows={4}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                parsePastedText(e.target.value);
              }}
              placeholder="Paste WhatsApp message here... (e.g. '7 members, Chennai to Pondi 2 days 21st Nov 8AM to 22nd Nov 8PM')"
              className="w-full text-xs p-3 rounded-xl bg-slate-50 border border-slate-300 focus:outline-none focus:border-blue-500 text-slate-900 leading-relaxed"
            />

            <button
              type="button"
              onClick={() => triggerAiAnalysis(rawText)}
              disabled={isAnalyzing || !rawText.trim()}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-98 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              <span>⚡ Generate / Refresh Quote</span>
            </button>
          </div>

          {/* Box 2: 1-Tap Quick Tweak Pills (Always visible, instant reaction) */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3">
            <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Quick Tweaks (Tap to change)
            </h2>

            {/* 1. Vehicle Selection */}
            <div>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                <Users className="w-3 h-3" /> Vehicle Class
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: 'Sedan (4+1)', v: 'Swift Dzire' },
                  { label: 'Ertiga (6+1)', v: 'Maruti Ertiga' },
                  { label: 'Innova (7+1)', v: 'Innova' },
                  { label: 'Innova Crysta (7+1)', v: 'Innova Crysta' },
                  { label: 'Tempo 12S (12+1)', v: 'Tempo Traveller' },
                  { label: 'Force Urbania (16+1)', v: 'Force Urbania' }
                ].map((item) => (
                  <button
                    key={item.v}
                    type="button"
                    onClick={() => {
                      setVehicleKey(item.v);
                      setRequestedVehicleKeys([item.v]);
                      setIsCustomEdited(false);
                      if (tripType === 'One Way Drop' && !isVehicleEligibleForOneWay(item.v, tariffConfig.vehicles[item.v])) {
                        setTripType('Round Trip');
                      }
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                      vehicleKey === item.v
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {!isVehicleEligibleForOneWay(vehicleKey, tariffConfig.vehicles[vehicleKey]) && (
                <p className="mt-1.5 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  {ONE_WAY_INELIGIBLE_MESSAGE}
                </p>
              )}
            </div>

            {/* 2. Days (1–15+ Days supported) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Trip Duration
                </span>
                <div className="flex items-center gap-1">
                  <label htmlFor="fq-custom-days" className="text-[10px] font-semibold text-slate-500">Days:</label>
                  <input
                    id="fq-custom-days"
                    type="number"
                    min={1}
                    max={30}
                    value={days}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(30, parseInt(e.target.value, 10) || 1));
                      setDays(val);
                      setIsCustomEdited(false);
                    }}
                    className="w-12 text-xs text-center font-bold py-0.5 px-1 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {[1, 2, 3, 5, 7, 10].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDays(d);
                      setIsCustomEdited(false);
                    }}
                    className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                      days === d
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {d}D
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Destination / Multi-Stop Route */}
            <div>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                <MapPin className="w-3 h-3" /> {stops.length >= 2 ? `Multi-Stop Route (${stops.length} Stops)` : 'Destination'}
              </span>
              {stops.length >= 2 && (
                <div className="mb-2 flex flex-wrap gap-1 bg-blue-50/70 border border-blue-200 rounded-xl p-2">
                  <span className="text-[10px] font-bold text-blue-900 bg-white px-2 py-0.5 rounded-md border border-blue-200">{pickup}</span>
                  {stops.map((st, idx) => (
                    <span key={`${st}-${idx}`} className="text-[10px] font-semibold text-blue-800 bg-white px-2 py-0.5 rounded-md border border-blue-200">
                      ➔ {st}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_DESTINATIONS.map((r) => (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => {
                      setStops([r.name]);
                      setDestination(r.name);
                      setDistanceKmOneWay(r.km);
                      setResolvedRouteData(null);
                      setIsCustomEdited(false);
                    }}
                    className={`py-1 px-2.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                      stops.length === 1 && destination.toLowerCase().includes(r.short.toLowerCase())
                        ? 'bg-blue-50 text-blue-700 border-blue-300 font-bold'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {r.short} (~{r.km}km)
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Phone & Name Input (Compact) */}
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
              <div>
                <label htmlFor="fq-customer-name" className="block text-[10px] font-semibold text-slate-500 mb-0.5">Customer Name</label>
                <input
                  id="fq-customer-name"
                  name="customerName"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer Name"
                  className="w-full text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label htmlFor="fq-customer-phone" className="block text-[10px] font-semibold text-slate-500 mb-0.5">WhatsApp Phone</label>
                <input
                  id="fq-customer-phone"
                  name="customerPhone"
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Interactive AI Assistant & Live Editable Quote (7 Cols - Big & Clear) */}
        <div className="lg:col-span-7 space-y-3">
          {/* Card 1: Interactive AI Assistant / Conversational Refiner */}
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 sm:p-5 border border-indigo-500/30 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-500/20 border border-blue-400/40 flex items-center justify-center">
                  <Wand2 className="w-4 h-4 text-blue-400" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                    <span>Ask AI to Adjust Quote</span>
                    <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Live AI
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Type changes, corrections, discounts, or special notes in plain English:
                  </p>
                </div>
              </div>

              {quoteHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border border-white/10"
                  title="Undo last change"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-blue-300" />
                  <span>Undo ({quoteHistory.length})</span>
                </button>
              )}
            </div>

            {/* AI Instruction Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleApplyAiAdjustment();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <input
                  id="fq-ai-instruction"
                  name="aiInstruction"
                  aria-label="AI adjustment instruction"
                  type="text"
                  value={aiInstruction}
                  onChange={(e) => setAiInstruction(e.target.value)}
                  placeholder='e.g. "Reduce ₹300", "Add morning 4:30 AM pickup", "Include AP permit", "Only Dzire & Innova"...'
                  className="w-full text-xs py-2.5 pl-3 pr-8 rounded-xl bg-slate-800/95 border border-indigo-400/30 text-white placeholder-slate-400 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                />
                {aiInstruction && (
                  <button
                    type="button"
                    onClick={() => setAiInstruction('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={isAdjusting || !aiInstruction.trim()}
                className="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 disabled:opacity-40 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-sm"
              >
                {isAdjusting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
                    <span>Adjusting...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-blue-200" />
                    <span>⚡ Adjust with AI</span>
                  </>
                )}
              </button>
            </form>

            {/* Quick 1-Tap Action Chips */}
            <div>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] text-slate-400 font-semibold mr-0.5">1-Tap Shortcuts:</span>
                {QUICK_ADJUSTMENTS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleApplyAiAdjustment(chip.prompt)}
                    disabled={isAdjusting}
                    className="py-1 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10 text-[11px] text-slate-200 hover:text-white transition cursor-pointer flex items-center gap-1 active:scale-95 disabled:opacity-40"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              {!isVehicleEligibleForOneWay(vehicleKey, tariffConfig.vehicles[vehicleKey]) && (
                <p className="mt-1.5 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  {ONE_WAY_INELIGIBLE_MESSAGE}
                </p>
              )}
            </div>

            {/* Status message */}
            {adjustMessage && (
              <div className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                adjustMessage.type === 'success'
                  ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-600/50'
                  : adjustMessage.type === 'info'
                  ? 'bg-blue-950/90 text-blue-300 border border-blue-600/50'
                  : 'bg-rose-950/90 text-rose-300 border border-rose-600/50'
              }`}>
                {adjustMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />}
                {adjustMessage.type === 'info' && <RefreshCw className="w-4 h-4 shrink-0 text-blue-400" />}
                {adjustMessage.type === 'error' && <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />}
                <span>{adjustMessage.text}</span>
              </div>
            )}
          </div>

          {/* Card 2: Generated WhatsApp Quote & Direct Live Editor */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
            {/* Header with Style Switcher & Margin Badge */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <span>Generated WhatsApp Quote</span>
                </h2>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    Est. Profit: +₹{primaryCalc.netProfit.toLocaleString('en-IN')} (Safe)
                  </span>
                </div>
              </div>

              {/* Multi vs Single Toggle */}
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setQuoteStyle('multi')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs transition cursor-pointer ${
                    quoteStyle === 'multi'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  3-Option Comparison
                </button>
                <button
                  type="button"
                  onClick={() => setQuoteStyle('single')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs transition cursor-pointer ${
                    quoteStyle === 'single'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Single Car
                </button>
              </div>
            </div>

            {/* Direct Edit Guidance Banner */}
            <div className="flex items-center justify-between bg-blue-50/80 border border-blue-200/80 rounded-xl px-3 py-2 text-xs text-blue-900">
              <span className="flex items-center gap-1.5 font-medium">
                <Edit3 className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span><strong>Live Editor:</strong> Click anywhere in the box below to edit prices, times, or wording directly.</span>
              </span>
              {isCustomEdited && (
                <button
                  type="button"
                  onClick={handleResetToFormula}
                  className="ml-2 text-[11px] font-bold text-blue-700 hover:text-blue-900 underline shrink-0 cursor-pointer"
                  title="Reset to default calculated template"
                >
                  🔄 Reset to formula
                </button>
              )}
            </div>

            {/* Editable Quote Textarea */}
            <div className="relative">
              <textarea
                id="fq-editable-bill"
                name="editableBill"
                aria-label="Generated WhatsApp quote editor"
                rows={16}
                value={editableBill}
                onChange={(e) => {
                  setEditableBill(e.target.value);
                  setIsCustomEdited(true);
                }}
                className="w-full text-xs font-mono p-3.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-slate-900 leading-relaxed shadow-inner"
              />
              {isCustomEdited && (
                <div className="absolute top-2.5 right-3.5 pointer-events-none">
                  <span className="text-[10px] font-bold bg-amber-100/90 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-md shadow-2xs">
                    ✏️ Custom Edited
                  </span>
                </div>
              )}
            </div>

            {/* Big Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleOpenWhatsApp}
                className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>🟢 Send on WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="w-full sm:w-auto py-3 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-98 text-slate-800 font-bold text-xs sm:text-sm border border-slate-300 transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-600" />}
                <span>{copied ? 'Copied to Clipboard!' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
