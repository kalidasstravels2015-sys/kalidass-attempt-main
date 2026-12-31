import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  Car, 
  Clock, 
  Plane, 
  MapPin, 
  Calendar, 
  Users, 
  Phone, 
  Check,
  CheckCircle2, 
  Info, 
  ShieldCheck, 
  ArrowRight,
  Edit2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Receipt,
  Navigation,
  Wallet,
  Plus,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  Sparkles,
  LocateFixed,
  Loader2,
  X,
  Send,
  Copy
} from 'lucide-react';
import WhatsAppIcon from './react/WhatsAppIcon.jsx';
import GeminiIcon from './react/GeminiIcon.jsx';
import { buildWhatsAppUrl, buildWhatsAppShareUrl, stripWhatsAppIcons, WHATSAPP_CONFIG } from '../utils/whatsapp';
import { recordQuoteToVault } from '../utils/fastDispatchHelpers.js';
import tariffConfig from '../data/tariff_config.json';
import { peekNextQuotationId, getNextQuotationId, getFormattedDateCode, formatWhatsAppRefId } from '../utils/sequenceGenerator';
import { loadGoogleMaps } from '../lib/googleMapsLoader';
import LocationPicker from './LocationPicker';
import LuggageFitHelper from './LuggageFitHelper';
import { buildWhatsAppLuggageLines, evaluateVehicleLuggageFit, getLuggageCategory } from '../utils/luggageGuide';
import { getFleetImageDimensions } from '../utils/vehicleMetadata';
import { formatPickedPlaceName, formatRouteEndpoint, formatCompactStopName } from '../utils/placeFormatter';
import {
  KNOWN_DESTINATIONS,
  ROUTE_REALISTIC_HOURS,
  computeRoundTripPackageKm,
  resolveExactRouteDistance,
  resolveMultiStopRoute,
  resolveAirportLoopDistance,
  calculateExactRouteToll,
  calculateMultiStopToll,
  formatRealisticLegDuration,
  estimateTripDrivingTime,
  buildGoogleMapsMultiStopUrl,
  matchKnownDestination,
  matchRouteRealisticHours,
  matchesDestinationKeyword,
  resolveEffectivePermitState,
  isChennaiOrigin,
  isVehicleEligibleForOneWay
} from '../utils/routeDistanceAndToll';
import {
  calculateAirportTransferFare,
  getOfficialAirportParking,
  MAA_AIRPORT_COORDS,
  CHENNAI_AIRPORT_TERMINALS,
  detectChennaiAirportTerminal,
  OFFICIAL_MAA_MLCP_URL,
  isPointNearChennaiAirport,
  isPointWithinChennaiAirportCityRadius,
} from '../utils/airportTransferFare';
import { getEffectiveOutstationMinDailyKm } from '../utils/outstationFareHelper';
import { getHillChargeForRoute, detectDestinationStateCode, getStatePermitBreakdown, getMultiStatePermitBreakdown } from '../utils/masterTariff';
import { buildBookingRateSummarySchema } from '../utils/bookingRateSchema';
import {
  evaluateTripDurationFeasibility,
  formatCompactDriveTime,
  formatHalfHourNumber,
} from '../utils/tripDurationFeasibility';

// Local Chennai localities to prevent mistaken outstation bookings inside Chennai
const CHENNAI_LOCAL_KEYWORDS = [
  'chennai', 'pallavaram', 'tambaram', 'chromepet', 'guindy', 'velachery', 
  't. nagar', 't nagar', 'anna nagar', 'adyar', 'ambattur', 'avadi', 
  'porur', 'koyambedu', 'central', 'egmore', 'madhavaram', 'meenambakkam', 
  'sholinganallur', 'thoraipakkam', 'perungudi', 'alandur', 'poonamallee',
  'besant nagar', 'mylapore', 'nandanam', 'nungambakkam', 'vadapalani',
  'kodambakkam', 'saidapet', 'triplicane', 'royapettah', 'kilpauk', 
  'choolaimedu', 'ashok nagar', 'kk nagar', 'k.k. nagar', 'valasaravakkam',
  'manapakkam', 'virugambakkam', 'mugalivakkam', 'ramapuram', 'madipakkam',
  'medavakkam', 'nanmangalam', 'keelkattalai', 'kovilambakkam', 'perungalathur',
  'vandalur', 'guduvanchery', 'urapakkam', 'red hills', 'redhills', 'puzhal', 
  'kolathur', 'villivakkam', 'ayanavaram', 'perambur', 'vyasarpadi', 
  'tondiarpet', 'washermanpet', 'royapuram', 'george town', 'alwarpet',
  'san thome', 'santhome', 'raja annamalai puram', 'ra puram', 'teynampet',
  'gopalapuram', 'chetpet', 'chetput', 'aminjikarai', 'shenoy nagar',
  'arumbakkam', 'mogappair', 'nolambur', 'thiruvanmiyur', 'kottivakkam',
  'palavakkam', 'neelankarai', 'injambakkam', 'chennai airport', 'maa airport'
];

function getNowIsoString() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function isValidIsoDateTime(str) {
  if (!str || typeof str !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str.trim())) return false;
  const d = new Date(str);
  return !isNaN(d.getTime());
}

function getDefaultPickupDateTime() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yyyy = tomorrow.getFullYear();
  const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const dd = String(tomorrow.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T06:00`;
}

function formatCompactDateTime(isoStr) {
  if (!isValidIsoDateTime(isoStr)) return '';
  try {
    const d = new Date(isoStr);
    const day = String(d.getDate()).padStart(2, '0');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = monthNames[d.getMonth()];
    const hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const hr12 = hours % 12 || 12;
    return `${day} ${month}, ${String(hr12).padStart(2, '0')}:${minutes} ${ampm}`;
  } catch (_) {
    return '';
  }
}

function formatDateTimeDisplay(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    const day = String(d.getDate()).padStart(2, '0');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = monthNames[d.getMonth()];
    const year = d.getFullYear();
    const hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const hr12 = hours % 12 || 12;
    return `${day} ${month} ${year}, ${String(hr12).padStart(2, '0')}:${minutes} ${ampm}`;
  } catch (_) {
    return isoStr;
  }
}

function getMinReturnDetails(pickupIso, destKeyOrNames, roundTripKm, minDays = 1, isChennaiStart = true) {
  if (!pickupIso) return { iso: '', minHours: 8 };
  const d = new Date(pickupIso);
  if (isNaN(d.getTime())) return { iso: '', minHours: 8 };

  const names = Array.isArray(destKeyOrNames) ? destKeyOrNames : [destKeyOrNames];
  let minHours = 8;
  if (isChennaiStart) {
    for (const name of names) {
      const matchedHrs = matchRouteRealisticHours(name);
      if (matchedHrs > 0) {
        minHours = Math.max(minHours, matchedHrs);
      }
    }
  }
  if (roundTripKm) {
    minHours = Math.max(minHours, Math.round(Number(roundTripKm) / 35));
  }

  const minByHours = new Date(d.getTime() + minHours * 60 * 60 * 1000);
  const effectiveMinDays = Math.max(1, Number(minDays) || 1);
  // Day 1 is pickup day. Day N is pickup + (minDays - 1). Earliest return on Day N is 06:00 AM or minByHours
  const minByDays = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (effectiveMinDays - 1), 6, 0);
  const finalMin = minByHours.getTime() > minByDays.getTime() ? minByHours : minByDays;

  const yyyy = finalMin.getFullYear();
  const mm = String(finalMin.getMonth() + 1).padStart(2, '0');
  const dd = String(finalMin.getDate()).padStart(2, '0');
  const hh = String(finalMin.getHours()).padStart(2, '0');
  const min = String(finalMin.getMinutes()).padStart(2, '0');
  return { iso: `${yyyy}-${mm}-${dd}T${hh}:${min}`, minHours };
}

function getMinReturnDateTime(pickupIso, destKeyOrNames, roundTripKm, minDays = 1, isChennaiStart = true) {
  return getMinReturnDetails(pickupIso, destKeyOrNames, roundTripKm, minDays, isChennaiStart).iso;
}

function getDefaultReturnDateTime(pickupIso, days = 1) {
  if (!pickupIso) return '';
  const d = new Date(pickupIso);
  if (isNaN(d.getTime())) return '';
  const returnDate = new Date(d);
  const daysOffset = Math.max(0, Number(days) - 1);
  returnDate.setDate(returnDate.getDate() + daysOffset);
  returnDate.setHours(21, 0, 0, 0); // Standard 9:00 PM return
  if (returnDate.getTime() <= d.getTime()) {
    returnDate.setTime(d.getTime() + 8 * 60 * 60 * 1000);
  }
  const yyyy = returnDate.getFullYear();
  const mm = String(returnDate.getMonth() + 1).padStart(2, '0');
  const dd = String(returnDate.getDate()).padStart(2, '0');
  const hh = String(returnDate.getHours()).padStart(2, '0');
  const min = String(returnDate.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function getSmartDefaultReturnDateTime(pickupIso, days = 1, destKeyOrNames = '', roundTripKm = 0, minDays = days, isChennaiStart = true) {
  const defaultRet = getDefaultReturnDateTime(pickupIso, days);
  const minRet = getMinReturnDateTime(pickupIso, destKeyOrNames, roundTripKm, minDays, isChennaiStart);
  if (minRet && (!defaultRet || defaultRet < minRet)) {
    return minRet;
  }
  return defaultRet;
}

function buildReturnPromptNotice({ targetReturn, days, destLabel, km, minHours, minDays, mode = 'auto', feasibility = null }) {
  const dateLabel = formatCompactDateTime(targetReturn) || formatDateTimeDisplay(targetReturn);
  const cleanDest = String(destLabel || 'This route').trim() || 'This route';
  const roundedKm = Number(km) > 0 ? Math.round(Number(km)) : 0;
  const kmPart = roundedKm > 0 ? ` (~${roundedKm.toLocaleString('en-IN')} km round trip)` : '';
  const prefix = mode === 'adjusted' ? 'Adjusted to earliest return:' : 'Return auto-selected:';

  let reason;
  if (feasibility?.isMultiStopPhysics && feasibility?.driveHours > 0) {
    const hrs = Math.max(8, Number(minHours) || 8);
    const driveStr = formatCompactDriveTime(feasibility.driveHours);
    const dwellStr = formatHalfHourNumber(feasibility.dwellHours);
    const kmShort = roundedKm > 0 ? `~${roundedKm.toLocaleString('en-IN')} km, ` : '';
    const stopsCount = Math.max(2, Number(feasibility.stopCount) || 2);
    reason = `${cleanDest} (${kmShort}~${driveStr} driving + ~${dwellStr}h across ${stopsCount} stops) needs at least ${hrs} hrs.`;
  } else if (minDays > 1 && days >= minDays && (!minHours || minHours <= minDays * 24 - 12)) {
    reason = `${cleanDest}${kmPart} needs at least ${minDays} days for safe travel.`;
  } else {
    const hrs = Math.max(8, Number(minHours) || 8);
    reason = `${cleanDest}${kmPart} needs at least ${hrs} hrs of travel time.`;
  }

  const tip = feasibility?.lateNightTip || '';
  return { prefix, dateLabel, reason, tip };
}

// 5 Standard city packages
const LOCAL_PACKAGES = [
  { key: 'local_4hr_pkg', hours: 4, km: 40, label: '4 Hrs / 40 KM', shortLabel: '4 Hr / 40 km' },
  { key: 'local_5hr_pkg', hours: 5, km: 50, label: '5 Hrs / 50 KM (Half Day)', shortLabel: '5 Hr / 50 km' },
  { key: 'local_8hr_pkg', hours: 8, km: 80, label: '8 Hrs / 80 KM (Full Day)', shortLabel: '8 Hr / 80 km', popular: true },
  { key: 'local_10hr_pkg', hours: 10, km: 100, label: '10 Hrs / 100 KM', shortLabel: '10 Hr / 100 km' },
  { key: 'local_12hr_pkg', hours: 12, km: 120, label: '12 Hrs / 120 KM (Extended Day)', shortLabel: '12 Hr / 120 km' }
];

// Chennai Airport Reference Zones (Point-to-Point MAA ↔ Pinpoint Minimums)
const AIRPORT_ZONES = [
  { key: 'south', label: 'South Chennai (Medavakkam, Sithalapakkam, Tambaram, Guindy, Velachery)', sedan: 950, km: 15 },
  { key: 'central', label: 'Central Chennai (T. Nagar, Adyar, Egmore, Mylapore, Nungambakkam)', sedan: 1150, km: 20 },
  { key: 'omr', label: 'OMR IT Corridor (Perungudi, Thoraipakkam, Sholinganallur, Siruseri)', sedan: 1150, km: 25 },
  { key: 'ecr', label: 'ECR Coastal (Akkarai, Injambakkam, Muttukadu, Kovalam)', sedan: 1400, km: 32 },
  { key: 'north_west', label: 'North / West Chennai (Anna Nagar, Ambattur, Avadi, Madhavaram)', sedan: 1600, km: 32 }
];

// Comparison vehicles for horizontal 1-tap switcher strip
const VEHICLE_SWITCHER_LIST = [
  {
    key: 'Swift Dzire',
    name: 'Sedan',
    fullName: 'Swift Dzire / Toyota Etios',
    seats: 4,
    bags: 2,
    paxLabel: '4 Seats',
    capacityLabel: '4 Seats + 2 Bags',
    sizeTag: 'Compact 4S',
    image: '/images/fleet/swift-dzire.webp',
    category: 'sedan',
    airportMultiplier: 1.0,
    airportMinFare: 950
  },
  {
    key: 'Maruti Ertiga',
    name: 'Ertiga',
    fullName: 'Maruti Ertiga / XL6',
    seats: 6,
    bags: 3,
    paxLabel: '6 Seats',
    capacityLabel: '6 Seats + 3 Bags',
    sizeTag: 'Mid SUV 6S',
    image: '/images/fleet/maruti-ertiga.webp',
    category: 'suv',
    airportMultiplier: 1.47,
    airportMinFare: 1400
  },
  {
    key: 'Kia Carens',
    altKeys: ['Carens', 'Kia Carens (6+1)', 'Kia Carens Captain Seats'],
    name: 'Carens',
    fullName: 'Kia Carens (6+1 Captain Seats)',
    seats: 6,
    bags: 4,
    paxLabel: '6 Seats',
    capacityLabel: '6 Seats + 4 Bags',
    sizeTag: 'Exec MPV 6S',
    image: '/images/fleet/kia-carens.webp',
    category: 'suv',
    airportMultiplier: 1.58,
    airportMinFare: 1500
  },
  {
    key: 'Innova',
    name: 'Innova',
    fullName: 'Toyota Innova (7+1)',
    seats: 7,
    bags: 4,
    paxLabel: '7 Seats',
    capacityLabel: '7 Seats + 4 Bags',
    sizeTag: 'Large SUV 7S',
    image: '/images/fleet/toyota-innova.webp',
    category: 'muv',
    airportMultiplier: 1.84,
    airportMinFare: 1750
  },
  {
    key: 'Innova Crysta',
    name: 'Crysta',
    fullName: 'Toyota Innova Crysta',
    seats: 7,
    bags: 5,
    paxLabel: '7 Seats',
    capacityLabel: '7 Seats + 5 Bags',
    sizeTag: 'Premium SUV 7S',
    image: '/images/fleet/innova-crysta.webp',
    category: 'muv',
    airportMultiplier: 2.11,
    airportMinFare: 2000
  },
  {
    key: 'Innova Hycross',
    altKeys: ['Hycross', 'Toyota Innova Hycross', 'Toyota Hycross', 'Innova Hycross (6+1)'],
    name: 'Hycross',
    fullName: 'Toyota Innova Hycross (6+1 Captain Seats)',
    seats: 6,
    bags: 5,
    paxLabel: '6 Seats',
    capacityLabel: '6 Seats + 5 Bags',
    sizeTag: 'Hybrid VIP 6S',
    image: '/images/fleet/innova-hycross.webp',
    category: 'muv',
    airportMultiplier: 2.42,
    airportMinFare: 2300
  },
  {
    key: 'Tempo Traveller',
    name: 'Tempo',
    fullName: 'Force Tempo Traveller (12+1)',
    seats: 12,
    bags: 10,
    paxLabel: '12 Seats',
    capacityLabel: '12 Seats + 10 Bags',
    sizeTag: 'Group Van 12S',
    image: '/images/fleet/tempo-12.webp',
    category: 'tempo',
    airportMultiplier: 2.95,
    airportMinFare: 2800
  },
  {
    key: 'Force Urbania VIP Luxury',
    altKeys: ['Force Urbania', 'urbania', 'Urbania VIP', 'Urbania', 'Force Urbania VIP Luxury Chauffeur Van'],
    name: 'Urbania',
    fullName: 'Force Urbania VIP Luxury Van (12+1)',
    seats: 12,
    bags: 12,
    paxLabel: '12 Seats VIP',
    capacityLabel: '12 Seats + 12 Bags',
    sizeTag: 'Luxury Coach 12S',
    image: '/images/fleet/force-urbania.webp',
    category: 'coach',
    airportMultiplier: 5.05,
    airportMinFare: 4800
  },
  {
    key: '14-Seater Executive Force Tempo',
    altKeys: ['14-Seater', '14', 'tempo-14', 'tempo 14', '14-Seater Executive Force Tempo'],
    name: '14-Seater',
    fullName: '14-Seater Executive Force Tempo (14+1)',
    seats: 14,
    bags: 12,
    paxLabel: '14 Seats',
    capacityLabel: '14 Seats + 12 Bags',
    sizeTag: 'Exec Van 14S',
    image: '/images/fleet/tempo-12.webp',
    category: 'tempo',
    airportMultiplier: 3.16,
    airportMinFare: 3000
  },
  {
    key: '17-Seater Executive Force Tempo',
    altKeys: ['17-Seater', '17', 'tempo-17', 'tempo 17', '17-Seater Executive Force Tempo', '17-Seater Executive Force Tempo (4020 WB)'],
    name: '17-Seater',
    fullName: '17-Seater Executive Force Tempo (17+1)',
    seats: 17,
    bags: 15,
    paxLabel: '17 Seats',
    capacityLabel: '17 Seats + 15 Bags',
    sizeTag: 'Group Coach 17S',
    image: '/images/fleet/tempo-17.webp',
    category: 'coach',
    airportMultiplier: 3.37,
    airportMinFare: 3200
  },
  {
    key: '20-Seater Grand Force Tempo',
    altKeys: ['20-Seater', '20', 'tempo-20', 'tempo 20', '20-Seater Grand Force Tempo', '20-Seater Grand Force Tempo (High Roof)'],
    name: '20-Seater',
    fullName: '20-Seater Grand Force Tempo (20+1)',
    seats: 20,
    bags: 18,
    paxLabel: '20 Seats',
    capacityLabel: '20 Seats + 18 Bags',
    sizeTag: 'Grand Coach 20S',
    image: '/images/fleet/tempo-17.webp',
    category: 'coach',
    airportMultiplier: 3.79,
    airportMinFare: 3600
  },
  {
    key: '26-Seater Mini Bus / Force Tempo',
    altKeys: ['26-Seater', '26', 'tempo-26', 'tempo 26', '26-Seater Mini Bus', 'mini bus', '26-Seater Force Mini Bus Coach'],
    name: '26-Seater',
    fullName: '26-Seater Force Mini Bus Coach (26+1)',
    seats: 26,
    bags: 22,
    paxLabel: '26 Seats',
    capacityLabel: '26 Seats + 22 Bags',
    sizeTag: 'Mini Bus 26S',
    image: '/images/fleet/tempo.webp',
    category: 'coach',
    airportMultiplier: 4.63,
    airportMinFare: 4400
  }
];

// Dedicated 1-tap switcher list for Tempo Traveller fleet in seat order (12 to 26 seats & Urbania)
const TEMPO_SWITCHER_LIST = [
  {
    key: '12-Seater Luxury Force Tempo',
    altKeys: ['12-Seater', '12', 'tempo-12', 'tempo 12', 'Tempo Traveller', '12-Seater Luxury Force Tempo'],
    name: '12-Seater',
    fullName: '12-Seater Luxury Force Tempo (12+1)',
    seats: 12,
    bags: 10,
    paxLabel: '12 Seats',
    capacityLabel: '12 Seats + 10 Bags',
    image: '/images/fleet/tempo-12.webp',
    imgClass: 'w-28 sm:w-32 h-14 sm:h-16',
    category: 'tempo',
    airportMultiplier: 2.95,
    airportMinFare: 2800
  },
  {
    key: 'Force Urbania VIP Luxury',
    altKeys: ['Force Urbania', 'urbania', 'Urbania VIP', 'Urbania', 'Force Urbania VIP Luxury Chauffeur Van'],
    name: 'Force Urbania',
    fullName: 'Force Urbania VIP Luxury Van (12+1)',
    seats: 12,
    bags: 12,
    paxLabel: '12 Seats VIP',
    capacityLabel: '12 Seats + 12 Bags',
    image: '/images/fleet/force-urbania.webp',
    imgClass: 'w-28 sm:w-32 h-14 sm:h-16',
    category: 'coach',
    airportMultiplier: 5.05,
    airportMinFare: 4800
  },
  {
    key: '14-Seater Executive Force Tempo',
    altKeys: ['14-Seater', '14', 'tempo-14', 'tempo 14', '14-Seater Executive Force Tempo'],
    name: '14-Seater',
    fullName: '14-Seater Executive Force Tempo (14+1)',
    seats: 14,
    bags: 12,
    paxLabel: '14 Seats',
    capacityLabel: '14 Seats + 12 Bags',
    image: '/images/fleet/tempo-12.webp',
    imgClass: 'w-28 sm:w-32 h-14 sm:h-16',
    category: 'tempo',
    airportMultiplier: 3.16,
    airportMinFare: 3000
  },
  {
    key: '17-Seater Executive Force Tempo',
    altKeys: ['17-Seater', '17', 'tempo-17', 'tempo 17', '17-Seater Executive Force Tempo', '17-Seater Executive Force Tempo (4020 WB)'],
    name: '17-Seater',
    fullName: '17-Seater Executive Force Tempo (17+1)',
    seats: 17,
    bags: 15,
    paxLabel: '17 Seats',
    capacityLabel: '17 Seats + 15 Bags',
    image: '/images/fleet/tempo-17.webp',
    imgClass: 'w-28 sm:w-32 h-14 sm:h-16',
    category: 'coach',
    airportMultiplier: 3.37,
    airportMinFare: 3200
  },
  {
    key: '20-Seater Grand Force Tempo',
    altKeys: ['20-Seater', '20', 'tempo-20', 'tempo 20', '20-Seater Grand Force Tempo', '20-Seater Grand Force Tempo (High Roof)'],
    name: '20-Seater',
    fullName: '20-Seater Grand Force Tempo (20+1)',
    seats: 20,
    bags: 18,
    paxLabel: '20 Seats',
    capacityLabel: '20 Seats + 18 Bags',
    image: '/images/fleet/tempo-17.webp',
    imgClass: 'w-28 sm:w-32 h-14 sm:h-16',
    category: 'coach',
    airportMultiplier: 3.79,
    airportMinFare: 3600
  },
  {
    key: '26-Seater Mini Bus / Force Tempo',
    altKeys: ['26-Seater', '26', 'tempo-26', 'tempo 26', '26-Seater Mini Bus', 'mini bus', '26-Seater Force Mini Bus Coach'],
    name: '26-Seater',
    fullName: '26-Seater Force Mini Bus Coach (26+1)',
    seats: 26,
    bags: 22,
    paxLabel: '26 Seats',
    capacityLabel: '26 Seats + 22 Bags',
    image: '/images/fleet/tempo.webp',
    imgClass: 'w-28 sm:w-36 h-16 sm:h-20',
    category: 'coach',
    airportMultiplier: 4.63,
    airportMinFare: 4400
  }
];

// Helper to resolve destination from slug, title, or initialDrop
function resolveInitialDestination(drop, prefillDest, slug, sTitle) {
  if (drop && typeof drop === 'string' && drop.trim()) return drop.trim();
  if (prefillDest && typeof prefillDest === 'string' && prefillDest.trim()) return prefillDest.trim();
  
  const text = `${slug || ''} ${sTitle || ''}`.toLowerCase();
  const hasDest = (...terms) => terms.some((term) => matchesDestinationKeyword(text, term));
  if (hasDest('tirupati', 'balaji')) return 'Tirupati';
  if (hasDest('tirumala')) return 'Tirumala';
  if (hasDest('pondicherry', 'puducherry', 'auroville')) return 'Pondicherry';
  if (hasDest('thiruvannamalai', 'tiruvannamalai', 'girivalam')) return 'Thiruvannamalai';
  if (hasDest('kanchipuram', 'kanchi', 'kanchee', 'kancheepuram', 'kanchepuram', 'kanjipuram', 'kanji', 'kanhipuram')) return 'Kanchipuram';
  if (hasDest('vellore')) return 'Vellore';
  if (hasDest('mahabalipuram', 'mamallapuram')) return 'Mahabalipuram';
  if (hasDest('thiruttani', 'tiruttani')) return 'Thiruttani';
  if (hasDest('chidambaram')) return 'Chidambaram';
  if (hasDest('kumbakonam', 'navagraha')) return 'Kumbakonam';
  if (hasDest('rameswaram', 'rameshwaram')) return 'Rameswaram';
  if (hasDest('sabarimala')) return 'Sabarimala';
  if (hasDest('tiruchendur')) return 'Tiruchendur';
  if (hasDest('thirukadaiyur')) return 'Thirukadaiyur Temple';
  if (hasDest('velankanni')) return 'Velankanni';
  if (hasDest('srikalahasti')) return 'Srikalahasti';
  if (hasDest('kanipakam')) return 'Kanipakam';
  if (hasDest('palani')) return 'Palani';
  if (hasDest('yelagiri')) return 'Yelagiri Hills';
  if (hasDest('yercaud')) return 'Yercaud';
  if (hasDest('hogenakkal')) return 'Hogenakkal';
  if (hasDest('kolli', 'kolli hills')) return 'Kolli Hills';
  if (hasDest('valparai')) return 'Valparai';
  if (hasDest('pollachi')) return 'Pollachi';
  if (hasDest('courtallam', 'kutralam')) return 'Courtallam';
  if (hasDest('wayanad')) return 'Wayanad';
  if (hasDest('thekkady')) return 'Thekkady';
  if (hasDest('alleppey', 'alappuzha')) return 'Alleppey';
  if (hasDest('kanyakumari')) return 'Kanyakumari';
  if (hasDest('thanjavur', 'tanjore')) return 'Thanjavur';
  if (hasDest('karaikudi')) return 'Karaikudi';
  if (hasDest('tirunelveli')) return 'Tirunelveli';
  if (hasDest('erode')) return 'Erode';
  if (hasDest('kochi', 'cochin')) return 'Kochi';
  if (hasDest('vijayawada')) return 'Vijayawada';
  if (hasDest('hyderabad')) return 'Hyderabad';
  if (hasDest('nellore')) return 'Nellore';
  if (hasDest('chennai city', 'one-day-chennai')) return 'Chennai Sightseeing';
  if (hasDest('bangalore', 'bengaluru')) return 'Bangalore';
  if (hasDest('mysore', 'mysuru')) return 'Mysore';
  if (hasDest('coimbatore')) return 'Coimbatore';
  if (hasDest('madurai')) return 'Madurai';
  if (hasDest('trichy', 'tiruchirappalli')) return 'Trichy';
  if (hasDest('salem')) return 'Salem';
  if (hasDest('ooty', 'udhagamandalam')) return 'Ooty';
  if (hasDest('kodaikanal')) return 'Kodaikanal';
  if (hasDest('munnar')) return 'Munnar';
  if (hasDest('coorg', 'madikeri')) return 'Coorg';
  return '';
}

export default function BookingEngine({
  initialTab = 'outstation',
  allowedTabs = ['outstation', 'local', 'airport'],
  prefill = {},
  serviceSlug = '',
  serviceTitle = '',
  initialDrop = '',
  initialPickup = '',
  initialVehicle = '',
  autoCalculate = false,
  showHeader = true,
  title = '',
  subtitle = '',
  variant = 'card',
  fleetType = '',
  customVehicles = null,
  showTabs = undefined,
  showPopularChips = true,
  forceEmptyLocations = false,
  pickupPlaceholder = '',
  dropPlaceholder = '',
  initialDays = undefined,
  lockDestination = false,
  hideDestination = false,
  ctaText = '',
  engineId = 'fare-calculator',
  initialLocalPackage = '',
  adminDispatchMode = false,
  onAdminBookNow = null,
  onAdminQuoteSaved = null
}) {
  const [mounted, setMounted] = useState(false);
  const isAdminDispatch = Boolean(adminDispatchMode);
  const [adminCopied, setAdminCopied] = useState(false);
  const [adminSentFlash, setAdminSentFlash] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 1. Detect if this is a dedicated Tempo Traveller context
  const isTempoOnly = useMemo(() => {
    if (fleetType === 'tempo') return true;
    const slug = (serviceSlug || '').toLowerCase();
    const title = (serviceTitle || '').toLowerCase();
    return slug.includes('tempo-traveller') || slug.includes('tempo') || title.includes('tempo traveller');
  }, [fleetType, serviceSlug, serviceTitle]);

  // Active Vehicle Switcher List (Tempos only for Tempo services; Standard fleet for car services)
  const activeVehicleList = useMemo(() => {
    if (customVehicles && Array.isArray(customVehicles) && customVehicles.length > 0) {
      return customVehicles;
    }
    return isTempoOnly ? TEMPO_SWITCHER_LIST : VEHICLE_SWITCHER_LIST;
  }, [isTempoOnly, customVehicles]);

  const findVehicleMeta = useCallback((vKey) => {
    if (!vKey) return activeVehicleList[0];
    const norm = String(vKey).toLowerCase().trim();
    return activeVehicleList.find(v => {
      if (v.key.toLowerCase() === norm) return true;
      if (v.name.toLowerCase() === norm) return true;
      if (v.fullName && v.fullName.toLowerCase() === norm) return true;
      if (v.altKeys && v.altKeys.some(k => k.toLowerCase() === norm || norm.includes(k.toLowerCase()))) return true;
      return false;
    }) || activeVehicleList[0];
  }, [activeVehicleList]);

  // 1. Normalize Initial Tab & Allowed Tabs
  const normalizedInitialTab = useMemo(() => {
    if (initialTab === 'round' || initialTab === 'oneway') return 'outstation';
    if (['outstation', 'local', 'airport'].includes(initialTab)) return initialTab;
    return 'outstation';
  }, [initialTab]);

  const normalizedAllowedTabs = useMemo(() => {
    const list = (allowedTabs || ['outstation', 'local', 'airport']).map(t => 
      (t === 'round' || t === 'oneway') ? 'outstation' : t
    );
    const valid = list.filter(t => ['outstation', 'local', 'airport'].includes(t));
    return Array.from(new Set(valid.length > 0 ? valid : ['outstation']));
  }, [allowedTabs]);

  const shouldRenderTabs = useMemo(() => {
    if (showTabs === false) return false;
    if (showTabs === true) return true;
    return normalizedAllowedTabs.length > 1;
  }, [showTabs, normalizedAllowedTabs]);

  const [activeTab, setActiveTab] = useState(normalizedInitialTab);

  // Sync tab from URL query param (e.g. ?tab=local for Google Ads Local Rental landing links)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawTab = new URLSearchParams(window.location.search).get('tab')?.toLowerCase();
    if (!rawTab) return;
    const mapped = (rawTab === 'round' || rawTab === 'oneway') ? 'outstation' : rawTab;
    if (normalizedAllowedTabs.includes(mapped)) {
      setActiveTab(mapped);
    }
  }, [normalizedAllowedTabs]);

  // 2. Resolve default destination
  const detectedDestination = useMemo(() => {
    return resolveInitialDestination(initialDrop, prefill.destination, serviceSlug, serviceTitle);
  }, [initialDrop, prefill.destination, serviceSlug, serviceTitle]);

  const isTourService = useMemo(() => {
    if (lockDestination || hideDestination) return true;
    const slug = (serviceSlug || '').toLowerCase();
    const title = (serviceTitle || '').toLowerCase();
    return Boolean(
      slug.includes('tour') ||
      slug.includes('package') ||
      slug.includes('trip') ||
      slug.includes('tirupati') ||
      slug.includes('kanchipuram') ||
      slug.includes('thiruvannamalai') ||
      slug.includes('navagraha') ||
      slug.includes('kumbakonam') ||
      slug.includes('rameswaram') ||
      slug.includes('sabarimala') ||
      slug.includes('chidambaram') ||
      slug.includes('vellore') ||
      slug.includes('tiruchendur') ||
      slug.includes('thirukadaiyur') ||
      slug.includes('velankanni') ||
      slug.includes('srikalahasti') ||
      slug.includes('kanipakam') ||
      slug.includes('palani') ||
      slug.includes('madurai') ||
      slug.includes('pondicherry') ||
      slug.includes('yelagiri') ||
      slug.includes('yercaud') ||
      slug.includes('munnar') ||
      slug.includes('coorg') ||
      slug.includes('ooty') ||
      slug.includes('kodaikanal') ||
      slug.includes('mysore') ||
      slug.includes('trichy') ||
      slug.includes('hogenakkal') ||
      slug.includes('kolli-hills') ||
      slug.includes('valparai') ||
      slug.includes('pollachi') ||
      slug.includes('courtallam') ||
      slug.includes('wayanad') ||
      slug.includes('thekkady') ||
      slug.includes('alleppey') ||
      slug.includes('kanyakumari') ||
      slug.includes('thanjavur') ||
      slug.includes('karaikudi') ||
      slug.includes('coimbatore') ||
      slug.includes('salem') ||
      slug.includes('erode') ||
      slug.includes('tirunelveli') ||
      slug.includes('kochi') ||
      slug.includes('vijayawada') ||
      slug.includes('hyderabad') ||
      slug.includes('nellore') ||
      slug.includes('mahabalipuram') ||
      slug.includes('weekend') ||
      title.includes('tour') ||
      title.includes('package') ||
      title.includes('darshan') ||
      title.includes('pilgrimage')
    );
  }, [lockDestination, hideDestination, serviceSlug, serviceTitle]);

  const effectiveLockDestination = Boolean(lockDestination);

  // Strictly either 'form' or 'results' — In-place swap!
  const [viewMode, setViewMode] = useState('form');
  const summaryCardRef = useRef(null);

  // Hide global floating Call/WhatsApp buttons while the rate summary or single-page Local card is visible in viewport
  useEffect(() => {
    const root = document.documentElement;
    const isSummaryVisibleMode = viewMode === 'results' || activeTab === 'local';
    const el = viewMode === 'results' ? summaryCardRef.current : containerRef.current;
    if (!isSummaryVisibleMode || !el) {
      root.removeAttribute('data-rate-summary-visible');
      return;
    }

    const rect = el.getBoundingClientRect();
    const initiallyVisible = rect.bottom > 0 && rect.top < window.innerHeight;
    if (initiallyVisible) {
      root.setAttribute('data-rate-summary-visible', 'true');
    } else {
      root.removeAttribute('data-rate-summary-visible');
    }

    if (typeof IntersectionObserver === 'undefined') {
      return () => root.removeAttribute('data-rate-summary-visible');
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          root.setAttribute('data-rate-summary-visible', 'true');
        } else {
          root.removeAttribute('data-rate-summary-visible');
        }
      },
      { threshold: 0.05 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      root.removeAttribute('data-rate-summary-visible');
    };
  }, [viewMode, activeTab]);

  // 3. Form State: Outstation & General
  // 3. Form State: Outstation & General (Strictly Round Trip)
  const [outstationTripType, setOutstationTripType] = useState('round');
  const [outstationPickup, setOutstationPickup] = useState(
    forceEmptyLocations
      ? ''
      : (initialPickup || prefill.pickupLocation || (!isValidIsoDateTime(prefill.pickup) && prefill.pickup) || '')
  );
  const [outstationDrop, setOutstationDrop] = useState(
    detectedDestination || initialDrop || ''
  );
  // Multi-stop outstation support: Stop 1 = outstationDrop/destCoords; Stops 2..5 = extraStops (max 4 extra = 5 total)
  const [extraStops, setExtraStops] = useState([]);
  const [stopStatusAnnouncement, setStopStatusAnnouncement] = useState('');
  const extraStopCounterRef = useRef(1);
  const extraStopInputRefs = useRef({});
  const canAddMultiStops = !effectiveLockDestination && !hideDestination;
  const hasPrimaryDestination = Boolean((outstationDrop || '').trim());
  
  // Resolve default days based on ALL destination stops and package
  const minDaysForTrip = useMemo(() => {
    if (initialDays) return Number(initialDays);
    let maxDays = prefill.days ? Number(prefill.days) : 1;
    if (!isChennaiOrigin(outstationPickup)) return maxDays;
    const stopTexts = [
      outstationDrop || detectedDestination || initialDrop || '',
      ...extraStops.map((s) => s?.text || ''),
    ].filter(Boolean);
    for (const st of stopTexts) {
      const matched = matchKnownDestination(st);
      if (matched) {
        maxDays = Math.max(maxDays, matched.defaultDays || 1);
      }
    }
    return maxDays;
  }, [outstationPickup, outstationDrop, extraStops, detectedDestination, initialDrop, prefill.days, initialDays]);

  const defaultDaysForDest = minDaysForTrip;

  const [outstationDays, setOutstationDays] = useState(defaultDaysForDest);

  // Pickup & Return Date Times
  const [minPickupDateTime, setMinPickupDateTime] = useState(() => getNowIsoString());

  const [pickupDateTime, setPickupDateTime] = useState(() => {
    if (isValidIsoDateTime(prefill.pickupDateTime)) return prefill.pickupDateTime;
    if (isValidIsoDateTime(prefill.pickup)) return prefill.pickup;
    return getDefaultPickupDateTime();
  });

  const [returnDateTime, setReturnDateTime] = useState(() => {
    if (isValidIsoDateTime(prefill.returnDateTime)) return prefill.returnDateTime;
    if (isValidIsoDateTime(prefill.return)) return prefill.return;
    const defPickup = isValidIsoDateTime(prefill.pickupDateTime)
      ? prefill.pickupDateTime
      : (isValidIsoDateTime(prefill.pickup) ? prefill.pickup : getDefaultPickupDateTime());
    
    const raw = (detectedDestination || initialDrop || '').toLowerCase().trim();
    let initDays = initialDays ? Number(initialDays) : (prefill.days ? Number(prefill.days) : 1);
    let initRoundKm = 0;
    const matchedInit = matchKnownDestination(raw);
    if (matchedInit) {
      initDays = Math.max(initDays, matchedInit.defaultDays || 1);
      initRoundKm = matchedInit.roundTripKm || 0;
    }
    return getSmartDefaultReturnDateTime(defPickup, initDays, raw, initRoundKm, initDays);
  });

  // Ensure client-side clock syncs default dates if SSR build timestamp is in the past
  useEffect(() => {
    setMinPickupDateTime(getNowIsoString());
    setPickupDateTime((prev) => {
      if (!isValidIsoDateTime(prev) || new Date(prev).getTime() < Date.now() - 5 * 60 * 1000) {
        const freshPickup = getDefaultPickupDateTime();
        setReturnDateTime((prevRet) => {
          if (!isValidIsoDateTime(prevRet) || new Date(prevRet).getTime() <= new Date(freshPickup).getTime()) {
            return getSmartDefaultReturnDateTime(
              freshPickup,
              minDaysForTrip || 1,
              detectedDestination || initialDrop || '',
              0,
              minDaysForTrip || 1
            );
          }
          return prevRet;
        });
        return freshPickup;
      }
      return prev;
    });
  }, [minDaysForTrip, detectedDestination, initialDrop]);

  const [clampedNotice, setClampedNotice] = useState(null);
  const [returnAutoHighlight, setReturnAutoHighlight] = useState(false);
  const userEditedReturnRef = useRef(false);
  const hasUserModifiedFormRef = useRef(false);
  const lastAutoAdjustedRef = useRef(false);
  const returnHighlightTimerRef = useRef(null);

  const triggerReturnHighlight = useCallback(() => {
    setReturnAutoHighlight(true);
    if (returnHighlightTimerRef.current) clearTimeout(returnHighlightTimerRef.current);
    returnHighlightTimerRef.current = setTimeout(() => {
      setReturnAutoHighlight(false);
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (returnHighlightTimerRef.current) clearTimeout(returnHighlightTimerRef.current);
    };
  }, []);

  // 4. Form State: Local Rental (Nothing pre-selected unless explicitly passed via prop/prefill/URL)
  const [localPackageKey, setLocalPackageKey] = useState(prefill.package || initialLocalPackage || '');
  const hasExplicitInitialVehicle = Boolean(initialVehicle || prefill.vehicle);
  const [localVehicleSelected, setLocalVehicleSelected] = useState(hasExplicitInitialVehicle);

  // 5. Form State: Airport
  const [airportDirection, setAirportDirection] = useState('from_airport'); // 'from_airport' | 'to_airport'
  const [airportDropAddress, setAirportDropAddress] = useState(initialDrop || prefill.destination || '');
  const [flightNumber, setFlightNumber] = useState('');
  const [airportTerminalOverride, setAirportTerminalOverride] = useState(null); // 'T1' | 'T4' | 'T2' | null

  const detectedAirportTerminal = useMemo(
    () => detectChennaiAirportTerminal(flightNumber),
    [flightNumber]
  );

  const activeAirportTerminal = useMemo(() => {
    if (airportTerminalOverride && CHENNAI_AIRPORT_TERMINALS[airportTerminalOverride]) {
      return CHENNAI_AIRPORT_TERMINALS[airportTerminalOverride];
    }
    return detectedAirportTerminal;
  }, [airportTerminalOverride, detectedAirportTerminal]);

  // 6. Selected Vehicle
  const defaultVehicleKey = useMemo(() => {
    const v = (initialVehicle || prefill.vehicle || '').toLowerCase();
    if (isTempoOnly) {
      if (v.includes('urbania')) return 'Force Urbania VIP Luxury';
      if (v.includes('14')) return '14-Seater Executive Force Tempo';
      if (v.includes('17')) return '17-Seater Executive Force Tempo';
      if (v.includes('20')) return '20-Seater Grand Force Tempo';
      if (v.includes('26') || v.includes('bus')) return '26-Seater Mini Bus / Force Tempo';
      return '12-Seater Luxury Force Tempo';
    }
    const slug = (serviceSlug || '').toLowerCase();
    if (v.includes('urbania') || slug.includes('urbania')) return 'Force Urbania VIP Luxury';
    if (v.includes('14')) return '14-Seater Executive Force Tempo';
    if (v.includes('17')) return '17-Seater Executive Force Tempo';
    if (v.includes('20')) return '20-Seater Grand Force Tempo';
    if (v.includes('26') || v.includes('bus')) return '26-Seater Mini Bus / Force Tempo';
    if (v.includes('tempo') || slug.includes('tempo')) return 'Tempo Traveller';
    if (v.includes('carens') || slug.includes('carens')) return 'Kia Carens';
    if (v.includes('ertiga') || slug.includes('ertiga')) return 'Maruti Ertiga';
    if (v.includes('hycross') || slug.includes('hycross')) return 'Innova Hycross';
    if (v.includes('crysta') || slug.includes('crysta')) return 'Innova Crysta';
    if (v.includes('innova') || slug.includes('innova')) return 'Innova';
    return 'Swift Dzire';
  }, [initialVehicle, prefill.vehicle, serviceSlug, isTempoOnly]);

  const [selectedVehicleKey, setSelectedVehicleKey] = useState(defaultVehicleKey);
  const [luggagePassengers, setLuggagePassengers] = useState(2);
  const [luggageBigBags, setLuggageBigBags] = useState(0);
  const [luggageMediumBags, setLuggageMediumBags] = useState(0);
  const [luggageSmallBags, setLuggageSmallBags] = useState(0);
  const [luggageHasExtraItems, setLuggageHasExtraItems] = useState(false);
  const [needNonCngSedan, setNeedNonCngSedan] = useState(false);
  const [needRoofCarrier, setNeedRoofCarrier] = useState(false);
  const [luggageCheckUsed, setLuggageCheckUsed] = useState(false);

  // 7. GST Invoice Preference
  const [needGst, setNeedGst] = useState(false);
  const [companyGstin, setCompanyGstin] = useState('');

  useEffect(() => {
    setSelectedVehicleKey(defaultVehicleKey);
    setLocalVehicleSelected(hasExplicitInitialVehicle);
  }, [defaultVehicleKey, hasExplicitInitialVehicle]);

  // Listen to custom booking events from vehicle showcase cards or package cards
  useEffect(() => {
    const handleSelectVehicle = (e) => {
      const v = e?.detail?.vehicle || e?.detail?.vehicleId;
      if (v) {
        const found = findVehicleMeta(v);
        if (found) {
          setSelectedVehicleKey(found.key);
          setLocalVehicleSelected(true);
        }
      }
    };

    const handleSelectPackage = (e) => {
      const { destination, days, vehicle, tab, package: pkg } = e?.detail || {};
      if (destination) setOutstationDrop(destination);
      if (days) setOutstationDays(Number(days) || 1);
      if (tab === 'round' || tab === 'oneway') {
        setActiveTab('outstation');
        setOutstationTripType(tab);
      }
      if (vehicle) {
        const found = findVehicleMeta(vehicle);
        if (found) {
          setSelectedVehicleKey(found.key);
          setLocalVehicleSelected(true);
        }
      }
      if (pkg) {
        setLocalPackageKey(pkg);
        setActiveTab('local');
        setViewMode('form');
        return;
      }
      if (tab === 'local') {
        setActiveTab('local');
        setViewMode('form');
        return;
      }
      setViewMode('results');
    };

    const tourEventNames = [
      'select-quote-vehicle',
      'select-kanchipuram-vehicle',
      'select-tirupati-vehicle',
      'select-thiruvannamalai-vehicle',
      'select-navagraha-vehicle',
      'select-rameswaram-vehicle',
      'select-sabarimala-vehicle',
      'select-chidambaram-vehicle',
      'select-vellore-vehicle',
      'select-pondicherry-vehicle',
      'select-tiruchendur-temple-tour-vehicle'
    ];

    tourEventNames.forEach(evt => window.addEventListener(evt, handleSelectVehicle));
    window.addEventListener('select-quote-package', handleSelectPackage);
    return () => {
      tourEventNames.forEach(evt => window.removeEventListener(evt, handleSelectVehicle));
      window.removeEventListener('select-quote-package', handleSelectPackage);
    };
  }, [findVehicleMeta]);

  // Deep Link URL Query Parameters Parser for AI Assistants (ChatGPT, Gemini, Grok, Perplexity)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = (urlParams.get('tab') || urlParams.get('service') || '').toLowerCase();
      const vehicleParam = urlParams.get('vehicle') || urlParams.get('car') || '';
      const pkgParam = (urlParams.get('package') || urlParams.get('pkg') || '').toLowerCase();
      const destParam = urlParams.get('dest') || urlParams.get('destination') || '';
      const pickupParam = urlParams.get('pickup') || urlParams.get('from') || '';
      const daysParam = urlParams.get('days');
      const tripTypeParam = (urlParams.get('type') || urlParams.get('triptype') || '').toLowerCase();
      const autoView = urlParams.get('view') === 'results' || urlParams.get('auto') === '1';

      if (tabParam && ['outstation', 'local', 'airport'].includes(tabParam)) {
        setActiveTab(tabParam);
      }

      if (vehicleParam) {
        const found = findVehicleMeta(vehicleParam);
        if (found) {
          setSelectedVehicleKey(found.key);
          setLocalVehicleSelected(true);
        }
      }

      let resolvedUrlPkg = '';
      if (pkgParam) {
        if (pkgParam.includes('4hr') || pkgParam === '4' || pkgParam === '40') resolvedUrlPkg = 'local_4hr_pkg';
        else if (pkgParam.includes('5hr') || pkgParam === '5' || pkgParam === '50') resolvedUrlPkg = 'local_5hr_pkg';
        else if (pkgParam.includes('8hr') || pkgParam === '8' || pkgParam === '80') resolvedUrlPkg = 'local_8hr_pkg';
        else if (pkgParam.includes('10hr') || pkgParam === '10' || pkgParam === '100') resolvedUrlPkg = 'local_10hr_pkg';
        else if (pkgParam.includes('12hr') || pkgParam === '12' || pkgParam === '120') resolvedUrlPkg = 'local_12hr_pkg';
        else resolvedUrlPkg = pkgParam;
        setLocalPackageKey(resolvedUrlPkg);
      }

      if (destParam) {
        setOutstationDrop(destParam);
      }
      if (pickupParam) {
        setOutstationPickup(pickupParam);
      }
      if (daysParam) {
        const parsedDays = parseInt(daysParam, 10);
        if (!isNaN(parsedDays) && parsedDays > 0) setOutstationDays(parsedDays);
      }
      if (tripTypeParam && ['round', 'oneway'].includes(tripTypeParam)) {
        setOutstationTripType(tripTypeParam);
      }

      if (tabParam === 'local') {
        if (autoView && pickupParam && resolvedUrlPkg) {
          setViewMode('results');
        }
      } else if (autoView || (tabParam === 'outstation' && destParam)) {
        setViewMode('results');
      }
    } catch (err) {
      console.warn('Could not parse URL query parameters for BookingEngine:', err);
    }
  }, [findVehicleMeta]);

  // Google Places Autocomplete
  const containerRef = useRef(null);
  const pickupInputRef = useRef(null);
  const dropInputRef = useRef(null);
  const localPickupInputRef = useRef(null);
  const localPackageFirstBtnRef = useRef(null);
  const airportLocationInputRef = useRef(null);
  const returnInputRef = useRef(null);
  const vehicleScrollerRef = useRef(null);

  // Keep the selected vehicle card visible in the horizontal carousel whenever selection changes
  useEffect(() => {
    const container = vehicleScrollerRef.current;
    if (!container) return;
    const selectedEl = container.querySelector('[data-selected-vehicle="true"]');
    if (!selectedEl) return;
    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const containerRect = container.getBoundingClientRect();
    const elRect = selectedEl.getBoundingClientRect();
    const targetLeft = Math.max(
      0,
      container.scrollLeft + (elRect.left - containerRect.left) - (container.clientWidth - elRect.width) / 2
    );
    container.scrollTo({ left: targetLeft, behavior: prefersReduced ? 'auto' : 'smooth' });
  }, [selectedVehicleKey, activeTab, localVehicleSelected]);
  const [validationError, setValidationError] = useState('');
  const [locatingPickup, setLocatingPickup] = useState(false);
  const [guidedFocusField, setGuidedFocusField] = useState(null);
  const guidedFocusTimerRef = useRef(null);
  const latestFormRef = useRef({
    outstationPickup: '',
    outstationDrop: '',
    localPackageKey: '',
    activeTab: 'outstation',
    hideDestination: false,
    effectiveLockDestination: false,
  });
  latestFormRef.current = {
    outstationPickup,
    outstationDrop,
    localPackageKey,
    activeTab,
    hideDestination,
    effectiveLockDestination,
  };
  const [mapPickerState, setMapPickerState] = useState({
    open: false,
    target: null,
    initialAddress: '',
  });

  useEffect(() => {
    return () => {
      if (guidedFocusTimerRef.current) clearTimeout(guidedFocusTimerRef.current);
    };
  }, []);

  const triggerGuidedFieldHighlight = useCallback((fieldKey) => {
    if (!fieldKey) return;
    if (guidedFocusTimerRef.current) clearTimeout(guidedFocusTimerRef.current);
    setGuidedFocusField(fieldKey);
    guidedFocusTimerRef.current = setTimeout(() => {
      setGuidedFocusField((prev) => (prev === fieldKey ? null : prev));
    }, 1800);
  }, []);

  /**
   * Google UX / Material Design 3 / WCAG 2.2 Contextual Focus Manager:
   * - Never runs on page load.
   * - Uses focus({ preventScroll: true }) when visible; otherwise scrolls smoothly
   *   with sticky-header clearance (WCAG 2.4.11) and prefers-reduced-motion respect.
   * - On desktop (pointer: fine): focuses immediately.
   * - On touch (pointer: coarse): focuses immediately only when allowTouchKeyboard is true
   *   (+ Add stop, Clear ×, Submit validation); otherwise scrolls + applies subtle M3 pulse
   *   so the soft keyboard doesn't cover newly revealed banners (e.g. Return auto-selected).
   */
  const focusFieldSafely = useCallback((refOrEl, { allowTouchKeyboard = false, announce = '', fieldKey = null } = {}) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (announce) {
      setStopStatusAnnouncement(announce);
    }

    const resolveElement = () => {
      if (!refOrEl) return null;
      return 'current' in refOrEl ? refOrEl.current : refOrEl;
    };

    const runFocus = () => {
      const el = resolveElement();
      if (!el || el.disabled) return;

      const isFinePointer =
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const rect = el.getBoundingClientRect();
      const topSafe = 88;
      const bottomSafe = window.innerHeight - 24;
      const isVisible = rect.top >= topSafe && rect.bottom <= bottomSafe;

      if (!isVisible && typeof el.scrollIntoView === 'function') {
        try {
          el.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'center',
          });
        } catch (_) {}
      }

      if (isFinePointer || allowTouchKeyboard) {
        try {
          el.focus({ preventScroll: true });
        } catch (_) {
          try { el.focus(); } catch (__) {}
        }
      }

      if (fieldKey) {
        triggerGuidedFieldHighlight(fieldKey);
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(runFocus);
    } else {
      runFocus();
    }
  }, [triggerGuidedFieldHighlight]);

  const handleUseCurrentLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setValidationError('Location access is not supported on this device. Please type your pickup area.');
      return;
    }
    setLocatingPickup(true);
    setValidationError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude),
          lng: Number(pos.coords.longitude),
        };
        hasUserModifiedFormRef.current = true;
        setOriginCoords(coords);
        let resolvedLabel = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
        try {
          await loadGoogleMaps();
          if (window.google?.maps?.Geocoder) {
            const geocoder = new window.google.maps.Geocoder();
            const geocodeRes = await new Promise((resolve) => {
              geocoder.geocode({ location: coords }, (results, status) => {
                resolve(status === 'OK' && Array.isArray(results) && results.length > 0 ? results[0] : null);
              });
            });
            if (geocodeRes) {
              const formatted = formatPickedPlaceName(geocodeRes, geocodeRes.formatted_address || '');
              if (formatted) resolvedLabel = formatted;
            }
          }
        } catch (_) {}
        setOutstationPickup(resolvedLabel);
        setLocatingPickup(false);
        const latest = latestFormRef.current;
        if (
          latest.activeTab === 'outstation' &&
          !latest.hideDestination &&
          !latest.effectiveLockDestination &&
          !(latest.outstationDrop || '').trim()
        ) {
          focusFieldSafely(dropInputRef, {
            allowTouchKeyboard: false,
            fieldKey: 'drop',
            announce: 'Pickup location detected. Enter your destination.',
          });
        } else {
          setStopStatusAnnouncement('Pickup location detected.');
        }
      },
      (err) => {
        setLocatingPickup(false);
        if (err && err.code === 1) {
          setValidationError('Location permission denied. Please type your pickup area or choose on map.');
        } else {
          setValidationError('Could not detect GPS location. Please type your pickup area or choose on map.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [focusFieldSafely]);

  const openMapPicker = useCallback((target, initialAddress = '') => {
    loadGoogleMaps().catch(() => {});
    setValidationError('');
    try {
      document.querySelectorAll('.pac-container').forEach((el) => {
        el.style.display = 'none';
      });
    } catch (_) {}
    setMapPickerState({
      open: true,
      target,
      initialAddress: initialAddress || '',
    });
  }, []);

  const initAutocomplete = useCallback(() => {
    if (!window.google?.maps?.places?.Autocomplete) return;

    const options = {
      componentRestrictions: { country: 'in' },
      fields: ['name', 'formatted_address', 'address_components', 'geometry'],
    };

    const attach = (inputRef, onSelect) => {
      const el = inputRef?.current;
      if (!el || el.dataset.googleAttached === 'true') return;
      try {
        const ac = new window.google.maps.places.Autocomplete(el, options);
        ac.addListener('place_changed', () => {
          const place = ac.getPlace();
          const addr = formatPickedPlaceName(place);
          const loc = place?.geometry?.location;
          const coords = loc && typeof loc.lat === 'function' && typeof loc.lng === 'function'
            ? { lat: loc.lat(), lng: loc.lng() }
            : null;
          if (addr) onSelect(addr, coords);
          // Dismiss mobile soft keyboard upon selection to reveal rates
          try { el.blur(); } catch (_) {}
        });
        el.addEventListener('blur', () => {
          // Allow time for Google Places .pac-item click to register before dismissing dropdown
          setTimeout(() => {
            if (document.activeElement !== el) {
              document.querySelectorAll('.pac-container').forEach((pac) => {
                pac.style.display = 'none';
              });
            }
          }, 220);
        });
        el.dataset.googleAttached = 'true';
      } catch (_) {}
    };

    attach(pickupInputRef, (addr, coords) => {
      hasUserModifiedFormRef.current = true;
      setOutstationPickup(addr);
      setOriginCoords(coords);
      setValidationError('');
      const latest = latestFormRef.current;
      if (
        latest.activeTab === 'outstation' &&
        !latest.hideDestination &&
        !latest.effectiveLockDestination &&
        !(latest.outstationDrop || '').trim()
      ) {
        focusFieldSafely(dropInputRef, {
          allowTouchKeyboard: false,
          fieldKey: 'drop',
          announce: 'Pickup location set. Enter your destination.',
        });
      }
    });
    attach(dropInputRef, (addr, coords) => {
      hasUserModifiedFormRef.current = true;
      setOutstationDrop(addr);
      setDestCoords(coords);
      setValidationError('');
      const latest = latestFormRef.current;
      if (!(latest.outstationPickup || '').trim()) {
        focusFieldSafely(pickupInputRef, {
          allowTouchKeyboard: false,
          fieldKey: 'pickup',
          announce: 'Destination set. Enter your pickup location.',
        });
      }
    });
    // Attach autocomplete to any dynamically added multi-stop inputs
    Object.entries(extraStopInputRefs.current || {}).forEach(([stopId, el]) => {
      if (!el) return;
      attach({ current: el }, (addr, coords) => {
        hasUserModifiedFormRef.current = true;
        setExtraStops((prev) =>
          prev.map((s) => (s.id === stopId ? { ...s, text: addr, coords } : s))
        );
        setValidationError('');
      });
    });
    attach(localPickupInputRef, (addr, coords) => {
      setOutstationPickup(addr);
      setOriginCoords(coords);
      setValidationError('');
      const latest = latestFormRef.current;
      if (!latest.localPackageKey) {
        focusFieldSafely(localPackageFirstBtnRef, {
          allowTouchKeyboard: false,
          fieldKey: 'local-package',
          announce: 'Pickup location set. Choose an hourly package.',
        });
      }
    });
    attach(airportLocationInputRef, (addr, coords) => {
      setAirportDropAddress(addr);
      setAirportCoords(coords);
      setValidationError('');
    });
  }, [focusFieldSafely]);

  const handleInputFocus = useCallback((e) => {
    const el = e?.target;
    // On mobile screens, only scroll location text inputs if they are not already visible in the upper viewport
    if (el && typeof el.scrollIntoView === 'function' && typeof window !== 'undefined' && window.innerWidth < 768) {
      const inputType = (el.type || '').toLowerCase();
      if (inputType === 'text' || inputType === 'search') {
        setTimeout(() => {
          try {
            const rect = el.getBoundingClientRect();
            const inUpperViewport = rect.top >= 64 && rect.bottom <= window.innerHeight * 0.55;
            if (!inUpperViewport) {
              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          } catch (_) {}
        }, 150);
      }
    }
    if (window.google?.maps?.places?.Autocomplete) {
      initAutocomplete();
    } else {
      loadGoogleMaps().then(() => initAutocomplete()).catch(() => {});
    }
  }, [initAutocomplete]);

  useEffect(() => {
    if (viewMode !== 'form') return;

    let mapsLoading = false;
    const ensureGoogleMaps = () => {
      if (window.google?.maps?.places?.Autocomplete) {
        initAutocomplete();
        return;
      }
      if (mapsLoading) return;
      mapsLoading = true;
      loadGoogleMaps()
        .then(() => initAutocomplete())
        .catch(() => {})
        .finally(() => { mapsLoading = false; });
    };

    if (window.google?.maps?.places?.Autocomplete) {
      initAutocomplete();
    } else {
      window.addEventListener('google-maps-loaded', initAutocomplete);

      const container = containerRef.current || document.getElementById('fare-calculator') || document.getElementById('booking-panel');
      const triggers = ['focusin', 'pointerdown', 'touchstart'];
      const onInteraction = () => {
        triggers.forEach((evt) => container?.removeEventListener(evt, onInteraction));
        ensureGoogleMaps();
      };
      if (container) {
        triggers.forEach((evt) => container.addEventListener(evt, onInteraction, { once: true, passive: true }));
      }
    }

    const checkTimer = setInterval(() => {
      if (window.google?.maps?.places?.Autocomplete) {
        initAutocomplete();
      }
    }, 250);
    const stopTimer = setTimeout(() => {
      clearInterval(checkTimer);
    }, 5000);

    return () => {
      window.removeEventListener('google-maps-loaded', initAutocomplete);
      clearInterval(checkTimer);
      clearTimeout(stopTimer);
    };
  }, [viewMode, activeTab, airportDirection, extraStops.length, initAutocomplete]);

  // Quote Reference ID (Sequential format: Q-DDMMYY-X e.g. Q-071126-1)
  const [quoteRefId, setQuoteRefId] = useState(() => {
    try {
      return peekNextQuotationId?.() || `Q-${getFormattedDateCode?.() || '071126'}-1`;
    } catch (_) {
      return 'Q-071126-1';
    }
  });
  useEffect(() => {
    try {
      const nextId = peekNextQuotationId?.();
      if (nextId) setQuoteRefId(nextId);
    } catch (_) {}

    // Centralized server peek across all devices/visitors (read-only preview; never burns numbers on view)
    if (typeof fetch === 'function') {
      fetch('/api/next-quote-id')
        .then(res => res.json())
        .then(data => {
          if (data && data.quoteId) {
            setQuoteRefId(data.quoteId);
            const dateCode = data.dateCode;
            if (dateCode && data.currentSeq !== undefined) {
              try {
                localStorage.setItem(`kt_last_quotation_seq_${dateCode}`, String(data.currentSeq));
              } catch (_) {}
            }
          }
        })
        .catch(() => {});
    }
  }, [viewMode]);

  // Formatted date string for summary (WhatsApp link-proof: "Sat, 21 Nov, 06:00 AM")
  const formattedPickupDate = useMemo(() => {
    if (!pickupDateTime) return 'Tomorrow, 06:00 AM';
    try {
      const d = new Date(pickupDateTime);
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const day = String(d.getDate()).padStart(2, '0');
      const hours = d.getHours();
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const hr12 = hours % 12 || 12;
      return `${dayNames[d.getDay()]}, ${day} ${monthNames[d.getMonth()]}, ${String(hr12).padStart(2, '0')}:${minutes} ${ampm}`;
    } catch (_) {
      return pickupDateTime;
    }
  }, [pickupDateTime]);

  // Formatted return date string for round trips (WhatsApp link-proof: "Mon, 23 Nov, 09:00 AM")
  const formattedReturnDate = useMemo(() => {
    if (!returnDateTime) return '';
    try {
      const d = new Date(returnDateTime);
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const day = String(d.getDate()).padStart(2, '0');
      const hours = d.getHours();
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const hr12 = hours % 12 || 12;
      return `${dayNames[d.getDay()]}, ${day} ${monthNames[d.getMonth()]}, ${String(hr12).padStart(2, '0')}:${minutes} ${ampm}`;
    } catch (_) {
      return returnDateTime;
    }
  }, [returnDateTime]);

  // Clean up long Google Maps address into a short, readable "Place, Area, City" label
  const shortenPlaceName = useCallback((rawPlace, fallback = 'Outstation') => {
    return formatRouteEndpoint(rawPlace, fallback);
  }, []);

  // Coordinates captured from Google Places Autocomplete (0 extra API calls) + Free route distance state
  const [originCoords, setOriginCoords] = useState(null);
  const [destCoords, setDestCoords] = useState(null);
  const [airportCoords, setAirportCoords] = useState(null);
  const [resolvedRouteDistance, setResolvedRouteDistance] = useState({ oneWayKm: null, source: 'none' });
  const [routeRetryNonce, setRouteRetryNonce] = useState(0);
  const [retryingRoute, setRetryingRoute] = useState(false);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [showTollBreakdown, setShowTollBreakdown] = useState(false);
  const [showPermitBreakdown, setShowPermitBreakdown] = useState(false);
  const [pyPermitDaysOverride, setPyPermitDaysOverride] = useState(null);

  useEffect(() => {
    setPyPermitDaysOverride(null);
  }, [outstationDrop, extraStops, outstationDays]);

  const renderStatePermitRow = () => {
    if (!currentBreakdown?.isInterstate || !(currentBreakdown?.statePermit > 0)) return null;
    const pb = currentBreakdown.permitBreakdown;
    const multiItems = Array.isArray(currentBreakdown.multiPermitItems) && currentBreakdown.multiPermitItems.length > 1
      ? currentBreakdown.multiPermitItems
      : null;
    const bd = pb?.breakdown;
    const tripDaysCount = Math.max(1, Number(currentBreakdown.tripDays || outstationDays) || 1);
    const hasMultiStopPy = Boolean(
      currentBreakdown.isMultiStop &&
      tripDaysCount > 1 &&
      (pb?.stateCode === 'PY' || multiItems?.some((st) => st.stateCode === 'PY'))
    );
    const pyActiveItem = pb?.stateCode === 'PY'
      ? pb
      : multiItems?.find((st) => st.stateCode === 'PY');
    const currentPyDays = pyActiveItem?.multiplier || 1;
    const taxModeLabel = pb?.taxMode === 'DAYS'
      ? (pb?.proratedNote ? `Est. ${pb.multiplier}d of ${tripDaysCount}d Trip` : `Daily × ${pb.multiplier} Day${pb.multiplier > 1 ? 's' : ''}`)
      : `${pb?.validityDays || 7}-Day Weekly Slab${pb?.multiplier > 1 ? ` × ${pb.multiplier}` : ''}`;

    return (
      <div
        className="py-0.5"
        itemProp="priceSpecification"
        itemScope
        itemType="https://schema.org/UnitPriceSpecification"
      >
        <meta itemProp="priceCurrency" content="INR" />
        <meta itemProp="price" content={String(currentBreakdown.statePermit)} />
        <button
          type="button"
          onClick={() => setShowPermitBreakdown((prev) => !prev)}
          aria-expanded={showPermitBreakdown}
          className="w-full flex justify-between items-center text-left group cursor-pointer rounded hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors"
          title="Click to see why this state border tax rate applies"
        >
          <span itemProp="name" className="inline-flex items-center gap-1.5 underline decoration-dotted underline-offset-4 decoration-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400">
            <span>
              State Entry Tax ({currentBreakdown.stateCode}
              {pyActiveItem?.proratedNote ? ` • Est. ${currentPyDays}d` : ''})
            </span>
            <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
              {(bd?.verified || multiItems) ? 'Why?' : ''} {showPermitBreakdown ? '▲' : '▼'}
            </span>
          </span>
          <span className="font-bold text-slate-900 dark:text-white">
            ₹{currentBreakdown.statePermit?.toLocaleString('en-IN')}
          </span>
        </button>
        {showPermitBreakdown && (multiItems || pb) && (
          <div className="mt-1.5 rounded-lg border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/60 dark:bg-slate-800/80 px-2.5 py-2 text-[11px] space-y-1">
            {multiItems ? (
              <>
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                  <span>Multi-State Parivahan Permits</span>
                  <span>{multiItems.length} States</span>
                </div>
                <div className="space-y-1 border-t border-blue-200/50 dark:border-slate-700/60 pt-1 text-slate-700 dark:text-slate-200">
                  {multiItems.map((st) => (
                    <div key={st.stateCode} className="space-y-0.5">
                      <div className="flex justify-between items-center">
                        <span>{st.stateName} ({st.stateCode}) • {st.taxMode === 'DAYS' ? `${st.multiplier}d` : `${st.validityDays}d slab`}</span>
                        <span className="font-bold font-mono">₹{st.statePermit?.toLocaleString('en-IN')}</span>
                      </div>
                      {st.proratedNote && (
                        <div className="text-[9.5px] text-slate-500 dark:text-slate-400">{st.proratedNote}</div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                  <span>{bd?.verified ? 'Verified Parivahan CheckPost' : 'Parivahan CheckPost Estimate'}</span>
                  <span>{taxModeLabel}</span>
                </div>
                {bd ? (
                  <div className="space-y-0.5 border-t border-blue-200/50 dark:border-slate-700/60 pt-1 text-slate-700 dark:text-slate-200">
                    <div className="flex justify-between"><span>MV Tax</span><span className="font-mono">₹{bd.mvTax}</span></div>
                    {bd.serviceCharge > 0 && (
                      <div className="flex justify-between"><span>Service / User Charge</span><span className="font-mono">₹{bd.serviceCharge}</span></div>
                    )}
                    {bd.permitFee > 0 && (
                      <div className="flex justify-between"><span>{bd.permitLabel || 'Permit Fee'}</span><span className="font-mono">₹{bd.permitFee}</span></div>
                    )}
                    {bd.otherTax > 0 && (
                      <div className="flex justify-between"><span>{bd.otherLabel || 'Cess / Token Fee'}</span><span className="font-mono">₹{bd.otherTax}</span></div>
                    )}
                    {pb.multiplier > 1 && (
                      <div className="flex justify-between font-semibold border-t border-blue-200/50 dark:border-slate-700/60 pt-0.5">
                        <span>₹{pb.unitRate} × {pb.multiplier} {pb.taxMode === 'DAYS' ? 'days' : 'slabs'}</span>
                        <span className="font-mono">₹{pb.statePermit}</span>
                      </div>
                    )}
                    {pb.proratedNote && (
                      <div className="text-[10px] text-blue-900/90 dark:text-blue-200/90 border-t border-blue-200/50 dark:border-slate-700/60 pt-1">
                        {pb.proratedNote}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-600 dark:text-slate-300 border-t border-blue-200/50 dark:border-slate-700/60 pt-1">
                    {pb.proratedNote || pb.statutoryBasis || pb.authority}
                  </div>
                )}
              </>
            )}
            {hasMultiStopPy && (
              <div className="border-t border-blue-200/50 dark:border-slate-700/60 pt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                  Days in Pondicherry (PY):
                </span>
                <div className="flex items-center gap-1" role="group" aria-label="Days in Pondicherry">
                  {Array.from({ length: Math.min(tripDaysCount, 5) }, (_, idx) => idx + 1).map((dOpt) => {
                    const isActive = currentPyDays === dOpt;
                    return (
                      <button
                        key={dOpt}
                        type="button"
                        aria-pressed={isActive}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPyPermitDaysOverride(dOpt);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:border-blue-400'
                        }`}
                      >
                        {dOpt}d
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderVerifiedTollRow = (showReturnRule = false) => {
    const tollResult = currentBreakdown?.tollResult;
    const isExtraEstimate = Boolean(currentBreakdown?.tollIsExtraEstimate);
    const displayTollAmt = isExtraEstimate ? (tollResult?.exactToll || 0) : (currentBreakdown?.includedToll || 0);
    if (!tollResult?.verified || !(displayTollAmt > 0)) return null;

    const unitWord = tollResult.isMultiStop
      ? (tollResult.plazaCount === 1 ? 'Crossing' : 'Crossings')
      : (tollResult.plazaCount === 1 ? 'Plaza' : 'Plazas');
    const labelText = `Tolls (${tollResult.plazaCount} ${unitWord})`;

    const hasLegBreakdowns =
      Array.isArray(tollResult.legBreakdowns) &&
      tollResult.legBreakdowns.length > 0 &&
      tollResult.legBreakdowns.some((l) => (Number(l?.plazaCount) || 0) > 0 || (Number(l?.legToll) || 0) > 0);

    return (
      <div
        className="py-0.5"
        itemProp="priceSpecification"
        itemScope
        itemType="https://schema.org/UnitPriceSpecification"
      >
        <meta itemProp="priceCurrency" content="INR" />
        <meta itemProp="price" content={String(displayTollAmt)} />
        <button
          type="button"
          onClick={() => setShowTollBreakdown((prev) => !prev)}
          aria-expanded={showTollBreakdown}
          className="w-full flex justify-between items-center text-left group cursor-pointer rounded hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors"
          title="Click to view toll plazas and pricing breakdown"
        >
          <span itemProp="name" className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-4 decoration-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400">
            {labelText}
            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
              {showTollBreakdown ? '▲' : '▼'}
            </span>
          </span>
          <span className={`font-bold ${isExtraEstimate ? 'text-slate-700 dark:text-slate-200' : 'text-slate-900 dark:text-white'} ${showReturnRule ? '' : 'font-mono'} text-right whitespace-nowrap`}>
            {isExtraEstimate ? (
              <>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">(approx)</span>
                <span>₹{displayTollAmt.toLocaleString('en-IN')}</span>
              </>
            ) : (
              `₹${displayTollAmt.toLocaleString('en-IN')}`
            )}
          </span>
        </button>
        {showTollBreakdown && Array.isArray(tollResult.plazaBreakdown) && tollResult.plazaBreakdown.length > 0 && (
          <div className="mt-1.5 rounded-lg border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/60 dark:bg-slate-800/80 px-2.5 py-2 text-[11px] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
              <span>{tollResult.tollClassLabel}</span>
              <span>{tollResult.returnRule}</span>
            </div>
            {hasLegBreakdowns ? (
              tollResult.legBreakdowns.map((legBd) => (
                <div key={legBd.legIndex} className="border-t border-blue-200/60 dark:border-slate-700/60 pt-1.5 space-y-1">
                  <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-800 dark:text-slate-100">
                    <span>Leg {legBd.legIndex + 1}: {legBd.fromShort} ➔ {legBd.toShort}</span>
                    <span className="font-mono text-blue-700 dark:text-blue-300">
                      {legBd.plazaCount > 0 ? `₹${legBd.legToll.toLocaleString('en-IN')}` : '₹0 (No NHAI Plaza)'}
                    </span>
                  </div>
                  {legBd.plazas.map((plaza, idx) => (
                    <div key={plaza.id || idx} className="flex items-start justify-between gap-2 pl-2 text-[10px]">
                      <div>
                        <span className="font-medium text-slate-700 dark:text-slate-200">{plaza.name}</span>
                        {plaza.highway && <span className="text-slate-500 dark:text-slate-400"> ({plaza.highway})</span>}
                      </div>
                      <span className="font-semibold font-mono text-slate-800 dark:text-slate-100 shrink-0">
                        ₹{plaza.applied?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              ))
            ) : (
              tollResult.plazaBreakdown.map((plaza, idx) => (
                <div key={plaza.id || idx} className="flex items-start justify-between gap-2 border-t border-blue-200/50 dark:border-slate-700/60 pt-1">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">{plaza.name}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {plaza.highway} • Single ₹{plaza.single} • 24h Return ₹{plaza.return24h}
                    </div>
                  </div>
                  <span className="font-bold font-mono text-slate-900 dark:text-white shrink-0">
                    ₹{plaza.applied?.toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
            {tollResult.isCorridorFallback && (
              <div className="text-[10px] text-slate-600 dark:text-slate-300 border-t border-blue-200/50 dark:border-slate-700/60 pt-1">
                Estimated highway corridor FASTag tolls (live road routing unavailable).
              </div>
            )}
            {isExtraEstimate && (
              <div className="text-[10px] text-slate-600 dark:text-slate-300 border-t border-blue-200/50 dark:border-slate-700/60 pt-1">
                Verified NHAI FASTag estimate — paid at actuals as per receipt on multi-day trips.
              </div>
            )}
          </div>
        )}
      </div>
    );
  };
  const [resolvedAirportDistance, setResolvedAirportDistance] = useState({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
  const [isResolvingRoute, setIsResolvingRoute] = useState(false);

  const allOutstationStops = useMemo(() => {
    const first = { id: 'stop-0', text: outstationDrop, coords: destCoords };
    return [first, ...extraStops];
  }, [outstationDrop, destCoords, extraStops]);

  const activeMultiStops = useMemo(
    () => allOutstationStops.filter((s) => (s.text || '').trim().length > 0),
    [allOutstationStops]
  );

  const isMultiStopActive = activeTab === 'outstation' && canAddMultiStops && activeMultiStops.length >= 2;

  const handleAddStop = () => {
    if (!canAddMultiStops || extraStops.length >= 4) return;
    hasUserModifiedFormRef.current = true;
    const nextId = `stop-${extraStopCounterRef.current++}`;
    const nextTotal = extraStops.length + 2;
    const isStop1Empty = !(outstationDrop || '').trim();
    setExtraStops((prev) => [...prev, { id: nextId, text: '', coords: null }]);
    setValidationError('');
    setStopStatusAnnouncement(`Stop ${nextTotal} added. ${nextTotal} of 5 stops.`);
    const scheduleFocus = () => {
      if (isStop1Empty && dropInputRef.current) {
        focusFieldSafely(dropInputRef, { allowTouchKeyboard: true, fieldKey: 'drop' });
      } else if (extraStopInputRefs.current[nextId]) {
        focusFieldSafely(extraStopInputRefs.current[nextId], { allowTouchKeyboard: true });
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(scheduleFocus));
    } else {
      setTimeout(scheduleFocus, 60);
    }
  };

  const handleRemoveStop = (index) => {
    hasUserModifiedFormRef.current = true;
    if (index === 0) {
      if (extraStops.length > 0) {
        const promoted = extraStops[0];
        setOutstationDrop(promoted.text);
        setDestCoords(promoted.coords || null);
        setExtraStops((prev) => prev.slice(1));
        setStopStatusAnnouncement(`Stop 1 removed. ${extraStops.length} stop${extraStops.length > 1 ? 's' : ''} remaining.`);
      } else {
        userEditedReturnRef.current = false;
        setOutstationDrop('');
        setDestCoords(null);
        setStopStatusAnnouncement('Destination cleared.');
      }
    } else {
      const targetId = extraStops[index - 1]?.id;
      if (targetId && extraStopInputRefs.current[targetId]) {
        delete extraStopInputRefs.current[targetId];
      }
      setExtraStops((prev) => prev.filter((_, i) => i !== index - 1));
      setStopStatusAnnouncement(`Stop ${index + 1} removed. ${extraStops.length} stop${extraStops.length > 1 ? 's' : ''} remaining.`);
    }
    setValidationError('');
  };

  const handleMoveStop = (fromIndex, toIndex) => {
    hasUserModifiedFormRef.current = true;
    const full = allOutstationStops.slice();
    if (toIndex < 0 || toIndex >= full.length || fromIndex === toIndex) return;
    const [moved] = full.splice(fromIndex, 1);
    full.splice(toIndex, 0, moved);
    setOutstationDrop(full[0].text);
    setDestCoords(full[0].coords || null);
    setExtraStops(full.slice(1).map((s, idx) => ({
      id: s.id === 'stop-0' ? `stop-m-${extraStopCounterRef.current++}-${idx}` : s.id,
      text: s.text,
      coords: s.coords || null,
    })));
    setValidationError('');
    setStopStatusAnnouncement(`Moved stop ${fromIndex + 1} to position ${toIndex + 1}.`);
  };

  const dismissPlacesDropdown = () => {
    try {
      document.querySelectorAll('.pac-container').forEach((el) => {
        el.style.display = 'none';
      });
    } catch (_) {}
  };

  const handlePopularChipClick = (city) => {
    hasUserModifiedFormRef.current = true;
    dismissPlacesDropdown();
    const isPickupEmpty = !(outstationPickup || '').trim();
    if (hasPrimaryDestination && extraStops.length > 0) {
      const emptyStopIdx = extraStops.findIndex((s) => !(s.text || '').trim());
      if (emptyStopIdx !== -1) {
        const targetStop = extraStops[emptyStopIdx];
        const hasOtherEmptyStop = extraStops.some((s, i) => i !== emptyStopIdx && !(s.text || '').trim());
        setExtraStops((prev) =>
          prev.map((s) => (s.id === targetStop.id ? { ...s, text: city, coords: null } : s))
        );
        setValidationError('');
        if (isPickupEmpty && !hasOtherEmptyStop) {
          focusFieldSafely(pickupInputRef, {
            allowTouchKeyboard: false,
            fieldKey: 'pickup',
            announce: `Stop ${emptyStopIdx + 2} set to ${city}. Enter your pickup location.`,
          });
        } else {
          setStopStatusAnnouncement(`Stop ${emptyStopIdx + 2} set to ${city}.`);
        }
        return;
      }
    }
    setDestCoords(null);
    handleDestinationSelect(city);
    if (isPickupEmpty) {
      focusFieldSafely(pickupInputRef, {
        allowTouchKeyboard: false,
        fieldKey: 'pickup',
        announce: `Destination set to ${city}. Enter your pickup location.`,
      });
    } else {
      setStopStatusAnnouncement(`Destination set to ${city}.`);
    }
  };

  const handleApplyOptimalOrder = () => {
    hasUserModifiedFormRef.current = true;
    const opt = effectiveRouteDistance?.optimizationSuggestion;
    if (!opt || !Array.isArray(opt.optimalStopIndices) || activeMultiStops.length < 2) return;
    const reordered = opt.optimalStopIndices
      .map((idx) => activeMultiStops[idx])
      .filter(Boolean);
    if (reordered.length !== activeMultiStops.length) return;
    setOutstationDrop(reordered[0].text);
    setDestCoords(reordered[0].coords || null);
    setExtraStops(
      reordered.slice(1).map((s, idx) => ({
        id: s.id === 'stop-0' ? `stop-opt-${extraStopCounterRef.current++}-${idx}` : s.id,
        text: s.text,
        coords: s.coords || null,
      }))
    );
  };

  const buildOutstationRouteKey = useCallback((tripMode = outstationTripType) => {
    const originNorm = (outstationPickup || 'Chennai').trim().toLowerCase();
    if (canAddMultiStops && activeMultiStops.length >= 2) {
      const stopsNorm = activeMultiStops.map((s) => s.text.trim().toLowerCase()).join('>');
      return `multi|${tripMode}|${originNorm}|${stopsNorm}`;
    }
    return `${originNorm}|${(outstationDrop || '').trim().toLowerCase()}`;
  }, [outstationPickup, outstationDrop, outstationTripType, canAddMultiStops, activeMultiStops]);

  const effectiveOutstationRequestTripType = useMemo(() => {
    const vehMeta = findVehicleMeta(selectedVehicleKey);
    if (outstationTripType === 'oneway' && !isVehicleEligibleForOneWay(selectedVehicleKey, vehMeta)) {
      return 'round';
    }
    return outstationTripType;
  }, [outstationTripType, selectedVehicleKey, findVehicleMeta]);

  useEffect(() => {
    if (activeTab !== 'outstation') return;
    const drop = (outstationDrop || '').trim();
    if (!drop && activeMultiStops.length === 0 && !(originCoords && destCoords)) {
      setResolvedRouteDistance({ oneWayKm: null, source: 'none' });
      return;
    }

    let cancelled = false;
    const currentKey = buildOutstationRouteKey(effectiveOutstationRequestTripType);
    const timer = setTimeout(async () => {
      if (canAddMultiStops && activeMultiStops.length >= 2) {
        const result = await resolveMultiStopRoute({
          originText: outstationPickup || 'Chennai',
          originCoords,
          stops: activeMultiStops,
          tripType: effectiveOutstationRequestTripType,
        });
        if (!cancelled && result) {
          setResolvedRouteDistance({ ...result, resolvedForKey: currentKey });
          setSelectedRouteIndex(0);
        }
        if (!cancelled) setRetryingRoute(false);
      } else {
        const result = await resolveExactRouteDistance({
          originText: outstationPickup || 'Chennai',
          destText: drop,
          originCoords,
          destCoords,
        });
        if (!cancelled && result) {
          setResolvedRouteDistance({ ...result, resolvedForKey: currentKey });
          setSelectedRouteIndex(0);
        }
        if (!cancelled) setRetryingRoute(false);
      }
    }, routeRetryNonce > 0 ? 50 : 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, outstationPickup, outstationDrop, originCoords, destCoords, effectiveOutstationRequestTripType, canAddMultiStops, activeMultiStops, buildOutstationRouteKey, routeRetryNonce]);

  useEffect(() => {
    if (activeTab !== 'airport') return;
    const addr = (airportDropAddress || '').trim();
    if (!addr && !airportCoords) {
      setResolvedAirportDistance({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await resolveAirportLoopDistance({
        destText: addr,
        destCoords: airportCoords,
        direction: airportDirection,
      });
      if (!cancelled && result) {
        setResolvedAirportDistance(result);
        setSelectedRouteIndex(0);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, airportDropAddress, airportCoords, airportDirection]);

  // Listen for airport page table/fleet quick-select events
  useEffect(() => {
    if (typeof window === 'undefined' || !allowedTabs.includes('airport')) return;
    const onSetVehicle = (e) => {
      const veh = e?.detail?.vehicle;
      if (veh) {
        setActiveTab('airport');
        setSelectedVehicleKey(veh);
      }
    };
    const onSetLocation = async (e) => {
      const loc = e?.detail?.location;
      const veh = e?.detail?.vehicle;
      const reqDir = e?.detail?.direction === 'to_airport' ? 'to_airport' : (e?.detail?.direction === 'from_airport' ? 'from_airport' : null);
      if (!loc) return;
      setActiveTab('airport');
      if (reqDir) setAirportDirection(reqDir);
      if (veh) setSelectedVehicleKey(veh);
      setAirportDropAddress(loc);
      setAirportCoords(null);
      setValidationError('');
      const res = await resolveAirportLoopDistance({ destText: loc, destCoords: null, direction: reqDir || airportDirection });
      if (res && res.resolved && res.totalGarageLoopKm) {
        setResolvedAirportDistance(res);
        if (e?.detail?.autoCalculate) {
          setViewMode('results');
        }
      }
    };
    window.addEventListener('airport-set-vehicle', onSetVehicle);
    window.addEventListener('airport-set-location', onSetLocation);
    return () => {
      window.removeEventListener('airport-set-vehicle', onSetVehicle);
      window.removeEventListener('airport-set-location', onSetLocation);
    };
  }, [allowedTabs]);

  const effectiveAirportDistance = useMemo(() => {
    const alts = resolvedAirportDistance?.alternatives;
    if (Array.isArray(alts) && alts[selectedRouteIndex]) {
      return { ...resolvedAirportDistance, ...alts[selectedRouteIndex] };
    }
    return resolvedAirportDistance;
  }, [resolvedAirportDistance, selectedRouteIndex]);

  const effectiveRouteDistance = useMemo(() => {
    const alts = resolvedRouteDistance?.alternatives;
    if (Array.isArray(alts) && alts[selectedRouteIndex]) {
      return { ...resolvedRouteDistance, ...alts[selectedRouteIndex] };
    }
    return resolvedRouteDistance;
  }, [resolvedRouteDistance, selectedRouteIndex]);

  // Resolve current destination object
  const resolvedDestination = useMemo(() => {
    if (isMultiStopActive) {
      const stopNames = activeMultiStops.map((s) => shortenPlaceName(s.text, s.text)).filter(Boolean);
      const loopKm = Number(effectiveRouteDistance?.totalKm) || Math.max(outstationDays * 250, stopNames.length * 250);
      const oneWayEst = Math.round(loopKm / 2);
      const detectedState = detectDestinationStateCode(stopNames.join(' '), tariffConfig);
      return {
        name: stopNames.join(' ➔ ') || 'Multi-Stop Trip',
        oneWayKm: oneWayEst,
        highwayRoundTripKm: loopKm,
        roundTripKm: loopKm,
        stateCode: detectedState,
        defaultDays: Math.max(1, Math.ceil(loopKm / 550)),
        corridor: null,
      };
    }

    const chennaiOrigin = isChennaiOrigin(outstationPickup);
    const matched = chennaiOrigin ? matchKnownDestination(outstationDrop || '') : null;
    const liveOneWayKm = effectiveRouteDistance?.oneWayKm;

    if (matched) {
      const effectiveOneWay = liveOneWayKm && effectiveRouteDistance?.source !== 'known'
        ? liveOneWayKm
        : matched.oneWayKm;
      const pkgKm = computeRoundTripPackageKm(effectiveOneWay, matched.minDailyKm || 250, outstationDays);
      const rawDropFormatted = formatRouteEndpoint(outstationDrop, '');
      const dropParts = rawDropFormatted.split(',').map((s) => s.trim()).filter(Boolean);
      const displayDestName = dropParts.length > 1 ? rawDropFormatted : matched.name;
      return {
        ...matched,
        name: displayDestName,
        oneWayKm: effectiveOneWay,
        highwayRoundTripKm: pkgKm.highwayRoundTripKm,
        roundTripKm: pkgKm.suggestedRoundTripKm,
      };
    }

    const detectedState = detectDestinationStateCode(outstationDrop || '', tariffConfig);

    const fallbackOneWay = liveOneWayKm || Math.max(130, outstationDays * 125);
    const pkgKm = computeRoundTripPackageKm(liveOneWayKm || 0, 250, outstationDays);
    return {
      name: shortenPlaceName(outstationDrop, 'Outstation Trip'),
      roundTripKm: liveOneWayKm ? pkgKm.suggestedRoundTripKm : outstationDays * 250,
      highwayRoundTripKm: liveOneWayKm ? pkgKm.highwayRoundTripKm : outstationDays * 250,
      oneWayKm: fallbackOneWay,
      stateCode: detectedState,
      defaultDays: outstationDays,
      corridor: null,
    };
  }, [isMultiStopActive, activeMultiStops, outstationPickup, outstationDrop, outstationDays, shortenPlaceName, effectiveRouteDistance]);

  // Detect if Outstation pickup & drop are actually a local Chennai Airport pickup/drop (via pinpoint coords or text)
  const outstationAirportPair = useMemo(() => {
    if (activeTab !== 'outstation' || extraStops.length > 0) return null;
    if (!outstationDrop && !destCoords) return null;
    const pickupIsMaa = isPointNearChennaiAirport(originCoords, outstationPickup);
    const dropIsMaa = isPointNearChennaiAirport(destCoords, outstationDrop);
    if (pickupIsMaa && !dropIsMaa) {
      const dropNearCity = destCoords
        ? isPointWithinChennaiAirportCityRadius(destCoords)
        : !matchKnownDestination(outstationDrop) && CHENNAI_LOCAL_KEYWORDS.some((loc) => (outstationDrop || '').toLowerCase().includes(loc));
      if (dropNearCity) {
        return { direction: 'from_airport', address: outstationDrop, coords: destCoords };
      }
    }
    if (dropIsMaa && !pickupIsMaa) {
      const pickupNearCity = originCoords
        ? isPointWithinChennaiAirportCityRadius(originCoords)
        : isChennaiOrigin(outstationPickup);
      if (pickupNearCity) {
        return { direction: 'to_airport', address: outstationPickup, coords: originCoords };
      }
    }
    return null;
  }, [activeTab, extraStops.length, outstationPickup, outstationDrop, originCoords, destCoords]);

  // Check if drop location entered for outstation is actually within Chennai (only when pickup is also in Chennai)
  const isDropInChennai = useMemo(() => {
    if (outstationAirportPair) return true;
    if (!outstationDrop || activeTab !== 'outstation') return false;
    if (!isChennaiOrigin(outstationPickup) && !(originCoords && isPointWithinChennaiAirportCityRadius(originCoords))) return false;
    if (matchKnownDestination(outstationDrop)) return false;
    const raw = outstationDrop.toLowerCase().trim();
    const outstationCities = [
      'pondicherry', 'puducherry', 'tirupati', 'bangalore', 'bengaluru', 
      'mysore', 'mysuru', 'coimbatore', 'madurai', 'trichy', 'tiruchirappalli', 
      'salem', 'ooty', 'kodaikanal', 'munnar', 'coorg', 'madikeri', 'velankanni', 'srikalahasti', 'kanipakam', 'palani', 'hogenakkal', 'kolli', 'valparai', 'courtallam', 'nellore', 'vijayawada', 'vellore', 'kanchipuram', 
      'mahabalipuram', 'mamallapuram', 'thiruvannamalai', 'tiruvannamalai', 
      'chidambaram', 'kumbakonam', 'rameswaram', 'sabarimala', 'tiruchendur', 'thirukadaiyur',
      'kanyakumari', 'thanjavur', 'tanjore', 'yelagiri', 'yercaud', 'hyderabad',
      'kochi', 'cochin', 'wayanad', 'alleppey', 'alappuzha', 'thekkady',
      'dindigul', 'tirunelveli', 'thoothukudi', 'tuticorin', 'nagercoil',
      'hosur', 'dharmapuri', 'krishnagiri', 'erode', 'tirupur', 'pollachi',
      'karur', 'namakkal', 'pudukkottai', 'karaikudi', 'sivakasi', 'virudhunagar',
      'thiruttani', 'tiruttani'
    ];
    if (outstationCities.some((city) => matchesDestinationKeyword(raw, city))) return false;
    if (destCoords && isPointWithinChennaiAirportCityRadius(destCoords)) return true;
    return CHENNAI_LOCAL_KEYWORDS.some((loc) => raw.includes(loc));
  }, [outstationAirportPair, outstationPickup, outstationDrop, originCoords, destCoords, activeTab]);

  // Destination select / change handler
  const handleDestinationSelect = (destination) => {
    hasUserModifiedFormRef.current = true;
    setOutstationDrop(destination);
    setValidationError('');
  };

  const isSelectedHeavyVehicle = useMemo(() => {
    const vehMeta = findVehicleMeta(selectedVehicleKey);
    return ['tempo', 'coach'].includes(vehMeta?.category) || Number(vehMeta?.seats || 0) >= 12;
  }, [selectedVehicleKey, findVehicleMeta]);

  const allStopNamesForMin = useMemo(() => {
    if (isMultiStopActive && activeMultiStops.length >= 2) {
      return activeMultiStops.map((s) => s?.text).filter(Boolean);
    }
    return [
      outstationDrop || detectedDestination || initialDrop || resolvedDestination.name,
    ].filter(Boolean);
  }, [isMultiStopActive, activeMultiStops, outstationDrop, detectedDestination, initialDrop, resolvedDestination.name]);

  const effectiveRoundKmForMin = useMemo(() => {
    if (isMultiStopActive) {
      if (effectiveRouteDistance?.isMultiStop && Number(effectiveRouteDistance?.totalKm) > 0) {
        return effectiveRouteDistance.tripType === 'oneway'
          ? Number(effectiveRouteDistance.totalKm) * 2
          : Number(effectiveRouteDistance.totalKm);
      }
      // Do not clamp return dates using synthetic stopNames.length * 250 placeholders before multi-stop distance resolves
      return 0;
    }
    return Number(resolvedDestination.roundTripKm || 0);
  }, [isMultiStopActive, effectiveRouteDistance, resolvedDestination.roundTripKm]);

  const effectiveDurationMinutesForMin = useMemo(() => {
    if (isMultiStopActive) {
      if (effectiveRouteDistance?.isMultiStop && Number(effectiveRouteDistance?.durationMinutes) > 0) {
        return effectiveRouteDistance.tripType === 'oneway'
          ? Number(effectiveRouteDistance.durationMinutes) * 2
          : Number(effectiveRouteDistance.durationMinutes);
      }
      return 0;
    }
    if (Number(effectiveRouteDistance?.durationMinutes) > 0) {
      return Number(effectiveRouteDistance.durationMinutes) * 2;
    }
    return 0;
  }, [isMultiStopActive, effectiveRouteDistance]);

  const effectiveLegsForMin = useMemo(() => {
    if (
      isMultiStopActive &&
      effectiveRouteDistance?.isMultiStop &&
      effectiveRouteDistance?.tripType !== 'oneway' &&
      Array.isArray(effectiveRouteDistance?.legs) &&
      effectiveRouteDistance.legs.length >= 2
    ) {
      return effectiveRouteDistance.legs;
    }
    return null;
  }, [isMultiStopActive, effectiveRouteDistance]);

  const isChennaiPickupOrigin = useMemo(() => isChennaiOrigin(outstationPickup), [outstationPickup]);

  const tripFeasibility = useMemo(() => {
    return evaluateTripDurationFeasibility({
      pickupIso: pickupDateTime,
      originText: outstationPickup || 'Chennai',
      stops: allStopNamesForMin,
      totalKm: effectiveRoundKmForMin,
      durationMinutes: effectiveDurationMinutesForMin,
      legs: effectiveLegsForMin,
      isMultiStop: isMultiStopActive,
      isHeavyVehicle: isSelectedHeavyVehicle,
      knownMinDays: minDaysForTrip || 1,
    });
  }, [
    pickupDateTime,
    outstationPickup,
    allStopNamesForMin,
    effectiveRoundKmForMin,
    effectiveDurationMinutesForMin,
    effectiveLegsForMin,
    isMultiStopActive,
    isSelectedHeavyVehicle,
    minDaysForTrip,
  ]);

  const effectiveMinDaysForTrip = tripFeasibility.minDays;

  const minReturnDetails = useMemo(() => {
    if (!pickupDateTime) return { iso: '', minHours: 8, feasibility: tripFeasibility };
    return {
      iso: tripFeasibility.minReturnIso,
      minHours: tripFeasibility.minHours,
      feasibility: tripFeasibility,
    };
  }, [pickupDateTime, tripFeasibility]);

  const minReturnDateTime = minReturnDetails.iso;

  const getDisplayRouteLabel = useCallback(() => {
    if (isMultiStopActive && activeMultiStops.length >= 2) {
      return activeMultiStops.map((s) => shortenPlaceName(s.text, s.text)).join(' → ');
    }
    return resolvedDestination.name || outstationDrop || 'This trip';
  }, [isMultiStopActive, activeMultiStops, shortenPlaceName, resolvedDestination.name, outstationDrop]);

  // Calculate billing days by 24-hour elapsed cycles (up to 24 hrs = 1 Day)
  const getDaysBetween = (pIso, rIso) => {
    if (!pIso || !rIso) return 1;
    const p = new Date(pIso);
    const r = new Date(rIso);
    if (isNaN(p.getTime()) || isNaN(r.getTime())) return 1;
    if (r <= p) return 1;
    const diffHours = (r.getTime() - p.getTime()) / (1000 * 60 * 60);
    if (diffHours <= 24) return 1;
    return Math.max(1, Math.ceil(diffHours / 24));
  };

  // Auto-select earliest eligible return date & time whenever route/stops/pickup require more time
  useEffect(() => {
    if (activeTab !== 'outstation' || outstationTripType !== 'round' || !pickupDateTime) return;
    if (!returnDateTime) return;

    const needsMoreDays = outstationDays < effectiveMinDaysForTrip;
    const belowMinReturn = Boolean(minReturnDateTime && returnDateTime < minReturnDateTime);

    if (needsMoreDays || belowMinReturn) {
      let targetReturn = minReturnDateTime;
      if (needsMoreDays) {
        const candidateForMinDays = getDefaultReturnDateTime(pickupDateTime, effectiveMinDaysForTrip);
        targetReturn = minReturnDateTime && (!candidateForMinDays || candidateForMinDays < minReturnDateTime)
          ? minReturnDateTime
          : candidateForMinDays;
      }
      if (!targetReturn) return;

      const newDays = Math.max(effectiveMinDaysForTrip, getDaysBetween(pickupDateTime, targetReturn));
      if (targetReturn !== returnDateTime || newDays !== outstationDays) {
        setReturnDateTime(targetReturn);
        setOutstationDays(newDays);
        setValidationError('');
        lastAutoAdjustedRef.current = true;
        if (hasUserModifiedFormRef.current) {
          setClampedNotice(
            buildReturnPromptNotice({
              targetReturn,
              days: newDays,
              destLabel: getDisplayRouteLabel(),
              km: effectiveRoundKmForMin,
              minHours: minReturnDetails.minHours,
              minDays: effectiveMinDaysForTrip,
              mode: 'auto',
              feasibility: tripFeasibility,
            })
          );
          triggerReturnHighlight();
        }
      }
      return;
    }

    // If user didn't manually lock a longer return date and switched to a shorter destination/route, restore its smart default
    if (
      hasUserModifiedFormRef.current &&
      lastAutoAdjustedRef.current &&
      !userEditedReturnRef.current
    ) {
      const defaultRet = getDefaultReturnDateTime(pickupDateTime, effectiveMinDaysForTrip);
      const smartRet = minReturnDateTime && (!defaultRet || defaultRet < minReturnDateTime)
        ? minReturnDateTime
        : defaultRet;
      if (smartRet && (outstationDays > effectiveMinDaysForTrip || returnDateTime > smartRet)) {
        setReturnDateTime(smartRet);
        setOutstationDays(effectiveMinDaysForTrip);
        setClampedNotice(null);
        lastAutoAdjustedRef.current = false;
      }
    }
  }, [
    activeTab,
    outstationTripType,
    pickupDateTime,
    returnDateTime,
    outstationDays,
    effectiveMinDaysForTrip,
    minReturnDateTime,
    minReturnDetails.minHours,
    effectiveRoundKmForMin,
    tripFeasibility,
    getDisplayRouteLabel,
    triggerReturnHighlight,
  ]);

  // Handle pickup change and auto-shift return date
  const handlePickupChange = (val) => {
    hasUserModifiedFormRef.current = true;
    setPickupDateTime(val);
    setValidationError('');
    setClampedNotice(null);
    if (!val) return;

    const pDate = new Date(val);
    const now = new Date();
    if (pDate.getTime() < now.getTime() - 5 * 60 * 1000) {
      setValidationError('Pickup date & time cannot be in the past');
    }

    const nextFeasibility = evaluateTripDurationFeasibility({
      pickupIso: val,
      originText: outstationPickup || 'Chennai',
      stops: allStopNamesForMin,
      totalKm: effectiveRoundKmForMin,
      durationMinutes: effectiveDurationMinutesForMin,
      legs: effectiveLegsForMin,
      isMultiStop: isMultiStopActive,
      isHeavyVehicle: isSelectedHeavyVehicle,
      knownMinDays: minDaysForTrip || 1,
    });
    const effectiveDays = Math.max(outstationDays || 1, nextFeasibility.minDays || 1);
    const defaultShifted = getDefaultReturnDateTime(val, effectiveDays);
    const needsClamp = Boolean(nextFeasibility.minReturnIso && (!defaultShifted || defaultShifted < nextFeasibility.minReturnIso));
    const shiftedReturn = needsClamp ? nextFeasibility.minReturnIso : defaultShifted;
    const nextDays = Math.max(nextFeasibility.minDays, getDaysBetween(val, shiftedReturn));

    setReturnDateTime(shiftedReturn);
    setOutstationDays(nextDays);
    if (needsClamp) {
      lastAutoAdjustedRef.current = true;
      setClampedNotice(
        buildReturnPromptNotice({
          targetReturn: shiftedReturn,
          days: nextDays,
          destLabel: getDisplayRouteLabel(),
          km: effectiveRoundKmForMin,
          minHours: nextFeasibility.minHours,
          minDays: nextFeasibility.minDays,
          mode: 'auto',
          feasibility: nextFeasibility,
        })
      );
      triggerReturnHighlight();
    }
  };

  // Handle return change and update duration with strict minimum clamping
  const handleReturnChange = (val) => {
    hasUserModifiedFormRef.current = true;
    setValidationError('');
    if (!val) {
      userEditedReturnRef.current = false;
      lastAutoAdjustedRef.current = false;
      setReturnDateTime('');
      setClampedNotice(null);
      return;
    }

    // If user typed/picked a return earlier than allowed minimum, auto-select minimum and explain why
    if (minReturnDateTime && val < minReturnDateTime) {
      const clampedDays = Math.max(effectiveMinDaysForTrip, getDaysBetween(pickupDateTime, minReturnDateTime));
      userEditedReturnRef.current = false;
      lastAutoAdjustedRef.current = true;
      setReturnDateTime(minReturnDateTime);
      setOutstationDays(clampedDays);
      setClampedNotice(
        buildReturnPromptNotice({
          targetReturn: minReturnDateTime,
          days: clampedDays,
          destLabel: getDisplayRouteLabel(),
          km: effectiveRoundKmForMin,
          minHours: minReturnDetails.minHours,
          minDays: effectiveMinDaysForTrip,
          mode: 'adjusted',
          feasibility: tripFeasibility,
        })
      );
      triggerReturnHighlight();
      return;
    }

    // Valid return date selected by user
    userEditedReturnRef.current = true;
    lastAutoAdjustedRef.current = false;
    setClampedNotice(null);
    setReturnDateTime(val);
    if (pickupDateTime) {
      const days = getDaysBetween(pickupDateTime, val);
      setOutstationDays(Math.max(effectiveMinDaysForTrip, days));
    }
  };

  // Pricing calculation engine per vehicle
  const calculateVehiclePricing = (vKey) => {
    const vehicleMeta = findVehicleMeta(vKey);
    const resolvedKey = vehicleMeta.key;
    const vConfig = tariffConfig.tempo_fleet?.[resolvedKey] ||
      tariffConfig.vehicles?.[resolvedKey] ||
      tariffConfig.tempo_fleet?.[vKey] ||
      tariffConfig.vehicles?.[vKey] ||
      (isTempoOnly ? (tariffConfig.tempo_fleet?.['12-Seater Luxury Force Tempo'] || tariffConfig.vehicles?.['Tempo Traveller']) : tariffConfig.vehicles?.['Swift Dzire']) ||
      {};

    const advance = isVehicleEligibleForOneWay(vKey, vehicleMeta) ? 500 : 1000;
    const isHeavyVehicle = ['tempo', 'coach'].includes(vehicleMeta?.category) || Number(vehicleMeta?.seats || 4) >= 12;

    if (activeTab === 'outstation') {
      const isRound = outstationTripType === 'round' || !isVehicleEligibleForOneWay(vKey, vehicleMeta);
      const minDailyKm = getEffectiveOutstationMinDailyKm({
        destMinDailyKm: resolvedDestination.minDailyKm,
        vehicleMinDailyKm: vConfig.min_km_per_day,
        vehicleCategory: vehicleMeta.category,
      });
      const ratePerKm = isRound ? (vConfig.round_trip_rate || 14) : (vConfig.one_way_rate || 16);
      const bataPerDay = vConfig.driver_bata || 500;

      const tripDurationHours = (isRound && pickupDateTime && returnDateTime)
        ? Math.max(1, (new Date(returnDateTime).getTime() - new Date(pickupDateTime).getTime()) / (1000 * 60 * 60))
        : (outstationDays * 24);

      const isMultiStop = Boolean(
        isMultiStopActive &&
        effectiveRouteDistance?.isMultiStop &&
        Array.isArray(effectiveRouteDistance?.legs) &&
        effectiveRouteDistance.legs.length >= 2
      );
      const multiStopNames = activeMultiStops.map((s) => formatCompactStopName(s.text, s.text));
      const allStopsTextCombined = activeMultiStops.map((s) => s.text).join(', ');
      const allStopCoords = [
        ...activeMultiStops.map((s) => s.coords).filter(Boolean),
        ...(Array.isArray(effectiveRouteDistance?.legs)
          ? effectiveRouteDistance.legs.map((l) => l?.toCoords).filter(Boolean)
          : []),
      ];
      const googleMapsUrl = isMultiStop
        ? buildGoogleMapsMultiStopUrl(outstationPickup || 'Chennai', activeMultiStops, isRound ? 'round' : 'oneway')
        : '';

      if (isRound) {
        // Guard: if a >7-seater forces Round Trip while a one-way multi-stop payload is still cached,
        // double one-way km & crossings so Tempo / Mini Bus NEVER underbills as one-way.
        const isOneWayPayloadForcedRound = Boolean(isMultiStop && effectiveRouteDistance.tripType === 'oneway');
        const effectiveRoundDays = isOneWayPayloadForcedRound
          ? Math.max(outstationDays, Math.ceil((Number(effectiveRouteDistance.totalKm) * 2) / 550))
          : outstationDays;

        let minPackageKm;
        let billedKm;
        if (isMultiStop && Number(effectiveRouteDistance.totalKm) > 0) {
          const actualLoopKm = isOneWayPayloadForcedRound
            ? Math.round(Number(effectiveRouteDistance.totalKm) * 2)
            : Math.round(Number(effectiveRouteDistance.totalKm));
          minPackageKm = effectiveRoundDays * minDailyKm;
          billedKm = Math.max(minPackageKm, actualLoopKm);
        } else {
          const pkgKm = computeRoundTripPackageKm(
            resolvedDestination.oneWayKm > 0 ? resolvedDestination.oneWayKm : 0,
            minDailyKm,
            outstationDays
          );
          minPackageKm = pkgKm.minPackageKm;
          billedKm = Math.max(pkgKm.billedKm, resolvedDestination.roundTripKm || 0);
        }
        const remainingKm = Math.max(0, billedKm - minPackageKm);
        const minPackageCost = minPackageKm * ratePerKm;
        const remainingKmCost = remainingKm * ratePerKm;
        const kmCost = minPackageCost + remainingKmCost;
        const totalBata = effectiveRoundDays * bataPerDay;

        let tollResult = isMultiStop
          ? calculateMultiStopToll({
              legs: effectiveRouteDistance.legs,
              vehicleNameOrId: vKey,
              days: effectiveRoundDays,
              isApproxFallback: Boolean(effectiveRouteDistance?.isApproxFallback),
            })
          : calculateExactRouteToll({
              plazas: effectiveRouteDistance?.plazas,
              verified: effectiveRouteDistance?.verified,
              destinationText: outstationDrop,
              originText: outstationPickup || 'Chennai',
              vehicleNameOrId: vKey,
              tripType: 'round',
              durationHours: tripDurationHours,
              days: outstationDays,
            });
        if (isOneWayPayloadForcedRound && tollResult?.verified) {
          tollResult = {
            ...tollResult,
            exactToll: tollResult.exactToll * 2,
            totalCrossings: tollResult.totalCrossings * 2,
            plazaCount: tollResult.plazaCount * 2,
            returnRule: `${effectiveRoundDays}-Day Both-Way FASTag`,
          };
        }
        // 1-day verified outstation trips lock NHAI tolls upfront; multi-day (>1 day) trips include the approximate
        // verified FASTag toll in Estimated Total while still marking tolls as approx/actuals so the sum adds up clearly.
        const isMultiDayOutstation = effectiveRoundDays > 1;
        const tollIsExtraEstimate = isMultiDayOutstation || !tollResult.verified;
        const includedToll = !isMultiDayOutstation && tollResult.verified ? tollResult.exactToll : 0;
        const estimatedTollIncluded = tollResult.verified ? tollResult.exactToll : 0;

        const vehicleCategory = vehicleMeta.category || 'sedan';
        let stateCode = 'TN';
        let isInterstate = false;
        let permitBreakdown = null;
        let multiPermitItems = [];
        let statePermit = 0;

        if (isMultiStop) {
          const candidateStates = [
            ...(Array.isArray(effectiveRouteDistance?.crossesStates) ? effectiveRouteDistance.crossesStates : []),
            ...activeMultiStops.map((s) => detectDestinationStateCode(s.text || '', tariffConfig)),
          ];
          const pyStopCount = activeMultiStops.filter((s) => detectDestinationStateCode(s.text || '', tariffConfig) === 'PY').length;
          const multiPermit = getMultiStatePermitBreakdown(candidateStates, vehicleCategory, effectiveRoundDays, tariffConfig, {
            totalStops: activeMultiStops.length,
            pyVisitDays: pyStopCount,
            pyDaysOverride: pyPermitDaysOverride,
          });
          isInterstate = multiPermit.isInterstate;
          stateCode = multiPermit.stateCodeLabel;
          statePermit = multiPermit.totalPermit;
          multiPermitItems = multiPermit.items;
          permitBreakdown = multiPermit.items.length === 1 ? multiPermit.items[0] : null;
        } else {
          stateCode = resolveEffectivePermitState(resolvedDestination.stateCode, effectiveRouteDistance);
          isInterstate = Boolean(stateCode && stateCode !== 'TN');
          permitBreakdown = isInterstate ? getStatePermitBreakdown(stateCode, vehicleCategory, outstationTripType === 'round' ? outstationDays : 1, tariffConfig) : null;
          statePermit = permitBreakdown?.statePermit || 0;
        }

        const hillInfo = getHillChargeForRoute(
          isMultiStop ? allStopsTextCombined : (outstationDrop || resolvedDestination.name),
          vKey,
          null,
          isMultiStop ? allStopCoords : (destCoords || effectiveRouteDistance?.destCoords || null),
          effectiveRouteDistance
        );
        const hillCharge = hillInfo.hillCharge || 0;
        const isOutstationAirportPickup = isPointNearChennaiAirport(originCoords, outstationPickup || '');
        const outstationAirportPkg = isOutstationAirportPickup ? getOfficialAirportParking(vKey, tariffConfig) : null;
        const airportParking = outstationAirportPkg ? outstationAirportPkg.amount : 0;
        const airportParkingLabel = outstationAirportPkg ? outstationAirportPkg.slabLabel : '';
        const airportParkingSourceUrl = outstationAirportPkg ? outstationAirportPkg.sourceUrl : OFFICIAL_MAA_MLCP_URL;
        const baseSubtotal = kmCost + totalBata + statePermit + estimatedTollIncluded + hillCharge + airportParking;
        const taxableAmount = kmCost + totalBata + includedToll + hillCharge;
        const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
        const totalFare = baseSubtotal + gstAmount;

        const originName = formatRouteEndpoint(outstationPickup, 'Chennai');
        const destName = isMultiStop
          ? multiStopNames.join(' → ')
          : (resolvedDestination.name || formatRouteEndpoint(outstationDrop, 'Outstation'));
        const routeSummaryStr = isMultiStop
          ? `${originName} → ${multiStopNames.join(' → ')} → ${originName}`
          : `${originName} ⇄ ${destName}`;

        const drivingTime = estimateTripDrivingTime({
          durationMinutes: effectiveRouteDistance?.durationMinutes,
          oneWayKm: resolvedDestination.oneWayKm,
          legs: isMultiStop
            ? (isOneWayPayloadForcedRound
                ? [...effectiveRouteDistance.legs, ...effectiveRouteDistance.legs]
                : effectiveRouteDistance.legs)
            : null,
          tripType: 'round',
          isMultiStop,
          isHeavyVehicle,
          isHillStation: hillInfo.isHillStation,
        });

        return {
          billedKm,
          drivingTimeLabel: drivingTime?.label || null,
          drivingTimeMinutes: drivingTime?.minutes || null,
          minDailyKm,
          minPackageKm,
          remainingKm,
          minPackageCost,
          remainingKmCost,
          ratePerKm,
          extraKmRate: ratePerKm,
          kmCost,
          driverBata: totalBata,
          includedToll,
          tollIsExtraEstimate,
          tollResult,
          isInterstate,
          stateCode,
          statePermit,
          permitBreakdown,
          multiPermitItems,
          isMultiStop,
          tripDays: 1,
          legs: isMultiStop ? effectiveRouteDistance.legs : [],
          totalLoopKm: isMultiStop ? effectiveRouteDistance.totalKm : null,
          optimizationSuggestion: isMultiStop ? effectiveRouteDistance.optimizationSuggestion : null,
          googleMapsUrl,
          routeLabel: effectiveRouteDistance?.routeLabel || null,
          entryCheckpost: effectiveRouteDistance?.entryCheckpost || null,
          routeAlternatives: effectiveRouteDistance?.alternatives || [],
          hillCharge,
          isHillStation: hillInfo.isHillStation,
          hillAcPolicy: hillInfo.acPolicy,
          airportParking,
          airportParkingLabel,
          airportParkingSourceUrl,
          baseSubtotal,
          taxableAmount,
          gstAmount,
          totalFare,
          advance,
          originName,
          destName,
          tripTypeTag: isMultiStop
            ? `Multi-Stop Round Trip (${outstationDays} Day${outstationDays > 1 ? 's' : ''})`
            : `Round Trip (${outstationDays} Day${outstationDays > 1 ? 's' : ''})`,
          routeSummary: routeSummaryStr,
          tripSubtext: `Includes ${billedKm} km (${outstationDays} Day${outstationDays > 1 ? 's' : ''}) • Extra: ₹${ratePerKm}/km`,
          metaDateStr: formattedReturnDate
            ? `Pickup: ${formattedPickupDate}\nReturn: ${formattedReturnDate}\nRound Trip (${outstationDays} Day${outstationDays > 1 ? 's' : ''}) • ~${billedKm} km`
            : `Pickup: ${formattedPickupDate} • Round Trip • ~${billedKm} km`
        };
      } else {
        // One-Way Drop (Single or Multi-Stop Via)
        const minDropKm = vConfig.min_drop_km || (vehicleMeta.category === 'tempo' ? 250 : 130);
        const estimatedKm = (isMultiStop && Number(effectiveRouteDistance.totalKm) > 0)
          ? Math.round(Number(effectiveRouteDistance.totalKm))
          : (resolvedDestination.oneWayKm || minDropKm);
        const minPackageKm = minDropKm;
        const billedKm = Math.max(estimatedKm, minDropKm);
        const remainingKm = Math.max(0, billedKm - minPackageKm);
        const minPackageCost = minPackageKm * ratePerKm;
        const remainingKmCost = remainingKm * ratePerKm;
        const kmCost = minPackageCost + remainingKmCost;
        const totalBata = bataPerDay;
        const tollResult = isMultiStop
          ? calculateMultiStopToll({
              legs: effectiveRouteDistance.legs,
              vehicleNameOrId: vKey,
              days: 1,
              isApproxFallback: Boolean(effectiveRouteDistance?.isApproxFallback),
            })
          : calculateExactRouteToll({
              plazas: effectiveRouteDistance?.plazas,
              verified: effectiveRouteDistance?.verified,
              destinationText: outstationDrop,
              originText: outstationPickup || 'Chennai',
              vehicleNameOrId: vKey,
              tripType: 'oneway',
              durationHours: 12,
              days: 1,
            });
        const tollIsExtraEstimate = false;
        const includedToll = tollResult.verified ? tollResult.exactToll : 0;

        const vehicleCategory = vehicleMeta.category || 'sedan';
        let stateCode = 'TN';
        let isInterstate = false;
        let permitBreakdown = null;
        let multiPermitItems = [];
        let statePermit = 0;

        if (isMultiStop) {
          const candidateStates = [
            ...(Array.isArray(effectiveRouteDistance?.crossesStates) ? effectiveRouteDistance.crossesStates : []),
            ...activeMultiStops.map((s) => detectDestinationStateCode(s.text || '', tariffConfig)),
          ];
          const multiPermit = getMultiStatePermitBreakdown(candidateStates, vehicleCategory, 1, tariffConfig);
          isInterstate = multiPermit.isInterstate;
          stateCode = multiPermit.stateCodeLabel;
          statePermit = multiPermit.totalPermit;
          multiPermitItems = multiPermit.items;
          permitBreakdown = multiPermit.items.length === 1 ? multiPermit.items[0] : null;
        } else {
          stateCode = resolveEffectivePermitState(resolvedDestination.stateCode, effectiveRouteDistance);
          isInterstate = Boolean(stateCode && stateCode !== 'TN');
          permitBreakdown = isInterstate ? getStatePermitBreakdown(stateCode, vehicleCategory, 1, tariffConfig) : null;
          statePermit = permitBreakdown?.statePermit || 0;
        }

        const hillInfo = getHillChargeForRoute(
          isMultiStop ? allStopsTextCombined : (outstationDrop || resolvedDestination.name),
          vKey,
          null,
          isMultiStop ? allStopCoords : (destCoords || effectiveRouteDistance?.destCoords || null),
          effectiveRouteDistance
        );
        const hillCharge = hillInfo.hillCharge || 0;
        const isOutstationAirportPickup = isPointNearChennaiAirport(originCoords, outstationPickup || '');
        const outstationAirportPkg = isOutstationAirportPickup ? getOfficialAirportParking(vKey, tariffConfig) : null;
        const airportParking = outstationAirportPkg ? outstationAirportPkg.amount : 0;
        const airportParkingLabel = outstationAirportPkg ? outstationAirportPkg.slabLabel : '';
        const airportParkingSourceUrl = outstationAirportPkg ? outstationAirportPkg.sourceUrl : OFFICIAL_MAA_MLCP_URL;
        const baseSubtotal = kmCost + totalBata + statePermit + includedToll + hillCharge + airportParking;
        const taxableAmount = kmCost + totalBata + includedToll + hillCharge;
        const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
        const totalFare = baseSubtotal + gstAmount;

        const originName = formatRouteEndpoint(outstationPickup, 'Chennai');
        const destName = isMultiStop
          ? multiStopNames.join(' ➔ ')
          : (resolvedDestination.name || formatRouteEndpoint(outstationDrop, 'Outstation'));

        const drivingTime = estimateTripDrivingTime({
          durationMinutes: effectiveRouteDistance?.durationMinutes,
          oneWayKm: resolvedDestination.oneWayKm,
          legs: isMultiStop ? effectiveRouteDistance.legs : null,
          tripType: 'oneway',
          isMultiStop,
          isHeavyVehicle,
          isHillStation: hillInfo.isHillStation,
        });

        return {
          billedKm,
          drivingTimeLabel: drivingTime?.label || null,
          drivingTimeMinutes: drivingTime?.minutes || null,
          minDailyKm,
          minPackageKm,
          remainingKm,
          minPackageCost,
          remainingKmCost,
          ratePerKm,
          extraKmRate: ratePerKm,
          kmCost,
          driverBata: totalBata,
          includedToll,
          tollIsExtraEstimate,
          tollResult,
          isInterstate,
          stateCode,
          statePermit,
          permitBreakdown,
          multiPermitItems,
          isMultiStop,
          tripDays: 1,
          legs: isMultiStop ? effectiveRouteDistance.legs : [],
          totalLoopKm: isMultiStop ? effectiveRouteDistance.totalKm : null,
          optimizationSuggestion: isMultiStop ? effectiveRouteDistance.optimizationSuggestion : null,
          googleMapsUrl,
          routeLabel: effectiveRouteDistance?.routeLabel || null,
          entryCheckpost: effectiveRouteDistance?.entryCheckpost || null,
          routeAlternatives: effectiveRouteDistance?.alternatives || [],
          hillCharge,
          isHillStation: hillInfo.isHillStation,
          hillAcPolicy: hillInfo.acPolicy,
          airportParking,
          airportParkingLabel,
          airportParkingSourceUrl,
          baseSubtotal,
          taxableAmount,
          gstAmount,
          totalFare,
          advance,
          originName,
          destName,
          tripTypeTag: isMultiStop ? `Multi-Stop One-Way (${activeMultiStops.length} Stops)` : 'One-Way Drop',
          routeSummary: `${originName} ➔ ${destName}`,
          tripSubtext: `Includes ${billedKm} km One-Way Drop • Extra: ₹${ratePerKm}/km`,
          metaDateStr: `Pickup: ${formattedPickupDate} • One-Way Drop • ~${billedKm} km`
        };
      }
    } else if (activeTab === 'local') {
      const pkg = LOCAL_PACKAGES.find(p => p.key === localPackageKey) || LOCAL_PACKAGES[0];
      const baseFare = vConfig[pkg.key] || 2200;
      const extraKmRate = vConfig.extra_km_rate || 15;
      const extraHrRate = vConfig.extra_hr_rate || 150;
      const baseSubtotal = baseFare;
      const taxableAmount = baseFare;
      const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
      const totalFare = baseSubtotal + gstAmount;

      const localOrigin = formatRouteEndpoint(outstationPickup, '');
      const localRouteSummary = localOrigin && localOrigin.toLowerCase() !== 'chennai'
        ? `${localOrigin} • Chennai Local`
        : 'Chennai Local Rental';

      return {
        billedKm: pkg.km,
        packageHours: pkg.hours,
        packageLabel: pkg.label,
        kmCost: baseFare,
        driverBata: 0,
        extraKmRate,
        extraHrRate,
        isInterstate: false,
        stateCode: 'TN',
        statePermit: 0,
        baseSubtotal,
        taxableAmount,
        gstAmount,
        totalFare,
        advance,
        originName: localOrigin || 'Chennai City',
        destName: pkg.label,
        tripTypeTag: `${pkg.hours} Hrs / ${pkg.km} Km`,
        routeSummary: localRouteSummary,
        tripSubtext: `Includes ${pkg.hours} Hrs / ${pkg.km} KM • Extra: ₹${extraKmRate}/km, ₹${extraHrRate}/hr`,
        metaDateStr: `Pickup: ${formattedPickupDate} • City Rental • ${pkg.label}`
      };
    } else {
      // Airport Tab — Unified Point-to-Point Pricing (Band 1 <= 50 km city, Band 2 > 50 km highway round-trip)
      const matchedOutstation = matchKnownDestination(airportDropAddress || '');
      const liveOneWayKm = Number(effectiveAirportDistance?.oneWayKm) || 0;
      const effectivePassengerKm = (liveOneWayKm > 0 && effectiveAirportDistance?.source !== 'known')
        ? liveOneWayKm
        : (matchedOutstation?.oneWayKm || liveOneWayKm || null);

      const effectiveDestCoords = airportCoords || effectiveAirportDistance?.destCoords || null;
      const baseStateCode = matchedOutstation?.stateCode || detectDestinationStateCode(airportDropAddress || '', tariffConfig);
      const stateCode = resolveEffectivePermitState(baseStateCode, effectiveAirportDistance);

      const hasVerifiedCityPlazas = Boolean(
        effectiveAirportDistance?.verified &&
        Array.isArray(effectiveAirportDistance?.plazas) &&
        effectiveAirportDistance.plazas.length > 0
      );
      const tollResult = (effectivePassengerKm > 50 || hasVerifiedCityPlazas)
        ? calculateExactRouteToll({
            plazas: effectiveAirportDistance?.plazas,
            verified: effectiveAirportDistance?.verified,
            destinationText: airportDropAddress || matchedOutstation?.name || '',
            originText: 'Chennai',
            vehicleNameOrId: vKey,
            tripType: 'round',
            durationHours: 12,
            days: 1,
          })
        : null;

      const hillInfo = effectivePassengerKm > 50
        ? getHillChargeForRoute(
            airportDropAddress || matchedOutstation?.name || '',
            vKey,
            null,
            effectiveDestCoords,
            effectiveAirportDistance
          )
        : { hillCharge: 0, isHillStation: false };

      const isAirportPickup = airportDirection === 'from_airport' || airportDirection === 'pickup';
      const airportFare = calculateAirportTransferFare({
        vehicleKey: resolvedKey,
        destText: airportDropAddress || matchedOutstation?.name || '',
        destCoords: effectiveDestCoords,
        passengerKm: effectivePassengerKm,
        leg1GarageToAirportKm: effectiveAirportDistance?.leg1GarageToAirportKm,
        returnToGarageKm: effectiveAirportDistance?.leg3DropToGarageKm,
        totalGarageLoopKm: effectiveAirportDistance?.totalGarageLoopKm,
        tollResult,
        stateCode,
        hillCharge: hillInfo.hillCharge || 0,
        isHillStation: hillInfo.isHillStation,
        needGst,
        includeAirportParking: isAirportPickup,
        tariffConfig,
      });

      const rawAirportFormatted = formatRouteEndpoint(airportDropAddress, '');
      const airportParts = rawAirportFormatted.split(',').map((s) => s.trim()).filter(Boolean);
      const cleanAddress = (matchedOutstation && airportParts.length <= 1)
        ? matchedOutstation.name
        : (rawAirportFormatted || matchedOutstation?.name || 'Chennai Destination');
      const airportHubLabel = activeAirportTerminal
        ? `Chennai Airport (${activeAirportTerminal.code})`
        : 'Chennai Airport (MAA)';
      const originName = isAirportPickup ? airportHubLabel : cleanAddress;
      const destName = isAirportPickup ? cleanAddress : airportHubLabel;

      const airportDrivingTime = estimateTripDrivingTime({
        durationMinutes: effectiveAirportDistance?.durationMinutes,
        oneWayKm: effectivePassengerKm || airportFare.passengerKm || 0,
        isAirport: true,
        isHeavyVehicle,
        isHillStation: hillInfo.isHillStation,
      });

      if (airportFare.isHighwayTransfer) {
        return {
          resolved: airportFare.resolved,
          billedKm: airportFare.billedKm,
          drivingTimeLabel: airportDrivingTime?.label || null,
          drivingTimeMinutes: airportDrivingTime?.minutes || null,
          minPackageKm: airportFare.minPackageKm,
          remainingKm: airportFare.remainingKm,
          minPackageCost: airportFare.minPackageCost,
          remainingKmCost: airportFare.remainingKmCost,
          ratePerKm: airportFare.ratePerKm,
          extraKmRate: airportFare.extraKmRate,
          kmCost: airportFare.kmCost,
          driverBata: airportFare.driverBata,
          includedToll: airportFare.includedToll,
          tollResult: airportFare.tollResult,
          airportParking: airportFare.airportParking || 0,
          airportParkingLabel: airportFare.airportParkingLabel || 'FASTag / MLCP est.',
          airportParkingSourceUrl: airportFare.airportParkingSourceUrl || OFFICIAL_MAA_MLCP_URL,
          hillCharge: airportFare.hillCharge,
          isHillStation: airportFare.isHillStation,
          isInterstate: airportFare.isInterstate,
          stateCode: airportFare.stateCode,
          statePermit: airportFare.statePermit,
          permitBreakdown: airportFare.permitBreakdown,
          routeLabel: effectiveAirportDistance?.routeLabel || null,
          entryCheckpost: effectiveAirportDistance?.entryCheckpost || null,
          routeAlternatives: effectiveAirportDistance?.alternatives || [],
          baseSubtotal: airportFare.baseSubtotal,
          taxableAmount: airportFare.taxableAmount,
          gstAmount: airportFare.gstAmount,
          totalFare: airportFare.totalFare,
          advance: airportFare.advance,
          originName,
          destName,
          tripTypeTag: isAirportPickup ? 'Airport Transfer' : 'Airport Drop',
          routeSummary: `${originName} ➔ ${destName}`,
          tripSubtext: `Includes ${airportFare.billedKm} km Round-Trip Transfer • Extra: ₹${airportFare.ratePerKm}/km`,
          metaDateStr: `Pickup: ${formattedPickupDate} • Airport Transfer • ~${airportFare.passengerKm} km`
        };
      }

      return {
        resolved: airportFare.resolved,
        billedKm: airportFare.passengerKm || 15,
        drivingTimeLabel: airportDrivingTime?.label || null,
        drivingTimeMinutes: airportDrivingTime?.minutes || null,
        totalGarageLoopKm: airportFare.totalGarageLoopKm,
        kmCost: airportFare.kmCost || 0,
        includedToll: airportFare.includedToll || 0,
        tollResult: airportFare.tollResult || null,
        airportParking: airportFare.airportParking || 0,
        airportParkingLabel: airportFare.airportParkingLabel || 'FASTag / MLCP est.',
        airportParkingSourceUrl: airportFare.airportParkingSourceUrl || OFFICIAL_MAA_MLCP_URL,
        driverBata: 0,
        isInterstate: false,
        stateCode: 'TN',
        statePermit: 0,
        baseSubtotal: airportFare.baseSubtotal,
        taxableAmount: airportFare.taxableAmount,
        gstAmount: airportFare.gstAmount,
        totalFare: airportFare.totalFare,
        advance: airportFare.advance,
        originName,
        destName,
        tripTypeTag: isAirportPickup ? 'Airport Pickup' : 'Airport Drop',
        routeSummary: `${originName} ➔ ${destName}`,
        tripSubtext: `Fixed Flat Fare · Free Flight Delay Buffer`,
        metaDateStr: `Pickup: ${formattedPickupDate} • ${isAirportPickup ? 'Airport Pickup' : 'Airport Drop'}`
      };
    }
  };

  // Selected vehicle object & pricing breakdown
  const selectedVehicle = useMemo(() => {
    return findVehicleMeta(selectedVehicleKey);
  }, [selectedVehicleKey, findVehicleMeta]);

  const currentBreakdown = useMemo(() => {
    return calculateVehiclePricing(selectedVehicleKey);
  }, [
    selectedVehicleKey,
    activeTab,
    outstationTripType,
    outstationDays,
    resolvedDestination,
    effectiveRouteDistance,
    effectiveAirportDistance,
    resolvedAirportDistance,
    localPackageKey,
    airportDirection,
    airportDropAddress,
    activeAirportTerminal,
    outstationPickup,
    formattedPickupDate,
    formattedReturnDate,
    needGst,
    pyPermitDaysOverride
  ]);

  // Log calculation event silently for lead capture
  const logCalculationEvent = (vehicleName, fare, overrideQuoteId = null, eventStatus = 'Calculated (No WhatsApp)') => {
    try {
      const activeQuoteId = overrideQuoteId || quoteRefId;
      const multiDropLabel = isMultiStopActive
        ? activeMultiStops.map((s) => shortenPlaceName(s.text, s.text)).join(' ➔ ')
        : outstationDrop;
      const currentPath = typeof window !== 'undefined' ? (window.location.pathname || '/') : '/';
      const currentTitle = typeof document !== 'undefined' ? String(document.title || '').split(/\s+[|\u2014\u2013-]\s+/)[0].trim() : '';
      const rateSummaryText = typeof getWhatsAppMessage === 'function' ? getWhatsAppMessage(activeQuoteId) : '';
      const payload = {
        sourcePage: currentPath,
        calculatorEngine: 'Kalidass Unified Booking Engine',
        tripType: activeTab === 'outstation'
          ? (isMultiStopActive
              ? (outstationTripType === 'round' ? 'Multi-Stop Round Trip' : 'Multi-Stop One-Way')
              : (outstationTripType === 'round' ? 'Outstation Round Trip' : 'One-Way Drop'))
          : activeTab === 'local'
            ? 'Local Package'
            : activeTab === 'airport'
              ? 'Airport Transfer'
              : activeTab,
        pickup: activeTab === 'airport'
          ? (currentBreakdown.originName || (airportDirection === 'from_airport' ? 'Chennai Airport' : airportDropAddress || 'Chennai'))
          : outstationPickup,
        drop: activeTab === 'local'
          ? (currentBreakdown.packageLabel || 'Chennai Local')
          : activeTab === 'airport'
            ? (currentBreakdown.destName || (airportDirection === 'from_airport' ? airportDropAddress || 'Chennai' : 'Chennai Airport'))
            : (multiDropLabel || 'Outstation'),
        vehicle: vehicleName,
        distanceKm: currentBreakdown.billedKm || 'N/A',
        estimatedFare: fare,
        status: eventStatus,
        meta: {
          quoteRefId: activeQuoteId,
          tab: activeTab,
          pageTitle: currentTitle,
          days: outstationDays,
          pickupDate: formattedPickupDate,
          returnDate: (activeTab === 'outstation' && outstationTripType === 'round') ? formattedReturnDate : '',
          needGst,
          ...(rateSummaryText ? { rateSummaryText } : {}),
          ...(isMultiStopActive ? { stops: activeMultiStops.map((s) => s.text.trim()) } : {}),
        }
      };
      if (typeof window !== 'undefined' && typeof window.trackSiteActivity === 'function') {
        window.trackSiteActivity(payload);
      } else {
        navigator.sendBeacon?.('/api/record-calculation', JSON.stringify(payload));
      }
    } catch (_) {}
  };

  const advanceQuoteSequence = () => {
    if (typeof fetch === 'function') {
      fetch('/api/next-quote-id', {
        method: 'POST',
        keepalive: true
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && data.quoteId) {
            setQuoteRefId(data.nextQuoteId || data.quoteId);
            if (data.dateCode && data.seq !== undefined) {
              try {
                localStorage.setItem(`kt_last_quotation_seq_${data.dateCode}`, String(data.seq));
              } catch (_) {}
            }
          }
        })
        .catch(() => {
          try {
            const nextLocal = getNextQuotationId?.();
            if (nextLocal) {
              setQuoteRefId(nextLocal);
            }
          } catch (_) {}
        });
    }
  };

  const buildVaultQuotePayload = (usedQuoteId, rawMsg) => {
    const extractIsoDate = (dtStr) => {
      if (!dtStr) return '';
      const m = String(dtStr).match(/^(\d{4}-\d{2}-\d{2})/);
      return m ? m[1] : '';
    };
    const extractTime12h = (dtStr) => {
      if (!dtStr) return '06:00 AM';
      const m = String(dtStr).match(/T(\d{2}):(\d{2})/);
      if (!m) return '06:00 AM';
      const h24 = parseInt(m[1], 10);
      const mins = m[2];
      const ampm = h24 >= 12 ? 'PM' : 'AM';
      const h12 = h24 % 12 || 12;
      return `${String(h12).padStart(2, '0')}:${mins} ${ampm}`;
    };

    const isLocal = activeTab === 'local';
    const isAirport = activeTab === 'airport';
    const isRound =
      !isLocal &&
      !isAirport &&
      (outstationTripType === 'round' || !isVehicleEligibleForOneWay(selectedVehicle.key, selectedVehicle));

    const tripCategory = isLocal
      ? 'Local Package'
      : isAirport
      ? 'Airport Transfer'
      : isRound
      ? 'Outstation Round Trip'
      : 'Outstation One-Way Drop';

    const isFromAirport = airportDirection === 'from_airport';
    const terminalLabel = activeAirportTerminal?.fullLabel || activeAirportTerminal?.shortLabel || 'Chennai Airport (MAA)';
    const pickupLoc = isAirport
      ? isFromAirport
        ? terminalLabel
        : (airportDropAddress || '').trim() || 'Chennai'
      : (outstationPickup || '').trim() || 'Chennai';

    const dropLoc = isLocal
      ? ''
      : isAirport
      ? isFromAirport
        ? (airportDropAddress || '').trim()
        : terminalLabel
      : (outstationDrop || '').trim() || String(currentBreakdown.routeSummary || '').trim();

    const isTollVerified = Boolean(currentBreakdown.tollResult?.verified && currentBreakdown.includedToll > 0);
    const tollPolicy = isLocal
      ? 'Extra at Actuals'
      : isAirport
      ? isTollVerified || !currentBreakdown.ratePerKm
        ? 'All-Inclusive'
        : 'Extra at Actuals'
      : isTollVerified
      ? 'Toll Included, Parking Extra'
      : 'Extra at Actuals';

    const pkgHours = isLocal ? Number(currentBreakdown.packageHours || 8) : 0;
    const billedKm = Math.round(Number(currentBreakdown.billedKm || currentBreakdown.minPackageKm || 0));

    return {
      quoteRef: formatWhatsAppRefId(usedQuoteId || quoteRefId).replace(/^#/, ''),
      tripCategory,
      pickupDate: extractIsoDate(pickupDateTime),
      returnDate: isRound ? extractIsoDate(returnDateTime) : '',
      pickupTime: extractTime12h(pickupDateTime),
      pickupLocation: pickupLoc,
      dropLocation: dropLoc,
      routeSummary:
        currentBreakdown.routeSummary ||
        (isLocal ? `Local ${pkgHours}h / ${billedKm} km` : [pickupLoc, dropLoc].filter(Boolean).join(' → ')),
      vehicle: selectedVehicle?.name || selectedVehicle?.fullName || '',
      agreedRate: Math.round(Number(currentBreakdown.totalFare || 0)),
      suggestedAdvance: Math.round(Number(currentBreakdown.advance || 500)),
      includedHrs: pkgHours,
      includedKm: billedKm,
      packageLabel: isLocal ? `${pkgHours} Hr / ${billedKm} km` : '',
      extraKmRate: Number(currentBreakdown.extraKmRate || currentBreakdown.ratePerKm || 0),
      extraHrRate: isLocal ? Number(currentBreakdown.extraHrRate || 150) : 0,
      tollPolicy,
      driverBata: Math.round(Number(currentBreakdown.driverBata || 0)),
      statePermit: Math.round(Number(currentBreakdown.statePermit || 0)),
      hillCharge: Math.round(Number(currentBreakdown.hillCharge || 0)),
      gstApplicable: Boolean(needGst && currentBreakdown.gstAmount > 0),
      gstAmount: Math.round(Number(currentBreakdown.gstAmount || 0)),
      companyGstin: needGst ? (companyGstin || '').trim() : '',
      flightNumber: isAirport ? (flightNumber || '').trim().toUpperCase() : '',
      terminal: isAirport ? (activeAirportTerminal?.fullLabel || activeAirportTerminal?.shortLabel || '') : '',
      rawText: rawMsg || '',
      source: adminDispatchMode ? 'admin_quote_engine' : 'website_admin'
    };
  };

  const handleAdminSendToCustomer = () => {
    const usedQuoteId = quoteRefId;
    const rawMsg = getWhatsAppMessage(usedQuoteId);
    const saved = recordQuoteToVault(buildVaultQuotePayload(usedQuoteId, rawMsg));
    onAdminQuoteSaved?.(saved);
    advanceQuoteSequence();
    logCalculationEvent(
      selectedVehicle?.fullName || selectedVehicle?.name || 'Cab',
      currentBreakdown.totalFare,
      usedQuoteId,
      'Admin Sent to Customer'
    );
    setAdminSentFlash(true);
    setTimeout(() => setAdminSentFlash(false), 2200);
  };

  const handleAdminCopyAndSave = async () => {
    const usedQuoteId = quoteRefId;
    const rawMsg = getWhatsAppMessage(usedQuoteId);
    const cleanText = stripWhatsAppIcons(rawMsg);
    try {
      await navigator.clipboard.writeText(cleanText);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = cleanText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch (e) {}
      document.body.removeChild(ta);
    }
    const saved = recordQuoteToVault(buildVaultQuotePayload(usedQuoteId, rawMsg));
    onAdminQuoteSaved?.(saved);
    advanceQuoteSequence();
    setAdminCopied(true);
    setTimeout(() => setAdminCopied(false), 2200);
  };

  const handleAdminBookDirect = () => {
    const usedQuoteId = quoteRefId;
    const rawMsg = getWhatsAppMessage(usedQuoteId);
    const payload = buildVaultQuotePayload(usedQuoteId, rawMsg);
    const saved = recordQuoteToVault(payload);
    onAdminQuoteSaved?.(saved);
    advanceQuoteSequence();
    onAdminBookNow?.(saved || payload);
  };

  // Dispatches booking intent to server & Google Sheets in the background while native <a> opens WhatsApp immediately
  const handleWhatsAppBookClick = (_e, vehicleName, fare) => {
    const usedQuoteId = quoteRefId;
    if (isAdminDispatch) {
      const saved = recordQuoteToVault(buildVaultQuotePayload(usedQuoteId, getWhatsAppMessage(usedQuoteId)));
      onAdminQuoteSaved?.(saved);
    }
    advanceQuoteSequence();

    logCalculationEvent(vehicleName, fare, usedQuoteId, 'WhatsApp Sent');

    // Report Google Ads conversion event (Request quote)
    if (typeof window !== 'undefined') {
      const finalFare = Number(fare || currentBreakdown.totalFare || 1.0);
      if (typeof window.reportGoogleAdsConversion === 'function') {
        window.reportGoogleAdsConversion('booking', {
          value: finalFare,
          fare: finalFare,
          quoteId: usedQuoteId,
          event_label: `Booking Engine - ${selectedVehicle?.fullName || 'Cab'} (${currentBreakdown.routeSummary || 'Outstation'})`
        });
      } else if (typeof window.gtag === 'function') {
        window.gtag('event', 'ads_conversion_Request_quote_1', {
          value: finalFare,
          currency: 'INR',
          event_category: 'Qualified Lead',
          event_label: `Booking Engine - ${selectedVehicle?.fullName || 'Cab'}`
        });
      }
    }

    // Website WhatsApp quotations are intentionally NOT auto-pushed to Live Dispatch.
    // Confirmed quotes are pasted manually via Admin -> New Booking.
  };

  // WhatsApp Message (Auditor-Approved Short-Line Format: Zero Fake Date/Number Links, 100% Transparent Math)
  const getWhatsAppMessage = (overrideQuoteId = null) => {
    const isLocal = activeTab === 'local';
    const isAirport = activeTab === 'airport';
    const totalFareNum = Number(currentBreakdown.totalFare || 0);
    const advNum = Number(currentBreakdown.advance || 500);
    const balNum = Math.max(0, totalFareNum - advNum);
    const fareFormatted = `₹${totalFareNum.toLocaleString('en-IN')}`;
    const advanceAmount = `₹${advNum.toLocaleString('en-IN')}`;
    const balanceAmount = `₹${balNum.toLocaleString('en-IN')}`;
    const cleanRef = formatWhatsAppRefId(overrideQuoteId || quoteRefId);

    const gstLine = needGst && currentBreakdown.gstAmount > 0
      ? `\nGST (5%): ₹${currentBreakdown.gstAmount.toLocaleString('en-IN')}`
      : '';
    const gstinLine = needGst && companyGstin.trim()
      ? `\nGSTIN: ${companyGstin.trim()}`
      : '';

    // Clean, compact WhatsApp format (no GPS map preview hijack on customer quotes)
    const cleanPickupText = (outstationPickup || '').trim();
    const routeSummaryText = String(currentBreakdown.routeSummary || '');
    const isPickupAlreadyInRoute = Boolean(
      cleanPickupText && routeSummaryText.toLowerCase().includes(cleanPickupText.toLowerCase())
    );
    const pickupLocationLines = cleanPickupText && !isPickupAlreadyInRoute
      ? `\nLocation: ${cleanPickupText}`
      : '';

    const refLine = cleanRef ? `\nRef: ${String(cleanRef).replace(/^#/, '')}` : '';
    const selectedLuggageCat = getLuggageCategory(selectedVehicle);
    const luggageWaLines = buildWhatsAppLuggageLines({
      enabled: luggageCheckUsed,
      passengers: luggagePassengers,
      bigBags: luggageBigBags,
      mediumBags: luggageMediumBags,
      smallBags: luggageSmallBags,
      hasExtraItems: luggageHasExtraItems,
      needNonCngSedan,
      needRoofCarrier,
      isSedan: selectedLuggageCat === 'sedan',
      isSuvOrMuv: selectedLuggageCat === 'suv' || selectedLuggageCat === 'muv',
    });

    if (isLocal) {
      const pkgHours = currentBreakdown.packageHours || 8;
      const pkgKm = currentBreakdown.billedKm || 80;
      const pickupTime = formattedPickupDate || 'As requested';
      const localGstBlock = gstLine
        ? `Package: ₹${(currentBreakdown.kmCost || totalFareNum).toLocaleString('en-IN')}${gstLine}${gstinLine}\n`
        : '';

      return `*KALIDASS TRAVELS — QUOTATION*${refLine}

*TRIP*
Local: ${pkgHours}h / ${pkgKm} km
Date: ${pickupTime}${cleanPickupText ? `\nLocation: ${cleanPickupText}` : ''}
Cab: ${selectedVehicle.name} AC${luggageWaLines}

*FARE DETAILS*
${localGstBlock}*Total Fare: ${fareFormatted}*
Extra: ₹${currentBreakdown.extraKmRate || 15}/km | ₹${currentBreakdown.extraHrRate || 150}/hr
Tolls & Parking: Actuals

*PAYMENT*
Advance: ${advanceAmount}
UPI: saravn.appu@okhdfcbank
Balance: *${balanceAmount} + Toll & Parking*`;
    }

    if (isAirport) {
      const pickupTime = formattedPickupDate || 'As requested';
      const routeText = currentBreakdown.routeSummary || 'Airport Transfer';
      const isAirportPickup = airportDirection === 'from_airport' || airportDirection === 'pickup';
      const isOutstationAirport = Boolean(currentBreakdown.ratePerKm);
      const isTollVerified = Boolean(currentBreakdown.tollResult?.verified);
      const hasVerifiedToll = Boolean(isTollVerified && currentBreakdown.includedToll > 0);
      const airportParkingAmt = Number(currentBreakdown.airportParking) || 0;
      const airportParkingLine = airportParkingAmt > 0
        ? `AAI Parking / FASTag: ₹${airportParkingAmt.toLocaleString('en-IN')}`
        : (!isAirportPickup ? 'Airport Entry / Parking (Drop): ₹0 (Free)' : '');
      const plazaWord = Number(currentBreakdown.tollResult?.plazaCount) === 1 ? 'Plaza' : 'Plazas';
      const airportFareLines = isOutstationAirport
        ? [
            currentBreakdown.remainingKm > 0
              ? `Base (${Math.round(currentBreakdown.billedKm)} km × ₹${currentBreakdown.ratePerKm}): ₹${(currentBreakdown.kmCost ?? 0).toLocaleString('en-IN')}`
              : `Base (${Math.round(currentBreakdown.minPackageKm || currentBreakdown.billedKm)} km × ₹${currentBreakdown.ratePerKm}): ₹${(currentBreakdown.minPackageCost ?? currentBreakdown.kmCost ?? 0).toLocaleString('en-IN')}`,
            ...(currentBreakdown.driverBata > 0 ? [`Driver Bata: ₹${currentBreakdown.driverBata.toLocaleString('en-IN')}`] : []),
            ...(hasVerifiedToll ? [`Tolls (${currentBreakdown.tollResult.plazaCount} ${plazaWord}): ₹${currentBreakdown.includedToll.toLocaleString('en-IN')}`] : []),
            ...(currentBreakdown.isInterstate && currentBreakdown.statePermit > 0 ? [`Permit (${currentBreakdown.stateCode}): ₹${currentBreakdown.statePermit.toLocaleString('en-IN')}`] : []),
            ...(currentBreakdown.hillCharge > 0 ? [`Hill Charge: ₹${currentBreakdown.hillCharge.toLocaleString('en-IN')}`] : []),
            ...(airportParkingLine ? [airportParkingLine] : []),
          ].join('\n')
        : [
            ...(hasVerifiedToll || airportParkingLine || gstLine ? [`Cab Fare: ₹${(currentBreakdown.kmCost || totalFareNum).toLocaleString('en-IN')}`] : []),
            ...(hasVerifiedToll ? [`Tolls (${currentBreakdown.tollResult.plazaCount} ${plazaWord}): ₹${currentBreakdown.includedToll.toLocaleString('en-IN')}`] : []),
            ...(airportParkingLine ? [airportParkingLine] : []),
          ].join('\n');

      const needsExtraHighwayTolls = isOutstationAirport && !isTollVerified;
      const airportExtraRule = needsExtraHighwayTolls
        ? (airportParkingAmt > 0 ? 'Highway tolls & parking: Actuals' : 'Highway tolls: Actuals (₹0 airport entry fee)')
        : (airportParkingAmt > 0 ? 'Parking: Actual AAI FASTag slip' : 'All-inclusive (₹0 airport entry/parking fee)');
      const airportBalanceSuffix = needsExtraHighwayTolls ? ' + Tolls' : '';

      const cleanFlightCode = (flightNumber || '').trim().toUpperCase();
      const termDisplayLabel = activeAirportTerminal?.fullLabel || activeAirportTerminal?.shortLabel || '';
      const flightLine = cleanFlightCode
        ? `\nFlight: ${cleanFlightCode}`
        : termDisplayLabel
          ? `\nTerminal: ${termDisplayLabel}`
          : '';
      const pickupCueLine = isAirportPickup
        ? (activeAirportTerminal ? `\nPickup: ${activeAirportTerminal.pickupCue}` : '')
        : (termDisplayLabel
            ? `\nDrop-off: Direct curbside drop at ${termDisplayLabel} departure gate (₹0 airport parking)`
            : `\nDrop-off: Direct curbside drop at departure gate (₹0 airport parking)`);

      const extraLine = isOutstationAirport
        ? `Extra: ₹${currentBreakdown.extraKmRate || currentBreakdown.ratePerKm || 14}/km\n${airportExtraRule}`
        : airportExtraRule;
      const airportBreakdownBlock = airportFareLines || gstLine ? `${airportFareLines}${gstLine}${gstinLine}\n` : '';

      return `*KALIDASS TRAVELS — QUOTATION*${refLine}

*TRIP*
Route: ${routeText}
Date: ${pickupTime}${flightLine}${pickupCueLine}
Cab: ${selectedVehicle.name} AC${luggageWaLines}

*FARE DETAILS*
${airportBreakdownBlock}*Total Fare: ${fareFormatted}*
${currentBreakdown.isHillStation ? 'AC: Off on steep climbs\n' : ''}${extraLine}

*PAYMENT*
Advance: ${advanceAmount}
UPI: saravn.appu@okhdfcbank
Balance: *${balanceAmount}${airportBalanceSuffix}*`;
    }

    // Outstation Trips (Round Trip or One-Way Drop — respect forced Round Trip for >7-seaters)
    const isRound = outstationTripType === 'round' || !isVehicleEligibleForOneWay(selectedVehicle.key, selectedVehicle);
    const billedKm = currentBreakdown.billedKm || 250;
    const ratePerKm = currentBreakdown.ratePerKm || currentBreakdown.extraKmRate || 14;
    const kmCost = currentBreakdown.kmCost || (billedKm * ratePerKm);
    const driverBata = currentBreakdown.driverBata || 500;
    const tripModeStr = isRound
      ? `Round Trip • ${outstationDays} Day${outstationDays > 1 ? 's' : ''}`
      : 'One-Way Drop';

    const returnLine = isRound && formattedReturnDate
      ? `\nReturn: ${formattedReturnDate}`
      : '';

    const permitLine = currentBreakdown.isInterstate && currentBreakdown.statePermit > 0
      ? `\nPermit (${currentBreakdown.stateCode}): ₹${currentBreakdown.statePermit.toLocaleString('en-IN')}`
      : '';

    const hillLine = currentBreakdown.hillCharge > 0
      ? `\nHill Charge: ₹${currentBreakdown.hillCharge.toLocaleString('en-IN')}`
      : '';

    const outstationAirportParkingLine = Number(currentBreakdown.airportParking) > 0
      ? `\nAAI Parking / FASTag: ₹${currentBreakdown.airportParking.toLocaleString('en-IN')}`
      : '';

    const acRuleLine = currentBreakdown.isHillStation
      ? '\nAC: Off on steep climbs'
      : '';

    const tollIsExtra = Boolean(currentBreakdown.tollIsExtraEstimate && currentBreakdown.tollResult?.verified && currentBreakdown.tollResult?.exactToll > 0);
    const tollVerified = Boolean(!tollIsExtra && currentBreakdown.tollResult?.verified && currentBreakdown.includedToll > 0);
    const plazaCount = Number(currentBreakdown.tollResult?.plazaCount || 0);
    const plazaWord = plazaCount === 1 ? 'Plaza' : 'Plazas';
    const tollBillingLine = tollVerified
      ? `\nTolls (${plazaCount} ${plazaWord}): ₹${currentBreakdown.includedToll.toLocaleString('en-IN')} (approx)`
      : tollIsExtra
        ? `\nTolls (${plazaCount} ${plazaWord}): ₹${currentBreakdown.tollResult.exactToll.toLocaleString('en-IN')} (approx)`
        : '';
    const extraLabel = (tollVerified || tollIsExtra)
      ? 'Parking'
      : 'Toll & Parking';

    const minPackageKm = currentBreakdown.minPackageKm || billedKm;
    const remainingKm = currentBreakdown.remainingKm || 0;
    const minPackageCost = currentBreakdown.minPackageCost ?? kmCost;
    const displayKm = Math.round(remainingKm > 0 ? billedKm : minPackageKm);
    const displayBaseCost = remainingKm > 0 ? kmCost : minPackageCost;
    const baseFareLines = `Base (${displayKm} km × ₹${ratePerKm}): ₹${displayBaseCost.toLocaleString('en-IN')}`;
    const extraBlock = extraLabel === 'Parking'
      ? `Extra: ₹${currentBreakdown.extraKmRate || ratePerKm}/km\nParking: Actuals`
      : `Extra: ₹${currentBreakdown.extraKmRate || ratePerKm}/km\nTolls & Parking: Actuals`;
    const balSuffix = ` + ${extraLabel}`;

    return `*KALIDASS TRAVELS — QUOTATION*${refLine}

*TRIP*
Route: ${currentBreakdown.routeSummary || 'Outstation Trip'}
${tripModeStr}
Date: ${formattedPickupDate || 'As requested'}${returnLine}${pickupLocationLines}
Cab: ${selectedVehicle.name} AC${luggageWaLines}

*FARE DETAILS*
${baseFareLines}
Driver Bata: ₹${driverBata.toLocaleString('en-IN')}${tollBillingLine}${permitLine}${hillLine}${outstationAirportParkingLine}${gstLine}${gstinLine}
*Total Fare: ${fareFormatted}*
${extraBlock}${acRuleLine}

*PAYMENT*
Advance: ${advanceAmount}
UPI: saravn.appu@okhdfcbank
Balance: *${balanceAmount}${balSuffix}*`;
  };

  const handleCalculateClick = async () => {
    const now = new Date();

    // Validate required fields before proceeding
    if (activeTab === 'outstation') {
      if (!outstationPickup || !outstationPickup.trim()) {
        const msg = 'Please enter your pickup area / address or tap "Use current location"';
        setValidationError(msg);
        focusFieldSafely(pickupInputRef, { allowTouchKeyboard: true, fieldKey: 'pickup', announce: msg });
        return;
      }
      if (!hideDestination && (!outstationDrop || !outstationDrop.trim())) {
        const msg = 'Please enter your destination city / drop location';
        setValidationError(msg);
        focusFieldSafely(dropInputRef, { allowTouchKeyboard: true, fieldKey: 'drop', announce: msg });
        return;
      }
      if (canAddMultiStops && extraStops.length > 0) {
        for (let idx = 0; idx < extraStops.length; idx++) {
          const st = extraStops[idx];
          if (!st.text || !st.text.trim()) {
            const msg = `Please enter Stop ${idx + 2} or remove the empty stop`;
            setValidationError(msg);
            focusFieldSafely(extraStopInputRefs.current[st.id], { allowTouchKeyboard: true, announce: msg });
            return;
          }
        }
      }
      if (!pickupDateTime) {
        setValidationError('Please select pickup date & time to view fare');
        return;
      }
      if (new Date(pickupDateTime).getTime() < now.getTime() - 5 * 60 * 1000) {
        setValidationError('Pickup date & time cannot be in the past');
        return;
      }
      if (!hideDestination && extraStops.length === 0 && isDropInChennai) {
        setValidationError(`"${outstationDrop.split(',')[0]}" is inside Chennai city limits. Outstation round trips are for inter-city travel (min 250 km/day). Please switch to Local Package or choose an outstation city.`);
        return;
      }
      const normPickupCity = (outstationPickup || '').split(',')[0].trim().toLowerCase();
      const normDropCity = (outstationDrop || '').split(',')[0].trim().toLowerCase();
      if (!hideDestination && extraStops.length === 0 && normPickupCity && normDropCity && normPickupCity === normDropCity) {
        const msg = 'Pickup and destination cities cannot be the same for an outstation trip. Please enter a different destination or switch to Local Package.';
        setValidationError(msg);
        focusFieldSafely(dropInputRef, { allowTouchKeyboard: true, fieldKey: 'drop', announce: msg });
        return;
      }
      if (outstationTripType === 'round') {
        const isMissingReturn = !returnDateTime;
        const isNotAfterPickup = !isMissingReturn && new Date(returnDateTime).getTime() <= new Date(pickupDateTime).getTime();
        const isBeforeMinimum = !isMissingReturn && Boolean(minReturnDateTime && returnDateTime < minReturnDateTime);

        if (isMissingReturn || isNotAfterPickup || isBeforeMinimum) {
          const targetReturn = minReturnDateTime || getSmartDefaultReturnDateTime(
            pickupDateTime,
            effectiveMinDaysForTrip,
            allStopNamesForMin,
            effectiveRoundKmForMin,
            effectiveMinDaysForTrip,
            isChennaiPickupOrigin
          );
          if (targetReturn) {
            const nextDays = Math.max(effectiveMinDaysForTrip, getDaysBetween(pickupDateTime, targetReturn));
            userEditedReturnRef.current = false;
            lastAutoAdjustedRef.current = true;
            setReturnDateTime(targetReturn);
            setOutstationDays(nextDays);
            setValidationError('');
            setClampedNotice(
              buildReturnPromptNotice({
                targetReturn,
                days: nextDays,
                destLabel: getDisplayRouteLabel(),
                km: effectiveRoundKmForMin,
                minHours: minReturnDetails.minHours,
                minDays: effectiveMinDaysForTrip,
                mode: isMissingReturn ? 'auto' : 'adjusted',
                feasibility: tripFeasibility,
              })
            );
            triggerReturnHighlight();
            return;
          }
          setValidationError('Please select return date & time to calculate round-trip fare');
          return;
        }
      }
    } else if (activeTab === 'local') {
      if (!outstationPickup || !outstationPickup.trim()) {
        const msg = 'Please enter your pickup area in Chennai';
        setValidationError(msg);
        focusFieldSafely(localPickupInputRef, { allowTouchKeyboard: true, fieldKey: 'local-pickup', announce: msg });
        return;
      }
      if (!localPackageKey) {
        const msg = 'Please select an hourly package to view cabs and fares';
        setValidationError(msg);
        focusFieldSafely(localPackageFirstBtnRef, { allowTouchKeyboard: false, fieldKey: 'local-package', announce: msg });
        return;
      }
      if (!pickupDateTime) {
        setValidationError('Please select pickup date & time to view fare');
        return;
      }
      if (new Date(pickupDateTime).getTime() < now.getTime() - 5 * 60 * 1000) {
        setValidationError('Pickup date & time cannot be in the past');
        return;
      }
    } else if (activeTab === 'airport') {
      if (!airportDropAddress || !airportDropAddress.trim()) {
        const msg = airportDirection === 'to_airport'
          ? 'Please enter your pickup area / hotel / address'
          : 'Please enter your destination / hotel / area in Chennai';
        setValidationError(msg);
        focusFieldSafely(airportLocationInputRef, { allowTouchKeyboard: true, fieldKey: 'airport-dest', announce: msg });
        return;
      }
      if (airportCoords && isPointNearChennaiAirport(airportCoords)) {
        const msg = 'Your pinned location is inside Chennai Airport (MAA). Please pin your address outside the airport.';
        setValidationError(msg);
        focusFieldSafely(airportLocationInputRef, { allowTouchKeyboard: true, fieldKey: 'airport-dest', announce: msg });
        return;
      }
      if (!pickupDateTime) {
        setValidationError('Please select pickup date & time to view fare');
        return;
      }
      if (new Date(pickupDateTime).getTime() < now.getTime() - 5 * 60 * 1000) {
        setValidationError('Pickup date & time cannot be in the past');
        return;
      }
    }

    // Ensure exact point-to-point distance (MAA ↔ Pinpoint) is resolved before showing airport fare results
    if (activeTab === 'airport' && airportDropAddress.trim()) {
      if (!resolvedAirportDistance?.resolved || !resolvedAirportDistance?.oneWayKm) {
        setIsResolvingRoute(true);
        try {
          const res = await resolveAirportLoopDistance({
            destText: airportDropAddress.trim(),
            destCoords: airportCoords,
            direction: airportDirection,
          });
          if (!res || !res.resolved || !res.oneWayKm) {
            const msg = 'Could not locate this address. Please select a location from the suggestions list or message us on WhatsApp for an instant fare.';
            setValidationError(msg);
            focusFieldSafely(airportLocationInputRef, { allowTouchKeyboard: true, fieldKey: 'airport-dest', announce: msg });
            return;
          }
          setResolvedAirportDistance(res);
        } finally {
          setIsResolvingRoute(false);
        }
      }
    } else if (activeTab === 'outstation' && outstationDrop.trim()) {
      const currentRouteKey = buildOutstationRouteKey(effectiveOutstationRequestTripType);
      const isMultiReq = canAddMultiStops && activeMultiStops.length >= 2;
      const needsResolve = isMultiReq
        ? (!resolvedRouteDistance?.totalKm || resolvedRouteDistance?.resolvedForKey !== currentRouteKey)
        : (!resolvedRouteDistance?.oneWayKm || resolvedRouteDistance?.resolvedForKey !== currentRouteKey);

      if (needsResolve) {
        setIsResolvingRoute(true);
        let freshlyResolved = null;
        try {
          const res = isMultiReq
            ? await resolveMultiStopRoute({
                originText: outstationPickup || 'Chennai',
                originCoords,
                stops: activeMultiStops,
                tripType: effectiveOutstationRequestTripType,
              })
            : await resolveExactRouteDistance({
                originText: outstationPickup || 'Chennai',
                destText: outstationDrop.trim(),
                originCoords,
                destCoords,
              });
          if (res) {
            freshlyResolved = res;
            setResolvedRouteDistance({ ...res, resolvedForKey: currentRouteKey });
            setSelectedRouteIndex(0);
          }
        } finally {
          setIsResolvingRoute(false);
        }

        // Re-check round-trip time feasibility against freshly resolved Google Routes driving time & km
        if (freshlyResolved && outstationTripType === 'round' && pickupDateTime) {
          const freshKm = isMultiReq
            ? (freshlyResolved.tripType === 'oneway' ? Number(freshlyResolved.totalKm || 0) * 2 : Number(freshlyResolved.totalKm || 0))
            : Number(freshlyResolved.oneWayKm || 0) * 2;
          const freshDurMins = isMultiReq
            ? (freshlyResolved.tripType === 'oneway' ? Number(freshlyResolved.durationMinutes || 0) * 2 : Number(freshlyResolved.durationMinutes || 0))
            : Number(freshlyResolved.durationMinutes || 0) * 2;
          const freshLegs = isMultiReq && freshlyResolved.tripType !== 'oneway' && Array.isArray(freshlyResolved.legs)
            ? freshlyResolved.legs
            : null;
          const freshFeasibility = evaluateTripDurationFeasibility({
            pickupIso: pickupDateTime,
            originText: outstationPickup || 'Chennai',
            stops: allStopNamesForMin,
            totalKm: freshKm || effectiveRoundKmForMin,
            durationMinutes: freshDurMins,
            legs: freshLegs,
            isMultiStop: isMultiReq,
            isHeavyVehicle: isSelectedHeavyVehicle,
            knownMinDays: minDaysForTrip || 1,
          });
          if (freshFeasibility.minReturnIso && (!returnDateTime || returnDateTime < freshFeasibility.minReturnIso)) {
            const nextDays = Math.max(freshFeasibility.minDays, getDaysBetween(pickupDateTime, freshFeasibility.minReturnIso));
            userEditedReturnRef.current = false;
            lastAutoAdjustedRef.current = true;
            setReturnDateTime(freshFeasibility.minReturnIso);
            setOutstationDays(nextDays);
            setValidationError('');
            setClampedNotice(
              buildReturnPromptNotice({
                targetReturn: freshFeasibility.minReturnIso,
                days: nextDays,
                destLabel: getDisplayRouteLabel(),
                km: freshKm || effectiveRoundKmForMin,
                minHours: freshFeasibility.minHours,
                minDays: freshFeasibility.minDays,
                mode: 'adjusted',
                feasibility: freshFeasibility,
              })
            );
            triggerReturnHighlight();
            return;
          }
        }
      }
    }

    setValidationError('');
    setViewMode('results');
    const isUnselectedLocalBrowse = activeTab === 'local' && !localVehicleSelected;
    logCalculationEvent(
      isUnselectedLocalBrowse ? 'Local Package Browse' : (selectedVehicle?.fullName || 'Cab'),
      isUnselectedLocalBrowse ? 0 : (currentBreakdown?.totalFare || 0),
      null,
      'Calculated (No WhatsApp)'
    );

    // Read-only peek on calculation so browsing fares never burns sequential quote numbers
    if (typeof fetch === 'function') {
      fetch('/api/next-quote-id')
        .then(res => res.json())
        .then(data => {
          if (data && data.quoteId) {
            setQuoteRefId(data.quoteId);
          }
        })
        .catch(() => {});
    }
    setTimeout(() => {
      const el = containerRef.current || document.getElementById('fare-calculator');
      if (el) {
        const yOffset = -70;
        const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
        const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: y, behavior: prefersReduced ? 'auto' : 'smooth' });
      }
      try {
        summaryCardRef.current?.focus?.({ preventScroll: true });
      } catch (_) {}
    }, 60);
  };

  const handleEditClick = () => {
    setViewMode('form');
    setTimeout(() => {
      const el = containerRef.current || document.getElementById('fare-calculator');
      if (el) {
        const yOffset = -70;
        const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }, 60);
  };

  const waMessageText = getWhatsAppMessage();
  const waHref = buildWhatsAppUrl(waMessageText);
  const adminShareHref = buildWhatsAppShareUrl(waMessageText);

  const renderPrimaryCtaBlock = (localLabel = null) => {
    if (isAdminDispatch) {
      return (
        <div className="pt-0.5 space-y-2">
          <a
            href={adminShareHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleAdminSendToCustomer}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-m3-full bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold text-sm shadow-m3-1 hover:shadow-m3-2 transition-all active:scale-[0.98] cursor-pointer border border-[#20bd5a]/30"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>
              {adminSentFlash
                ? `Saved #${formatWhatsAppRefId(quoteRefId).replace(/^#/, '')} · Opening WhatsApp`
                : 'Send to Customer (WA)'}
            </span>
          </a>

          <div className={`grid ${onAdminBookNow ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
            <button
              type="button"
              onClick={handleAdminCopyAndSave}
              className="min-h-[44px] px-4 rounded-m3-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer"
            >
              {adminCopied ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-4 h-4 shrink-0" />
              )}
              <span>{adminCopied ? 'Copied & Saved' : 'Copy & Save'}</span>
            </button>

            {onAdminBookNow && (
              <button
                type="button"
                onClick={handleAdminBookDirect}
                className="min-h-[44px] px-4 rounded-m3-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Book Now</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="pt-0.5 space-y-1.5">
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer nofollow"
          data-direct-whatsapp="true"
          data-ads-tracked="true"
          onClick={(e) => handleWhatsAppBookClick(e, selectedVehicle.fullName, currentBreakdown.totalFare)}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-m3-full bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold text-sm shadow-m3-1 hover:shadow-m3-2 hover:-translate-y-0.5 transition-all active:scale-[0.98] cursor-pointer border border-[#20bd5a]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#25D366]"
        >
          <WhatsAppIcon variant="white" className="w-5 h-5 shrink-0" />
          <span>{localLabel || 'Confirm on WhatsApp'}</span>
        </a>

        {!adminDispatchMode && callFallbackLink}
      </div>
    );
  };

  const renderReceiptTermsRows = ({ showExtraUsage = false, isLocalPkg = false } = {}) => {
    const advanceAmt = Number(currentBreakdown.advance || 0);

    return (
      <div className="pt-2 mt-1 border-t border-dotted border-m3-outline-variant/80 dark:border-m3-outline-variant/50 space-y-1 text-[11px] sm:text-xs text-slate-600 dark:text-gray-300">
        {showExtraUsage && (
          <div className="flex justify-between items-baseline gap-2">
            <span>
              {isLocalPkg
                ? `Beyond ${currentBreakdown.packageHours || 8} hrs / ${Math.round(currentBreakdown.billedKm || 80)} km`
                : `Extra km (above ${currentBreakdown.billedKm ? `${Math.round(currentBreakdown.billedKm)} km` : 'package'})`}
            </span>
            <span className="font-semibold text-slate-800 dark:text-gray-100 text-right whitespace-nowrap">
              <span itemProp="priceSpecification" itemScope itemType="https://schema.org/UnitPriceSpecification">
                <meta itemProp="name" content="Over-limit Extra Distance Rate" />
                <meta itemProp="priceCurrency" content="INR" />
                <meta itemProp="price" content={String(currentBreakdown.extraKmRate || (isLocalPkg ? 15 : 14))} />
                <meta itemProp="unitCode" content="KMT" />
                ₹{currentBreakdown.extraKmRate || (isLocalPkg ? 15 : 14)}/km
              </span>
              {isLocalPkg && (
                <>
                  {' • '}
                  <span itemProp="priceSpecification" itemScope itemType="https://schema.org/UnitPriceSpecification">
                    <meta itemProp="name" content="Over-limit Extra Time Rate" />
                    <meta itemProp="priceCurrency" content="INR" />
                    <meta itemProp="price" content={String(currentBreakdown.extraHrRate || 150)} />
                    <meta itemProp="unitCode" content="HUR" />
                    ₹{currentBreakdown.extraHrRate || 150}/hr
                  </span>
                </>
              )}
            </span>
          </div>
        )}

        <div
          className="flex justify-between items-baseline gap-2"
          itemProp="priceSpecification"
          itemScope
          itemType="https://schema.org/UnitPriceSpecification"
        >
          <meta itemProp="name" content="Booking Confirmation Advance" />
          <meta itemProp="priceCurrency" content="INR" />
          <meta itemProp="price" content={String(advanceAmt)} />
          <meta itemProp="priceType" content="https://schema.org/DownPayment" />
          <span>Advance to confirm</span>
          <span className="font-semibold text-slate-800 dark:text-gray-100 text-right" itemProp="description">
            ₹{advanceAmt.toLocaleString('en-IN')}{' '}
            <span className="font-normal text-slate-500 dark:text-gray-400">(refundable)</span>
          </span>
        </div>

        <div className="flex justify-between items-baseline gap-2">
          <span>Balance at trip end</span>
          <span className="font-semibold text-slate-800 dark:text-gray-100 text-right">
            UPI, Cash, Card{' '}
            <span className="font-normal text-slate-500 dark:text-gray-400">(Pay Later &amp; EMI)</span>
          </span>
        </div>
      </div>
    );
  };

  const callFallbackLink = (
    <div className="text-center">
      <a
        href={`tel:${WHATSAPP_CONFIG.phone}`}
        data-ads-tracked="true"
        onClick={() => {
          const finalFare = Number(currentBreakdown.totalFare || 1.0);
          if (typeof window !== 'undefined' && typeof window.reportGoogleAdsConversion === 'function') {
            window.reportGoogleAdsConversion('call', {
              value: finalFare,
              fare: finalFare,
              quoteId: quoteRefId,
              event_label: `Booking Engine Call - ${selectedVehicle?.fullName || 'Cab'}`
            });
          }
          logCalculationEvent(selectedVehicle.fullName, currentBreakdown.totalFare, null, 'Call Clicked');
        }}
        className="inline-flex items-center justify-center text-xs font-semibold text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 transition-colors py-1 cursor-pointer"
      >
        Need help? Call&nbsp;<span className="underline underline-offset-2">+91 89395 39211</span>
      </a>
    </div>
  );

  return (
    <div ref={containerRef} id={engineId} data-booking-engine="true" data-hydrated={mounted ? "true" : undefined} className={`w-full max-w-2xl mx-auto transition-all duration-200 ${variant === 'card' ? 'bg-white dark:bg-m3-surface rounded-2xl shadow-xl border border-slate-200/90 dark:border-m3-outline-variant/60 ring-1 ring-black/5 overflow-hidden' : ''}`}>
      
      {/* ─────────────────────────────────────────────────────────────
          MODE A: THE SELECTION INTERFACE (M3-Compliant Selection Form)
          ───────────────────────────────────────────────────────────── */}
      {viewMode === 'form' && (
        <div className="p-4 sm:p-6 space-y-4 bg-white dark:bg-m3-surface transition-opacity duration-200 ease-out">
          {/* Centered Heading (M3 Title Large) */}
          <div className="text-center pb-0.5">
            <h2 className="text-lg sm:text-xl font-bold font-heading text-m3-on-surface dark:text-white tracking-tight">
              {title || (detectedDestination ? `Book Your ${detectedDestination} Cab` : 'Book Your Trip')}
            </h2>
          </div>

          {/* Screen-reader live region for contextual focus & stop status announcements */}
          <div role="status" aria-live="polite" className="sr-only">
            {stopStatusAnnouncement}
          </div>

          {/* 1. M3 Segmented Button */}
          {shouldRenderTabs && (
            adminDispatchMode ? (
              <div
                className="grid grid-cols-3 w-full rounded-m3-full border border-slate-300 dark:border-m3-outline divide-x divide-slate-300 dark:divide-m3-outline overflow-hidden bg-slate-50 dark:bg-m3-surface min-h-[42px] select-none"
                role="tablist"
                aria-label="Trip Category"
              >
                {[
                  { id: 'outstation', label: 'Outstation' },
                  { id: 'airport', label: 'Airport' },
                  { id: 'local', label: 'Local' }
                ].map((tab) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setActiveTab(tab.id);
                        if (validationError) setValidationError('');
                      }}
                      className={`py-2 px-2 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 ${
                        selected
                          ? 'bg-blue-600 text-white font-semibold shadow-xs'
                          : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white font-medium'
                      }`}
                    >
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : activeTab !== 'airport' ? (
              <div 
                className="grid grid-cols-2 w-full rounded-m3-full border border-slate-300 dark:border-m3-outline divide-x divide-slate-300 dark:divide-m3-outline overflow-hidden bg-slate-50 dark:bg-m3-surface min-h-[40px] select-none"
                role="tablist"
                aria-label="Trip Category"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'outstation'}
                  onClick={() => {
                    setActiveTab('outstation');
                    if (validationError) setValidationError('');
                  }}
                  className={`py-2 px-3 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 ${
                    activeTab === 'outstation'
                      ? 'bg-blue-600 text-white font-semibold shadow-xs'
                      : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <span>Outstation</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'local'}
                  onClick={() => {
                    setActiveTab('local');
                    if (validationError) setValidationError('');
                  }}
                  className={`py-2 px-3 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 ${
                    activeTab === 'local'
                      ? 'bg-blue-600 text-white font-semibold shadow-xs'
                      : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Local Package</span>
                </button>
              </div>
            ) : null
          )}

          {/* Airport Direction Toggle (Always visible on Airport Transfer — Pickup has AAI Parking/FASTag, Drop is ₹0) */}
          {activeTab === 'airport' && (
            <div
              role="radiogroup"
              aria-label="Airport transfer direction"
              className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100/90 dark:bg-slate-800/70 border border-m3-outline-variant/60 rounded-m3-full"
            >
              <button
                type="button"
                role="radio"
                data-testid="tab-pickup"
                aria-checked={airportDirection === 'from_airport'}
                onClick={() => {
                  setAirportDirection('from_airport');
                  setResolvedAirportDistance({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
                  setValidationError('');
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-m3-full text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  airportDirection === 'from_airport'
                    ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-blue-100 border border-blue-400 dark:border-blue-500 font-semibold shadow-xs'
                    : 'bg-transparent text-slate-600 dark:text-slate-300 border border-transparent hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                {airportDirection === 'from_airport' ? (
                  <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />
                ) : (
                  <Plane className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>From Airport (Pickup)</span>
              </button>
              <button
                type="button"
                role="radio"
                data-testid="tab-drop"
                aria-checked={airportDirection === 'to_airport'}
                onClick={() => {
                  setAirportDirection('to_airport');
                  setResolvedAirportDistance({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
                  setValidationError('');
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-m3-full text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  airportDirection === 'to_airport'
                    ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-blue-100 border border-blue-400 dark:border-blue-500 font-semibold shadow-xs'
                    : 'bg-transparent text-slate-600 dark:text-slate-300 border border-transparent hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                {airportDirection === 'to_airport' ? (
                  <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />
                ) : (
                  <Plane className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>To Airport (Drop)</span>
              </button>
            </div>
          )}

          {/* 2. Outstation Form Fields */}
          {activeTab === 'outstation' && (
            <div className="space-y-3.5">

              {/* Pickup Location */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="pickup-input" className="block text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300">
                    Pickup Location
                  </label>
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={locatingPickup}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    {locatingPickup ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{locatingPickup ? 'Locating...' : 'Use current location'}</span>
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="pickup-input"
                    ref={pickupInputRef}
                    type="text"
                    data-autocomplete-input="true"
                    autoComplete="off"
                    value={outstationPickup}
                    onFocus={handleInputFocus}
                    onChange={(e) => {
                      setOriginCoords(null);
                      setOutstationPickup(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                    placeholder={pickupPlaceholder || "Enter pickup area / address (e.g. Ashok Nagar, Velachery)"}
                    className={`w-full pl-3.5 pr-20 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border rounded-m3-sm text-m3-on-surface dark:text-white placeholder-slate-400 focus:outline-none focus:border-2 focus:ring-2 focus:ring-blue-600/20 transition-all ${
                      validationError && !outstationPickup.trim()
                        ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600 focus:ring-red-500/30'
                        : guidedFocusField === 'pickup'
                        ? 'border-2 border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/30 dark:bg-blue-950/20 focus:bg-white dark:focus:bg-m3-surface'
                        : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface'
                    }`}
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                    {outstationPickup && (
                      <button
                        type="button"
                        onClick={() => {
                          setOriginCoords(null);
                          setOutstationPickup('');
                          focusFieldSafely(pickupInputRef, { allowTouchKeyboard: true, announce: 'Pickup location cleared.' });
                        }}
                        className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                        aria-label="Clear pickup"
                      >
                        ✕
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openMapPicker('pickup', outstationPickup)}
                      title="Choose on map"
                      aria-label="Choose pickup location on map"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <MapPin className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Drop Location(s) — Single Destination or Multi-Stop Chain (Google Maps Hybrid Progressive Rail, Up to 5 Stops) */}
              {!hideDestination && (
                <div className="space-y-2">
                  {/* Unified Route Rail Container when Multi-Stop is active */}
                  <div
                    className={
                      extraStops.length > 0
                        ? 'pl-3 border-l-2 border-dashed border-blue-300/90 dark:border-blue-700/70 space-y-2.5'
                        : 'space-y-2'
                    }
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label htmlFor="drop-input" className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300">
                          {extraStops.length > 0 && (
                            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                              1
                            </span>
                          )}
                          <span>{extraStops.length > 0 ? 'Stop 1 (First Destination)' : 'Destination'}</span>
                        </label>

                        {extraStops.length > 0 && (
                          <div className="flex items-center gap-1">
                            {hasPrimaryDestination && extraStops.some((s) => s.text.trim()) && (
                              <button
                                type="button"
                                onClick={() => handleMoveStop(0, 1)}
                                className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                aria-label="Move Stop 1 down"
                                title="Move Stop 1 down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveStop(0)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              aria-label="Remove Stop 1"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="relative flex items-center">
                        <input
                          id="drop-input"
                          ref={dropInputRef}
                          type="text"
                          data-autocomplete-input="true"
                          autoComplete="off"
                          aria-invalid={Boolean(validationError && !outstationDrop.trim()) || undefined}
                          value={outstationDrop}
                          onFocus={handleInputFocus}
                          onChange={(e) => {
                            setDestCoords(null);
                            handleDestinationSelect(e.target.value);
                          }}
                          placeholder={dropPlaceholder || "e.g. Pondicherry, Tirupati, Hogenakkal, Yelagiri"}
                          className={`w-full pl-3.5 pr-20 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm border rounded-m3-sm font-medium focus:outline-none focus:border-2 focus:ring-2 focus:ring-blue-600/20 transition-all ${
                            validationError && !outstationDrop.trim()
                              ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600 focus:ring-red-500/30 bg-m3-surface-container-low'
                              : isDropInChennai && extraStops.length === 0
                              ? 'border-amber-500 focus:border-amber-600 focus:ring-amber-500/25 focus:bg-amber-50/20 bg-m3-surface-container-low'
                              : guidedFocusField === 'drop'
                              ? 'border-2 border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/30 dark:bg-blue-950/20 text-m3-on-surface dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-m3-surface'
                              : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface bg-m3-surface-container-low dark:bg-m3-surface-container-low text-m3-on-surface dark:text-white placeholder-slate-400'
                          }`}
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                          {outstationDrop && (
                            <button
                              type="button"
                              onClick={() => {
                                hasUserModifiedFormRef.current = true;
                                userEditedReturnRef.current = false;
                                dismissPlacesDropdown();
                                if (dropInputRef.current) dropInputRef.current.value = '';
                                setDestCoords(null);
                                setOutstationDrop('');
                                setValidationError('');
                                focusFieldSafely(dropInputRef, { allowTouchKeyboard: true, announce: 'Destination cleared.' });
                              }}
                              className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                              aria-label="Clear drop location"
                            >
                              ✕
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openMapPicker('drop', outstationDrop)}
                            title="Choose on map"
                            aria-label="Choose destination on map"
                            className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <MapPin className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Additional Stops (Stops 2..5) */}
                    {canAddMultiStops && extraStops.map((stop, idx) => {
                      const stopNum = idx + 2;
                      const fullIdx = idx + 1;
                      const isLast = idx === extraStops.length - 1;
                      const isEmptyError = Boolean(validationError && !stop.text.trim());
                      return (
                        <div key={stop.id}>
                          <div className="flex items-center justify-between mb-1">
                            <label
                              htmlFor={`extra-stop-${stop.id}`}
                              className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300"
                            >
                              <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                                {stopNum}
                              </span>
                              <span>
                                {outstationTripType === 'oneway' && isLast
                                  ? `Stop ${stopNum} (Final Drop)`
                                  : `Stop ${stopNum}`}
                              </span>
                            </label>
                            <div className="flex items-center gap-0.5">
                              {((hasPrimaryDestination ? 1 : 0) + extraStops.filter((s) => s.text.trim()).length >= 2) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveStop(fullIdx, fullIdx - 1)}
                                    className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    aria-label={`Move Stop ${stopNum} up`}
                                    title={`Move Stop ${stopNum} up`}
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  {!isLast && (
                                    <button
                                      type="button"
                                      onClick={() => handleMoveStop(fullIdx, fullIdx + 1)}
                                      className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                      aria-label={`Move Stop ${stopNum} down`}
                                      title={`Move Stop ${stopNum} down`}
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveStop(fullIdx)}
                                className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                aria-label={`Remove Stop ${stopNum}`}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                          <div className="relative flex items-center">
                            <input
                              id={`extra-stop-${stop.id}`}
                              ref={(el) => {
                                if (el) extraStopInputRefs.current[stop.id] = el;
                                else delete extraStopInputRefs.current[stop.id];
                              }}
                              type="text"
                              data-autocomplete-input="true"
                              autoComplete="off"
                              aria-invalid={isEmptyError || undefined}
                              value={stop.text}
                              onFocus={handleInputFocus}
                              onChange={(e) => {
                                hasUserModifiedFormRef.current = true;
                                const val = e.target.value;
                                setExtraStops((prev) =>
                                  prev.map((s) => (s.id === stop.id ? { ...s, text: val, coords: null } : s))
                                );
                                setValidationError('');
                              }}
                              placeholder={stopNum === 2 ? 'e.g. Yelagiri, Mysore, Kodaikanal' : `Add stop ${stopNum} city or landmark`}
                              className={`w-full pl-3.5 pr-20 min-h-[44px] sm:min-h-[46px] text-xs sm:text-sm border rounded-m3-sm font-medium transition-all ${
                                isEmptyError
                                  ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600'
                                  : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface bg-m3-surface-container-low dark:bg-m3-surface-container-low text-m3-on-surface dark:text-white placeholder-slate-400'
                              }`}
                            />
                            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                              {stop.text && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    dismissPlacesDropdown();
                                    const stopEl = extraStopInputRefs.current[stop.id];
                                    if (stopEl) stopEl.value = '';
                                    setExtraStops((prev) =>
                                      prev.map((s) => (s.id === stop.id ? { ...s, text: '', coords: null } : s))
                                    );
                                    focusFieldSafely(extraStopInputRefs.current[stop.id], {
                                      allowTouchKeyboard: true,
                                      announce: `Stop ${stopNum} cleared.`,
                                    });
                                  }}
                                  className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                                  aria-label={`Clear Stop ${stopNum}`}
                                >
                                  ✕
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openMapPicker({ type: 'stop', id: stop.id }, stop.text)}
                                title="Choose on map"
                                aria-label={`Choose Stop ${stopNum} on map`}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                              >
                                <MapPin className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Google Maps Ghost Row — Progressive Reveal Once Stop 1 Is Entered or Multi-Stop Is Active */}
                    {canAddMultiStops && (hasPrimaryDestination || extraStops.length > 0) && (() => {
                      const canAddNextStop =
                        extraStops.length === 0
                          ? hasPrimaryDestination
                          : Boolean(extraStops[extraStops.length - 1]?.text?.trim());
                      return (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        {extraStops.length < 4 ? (
                          <button
                            type="button"
                            onClick={handleAddStop}
                            disabled={!canAddNextStop}
                            data-testid="add-stop-ghost-row"
                            className="group inline-flex items-center gap-2 py-1.5 px-1 -mx-1 rounded-m3-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-300 active:scale-[0.99] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-slate-400 dark:border-slate-500 text-slate-600 dark:text-slate-300 group-hover:border-blue-600 group-hover:text-blue-600 group-hover:bg-blue-50 dark:group-hover:bg-blue-950/60 group-disabled:group-hover:border-slate-400 group-disabled:group-hover:text-slate-600 group-disabled:group-hover:bg-transparent transition-colors shrink-0">
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </span>
                            <span>
                              {extraStops.length === 0
                                ? 'Add stop (Multi-City)'
                                : `Add another stop (${extraStops.length + 1}/5)`}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Maximum 5 stops reached
                          </span>
                        )}
                        {extraStops.length > 0 && outstationTripType === 'round' && (
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            {outstationPickup.trim()
                              ? `Returns to ${formatRouteEndpoint(outstationPickup, outstationPickup.trim())}`
                              : 'Round trip (returns to pickup)'}
                          </span>
                        )}
                      </div>
                      );
                    })()}
                  </div>

                  {isDropInChennai && extraStops.length === 0 && (
                    <div className="mt-2 p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-m3-md text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-fadeIn">
                      <div className="flex items-start gap-1.5">
                        <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          {outstationAirportPair ? (
                            <>
                              This looks like a local <strong>Chennai Airport {outstationAirportPair.direction === 'to_airport' ? 'Drop' : 'Pickup'}</strong>. Switch to <strong>Airport Transfer</strong> for fixed point-to-point airport fares (from ₹950).
                            </>
                          ) : (
                            <>
                              <strong>{outstationDrop.split(',')[0]}</strong> is inside Chennai city limits. Outstation fares require a minimum 250 km/day billing. For local travel within Chennai, switch to <strong>Local Package</strong> or <strong>Airport Transfer</strong>.
                            </>
                          )}
                        </span>
                      </div>
                      {outstationAirportPair && allowedTabs.includes('airport') ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAirportDirection(outstationAirportPair.direction);
                            setAirportDropAddress(outstationAirportPair.address || '');
                            setAirportCoords(outstationAirportPair.coords || null);
                            setResolvedAirportDistance({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
                            setActiveTab('airport');
                            setValidationError('');
                          }}
                          className="shrink-0 px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-m3-full text-[11px] transition-colors cursor-pointer text-center"
                        >
                          Switch to Airport {outstationAirportPair.direction === 'to_airport' ? 'Drop' : 'Pickup'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('local');
                            setValidationError('');
                          }}
                          className="shrink-0 px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-m3-full text-[11px] transition-colors cursor-pointer text-center"
                        >
                          Switch to Local Package
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Popular Chips (M3 Wrapping Suggestion Chip Row — Paired Directly Below Destination When Empty, Smart-Fills Empty Stops in Multi-Stop) */}
              {!hideDestination && showPopularChips && (
                <div className="flex items-start gap-2 pt-0.5" data-testid="popular-chips-row">
                  <span className="shrink-0 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                    POPULAR:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                    {['Tirupati', 'Kanchipuram', 'Pondicherry', 'Mahabalipuram', 'Kumbakonam', 'Bangalore'].map(city => {
                      const isCitySelected = allOutstationStops.some((s) =>
                        (s.text || '').toLowerCase().includes(city.toLowerCase())
                      );
                      return (
                        <button
                          key={city}
                          type="button"
                          onClick={() => handlePopularChipClick(city)}
                          className={`shrink-0 min-h-[30px] px-2.5 py-1 text-[11px] sm:text-xs rounded-m3-full border transition-all duration-150 cursor-pointer active:scale-95 inline-flex items-center justify-center whitespace-nowrap focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none ${
                            isCitySelected
                              ? 'bg-blue-600 border-blue-600 text-white font-semibold shadow-xs'
                              : 'bg-white dark:bg-m3-surface border-slate-300 dark:border-m3-outline-variant text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-m3-surface-container-high font-medium'
                          }`}
                        >
                          {city}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Date & Time Pickers (2-Column for Round Trip, 1-Column for One-Way) */}
              <div className={`grid gap-2.5 pt-0.5 ${outstationTripType === 'round' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <div className="min-w-0">
                  <label htmlFor="pickup-datetime-input" className="flex items-center gap-1 text-[11px] font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span>Pickup Date &amp; Time</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="pickup-datetime-input"
                      type="datetime-local"
                      value={isValidIsoDateTime(pickupDateTime) ? pickupDateTime : ''}
                      min={minPickupDateTime}
                      onClick={(e) => {
                        try { e.currentTarget.showPicker?.(); } catch (_) {}
                      }}
                      onChange={(e) => {
                        handlePickupChange(e.target.value);
                        try { e.currentTarget.blur(); } catch (_) {}
                      }}
                      className="kt-datetime-input w-full px-2.5 min-h-[46px] sm:min-h-[48px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all cursor-pointer"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 px-2.5 sm:px-3 flex items-center justify-between gap-1 overflow-hidden"
                    >
                      <span
                        className={`text-xs sm:text-sm truncate select-none ${
                          formatCompactDateTime(pickupDateTime)
                            ? 'font-semibold text-m3-on-surface dark:text-white'
                            : 'font-medium text-slate-400 dark:text-slate-400'
                        }`}
                      >
                        {formatCompactDateTime(pickupDateTime) || 'Select date & time'}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    </div>
                  </div>
                </div>

                {outstationTripType === 'round' && (
                  <div className="min-w-0">
                    <label htmlFor="return-datetime-input" className="flex items-center justify-between text-[11px] font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-blue-600" />
                        <span>Return Date &amp; Time</span>
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 rounded">
                        {outstationDays} {outstationDays > 1 ? 'Days' : 'Day'}
                      </span>
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="return-datetime-input"
                        type="datetime-local"
                        value={isValidIsoDateTime(returnDateTime) ? returnDateTime : ''}
                        min={minReturnDateTime || pickupDateTime || minPickupDateTime}
                        aria-describedby={clampedNotice ? 'return-date-prompt-msg' : undefined}
                        onClick={(e) => {
                          try { e.currentTarget.showPicker?.(); } catch (_) {}
                        }}
                        onChange={(e) => {
                          handleReturnChange(e.target.value);
                          try { e.currentTarget.blur(); } catch (_) {}
                        }}
                        className={`kt-datetime-input w-full px-2.5 min-h-[46px] sm:min-h-[48px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border rounded-m3-sm text-m3-on-surface dark:text-white font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all cursor-pointer ${
                          validationError && (!returnDateTime || (pickupDateTime && new Date(returnDateTime).getTime() <= new Date(pickupDateTime).getTime()))
                            ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30'
                            : returnAutoHighlight
                              ? 'border-blue-600 ring-2 ring-blue-500/35 bg-blue-50/50 dark:bg-blue-950/30'
                              : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60'
                        }`}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 px-2.5 sm:px-3 flex items-center justify-between gap-1 overflow-hidden"
                      >
                        <span
                          className={`text-xs sm:text-sm truncate select-none ${
                            formatCompactDateTime(returnDateTime)
                              ? 'font-semibold text-m3-on-surface dark:text-white'
                              : 'font-medium text-slate-400 dark:text-slate-400'
                          }`}
                        >
                          {formatCompactDateTime(returnDateTime) || 'Select date & time'}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Clamped minimum duration alert / notification */}
              {outstationTripType === 'round' && clampedNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="return-date-prompt"
                  className="mt-2 p-2.5 bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-m3-sm text-[11px] sm:text-xs text-blue-950 dark:text-blue-100 flex items-start justify-between gap-2 animate-fadeIn"
                >
                  <div id="return-date-prompt-msg" className="flex items-start gap-2 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-snug">
                      <strong className="font-bold text-blue-900 dark:text-white">
                        {clampedNotice.prefix} {clampedNotice.dateLabel}
                      </strong>
                      {' — '}
                      {clampedNotice.reason}
                      {clampedNotice.tip && (
                        <span className="block mt-1 text-[10.5px] sm:text-[11px] font-medium text-blue-800/90 dark:text-blue-200/90">
                          {clampedNotice.tip}
                        </span>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClampedNotice(null)}
                    aria-label="Dismiss return date note"
                    className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-blue-700/70 hover:text-blue-950 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900/50 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3. Local Rental Step 1 Form Fields (Clean 2-Step Funnel — Nothing Pre-Selected) */}
          {activeTab === 'local' && (
            <div className="space-y-3.5 min-w-0">
              {/* Calm 1-Line Mental-Model Cue */}
              <p className="flex items-center gap-1.5 text-[11.5px] sm:text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/60 dark:border-m3-outline-variant/40 rounded-m3-sm px-2.5 sm:px-3 py-1.5 sm:py-2">
                <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                <span>Within Chennai • Multi-stop • Cab stays with you</span>
              </p>

              {/* Explicit Vehicle Notice (only shown if user clicked a specific car card/table row or deep-link) */}
              {localVehicleSelected && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-m3-sm bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-xs text-blue-900 dark:text-blue-200">
                  <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                    <Car className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                    <span className="truncate">Vehicle chosen: {selectedVehicle.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLocalVehicleSelected(false)}
                    className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded px-1"
                    aria-label="Clear chosen vehicle to compare all cabs"
                  >
                    <span>Compare all</span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Field 1: Pickup Location */}
              <div className="min-w-0">
                <label htmlFor="local-pickup-input" className="block text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  Pickup Location
                </label>
                <div className="relative flex items-center">
                  <input
                    id="local-pickup-input"
                    ref={localPickupInputRef}
                    type="text"
                    data-autocomplete-input="true"
                    autoComplete="off"
                    aria-invalid={Boolean(validationError && !outstationPickup.trim())}
                    aria-describedby={validationError && !outstationPickup.trim() ? 'booking-validation-alert' : undefined}
                    value={outstationPickup}
                    onFocus={handleInputFocus}
                    onChange={(e) => {
                      setOriginCoords(null);
                      setOutstationPickup(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                    placeholder="e.g. T. Nagar, Adyar, Velachery"
                    className={`w-full pl-3.5 pr-20 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border rounded-m3-sm text-m3-on-surface dark:text-white placeholder-slate-400 focus:outline-none focus:border-2 focus:ring-2 focus:ring-blue-600/20 transition-all ${
                      validationError && !outstationPickup.trim()
                        ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600 focus:ring-red-500/30'
                        : guidedFocusField === 'local-pickup'
                        ? 'border-2 border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/30 dark:bg-blue-950/20 focus:bg-white dark:focus:bg-m3-surface'
                        : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface'
                    }`}
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                    {outstationPickup && (
                      <button
                        type="button"
                        onClick={() => {
                          setOriginCoords(null);
                          setOutstationPickup('');
                          focusFieldSafely(localPickupInputRef, { allowTouchKeyboard: true, announce: 'Pickup location cleared.' });
                        }}
                        className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                        aria-label="Clear pickup location"
                      >
                        ✕
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openMapPicker('local-pickup', outstationPickup)}
                      title="Choose on map"
                      aria-label="Choose pickup area on map"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <MapPin className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Field 2: Pickup Date & Time */}
              <div className="min-w-0">
                <label htmlFor="local-datetime-input" className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                  <span>Pickup Date &amp; Time</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="local-datetime-input"
                    type="datetime-local"
                    value={isValidIsoDateTime(pickupDateTime) ? pickupDateTime : ''}
                    min={minPickupDateTime}
                    onClick={(e) => {
                      try { e.currentTarget.showPicker?.(); } catch (_) {}
                    }}
                    onChange={(e) => {
                      handlePickupChange(e.target.value);
                      try { e.currentTarget.blur(); } catch (_) {}
                    }}
                    className="kt-datetime-input w-full px-3 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all cursor-pointer"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 px-3 flex items-center justify-between gap-2 overflow-hidden"
                  >
                    <span
                      className={`text-xs sm:text-sm truncate select-none ${
                        formatCompactDateTime(pickupDateTime)
                          ? 'font-semibold text-m3-on-surface dark:text-white'
                          : 'font-medium text-slate-400 dark:text-slate-400'
                      }`}
                    >
                      {formatCompactDateTime(pickupDateTime) || 'Select date & time'}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  </div>
                </div>
              </div>

              {/* Field 3: Select City Hourly Package (All 5 Options Visible, Nothing Pre-Selected) */}
              <fieldset
                className={`border-0 p-0 m-0 min-w-0 w-full max-w-full rounded-m3-md transition-all ${
                  validationError && !localPackageKey
                    ? 'p-2 -m-2 bg-red-50/40 dark:bg-red-950/25 ring-2 ring-red-400/60'
                    : guidedFocusField === 'local-package'
                    ? 'p-2 -m-2 bg-blue-50/30 dark:bg-blue-950/20 ring-2 ring-blue-500/35'
                    : ''
                }`}
              >
                <legend className="sr-only">Select City Hourly Package</legend>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300" aria-hidden="true">
                    Select City Hourly Package
                  </span>
                  <span
                    className={`text-[11px] font-medium ${
                      validationError && !localPackageKey
                        ? 'text-red-700 dark:text-red-300 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {localPackageKey ? 'Selected' : 'Choose hours & km'}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Select City Hourly Package"
                  aria-required="true"
                  aria-invalid={Boolean(validationError && !localPackageKey)}
                  className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                >
                  {LOCAL_PACKAGES.map((pkg, idx) => {
                    const isSelectedPkg = localPackageKey === pkg.key;
                    const isExtendedTile = idx === LOCAL_PACKAGES.length - 1;
                    return (
                      <button
                        key={pkg.key}
                        ref={idx === 0 ? localPackageFirstBtnRef : undefined}
                        type="button"
                        role="radio"
                        aria-checked={isSelectedPkg}
                        onClick={() => {
                          setLocalPackageKey(pkg.key);
                          if (validationError) setValidationError('');
                          if (!outstationPickup.trim()) {
                            focusFieldSafely(localPickupInputRef, {
                              allowTouchKeyboard: false,
                              fieldKey: 'local-pickup',
                              announce: `${pkg.shortLabel} package selected. Enter your pickup area.`,
                            });
                          } else {
                            setStopStatusAnnouncement(`${pkg.shortLabel} package selected.`);
                          }
                        }}
                        className={`min-h-[52px] px-3 py-2 rounded-m3-md border text-left transition-all cursor-pointer active:scale-[0.98] flex flex-col justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
                          isExtendedTile ? 'col-span-2 sm:col-span-1' : ''
                        } ${
                          isSelectedPkg
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-100 border-blue-500 dark:border-blue-400 ring-1 ring-blue-500/25 shadow-2xs'
                            : 'bg-m3-surface-container-low dark:bg-m3-surface-container-low text-slate-800 dark:text-slate-200 border-m3-outline-variant/80 dark:border-m3-outline-variant/60 hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 w-full">
                          <span className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-bold leading-tight whitespace-nowrap">
                            {isSelectedPkg && (
                              <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />
                            )}
                            <span>{pkg.hours} Hours</span>
                          </span>
                          {pkg.popular && (
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full leading-none shrink-0 ${
                                isSelectedPkg
                                  ? 'bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200'
                                  : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              Popular
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-medium leading-tight ${
                            isSelectedPkg
                              ? 'text-blue-800/90 dark:text-blue-200/90'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {pkg.km} km included
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          )}

          {/* 4. Airport Form Fields */}
          {activeTab === 'airport' && (
            <div className="space-y-3.5">
              {/* Airport Hub (From on Pickup, To on Drop) */}
              {airportDirection === 'from_airport' && (
                <div>
                  <label htmlFor="airport-origin-hub" className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                    <Plane className="w-3.5 h-3.5 text-blue-600" />
                    <span>From (Airport Pickup Hub)</span>
                  </label>
                  <input
                    id="airport-origin-hub"
                    type="text"
                    disabled
                    value={activeAirportTerminal ? `Chennai International Airport (MAA) — ${activeAirportTerminal.fullLabel}` : 'Chennai International Airport (MAA)'}
                    aria-label="From (Airport Pickup Hub)"
                    className="w-full px-3.5 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium cursor-not-allowed opacity-90"
                  />
                </div>
              )}

              {/* Customer Pinpoint Location (Destination on Pickup, Pickup on Drop) */}
              <div>
                <label htmlFor="airport-dest-input" className="block text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  {airportDirection === 'to_airport'
                    ? 'From (Your Pickup Address / Hotel / Area)'
                    : 'To (Your Destination / Hotel / City)'}
                </label>
                <div className="relative flex items-center">
                  <input
                    id="airport-dest-input"
                    ref={airportLocationInputRef}
                    type="text"
                    data-autocomplete-input="true"
                    autoComplete="off"
                    value={airportDropAddress}
                    onFocus={handleInputFocus}
                    onChange={(e) => {
                      setAirportDropAddress(e.target.value);
                      setAirportCoords(null);
                      setResolvedAirportDistance({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
                      if (validationError) setValidationError('');
                    }}
                    placeholder={airportDirection === 'to_airport' ? 'Enter pickup area / hotel / street' : 'Enter hotel / area / destination city'}
                    className={`w-full pl-3.5 pr-20 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border rounded-m3-sm text-m3-on-surface dark:text-white placeholder-slate-400 font-medium focus:outline-none focus:border-2 focus:ring-2 focus:ring-blue-600/20 transition-all ${
                      validationError && !airportDropAddress.trim()
                        ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600 focus:ring-red-500/30'
                        : guidedFocusField === 'airport-dest'
                        ? 'border-2 border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/30 dark:bg-blue-950/20 focus:bg-white dark:focus:bg-m3-surface'
                        : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface'
                    }`}
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                    {airportDropAddress && (
                      <button
                        type="button"
                        onClick={() => {
                          setAirportDropAddress('');
                          setAirportCoords(null);
                          setResolvedAirportDistance({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
                          focusFieldSafely(airportLocationInputRef, { allowTouchKeyboard: true, announce: 'Location cleared.' });
                        }}
                        className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                        aria-label="Clear location"
                      >
                        ✕
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openMapPicker('airport-dest', airportDropAddress)}
                      title="Choose on map"
                      aria-label={airportDirection === 'to_airport' ? 'Choose pickup location on map' : 'Choose airport destination on map'}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <MapPin className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Popular Chennai Area Quick-Chips (M3 Wrapping Suggestion Chip Row) */}
                <div className="flex items-start gap-2 pt-1.5">
                  <span className="shrink-0 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                    POPULAR:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                    {['T. Nagar', 'Central / Egmore', 'OMR / Perungudi', 'Velachery', 'Anna Nagar', 'Sithalapakkam'].map(area => {
                      const keyWord = area.split('/')[0].trim().toLowerCase();
                      const isSelected = airportDropAddress.toLowerCase().includes(keyWord);
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => {
                            setAirportDropAddress(area);
                            setAirportCoords(null);
                            setResolvedAirportDistance({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
                            if (validationError) setValidationError('');
                          }}
                          className={`shrink-0 min-h-[30px] px-2.5 py-1 text-[11px] sm:text-xs rounded-m3-full border transition-all duration-150 cursor-pointer active:scale-95 inline-flex items-center justify-center whitespace-nowrap focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none ${
                            isSelected
                              ? 'bg-blue-600 border-blue-600 text-white font-semibold shadow-xs'
                              : 'bg-white dark:bg-m3-surface border-slate-300 dark:border-m3-outline-variant text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-m3-surface-container-high font-medium'
                          }`}
                        >
                          {area}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {airportDirection === 'to_airport' && (
                <div>
                  <label htmlFor="airport-drop-hub" className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                    <Plane className="w-3.5 h-3.5 text-blue-600" />
                    <span>To (Airport Drop Hub — ₹0 Airport Toll/Parking)</span>
                  </label>
                  <input
                    id="airport-drop-hub"
                    type="text"
                    disabled
                    value={activeAirportTerminal ? `Chennai International Airport (MAA) — ${activeAirportTerminal.fullLabel}` : 'Chennai International Airport (MAA)'}
                    aria-label="To (Airport Drop Hub)"
                    className="w-full px-3.5 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium cursor-not-allowed opacity-90"
                  />
                </div>
              )}

              {/* 2-Column Date & Flight Info */}
              <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                <div className="min-w-0">
                  <label htmlFor="airport-pickup-datetime" className="flex items-center gap-1 text-[11px] font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span>Pickup Date &amp; Time</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="airport-pickup-datetime"
                      type="datetime-local"
                      value={isValidIsoDateTime(pickupDateTime) ? pickupDateTime : ''}
                      min={minPickupDateTime}
                      onClick={(e) => {
                        try { e.currentTarget.showPicker?.(); } catch (_) {}
                      }}
                      onChange={(e) => {
                        handlePickupChange(e.target.value);
                        try { e.currentTarget.blur(); } catch (_) {}
                      }}
                      className="kt-datetime-input w-full px-2.5 min-h-[46px] sm:min-h-[48px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all cursor-pointer"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 px-2.5 sm:px-3 flex items-center justify-between gap-1 overflow-hidden"
                    >
                      <span
                        className={`text-xs sm:text-sm truncate select-none ${
                          formatCompactDateTime(pickupDateTime)
                            ? 'font-semibold text-m3-on-surface dark:text-white'
                            : 'font-medium text-slate-400 dark:text-slate-400'
                        }`}
                      >
                        {formatCompactDateTime(pickupDateTime) || 'Select date & time'}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="flight-no-input" className="flex items-center gap-1 text-[11px] font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                    <Plane className="w-3.5 h-3.5 text-blue-600" />
                    <span>Flight Number (Optional)</span>
                  </label>
                  <input
                    id="flight-no-input"
                    type="text"
                    autoCorrect="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    value={flightNumber}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setFlightNumber(nextVal);
                      if (detectChennaiAirportTerminal(nextVal)) {
                        setAirportTerminalOverride(null);
                      }
                    }}
                    placeholder="e.g. AI2833 or 6E-241"
                    className="w-full px-2.5 min-h-[46px] sm:min-h-[48px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium placeholder-slate-400 focus:outline-none focus:border-2 focus:border-blue-600 transition-all"
                  />
                </div>
              </div>

              <div
                id="airport-pickup-point-selector"
                className={`p-2.5 rounded-m3-md border space-y-1.5 transition-colors ${
                  activeAirportTerminal
                    ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200/80 dark:border-blue-800/50'
                    : 'bg-slate-50/90 dark:bg-slate-800/40 border-m3-outline-variant/70 dark:border-m3-outline-variant/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    <MapPin className="w-3 h-3 text-blue-600 shrink-0" aria-hidden="true" />
                    <span>
                      {airportDirection === 'to_airport'
                        ? (detectedAirportTerminal && !airportTerminalOverride
                            ? 'Departure Terminal (Auto-detected):'
                            : 'Departure Terminal (Optional):')
                        : (detectedAirportTerminal && !airportTerminalOverride
                            ? 'Pickup Point (Auto-detected):'
                            : 'Pickup Point (Choose Terminal):')}
                    </span>
                  </span>
                  <div
                    className="flex flex-wrap items-center gap-1.5"
                    role="radiogroup"
                    aria-label="Select Chennai Airport pickup point"
                  >
                    {(['T1', 'T4', 'T2']).map((code) => {
                      const term = CHENNAI_AIRPORT_TERMINALS[code];
                      const isActiveTerm = activeAirportTerminal?.code === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          role="radio"
                          aria-checked={isActiveTerm}
                          onClick={() => setAirportTerminalOverride(code)}
                          className={`min-h-[30px] px-2.5 py-1 rounded-m3-full text-[11px] transition-all cursor-pointer active:scale-95 inline-flex items-center gap-1 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                            isActiveTerm
                              ? 'bg-blue-50 dark:bg-blue-900/70 text-blue-900 dark:text-blue-100 border-blue-400 dark:border-blue-500 font-semibold'
                              : 'bg-white dark:bg-m3-surface text-slate-700 dark:text-slate-300 border-slate-300/90 dark:border-slate-700 font-medium hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50/50'
                          }`}
                        >
                          {isActiveTerm && <Check className="w-3 h-3 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />}
                          <span>{term.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p aria-live="polite" className="text-[11px] leading-snug text-slate-700 dark:text-slate-300">
                  {airportDirection === 'to_airport' ? (
                    <>
                      <span className="font-semibold text-slate-900 dark:text-white">Drop-off:</span>{' '}
                      {activeAirportTerminal
                        ? `Direct curbside drop at ${activeAirportTerminal.fullLabel} departure gate — ₹0 airport parking fee.`
                        : 'Direct curbside drop at your departure terminal gate (T1 / T4 Domestic or T2 Intl) — ₹0 airport parking fee.'}
                    </>
                  ) : activeAirportTerminal ? (
                    <>
                      <span className="font-semibold text-slate-900 dark:text-white">Pickup:</span> {activeAirportTerminal.pickupCue}
                    </>
                  ) : (
                    <span>Cab parks in MLCP (arrival plaza is for app taxis like Ola/Uber/Rapido only). Tap your terminal — driver meets &amp; greets you at the arrival exit gate and escorts you via free airport shuttle to MLCP.</span>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Primary View Instant Fare Button (M3 High-Emphasis Filled Button with 48+dp touch target) */}
          <div className="pt-2 space-y-2 text-center">
            {validationError && (
              <div
                id="booking-validation-alert"
                role="alert"
                className="p-2.5 rounded-m3-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs flex flex-col items-center justify-center gap-1.5 font-semibold animate-fadeIn"
              >
                <div className="flex items-center justify-center gap-1.5">
                  <span>⚠️</span>
                  <span>{validationError}</span>
                </div>
                {activeTab === 'airport' && validationError.toLowerCase().includes('whatsapp') && (
                  <a
                    href={buildWhatsAppUrl(`Hi Kalidass Travels, please quote a Chennai Airport (MAA) pickup to ${airportDropAddress || 'my destination'} on ${formattedPickupDate || 'my travel date'}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition-colors"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Get Manual Quote on WhatsApp</span>
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              id={activeTab === 'airport' ? 'get-flat-fare-btn' : (engineId !== 'fare-calculator' ? `${engineId}-btn` : (serviceSlug ? 'btn-calculate-fare' : 'view-fare-btn'))}
              onClick={handleCalculateClick}
              disabled={isResolvingRoute}
              className="w-full min-h-[50px] sm:min-h-[52px] px-6 rounded-m3-full font-bold text-sm sm:text-base tracking-wide transition-all flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] disabled:opacity-70 text-white shadow-m3-1 hover:shadow-m3-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-600"
            >
              <span>
                {isResolvingRoute
                  ? 'Calculating Route Distance...'
                  : (ctaText || (activeTab === 'local' ? 'View Cabs & Fares' : (effectiveLockDestination ? 'Check Fare & Book Cab' : 'View Instant Fare & Book')))}
              </span>
            </button>
            {!adminDispatchMode && (
              <>
                <p className="text-xs text-m3-on-surface-variant dark:text-slate-400">
                  {activeTab === 'local'
                    ? 'Zero surge pricing • Compare all AC cabs & hourly fares'
                    : 'No phone number required to check fare • Instant online quote'}
                </p>
                <div className="pt-1 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined' && typeof window.openAiFareModal === 'function') {
                        window.openAiFareModal();
                      }
                    }}
                    className="inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800/90 hover:bg-blue-50/40 dark:hover:bg-slate-800 border border-blue-200/70 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-600 ring-1 ring-blue-500/10 shadow-sm hover:shadow active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                    aria-label="Ask Gemini AI for custom routes, multi-stop trips, or fare estimates"
                  >
                    <GeminiIcon className="w-4 h-4 shrink-0" ariaHidden={true} />
                    <span>Ask AI</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODE B: THE RATE SUMMARY CARD (Approved, Preserved, In-place)
          ───────────────────────────────────────────────────────────── */}
      {viewMode === 'results' && (() => {
        const pageUrl = typeof window !== 'undefined' ? window.location.href : 'https://kalidasstravels.in/';
        const activeLocalPkg = LOCAL_PACKAGES.find((p) => p.key === localPackageKey) || LOCAL_PACKAGES[0];
        const showOfferSchema = activeTab !== 'local' || localVehicleSelected;
        const rateSummarySchema = showOfferSchema
          ? buildBookingRateSummarySchema({
              breakdown: currentBreakdown,
              vehicle: selectedVehicle,
              activeTab,
              outstationTripType,
              outstationDays,
              needGst,
              pageUrl,
            })
          : null;
        return (
        <div 
          ref={summaryCardRef}
          tabIndex={-1}
          id="fare-result-summary-card" 
          className="bg-white dark:bg-m3-surface p-4 sm:p-6 space-y-3.5 animate-fadeIn transition-opacity duration-200 ease-out focus:outline-none"
          itemScope={showOfferSchema ? true : undefined}
          itemType={showOfferSchema ? 'https://schema.org/Offer' : undefined}
        >
          {rateSummarySchema && (
            <script
              type="application/ld+json"
              data-schema="booking-rate-summary"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(rateSummarySchema) }}
            />
          )}
          {showOfferSchema && (
            <>
              <meta itemProp="priceCurrency" content="INR" />
              <meta itemProp="price" content={String(currentBreakdown.totalFare)} />
              <link itemProp="availability" href="https://schema.org/InStock" />
              <div itemProp="seller" itemScope itemType="https://schema.org/LocalBusiness" className="hidden">
                <meta itemProp="name" content="Kalidass Travels" />
                <meta itemProp="url" content="https://kalidasstravels.in" />
              </div>
              <div itemProp="itemOffered" itemScope itemType="https://schema.org/TaxiService" className="hidden">
                <meta itemProp="name" content={`${selectedVehicle.name} (${selectedVehicle.seats} Seats) — ${currentBreakdown.routeSummary || 'Cab Transfer'}`} />
                <meta itemProp="serviceType" content={activeTab === 'airport' ? 'Airport Transfer Taxi' : activeTab === 'local' ? 'Local Hourly Cab Rental' : 'Outstation Cab Service'} />
              </div>
            </>
          )}
          {/* Formatted Trip Summary Box with [ Edit ] Button */}
          <div className="p-3 rounded-m3-lg bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/70 dark:border-m3-outline-variant/50">
            <div className="flex items-start justify-between gap-2.5">
              <div className="space-y-1 min-w-0">
                <div className="flex items-start gap-1.5 text-xs sm:text-sm font-extrabold text-m3-on-surface dark:text-white min-w-0">
                  {activeTab === 'airport' ? (
                    <Plane className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  ) : activeTab === 'local' ? (
                    <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  ) : (
                    <Car className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  )}
                  <span className="line-clamp-2 leading-snug">{currentBreakdown.routeSummary}</span>
                </div>
                <div className="space-y-0.5 text-[11px] text-m3-on-surface-variant dark:text-gray-400 font-medium">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span>Pickup: {formattedPickupDate}</span>
                    {activeTab === 'airport' && flightNumber.trim() ? (
                      <span className="text-slate-800 dark:text-slate-200 font-semibold">
                        Flight: {flightNumber.trim().toUpperCase()}
                      </span>
                    ) : null}
                    {activeTab === 'outstation' && outstationTripType === 'round' && formattedReturnDate ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Return: {formattedReturnDate}</span>
                    ) : null}
                    <span className="text-blue-700 dark:text-blue-400 font-semibold">{currentBreakdown.tripTypeTag || (activeTab === 'airport' ? 'Airport Transfer' : 'Outstation')}</span>
                  </div>
                  {activeTab !== 'local' && (currentBreakdown.billedKm || currentBreakdown.drivingTimeLabel) ? (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {currentBreakdown.billedKm ? (
                        <span>~{Math.round(currentBreakdown.billedKm)} km</span>
                      ) : null}
                      {currentBreakdown.billedKm && currentBreakdown.drivingTimeLabel ? (
                        <span aria-hidden="true">•</span>
                      ) : null}
                      {currentBreakdown.drivingTimeLabel ? (
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{currentBreakdown.drivingTimeLabel}</span>
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={handleEditClick}
                className="inline-flex items-center gap-1 min-h-[32px] px-3 py-1 text-xs font-bold text-blue-600 bg-white dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 rounded-m3-full hover:bg-blue-50 active:scale-95 transition-all cursor-pointer shrink-0 shadow-2xs"
              >
                <Edit2 className="w-3 h-3" />
                <span>Edit</span>
              </button>
            </div>

            {/* In-place Quick Direction Switcher for Airport Transfers */}
            {activeTab === 'airport' && (
              <div className="mt-2.5 pt-2.5 border-t border-m3-outline-variant/60 dark:border-m3-outline-variant/40">
                <div
                  role="radiogroup"
                  aria-label="Switch airport transfer direction"
                  className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100/90 dark:bg-slate-800/70 border border-m3-outline-variant/60 rounded-m3-full"
                >
                  <button
                    type="button"
                    role="radio"
                    data-testid="results-tab-pickup"
                    aria-checked={airportDirection === 'from_airport'}
                    onClick={() => setAirportDirection('from_airport')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-m3-full text-[11px] sm:text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      airportDirection === 'from_airport'
                        ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-blue-100 border border-blue-400 dark:border-blue-500 font-semibold shadow-xs'
                        : 'bg-transparent text-slate-600 dark:text-slate-300 border border-transparent hover:text-slate-900 dark:hover:text-white font-medium'
                    }`}
                  >
                    {airportDirection === 'from_airport' && <Check className="w-3 h-3 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />}
                    <span>From Airport (Pickup)</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    data-testid="results-tab-drop"
                    aria-checked={airportDirection === 'to_airport'}
                    onClick={() => setAirportDirection('to_airport')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-m3-full text-[11px] sm:text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      airportDirection === 'to_airport'
                        ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-blue-100 border border-blue-400 dark:border-blue-500 font-semibold shadow-xs'
                        : 'bg-transparent text-slate-600 dark:text-slate-300 border border-transparent hover:text-slate-900 dark:hover:text-white font-medium'
                    }`}
                  >
                    {airportDirection === 'to_airport' && <Check className="w-3 h-3 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />}
                    <span>To Airport (Drop · ₹0 Toll)</span>
                  </button>
                </div>
              </div>
            )}

            {/* In-place Quick Package Hours Selector for Local Rentals */}
            {activeTab === 'local' && (
              <div className="mt-2.5 pt-2.5 border-t border-m3-outline-variant/60 dark:border-m3-outline-variant/40">
                <div className="flex items-center justify-between text-[11px] font-bold text-m3-on-surface-variant dark:text-gray-400 mb-1.5">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-blue-600" />
                    <span>Package Duration:</span>
                  </span>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                    Tap to change
                  </span>
                </div>
                <div role="radiogroup" aria-label="Package Duration" className="flex flex-wrap gap-1.5">
                  {LOCAL_PACKAGES.map((pkg) => {
                    const isSelectedPkg = localPackageKey === pkg.key;
                    return (
                      <button
                        key={pkg.key}
                        type="button"
                        role="radio"
                        aria-checked={isSelectedPkg}
                        onClick={() => setLocalPackageKey(pkg.key)}
                        className={`px-2.5 py-1.5 rounded-m3-full text-xs transition-all cursor-pointer active:scale-95 inline-flex items-center gap-1 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          isSelectedPkg
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 border-blue-400 dark:border-blue-500 font-semibold'
                            : 'bg-white dark:bg-m3-surface text-slate-700 dark:text-slate-300 border-m3-outline-variant/80 font-medium hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50/50'
                        }`}
                      >
                        {isSelectedPkg && <Check className="w-3 h-3 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />}
                        <span>{pkg.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* In-place Airport Pickup Point Selector (works with or without Flight Number) */}
            {activeTab === 'airport' && (
              <div
                id="results-airport-pickup-point-selector"
                className="mt-2.5 pt-2.5 border-t border-m3-outline-variant/60 dark:border-m3-outline-variant/40 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-m3-on-surface-variant dark:text-gray-400">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-blue-600 shrink-0" aria-hidden="true" />
                    <span>Pickup Point:</span>
                  </span>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                    {activeAirportTerminal ? 'Tap to change' : 'Tap to choose'}
                  </span>
                </div>
                <div role="radiogroup" aria-label="Select Chennai Airport pickup point" className="flex flex-wrap gap-1.5">
                  {(['T1', 'T4', 'T2']).map((code) => {
                    const term = CHENNAI_AIRPORT_TERMINALS[code];
                    const isActiveTerm = activeAirportTerminal?.code === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        role="radio"
                        aria-checked={isActiveTerm}
                        onClick={() => setAirportTerminalOverride(code)}
                        className={`min-h-[30px] px-2.5 py-1 rounded-m3-full text-xs transition-all cursor-pointer active:scale-95 inline-flex items-center gap-1 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          isActiveTerm
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 border-blue-400 dark:border-blue-500 font-semibold'
                            : 'bg-white dark:bg-m3-surface text-slate-700 dark:text-slate-300 border-m3-outline-variant/80 font-medium hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50/50'
                        }`}
                      >
                        {isActiveTerm && <Check className="w-3 h-3 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />}
                        <span>{term.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
                <p aria-live="polite" className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  {activeAirportTerminal ? (
                    <>
                      <span className="font-semibold text-slate-900 dark:text-white">{activeAirportTerminal.fullLabel}:</span> {activeAirportTerminal.pickupCue}
                    </>
                  ) : (
                    <span>Cab parks in MLCP (arrival plaza is for app taxis only) — choose your arrival terminal so your driver meets you at the arrival exit gate &amp; escorts you via free shuttle to MLCP.</span>
                  )}
                </p>
              </div>
            )}

            {/* Multi-Stop Route Optimization Banner + Vertical Leg Stepper + Google Maps Link */}
            {activeTab === 'outstation' && currentBreakdown.isMultiStop && Array.isArray(currentBreakdown.legs) && currentBreakdown.legs.length >= 2 && (
              <div className="mt-2.5 pt-2.5 border-t border-m3-outline-variant/60 dark:border-m3-outline-variant/40 space-y-2.5">
                {currentBreakdown.optimizationSuggestion && currentBreakdown.optimizationSuggestion.savedKm >= 20 && (
                  <div className="p-2.5 rounded-m3-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-start gap-1.5 text-emerald-900 dark:text-emerald-200">
                      <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Save ~{currentBreakdown.optimizationSuggestion.savedKm} km</span>{' '}
                        with a shorter order:{' '}
                        <span className="font-semibold">
                          {currentBreakdown.optimizationSuggestion.optimalStopIndices
                            .map((idx) => shortenPlaceName(activeMultiStops[idx]?.text || '', ''))
                            .filter(Boolean)
                            .join(' ➔ ')}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyOptimalOrder}
                      className="shrink-0 px-3 py-1 rounded-m3-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] active:scale-95 transition-all cursor-pointer"
                    >
                      Optimize Order
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-bold text-m3-on-surface-variant dark:text-gray-300">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span>Route Breakdown ({currentBreakdown.legs.length} Legs • ~{currentBreakdown.totalLoopKm} km{currentBreakdown.drivingTimeLabel ? ` • ${currentBreakdown.drivingTimeLabel}` : ''})</span>
                      {(effectiveRouteDistance?.isApproxFallback || effectiveRouteDistance?.source === 'haversine-multistop') && (
                        <button
                          type="button"
                          disabled={retryingRoute}
                          onClick={() => {
                            setRetryingRoute(true);
                            setRouteRetryNonce((n) => n + 1);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-700/60 text-amber-800 dark:text-amber-200 text-[10px] font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <span>{retryingRoute ? 'Retrying live route…' : 'Approx. route • Retry'}</span>
                        </button>
                      )}
                    </div>
                    {currentBreakdown.googleMapsUrl && (
                      <a
                        href={currentBreakdown.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        <span>View on Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <ol className="space-y-1.5 pl-1">
                    {currentBreakdown.legs.map((leg, idx) => {
                      const isHeavy = ['tempo', 'coach'].includes(selectedVehicle?.category) || Number(selectedVehicle?.seats || 4) >= 12;
                      const durStr = formatRealisticLegDuration(leg.durationMinutes, leg.km, isHeavy);
                      const fromShort = shortenPlaceName(leg.fromText, leg.fromText);
                      const toShort = shortenPlaceName(leg.toText, leg.toText);
                      return (
                        <li key={idx} className="flex items-start justify-between gap-2 text-[11px]">
                          <div className="flex items-start gap-2 min-w-0">
                            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-[10px] font-bold shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {fromShort} ➔ {toShort}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[10.5px] text-slate-600 dark:text-slate-300">
                            {leg.km} km • {durStr}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            )}
          </div>

          {/* CONDITIONAL LAYOUT:
              1. CITY AIRPORT & LOCAL RENTALS: Clean Modern Layout (Uber / Grab standard — Zero Duplicate Invoice)
              2. OUTSTATION TRIPS (Including Airport Outstation Transfers): Classic Transparent Layout (Compact Switcher, Complete Bill Receipt, Payment Rules)
          */}
          {(activeTab === 'local' || (activeTab === 'airport' && !currentBreakdown.ratePerKm)) ? (
            /* ───────────────────────────────────────────────────────────
               LAYOUT 1: AIRPORT & LOCAL RENTALS (Clean Modern Standard)
               ─────────────────────────────────────────────────────────── */
            <>
              {/* STEP 1: 1-Tap Spacious Horizontal Vehicle Showcase Cards */}
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-m3-on-surface-variant dark:text-gray-400 uppercase tracking-wider mb-2">
                  <span className="flex items-center gap-1.5 min-w-0">
                    {isTempoOnly ? <Users className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" /> : <Car className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />}
                    <span className="truncate">
                      {activeTab === 'local'
                        ? (isTempoOnly ? `Select Tempo / Van (${activeLocalPkg.shortLabel})` : `Select Vehicle (${activeLocalPkg.shortLabel})`)
                        : (isTempoOnly ? 'Select Tempo Traveller / Van:' : 'Select Vehicle:')}
                    </span>
                    {(activeTab !== 'local' || localVehicleSelected) && selectedVehicle?.name && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold normal-case tracking-normal shrink-0">
                        {selectedVehicle.name}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-normal text-slate-400 hidden lg:inline whitespace-nowrap">
                      {activeTab === 'local' && !localVehicleSelected ? 'Tap a cab to view fare' : 'Swipe or tap'}
                    </span>
                    <div className="hidden sm:flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (vehicleScrollerRef.current) {
                            const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                            vehicleScrollerRef.current.scrollBy({ left: -180, behavior: prefersReduced ? 'auto' : 'smooth' });
                          }
                        }}
                        aria-label="Scroll vehicles left"
                        title="Scroll left"
                        className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-600 hover:border-blue-500 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 bg-white dark:bg-m3-surface shadow-xs active:scale-90 active:bg-blue-100 dark:active:bg-blue-900/60 transition-all cursor-pointer touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <ChevronLeft className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (vehicleScrollerRef.current) {
                            const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                            vehicleScrollerRef.current.scrollBy({ left: 180, behavior: prefersReduced ? 'auto' : 'smooth' });
                          }
                        }}
                        aria-label="Scroll vehicles right"
                        title="Scroll right"
                        className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-600 hover:border-blue-500 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 bg-white dark:bg-m3-surface shadow-xs active:scale-90 active:bg-blue-100 dark:active:bg-blue-900/60 transition-all cursor-pointer touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <ChevronRight className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                <div 
                  ref={vehicleScrollerRef}
                  role="radiogroup"
                  aria-label={activeTab === 'local' ? `Select vehicle for ${activeLocalPkg.label}` : 'Select vehicle'}
                  className="flex gap-2.5 overflow-x-auto no-scrollbar py-1 scroll-smooth snap-x snap-mandatory overscroll-x-contain touch-manipulation"
                >
                  {activeVehicleList.map((item) => {
                    const isSelected = activeTab === 'local'
                      ? (localVehicleSelected && selectedVehicleKey === item.key)
                      : (selectedVehicleKey === item.key);
                    const vCfg = tariffConfig.tempo_fleet?.[item.key] || tariffConfig.vehicles?.[item.key] || {};
                    const localCardFare = activeTab === 'local' ? Number(vCfg[activeLocalPkg.key] || 0) : 0;
                    const localExtraKm = Number(vCfg.extra_km_rate || 15);
                    const localExtraHr = Number(vCfg.extra_hr_rate || 150);
                    const bagCount = item.bags ? `${item.bags} Bags` : (item.seats >= 12 ? '10 Bags' : '2 Bags');
                    const itemFit = luggageCheckUsed
                      ? evaluateVehicleLuggageFit({
                          vehicle: item,
                          passengers: luggagePassengers,
                          bigBags: luggageBigBags,
                          mediumBags: luggageMediumBags,
                          smallBags: luggageSmallBags,
                          hasExtraItems: luggageHasExtraItems,
                          needNonCngSedan,
                          needRoofCarrier,
                        })
                      : null;
                    const itemFitPillClass = itemFit
                      ? itemFit.status === 'comfortable'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : itemFit.status === 'tight'
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      : '';
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-selected-vehicle={isSelected ? 'true' : undefined}
                        onClick={() => {
                          setSelectedVehicleKey(item.key);
                          if (activeTab === 'local') {
                            setLocalVehicleSelected(true);
                          }
                          if (outstationTripType === 'oneway' && !isVehicleEligibleForOneWay(item.key, item)) {
                            setOutstationTripType('round');
                          }
                        }}
                        className={`min-w-[162px] sm:min-w-[178px] p-3 sm:p-3.5 rounded-m3-md border shrink-0 transition-all cursor-pointer text-left snap-start active:scale-95 flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/90 dark:bg-blue-950/60 shadow-m3-0 ring-2 ring-blue-600/30'
                            : itemFit?.status === 'upgrade'
                              ? 'border-m3-outline-variant/60 dark:border-m3-outline-variant/40 bg-slate-50/70 dark:bg-slate-900/40 opacity-60 hover:opacity-100'
                              : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/50 bg-white dark:bg-m3-surface hover:border-blue-300 hover:bg-slate-50/80 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {/* Top Row: Name + Radio Indicator */}
                        <div className="flex items-center justify-between gap-1.5 w-full">
                          <span className={`text-xs sm:text-sm font-extrabold truncate ${isSelected ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900 dark:text-white'}`}>
                            {item.name}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                              isSelected 
                                ? 'border-blue-600 bg-blue-600' 
                                : 'border-slate-300 dark:border-slate-600 bg-transparent'
                            }`}
                          >
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>

                        {/* Prominent Vehicle Showcase Stage */}
                        <div className="h-16 sm:h-20 flex items-center justify-center my-1.5 w-full px-1 overflow-hidden">
                          <img
                            src={item.image}
                            alt={item.fullName || item.name}
                            className="max-w-full max-h-full w-auto h-auto object-contain transition-transform group-hover:scale-105 drop-shadow-xs"
                            loading="lazy"
                            width={getFleetImageDimensions(item.image, 150).width}
                            height={getFleetImageDimensions(item.image, 150).height}
                          />
                        </div>

                        {/* Vehicle Capacity & Live Package Fare (Local) */}
                        <div className="mt-1 leading-tight">
                          <div className="text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {activeTab === 'local'
                              ? `${item.seats} Seats • ${bagCount}`
                              : `${item.seats} Seats + ${bagCount}`}
                          </div>
                          {itemFit && (
                            <div className="mt-1">
                              <span className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${itemFitPillClass}`}>
                                {itemFit.shortBadge || itemFit.badge}
                              </span>
                            </div>
                          )}
                          {activeTab === 'local' && localCardFare > 0 && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                              <div className="text-base sm:text-lg font-black text-[#1A1C1E] dark:text-white font-heading tabular-nums leading-tight">
                                ₹{localCardFare.toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap">
                                Extra: ₹{localExtraKm}/km • ₹{localExtraHr}/hr
                              </div>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Mobile Swipe Hint */}
                <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-m3-on-surface-variant md:hidden mt-1.5">
                  <span>👉 Swipe horizontally to compare vehicles</span>
                </div>

                {(activeTab !== 'local' || localVehicleSelected) && (
                  <LuggageFitHelper
                    selectedVehicle={selectedVehicle}
                    passengers={luggagePassengers}
                    setPassengers={setLuggagePassengers}
                    bigBags={luggageBigBags}
                    setBigBags={setLuggageBigBags}
                    mediumBags={luggageMediumBags}
                    setMediumBags={setLuggageMediumBags}
                    smallBags={luggageSmallBags}
                    setSmallBags={setLuggageSmallBags}
                    hasExtraItems={luggageHasExtraItems}
                    setHasExtraItems={setLuggageHasExtraItems}
                    needNonCngSedan={needNonCngSedan}
                    setNeedNonCngSedan={setNeedNonCngSedan}
                    needRoofCarrier={needRoofCarrier}
                    setNeedRoofCarrier={setNeedRoofCarrier}
                    luggageCheckUsed={luggageCheckUsed}
                    setLuggageCheckUsed={setLuggageCheckUsed}
                    availableVehicles={activeVehicleList}
                    onSelectSuggestedVehicle={(nextKey) => {
                      const matched = findVehicleMeta(nextKey);
                      if (matched) {
                        setSelectedVehicleKey(matched.key);
                        if (activeTab === 'local') setLocalVehicleSelected(true);
                        if (outstationTripType === 'oneway' && !isVehicleEligibleForOneWay(matched.key, matched)) {
                          setOutstationTripType('round');
                        }
                      }
                    }}
                  />
                )}
              </div>

              {activeTab === 'local' && !localVehicleSelected ? (
                <div className="space-y-2">
                  <div
                    id="local-select-vehicle-prompt"
                    role="status"
                    aria-live="polite"
                    className="p-4 rounded-m3-lg border border-dashed border-blue-300/90 dark:border-blue-800/70 bg-blue-50/40 dark:bg-blue-950/25 text-center space-y-1"
                  >
                    <p className="text-xs sm:text-sm font-bold text-[#1A1C1E] dark:text-white">
                      Select a vehicle above to view full fare &amp; confirm
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                      All fares include AC cab, fuel &amp; driver • Tolls &amp; parking as per actual slip
                    </p>
                  </div>
                  {callFallbackLink}
                </div>
              ) : (
                <>
              {/* Local / Airport Rate Breakdown Card */}
              <div className="p-3.5 rounded-m3-lg border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 space-y-2 bg-white dark:bg-m3-surface-container-low shadow-m3-0 animate-fadeIn">
                <div className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-gray-300">
                  {activeTab !== 'local' && currentBreakdown.ratePerKm && currentBreakdown.minPackageKm ? (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.remainingKm > 0 ? currentBreakdown.kmCost : (currentBreakdown.minPackageCost ?? currentBreakdown.kmCost))} />
                      <meta itemProp="unitCode" content="KMT" />
                      <span itemProp="name" className="font-medium text-slate-800 dark:text-gray-200">
                        {currentBreakdown.remainingKm > 0
                          ? `Cab Fare (${Math.round(currentBreakdown.billedKm)} km × ₹${currentBreakdown.ratePerKm}/km)`
                          : `Minimum Package (${Math.round(currentBreakdown.minPackageKm)} km × ₹${currentBreakdown.ratePerKm}/km)`}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        ₹{(currentBreakdown.remainingKm > 0 ? currentBreakdown.kmCost : (currentBreakdown.minPackageCost ?? currentBreakdown.kmCost))?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ) : (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.kmCost || 0)} />
                      <meta itemProp="unitCode" content={activeTab === 'local' ? 'HUR' : 'KMT'} />
                      <span itemProp="name" className="font-medium text-slate-800 dark:text-gray-200">
                        {activeTab === 'local'
                          ? `${selectedVehicle.name} (${currentBreakdown.packageHours} Hrs / ${currentBreakdown.billedKm} Km Package)`
                          : currentBreakdown.ratePerKm
                            ? `Cab Hire (${Math.round(currentBreakdown.billedKm)} km @ ₹${currentBreakdown.ratePerKm}/km)`
                            : `${selectedVehicle.name} — ${currentBreakdown.tripTypeTag}`}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        ₹{currentBreakdown.kmCost?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {currentBreakdown.driverBata > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.driverBata)} />
                      <meta itemProp="unitCode" content="DAY" />
                      <span itemProp="name">Driver Bata (1 Day)</span>
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        ₹{currentBreakdown.driverBata?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {renderVerifiedTollRow(false)}

                  {currentBreakdown.isInterstate && currentBreakdown.statePermit > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.statePermit)} />
                      <span itemProp="name">State Entry Permit ({currentBreakdown.stateCode})</span>
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        ₹{currentBreakdown.statePermit?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {(activeTab === 'airport' || activeTab === 'outstation') && currentBreakdown.airportParking > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5 text-slate-700 dark:text-gray-300"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.airportParking)} />
                      <link itemProp="url" href={currentBreakdown.airportParkingSourceUrl || OFFICIAL_MAA_MLCP_URL} />
                      <span className="inline-flex items-center gap-1.5 flex-wrap">
                        <span itemProp="name">
                          AAI Airport Parking / FASTag (est., actuals)
                        </span>
                        <a
                          href={currentBreakdown.airportParkingSourceUrl || OFFICIAL_MAA_MLCP_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                          title="Verify official AAI Chennai Airport MLCP parking rates"
                        >
                          <span>AAI Tariff</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        ₹{currentBreakdown.airportParking?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {activeTab === 'airport' && airportDirection === 'to_airport' && currentBreakdown.airportParking === 0 && (
                    <div className="flex justify-between items-center py-0.5 text-slate-700 dark:text-gray-300">
                      <span>Airport Entry / Parking (Drop)</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400 font-mono">
                        ₹0 (No airport toll)
                      </span>
                    </div>
                  )}

                  {currentBreakdown.ratePerKm && (
                    <>
                      {!currentBreakdown.tollResult?.verified && (
                        <div className="flex justify-between items-center py-0.5 text-slate-600 dark:text-gray-400">
                          <span>Tolls</span>
                          <span className="font-semibold">Extra</span>
                        </div>
                      )}
                      {activeTab !== 'airport' && (
                        <div className="flex justify-between items-center py-0.5 text-slate-600 dark:text-gray-400">
                          <span>Parking</span>
                          <span className="font-semibold">Extra</span>
                        </div>
                      )}
                    </>
                  )}

                  {needGst && currentBreakdown.gstAmount > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5 text-blue-700 dark:text-blue-400 font-medium"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.gstAmount)} />
                      <span itemProp="name">GST Tax (5% ITC Invoice)</span>
                      <span className="font-bold font-mono">
                        +₹{currentBreakdown.gstAmount?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {/* GST Tax Invoice Option Toggle */}
                  <div className="pt-2 pb-1 border-t border-dashed border-m3-outline-variant/70 dark:border-m3-outline-variant/50">
                    <label className="flex items-center gap-2.5 cursor-pointer group select-none">
                      <input
                        type="checkbox"
                        checked={needGst}
                        onChange={(e) => setNeedGst(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600 dark:bg-m3-surface cursor-pointer"
                      />
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-gray-200 group-hover:text-blue-600 transition-colors">
                        Need GST Invoice (+5%)
                      </span>
                    </label>

                    {needGst && (
                      <div className="mt-2 pl-6.5 pr-0.5 animate-fadeIn">
                        <input
                          type="text"
                          value={companyGstin}
                          onChange={(e) => setCompanyGstin(e.target.value)}
                          placeholder="Company Name / GSTIN (Optional)"
                          aria-label="Company Name / GSTIN (Optional)"
                          className="w-full text-xs px-2.5 py-1.5 rounded-m3-md border border-m3-outline-variant/80 dark:border-m3-outline-variant/50 bg-white dark:bg-m3-surface text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    )}
                  </div>

                  {/* Solid Total Line */}
                  <div className="pt-2.5 border-t border-m3-outline-variant/80 dark:border-m3-outline-variant/60 flex justify-between items-baseline">
                    <div>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                        {activeTab === 'airport' && (!currentBreakdown.ratePerKm || currentBreakdown.tollResult?.verified)
                          ? 'Total Fare'
                          : 'Estimated Total'}
                      </span>
                      {needGst && (
                        <span className="text-[10px] text-slate-500 dark:text-gray-400">
                          Includes 5% GST
                        </span>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white font-heading block">
                        ₹{currentBreakdown.totalFare.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-0.5 block">
                        {activeTab === 'airport'
                          ? currentBreakdown.ratePerKm && !currentBreakdown.tollResult?.verified
                            ? currentBreakdown.airportParking > 0
                              ? 'Highway tolls as per actual'
                              : 'Highway tolls as per actual • Free departure drop'
                            : currentBreakdown.airportParking > 0
                              ? 'All-inclusive • No extras'
                              : 'All-inclusive • Free departure drop'
                          : currentBreakdown.tollResult?.verified
                            ? '+ Parking as per actual'
                            : '+ Toll & Parking as per actual slip'}
                      </span>
                    </div>
                  </div>

                  {/* Transparent Extra Usage, Refundable Advance & Razorpay EMI (above CTA) */}
                  {renderReceiptTermsRows({
                    showExtraUsage: activeTab === 'local' || (activeTab === 'airport' && Boolean(currentBreakdown.ratePerKm)),
                    isLocalPkg: activeTab === 'local',
                  })}
                </div>
              </div>

              {/* Primary Action CTA + Single Clean Secondary Link */}
              {renderPrimaryCtaBlock(activeTab === 'local' ? `Confirm ${selectedVehicle.name} on WhatsApp` : 'Confirm on WhatsApp')}
                </>
              )}
            </>
          ) : (
            /* ───────────────────────────────────────────────────────────
               LAYOUT 2: OUTSTATION TRIPS (Classic Transparent Standard)
               ─────────────────────────────────────────────────────────── */
            <>
              {/* STEP 1: Compact Horizontal Vehicle Switcher on TOP */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-m3-on-surface-variant dark:text-gray-400 uppercase tracking-wider mb-2">
                  <span className="flex items-center gap-1.5 min-w-0">
                    {isTempoOnly ? <Users className="w-4 h-4 text-blue-600 shrink-0" /> : <Car className="w-4 h-4 text-blue-600 shrink-0" />}
                    <span className="truncate">{isTempoOnly ? 'Select Tempo Traveller / Van:' : 'Select Vehicle:'}</span>
                    {selectedVehicle?.name && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold normal-case tracking-normal shrink-0">
                        {selectedVehicle.name}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-normal text-slate-400 hidden sm:inline">
                      Tap or swipe to switch vehicle
                    </span>
                    <div className="hidden sm:flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (vehicleScrollerRef.current) {
                            vehicleScrollerRef.current.scrollBy({ left: -200, behavior: 'smooth' });
                          }
                        }}
                        aria-label="Scroll left"
                        title="Scroll left"
                        className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-600 hover:border-blue-500 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 bg-white dark:bg-m3-surface shadow-xs active:scale-90 active:bg-blue-100 dark:active:bg-blue-900/60 transition-all cursor-pointer touch-manipulation select-none"
                      >
                        <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (vehicleScrollerRef.current) {
                            vehicleScrollerRef.current.scrollBy({ left: 200, behavior: 'smooth' });
                          }
                        }}
                        aria-label="Scroll right"
                        title="Scroll right"
                        className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-600 hover:border-blue-500 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 bg-white dark:bg-m3-surface shadow-xs active:scale-90 active:bg-blue-100 dark:active:bg-blue-900/60 transition-all cursor-pointer touch-manipulation select-none"
                      >
                        <ChevronRight className="w-5 h-5" strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>
                </div>

                <div 
                  ref={vehicleScrollerRef}
                  className="flex gap-2.5 overflow-x-auto no-scrollbar py-1 scroll-smooth snap-x snap-mandatory"
                >
                  {activeVehicleList.map((item) => {
                    const isSelected = selectedVehicleKey === item.key;
                    const vConfig = tariffConfig.tempo_fleet?.[item.key] || tariffConfig.vehicles?.[item.key] || {};
                    const isItemRound = activeTab === 'outstation' && (outstationTripType === 'round' || !isVehicleEligibleForOneWay(item.key, item));
                    const itemMinDailyKm = getEffectiveOutstationMinDailyKm({
                      destMinDailyKm: resolvedDestination?.minDailyKm,
                      vehicleMinDailyKm: vConfig.min_km_per_day,
                      vehicleCategory: item.category,
                    });
                    const itemMinDropKm = activeTab === 'airport'
                      ? (currentBreakdown.minPackageKm || 0)
                      : (vConfig.min_drop_km || (item.category === 'tempo' || item.category === 'coach' ? 250 : 130));
                    const itemKmRuleLabel = isItemRound
                      ? `Min ${itemMinDailyKm} km/day`
                      : (itemMinDropKm > 0 ? `Min ${Math.round(itemMinDropKm)} km` : 'Highway Transfer');
                    const itemBagsLabel = item.bags ? `${item.bags} Bags` : (item.seats >= 12 ? '10+ Bags' : '2 Bags');
                    const itemFit = luggageCheckUsed
                      ? evaluateVehicleLuggageFit({
                          vehicle: item,
                          passengers: luggagePassengers,
                          bigBags: luggageBigBags,
                          mediumBags: luggageMediumBags,
                          smallBags: luggageSmallBags,
                          hasExtraItems: luggageHasExtraItems,
                          needNonCngSedan,
                          needRoofCarrier,
                        })
                      : null;
                    const itemFitPillClass = itemFit
                      ? itemFit.status === 'comfortable'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : itemFit.status === 'tight'
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      : '';
                    return (
                      <button
                        key={item.key}
                        type="button"
                        data-selected-vehicle={isSelected ? 'true' : undefined}
                        onClick={() => {
                          setSelectedVehicleKey(item.key);
                          if (outstationTripType === 'oneway' && !isVehicleEligibleForOneWay(item.key, item)) {
                            setOutstationTripType('round');
                          }
                        }}
                        className={`group relative flex items-center gap-2.5 sm:gap-3 px-3 py-2.5 rounded-m3-md border shrink-0 snap-start transition-all cursor-pointer min-h-[84px] sm:min-h-[96px] active:scale-95 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/90 dark:bg-blue-950/60 shadow-m3-0 ring-1 ring-blue-600/30'
                            : itemFit?.status === 'upgrade'
                              ? 'border-m3-outline-variant/60 dark:border-m3-outline-variant/40 bg-slate-50/70 dark:bg-slate-900/40 opacity-60 hover:opacity-100'
                              : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/50 bg-white dark:bg-m3-surface hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-28 sm:w-32 h-16 sm:h-20 object-contain shrink-0 transition-transform group-hover:scale-105"
                          loading="lazy"
                          width={getFleetImageDimensions(item.image, 128).width}
                          height={getFleetImageDimensions(item.image, 128).height}
                        />
                        <div className="flex flex-col justify-center gap-0.5 text-left leading-tight pr-2">
                          <div className={`text-xs sm:text-[13px] font-bold whitespace-nowrap ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-800 dark:text-gray-200'}`}>
                            {item.name}
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
                            {item.seats} Seats • {itemBagsLabel}
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                            {itemKmRuleLabel}
                          </div>
                          {itemFit && (
                            <div className="mt-0.5">
                              <span className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${itemFitPillClass}`}>
                                {itemFit.shortBadge || itemFit.badge}
                              </span>
                            </div>
                          )}
                        </div>
                        {isSelected && (
                          <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <LuggageFitHelper
                  selectedVehicle={selectedVehicle}
                  passengers={luggagePassengers}
                  setPassengers={setLuggagePassengers}
                  bigBags={luggageBigBags}
                  setBigBags={setLuggageBigBags}
                  mediumBags={luggageMediumBags}
                  setMediumBags={setLuggageMediumBags}
                  smallBags={luggageSmallBags}
                  setSmallBags={setLuggageSmallBags}
                  hasExtraItems={luggageHasExtraItems}
                  setHasExtraItems={setLuggageHasExtraItems}
                  needNonCngSedan={needNonCngSedan}
                  setNeedNonCngSedan={setNeedNonCngSedan}
                  needRoofCarrier={needRoofCarrier}
                  setNeedRoofCarrier={setNeedRoofCarrier}
                  luggageCheckUsed={luggageCheckUsed}
                  setLuggageCheckUsed={setLuggageCheckUsed}
                  availableVehicles={activeVehicleList}
                  onSelectSuggestedVehicle={(nextKey) => {
                    const matched = findVehicleMeta(nextKey);
                    if (matched) {
                      setSelectedVehicleKey(matched.key);
                      if (outstationTripType === 'oneway' && !isVehicleEligibleForOneWay(matched.key, matched)) {
                        setOutstationTripType('round');
                      }
                    }
                  }}
                />
              </div>

              {/* STEP 2: Bill Receipt (Outstation multi-day / per-km math) */}
              <div className="p-3 rounded-m3-lg border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 space-y-1.5 bg-white dark:bg-m3-surface-container-low shadow-m3-0">
                <div className="space-y-1 text-xs sm:text-sm text-slate-700 dark:text-gray-300">
                  {currentBreakdown.minPackageKm ? (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.remainingKm > 0 ? currentBreakdown.kmCost : (currentBreakdown.minPackageCost ?? currentBreakdown.kmCost))} />
                      <meta itemProp="unitCode" content="KMT" />
                      <span itemProp="name">
                        {currentBreakdown.remainingKm > 0
                          ? `Base Fare (${Math.round(currentBreakdown.billedKm)} km × ₹${currentBreakdown.ratePerKm || 14}/km)`
                          : `Base Fare (${Math.round(currentBreakdown.minPackageKm)} km × ₹${currentBreakdown.ratePerKm || 14}/km)`}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        ₹{(currentBreakdown.remainingKm > 0 ? currentBreakdown.kmCost : (currentBreakdown.minPackageCost ?? currentBreakdown.kmCost))?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ) : (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.kmCost || 0)} />
                      <meta itemProp="unitCode" content="KMT" />
                      <span itemProp="name">Base Fare ({currentBreakdown.billedKm ? `${Math.round(currentBreakdown.billedKm)} km @ ₹${currentBreakdown.ratePerKm || 14}/km` : 'Hire'})</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        ₹{currentBreakdown.kmCost?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {currentBreakdown.driverBata > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.driverBata)} />
                      <meta itemProp="unitCode" content="DAY" />
                      <span itemProp="name">Driver Bata ({activeTab === 'outstation' && outstationTripType === 'round' ? `${outstationDays} Day${outstationDays > 1 ? 's' : ''}` : '1 Day'})</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        ₹{currentBreakdown.driverBata?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {currentBreakdown.tollResult?.verified && (currentBreakdown.includedToll > 0 || (currentBreakdown.tollIsExtraEstimate && currentBreakdown.tollResult?.exactToll > 0)) ? (
                    renderVerifiedTollRow(true)
                  ) : currentBreakdown.tollResult?.verified && currentBreakdown.tollResult?.plazaCount === 0 ? (
                    <div className="flex justify-between items-center py-0.5">
                      <span>Tolls (FASTag)</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        ₹0 (No toll plazas)
                      </span>
                    </div>
                  ) : (activeTab === 'outstation' || Boolean(currentBreakdown.ratePerKm)) && (
                    <div className="flex justify-between items-center py-0.5">
                      <span>Tolls (FASTag)</span>
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        Extra as per actual
                      </span>
                    </div>
                  )}

                  {renderStatePermitRow()}

                  {(activeTab === 'airport' || activeTab === 'outstation') && currentBreakdown.airportParking > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.airportParking)} />
                      <link itemProp="url" href={currentBreakdown.airportParkingSourceUrl || OFFICIAL_MAA_MLCP_URL} />
                      <span className="inline-flex items-center gap-1.5 flex-wrap">
                        <span itemProp="name">
                          AAI Airport Parking / FASTag (est., actuals)
                        </span>
                        <a
                          href={currentBreakdown.airportParkingSourceUrl || OFFICIAL_MAA_MLCP_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                          title="Verify official AAI Chennai Airport MLCP parking rates"
                        >
                          <span>AAI Tariff</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        ₹{currentBreakdown.airportParking?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {activeTab === 'airport' && airportDirection === 'to_airport' && currentBreakdown.airportParking === 0 && (
                    <div className="flex justify-between items-center py-0.5">
                      <span>Airport Entry / Parking (Drop)</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        ₹0 (No airport toll)
                      </span>
                    </div>
                  )}

                  {(currentBreakdown.routeLabel || currentBreakdown.entryCheckpost) && (showTollBreakdown || (Array.isArray(currentBreakdown.routeAlternatives) && currentBreakdown.routeAlternatives.length > 1) || !(currentBreakdown.tollResult?.verified && (currentBreakdown.includedToll > 0 || (currentBreakdown.tollIsExtraEstimate && currentBreakdown.tollResult?.exactToll > 0)))) && (
                    <div className="text-[11px] text-slate-600 dark:text-gray-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 rounded-lg px-2.5 py-1.5 mt-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        {currentBreakdown.routeLabel && (
                          <span className="font-medium">Route: {currentBreakdown.routeLabel}</span>
                        )}
                        {currentBreakdown.entryCheckpost && (
                          <span className="font-semibold text-blue-700 dark:text-blue-300">
                            Checkpost: {currentBreakdown.entryCheckpost}
                          </span>
                        )}
                      </div>
                      {Array.isArray(currentBreakdown.routeAlternatives) && currentBreakdown.routeAlternatives.length > 1 && (
                        <details className="pt-0.5">
                          <summary className="cursor-pointer font-semibold text-blue-600 dark:text-blue-400 select-none">
                            Compare {currentBreakdown.routeAlternatives.length} available routes
                          </summary>
                          <div className="mt-1.5 space-y-1 border-t border-slate-200 dark:border-slate-700 pt-1.5">
                            {currentBreakdown.routeAlternatives.map((alt, idx) => {
                              const isSelected = idx === selectedRouteIndex;
                              const isHeavyAlt = ['tempo', 'coach'].includes(selectedVehicle?.category) || Number(selectedVehicle?.seats || 4) >= 12;
                              const altDurStr = formatRealisticLegDuration(alt.durationMinutes, alt.oneWayKm, isHeavyAlt);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setSelectedRouteIndex(idx)}
                                  className={`w-full text-left flex flex-wrap justify-between items-center gap-1 text-[10.5px] px-2 py-1 rounded transition-colors ${
                                    isSelected
                                      ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-900 dark:text-blue-200 font-semibold border border-blue-200 dark:border-blue-700'
                                      : 'hover:bg-slate-100 dark:hover:bg-slate-700/50 text-slate-700 dark:text-gray-300'
                                  }`}
                                >
                                  <span>
                                    {isSelected ? '● ' : '○ '}{alt.routeLabel} ({alt.oneWayKm} km • {altDurStr} • {alt.plazaCount} plazas)
                                  </span>
                                  <span className="font-medium">
                                    {alt.entryCheckpost
                                      ? `${(alt.crossesStates || []).filter((s) => s !== 'TN').join('/') || 'Border'} Checkpost: ${alt.entryCheckpost}`
                                      : 'Same-State Route'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </details>
                      )}
                    </div>
                  )}

                  {currentBreakdown.hillCharge > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.hillCharge)} />
                      <span itemProp="name">Hill / Ghat Charges</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        ₹{currentBreakdown.hillCharge?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {currentBreakdown.isHillStation && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 rounded-lg px-2.5 py-1.5 mt-1">
                      Note: AC will be switched off during steep uphill ghat climbs to protect the engine.
                    </div>
                  )}

                  {needGst && currentBreakdown.gstAmount > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5 text-blue-700 dark:text-blue-400 font-medium"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(currentBreakdown.gstAmount)} />
                      <span itemProp="name">GST Tax (5% ITC Invoice)</span>
                      <span className="font-bold">
                        +₹{currentBreakdown.gstAmount?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {/* GST Tax Invoice Option Toggle */}
                  <div className="pt-2 pb-1 border-t border-dashed border-m3-outline-variant/70 dark:border-m3-outline-variant/50">
                    <label className="flex items-center gap-2.5 cursor-pointer group select-none">
                      <input
                        type="checkbox"
                        checked={needGst}
                        onChange={(e) => setNeedGst(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600 dark:bg-m3-surface cursor-pointer"
                      />
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-gray-200 group-hover:text-blue-600 transition-colors">
                        Need GST Invoice (+5%)
                      </span>
                    </label>

                    {needGst && (
                      <div className="mt-2 pl-6.5 pr-0.5 animate-fadeIn">
                        <input
                          type="text"
                          value={companyGstin}
                          onChange={(e) => setCompanyGstin(e.target.value)}
                          placeholder="Company Name / GSTIN (Optional)"
                          className="w-full text-xs px-2.5 py-1.5 rounded-m3-md border border-m3-outline-variant/80 dark:border-m3-outline-variant/50 bg-slate-50 dark:bg-m3-surface text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    )}
                  </div>

                  {/* Solid Total Line */}
                  <div className="pt-2.5 border-t border-m3-outline-variant/80 dark:border-m3-outline-variant/60 flex justify-between items-baseline">
                    <div>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                        {activeTab === 'airport' && (!currentBreakdown.ratePerKm || currentBreakdown.tollResult?.verified)
                          ? 'Total Fare'
                          : 'Estimated Total'}
                      </span>
                      {needGst && (
                        <span className="text-[10px] text-slate-500 dark:text-gray-400">
                          Includes 5% GST
                        </span>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white font-heading block">
                        ₹{currentBreakdown.totalFare.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-0.5 block">
                        {activeTab === 'airport'
                          ? currentBreakdown.ratePerKm && !currentBreakdown.tollResult?.verified
                            ? currentBreakdown.airportParking > 0
                              ? 'Highway tolls as per actual'
                              : 'Highway tolls as per actual • Free departure drop'
                            : currentBreakdown.airportParking > 0
                              ? 'All-inclusive • No extras'
                              : 'All-inclusive • Free departure drop'
                          : currentBreakdown.tollResult?.verified
                            ? '+ Parking as per actual'
                            : '+ Toll & Parking as per actual slip'}
                      </span>
                    </div>
                  </div>

                  {/* Transparent Extra Usage, Refundable Advance & Razorpay EMI (above CTA) */}
                  {renderReceiptTermsRows({
                    showExtraUsage: true,
                    isLocalPkg: false,
                  })}
                </div>
              </div>

              {/* STEP 3: Primary Action CTA + Single Clean Secondary Link */}
              {renderPrimaryCtaBlock('Confirm on WhatsApp')}
            </>
          )}
        </div>
        );
      })()}

      {mapPickerState.open && (
        <LocationPicker
          isOpen={mapPickerState.open}
          onClose={() => setMapPickerState((prev) => ({ ...prev, open: false }))}
          onConfirm={(pickedAddr, pickedCoords) => {
            const clean = pickedAddr ? pickedAddr.trim() : '';
            const target = mapPickerState.target;
            if (clean) {
              if (target === 'pickup' || target === 'local-pickup') {
                hasUserModifiedFormRef.current = true;
                setOutstationPickup(clean);
                setOriginCoords(pickedCoords || null);
                setValidationError('');
                if (
                  target === 'pickup' &&
                  activeTab === 'outstation' &&
                  !hideDestination &&
                  !effectiveLockDestination &&
                  !(outstationDrop || '').trim()
                ) {
                  focusFieldSafely(dropInputRef, {
                    allowTouchKeyboard: false,
                    fieldKey: 'drop',
                    announce: 'Pickup location set. Enter your destination.',
                  });
                } else if (target === 'local-pickup' && activeTab === 'local' && !localPackageKey) {
                  focusFieldSafely(localPackageFirstBtnRef, {
                    allowTouchKeyboard: false,
                    fieldKey: 'local-package',
                    announce: 'Pickup location set. Choose an hourly package.',
                  });
                }
              } else if (target === 'drop') {
                setDestCoords(pickedCoords || null);
                handleDestinationSelect(clean);
                if (!(outstationPickup || '').trim()) {
                  focusFieldSafely(pickupInputRef, {
                    allowTouchKeyboard: false,
                    fieldKey: 'pickup',
                    announce: 'Destination set. Enter your pickup location.',
                  });
                }
              } else if (target && typeof target === 'object' && target.type === 'stop') {
                hasUserModifiedFormRef.current = true;
                setExtraStops((prev) =>
                  prev.map((s) => (s.id === target.id ? { ...s, text: clean, coords: pickedCoords || null } : s))
                );
                setValidationError('');
              } else if (target === 'airport-dest') {
                setAirportDropAddress(clean);
                setAirportCoords(pickedCoords || null);
                setResolvedAirportDistance({ resolved: false, oneWayKm: null, totalGarageLoopKm: null, plazas: [], verified: false, source: 'none' });
                setValidationError('');
              }
            }
            setMapPickerState({ open: false, target: null, initialAddress: '' });
          }}
          type={
            mapPickerState.target === 'pickup' ||
            mapPickerState.target === 'local-pickup' ||
            (mapPickerState.target === 'airport-dest' && airportDirection === 'to_airport')
              ? 'pickup'
              : 'drop'
          }
          initialAddress={mapPickerState.initialAddress}
        />
      )}
    </div>
  );
}
