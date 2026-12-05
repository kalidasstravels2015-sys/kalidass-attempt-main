import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  Car, 
  Clock, 
  Plane, 
  MapPin, 
  Calendar, 
  Users, 
  Phone, 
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
  Wallet
} from 'lucide-react';
import WhatsAppIcon from './react/WhatsAppIcon.jsx';
import GeminiIcon from './react/GeminiIcon.jsx';
import { buildWhatsAppUrl, WHATSAPP_CONFIG } from '../utils/whatsapp';
import tariffConfig from '../data/tariff_config.json';
import { peekNextQuotationId, getNextQuotationId, getFormattedDateCode, formatWhatsAppRefId } from '../utils/sequenceGenerator';
import { loadGoogleMaps } from '../lib/googleMapsLoader';
import { getFleetImageDimensions } from '../utils/vehicleMetadata';
import { formatPickedPlaceName, formatRouteEndpoint } from '../utils/placeFormatter';
import {
  KNOWN_DESTINATIONS,
  ROUTE_REALISTIC_HOURS,
  computeRoundTripPackageKm,
  resolveExactRouteDistance,
  calculateExactRouteToll,
  matchKnownDestination,
  resolveEffectivePermitState,
  isChennaiOrigin,
  isVehicleEligibleForOneWay
} from '../utils/routeDistanceAndToll';
import { getEffectiveOutstationMinDailyKm } from '../utils/outstationFareHelper';
import { getHillChargeForRoute, detectDestinationStateCode, getStatePermitBreakdown } from '../utils/masterTariff';
import { buildBookingRateSummarySchema } from '../utils/bookingRateSchema';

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

function getMinReturnDateTime(pickupIso, destKeyOrName, roundTripKm, minDays = 1) {
  if (!pickupIso) return '';
  const d = new Date(pickupIso);
  if (isNaN(d.getTime())) return '';
  
  const key = (destKeyOrName || '').toLowerCase().trim();
  let minHours = 8;
  for (const [k, hrs] of Object.entries(ROUTE_REALISTIC_HOURS)) {
    if (key.includes(k)) {
      minHours = hrs;
      break;
    }
  }
  if (minHours === 8 && roundTripKm) {
    minHours = Math.max(8, Math.round(roundTripKm / 35));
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
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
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

// 5 Standard city packages
const LOCAL_PACKAGES = [
  { key: 'local_4hr_pkg', hours: 4, km: 40, label: '4 Hrs / 40 KM' },
  { key: 'local_5hr_pkg', hours: 5, km: 50, label: '5 Hrs / 50 KM (Half Day)' },
  { key: 'local_8hr_pkg', hours: 8, km: 80, label: '8 Hrs / 80 KM (Full Day)' },
  { key: 'local_10hr_pkg', hours: 10, km: 100, label: '10 Hrs / 100 KM' },
  { key: 'local_12hr_pkg', hours: 12, km: 120, label: '12 Hrs / 120 KM (Extended Day)' }
];

// Chennai Airport Zones
const AIRPORT_ZONES = [
  { key: 'south', label: 'South Chennai (Medavakkam, Tambaram, Guindy, Velachery)', sedan: 650, km: 15 },
  { key: 'central', label: 'Central Chennai (T. Nagar, Anna Nagar, Egmore, Adyar)', sedan: 950, km: 22 },
  { key: 'north_west', label: 'North / West Chennai (Ambattur, Avadi, Madhavaram)', sedan: 1150, km: 32 },
  { key: 'omr', label: 'OMR IT Corridor (Perungudi, Thoraipakkam, Siruseri)', sedan: 1250, km: 30 },
  { key: 'ecr', label: 'ECR Coastal (Akkarai, Injambakkam, Mahabalipuram)', sedan: 1400, km: 40 }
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
    airportMultiplier: 1.0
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
    airportMultiplier: 1.5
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
    airportMultiplier: 1.65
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
    airportMultiplier: 1.8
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
    airportMultiplier: 2.0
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
    airportMultiplier: 2.8,
    airportMinFare: 2400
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
    airportMultiplier: 4.5,
    airportMinFare: 4500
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
    airportMultiplier: 3.0,
    airportMinFare: 2600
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
    airportMultiplier: 3.2,
    airportMinFare: 2800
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
    airportMultiplier: 3.6,
    airportMinFare: 3200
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
    airportMultiplier: 4.2,
    airportMinFare: 4000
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
    airportMultiplier: 2.8,
    airportMinFare: 2400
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
    airportMultiplier: 4.5,
    airportMinFare: 4500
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
    airportMultiplier: 3.0,
    airportMinFare: 2600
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
    airportMultiplier: 3.2,
    airportMinFare: 2800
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
    airportMultiplier: 3.6,
    airportMinFare: 3200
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
    airportMultiplier: 4.2,
    airportMinFare: 4000
  }
];

// Helper to resolve destination from slug, title, or initialDrop
function resolveInitialDestination(drop, prefillDest, slug, sTitle) {
  if (drop && typeof drop === 'string' && drop.trim()) return drop.trim();
  if (prefillDest && typeof prefillDest === 'string' && prefillDest.trim()) return prefillDest.trim();
  
  const text = `${slug || ''} ${sTitle || ''}`.toLowerCase();
  if (text.includes('tirupati') || text.includes('balaji')) return 'Tirupati';
  if (text.includes('tirumala')) return 'Tirumala';
  if (text.includes('pondicherry') || text.includes('puducherry') || text.includes('auroville')) return 'Pondicherry';
  if (text.includes('thiruvannamalai') || text.includes('tiruvannamalai') || text.includes('girivalam')) return 'Thiruvannamalai';
  if (text.includes('kanchipuram') || text.includes('kanchi') || text.includes('kanchee') || text.includes('kancheepuram') || text.includes('kanchepuram') || text.includes('kanjipuram') || text.includes('kanji') || text.includes('kanhipuram')) return 'Kanchipuram';
  if (text.includes('vellore')) return 'Vellore';
  if (text.includes('mahabalipuram') || text.includes('mamallapuram')) return 'Mahabalipuram';
  if (text.includes('chidambaram')) return 'Chidambaram';
  if (text.includes('kumbakonam') || text.includes('navagraha')) return 'Kumbakonam';
  if (text.includes('rameswaram') || text.includes('rameshwaram')) return 'Rameswaram';
  if (text.includes('sabarimala')) return 'Sabarimala';
  if (text.includes('tiruchendur')) return 'Tiruchendur';
  if (text.includes('thirukadaiyur')) return 'Thirukadaiyur Temple';
  if (text.includes('velankanni')) return 'Velankanni';
  if (text.includes('srikalahasti')) return 'Srikalahasti';
  if (text.includes('kanipakam')) return 'Kanipakam';
  if (text.includes('palani')) return 'Palani';
  if (text.includes('yelagiri')) return 'Yelagiri Hills';
  if (text.includes('yercaud')) return 'Yercaud';
  if (text.includes('hogenakkal')) return 'Hogenakkal';
  if (text.includes('kolli')) return 'Kolli Hills';
  if (text.includes('valparai')) return 'Valparai';
  if (text.includes('pollachi')) return 'Pollachi';
  if (text.includes('courtallam') || text.includes('kutralam')) return 'Courtallam';
  if (text.includes('wayanad')) return 'Wayanad';
  if (text.includes('thekkady')) return 'Thekkady';
  if (text.includes('alleppey') || text.includes('alappuzha')) return 'Alleppey';
  if (text.includes('kanyakumari')) return 'Kanyakumari';
  if (text.includes('thanjavur') || text.includes('tanjore')) return 'Thanjavur';
  if (text.includes('karaikudi')) return 'Karaikudi';
  if (text.includes('tirunelveli')) return 'Tirunelveli';
  if (text.includes('erode')) return 'Erode';
  if (text.includes('kochi') || text.includes('cochin')) return 'Kochi';
  if (text.includes('vijayawada')) return 'Vijayawada';
  if (text.includes('hyderabad')) return 'Hyderabad';
  if (text.includes('nellore')) return 'Nellore';
  if (text.includes('chennai city') || text.includes('one-day-chennai')) return 'Chennai Sightseeing';
  if (text.includes('bangalore') || text.includes('bengaluru')) return 'Bangalore';
  if (text.includes('mysore') || text.includes('mysuru')) return 'Mysore';
  if (text.includes('coimbatore')) return 'Coimbatore';
  if (text.includes('madurai')) return 'Madurai';
  if (text.includes('trichy') || text.includes('tiruchirappalli')) return 'Trichy';
  if (text.includes('salem')) return 'Salem';
  if (text.includes('ooty') || text.includes('udhagamandalam')) return 'Ooty';
  if (text.includes('kodaikanal')) return 'Kodaikanal';
  if (text.includes('munnar')) return 'Munnar';
  if (text.includes('coorg') || text.includes('madikeri')) return 'Coorg';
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
  initialLocalPackage = ''
}) {
  const [mounted, setMounted] = useState(false);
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

  // Hide global floating Call/WhatsApp buttons only while the rate summary card is visible in viewport
  useEffect(() => {
    const root = document.documentElement;
    if (viewMode !== 'results' || !summaryCardRef.current) {
      root.removeAttribute('data-rate-summary-visible');
      return;
    }

    const el = summaryCardRef.current;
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
  }, [viewMode]);

  // 3. Form State: Outstation & General
  // 3. Form State: Outstation & General (Strictly Round Trip)
  const [outstationTripType, setOutstationTripType] = useState('round');
  const [outstationPickup, setOutstationPickup] = useState(
    forceEmptyLocations
      ? ''
      : (initialPickup || prefill.pickupLocation || (!isValidIsoDateTime(prefill.pickup) && prefill.pickup) || (isTourService ? '' : 'Chennai, Tamil Nadu'))
  );
  const [outstationDrop, setOutstationDrop] = useState(
    detectedDestination || initialDrop || ''
  );
  
  // Resolve default days based on destination and package
  const minDaysForTrip = useMemo(() => {
    if (initialDays) return Number(initialDays);
    const raw = (outstationDrop || detectedDestination || initialDrop || '').toLowerCase().trim();
    for (const [key, dest] of Object.entries(KNOWN_DESTINATIONS)) {
      if (raw.includes(key)) return dest.defaultDays || 1;
    }
    return prefill.days ? Number(prefill.days) : 1;
  }, [outstationDrop, detectedDestination, initialDrop, prefill.days, initialDays]);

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
    for (const [key, dest] of Object.entries(KNOWN_DESTINATIONS)) {
      if (raw.includes(key)) {
        initDays = Math.max(initDays, dest.defaultDays || 1);
        break;
      }
    }
    return getDefaultReturnDateTime(defPickup, initDays);
  });

  // Ensure client-side clock syncs default dates if SSR build timestamp is in the past
  useEffect(() => {
    setMinPickupDateTime(getNowIsoString());
    setPickupDateTime((prev) => {
      if (!isValidIsoDateTime(prev) || new Date(prev).getTime() < Date.now() - 5 * 60 * 1000) {
        const freshPickup = getDefaultPickupDateTime();
        setReturnDateTime((prevRet) => {
          if (!isValidIsoDateTime(prevRet) || new Date(prevRet).getTime() <= new Date(freshPickup).getTime()) {
            return getDefaultReturnDateTime(freshPickup, minDaysForTrip || 1);
          }
          return prevRet;
        });
        return freshPickup;
      }
      return prev;
    });
  }, [minDaysForTrip]);

  const [clampedNotice, setClampedNotice] = useState('');

  // 4. Form State: Local Rental
  const [localPackageKey, setLocalPackageKey] = useState(prefill.package || initialLocalPackage || 'local_4hr_pkg');

  // 5. Form State: Airport
  const [airportDirection, setAirportDirection] = useState('from_airport'); // 'from_airport' | 'to_airport'
  const [airportDropAddress, setAirportDropAddress] = useState(initialDrop || prefill.destination || '');
  const [flightNumber, setFlightNumber] = useState('');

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
    if (v.includes('crysta') || slug.includes('crysta')) return 'Innova Crysta';
    if (v.includes('innova') || slug.includes('innova')) return 'Innova';
    return 'Swift Dzire';
  }, [initialVehicle, prefill.vehicle, serviceSlug, isTempoOnly]);

  const [selectedVehicleKey, setSelectedVehicleKey] = useState(defaultVehicleKey);

  // 7. GST Invoice Preference
  const [needGst, setNeedGst] = useState(false);
  const [companyGstin, setCompanyGstin] = useState('');

  useEffect(() => {
    setSelectedVehicleKey(defaultVehicleKey);
  }, [defaultVehicleKey]);

  // Listen to custom booking events from vehicle showcase cards or package cards
  useEffect(() => {
    const handleSelectVehicle = (e) => {
      const v = e?.detail?.vehicle || e?.detail?.vehicleId;
      if (v) {
        const found = findVehicleMeta(v);
        if (found) {
          setSelectedVehicleKey(found.key);
        }
      }
    };

    const handleSelectPackage = (e) => {
      const { destination, days, vehicle, tab } = e?.detail || {};
      if (destination) setOutstationDrop(destination);
      if (days) setOutstationDays(Number(days) || 1);
      if (tab === 'round' || tab === 'oneway') {
        setActiveTab('outstation');
        setOutstationTripType(tab);
      }
      if (vehicle) {
        const found = findVehicleMeta(vehicle);
        if (found) setSelectedVehicleKey(found.key);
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
        }
      }

      if (pkgParam) {
        if (pkgParam.includes('4hr') || pkgParam === '4' || pkgParam === '40') setLocalPackageKey('local_4hr_pkg');
        else if (pkgParam.includes('5hr') || pkgParam === '5' || pkgParam === '50') setLocalPackageKey('local_5hr_pkg');
        else if (pkgParam.includes('8hr') || pkgParam === '8' || pkgParam === '80') setLocalPackageKey('local_8hr_pkg');
        else if (pkgParam.includes('10hr') || pkgParam === '10' || pkgParam === '100') setLocalPackageKey('local_10hr_pkg');
        else if (pkgParam.includes('12hr') || pkgParam === '12' || pkgParam === '120') setLocalPackageKey('local_12hr_pkg');
        else setLocalPackageKey(pkgParam);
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

      if (autoView || (tabParam === 'local' && (vehicleParam || pkgParam)) || (tabParam === 'outstation' && destParam)) {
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
  const airportLocationInputRef = useRef(null);
  const returnInputRef = useRef(null);
  const vehicleScrollerRef = useRef(null);
  const [validationError, setValidationError] = useState('');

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
      setOutstationPickup(addr);
      setOriginCoords(coords);
      setValidationError('');
    });
    attach(dropInputRef, (addr, coords) => {
      setOutstationDrop(addr);
      setDestCoords(coords);
      setValidationError('');
    });
    attach(localPickupInputRef, (addr) => {
      setOutstationPickup(addr);
      setValidationError('');
    });
    attach(airportLocationInputRef, (addr, coords) => {
      setAirportDropAddress(addr);
      setAirportCoords(coords);
      setValidationError('');
    });
  }, []);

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
  }, [viewMode, activeTab, airportDirection, initAutocomplete]);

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
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [showTollBreakdown, setShowTollBreakdown] = useState(false);
  const [showPermitBreakdown, setShowPermitBreakdown] = useState(false);

  const renderStatePermitRow = () => {
    if (!currentBreakdown?.isInterstate || !(currentBreakdown?.statePermit > 0)) return null;
    const pb = currentBreakdown.permitBreakdown;
    const bd = pb?.breakdown;
    const taxModeLabel = pb?.taxMode === 'DAYS'
      ? `Daily × ${pb.multiplier} Day${pb.multiplier > 1 ? 's' : ''}`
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
            <span>State Entry Tax ({currentBreakdown.stateCode})</span>
            <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
              {bd?.verified ? 'Why?' : ''} {showPermitBreakdown ? '▲' : '▼'}
            </span>
          </span>
          <span className="font-bold text-slate-900 dark:text-white">
            ₹{currentBreakdown.statePermit?.toLocaleString('en-IN')}
          </span>
        </button>
        {showPermitBreakdown && pb && (
          <div className="mt-1.5 rounded-lg border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/60 dark:bg-slate-800/80 px-2.5 py-2 text-[11px] space-y-1">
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
              </div>
            ) : (
              <div className="text-[10px] text-slate-600 dark:text-slate-300 border-t border-blue-200/50 dark:border-slate-700/60 pt-1">
                {pb.statutoryBasis || pb.authority}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderVerifiedTollRow = (showReturnRule = false) => {
    const tollResult = currentBreakdown?.tollResult;
    if (!tollResult?.verified || !(currentBreakdown?.includedToll > 0)) return null;
    const labelText = showReturnRule
      ? `Tolls (${tollResult.plazaCount} ${tollResult.plazaCount === 1 ? 'Plaza' : 'Plazas'} • ${tollResult.returnRule})`
      : `Tolls (${tollResult.plazaCount} ${tollResult.plazaCount === 1 ? 'Plaza' : 'Plazas'})`;

    return (
      <div
        className="py-0.5"
        itemProp="priceSpecification"
        itemScope
        itemType="https://schema.org/UnitPriceSpecification"
      >
        <meta itemProp="priceCurrency" content="INR" />
        <meta itemProp="price" content={String(currentBreakdown.includedToll)} />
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
          <span className={`font-bold text-slate-900 dark:text-white ${showReturnRule ? '' : 'font-mono'}`}>
            ₹{currentBreakdown.includedToll?.toLocaleString('en-IN')}
          </span>
        </button>
        {showTollBreakdown && Array.isArray(tollResult.plazaBreakdown) && tollResult.plazaBreakdown.length > 0 && (
          <div className="mt-1.5 rounded-lg border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/60 dark:bg-slate-800/80 px-2.5 py-2 text-[11px] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
              <span>{tollResult.tollClassLabel}</span>
              <span>{tollResult.returnRule}</span>
            </div>
            {tollResult.plazaBreakdown.map((plaza, idx) => (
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
            ))}
          </div>
        )}
      </div>
    );
  };
  const [resolvedAirportDistance, setResolvedAirportDistance] = useState({ oneWayKm: null, plazas: [], verified: false, source: 'none' });
  const [isResolvingRoute, setIsResolvingRoute] = useState(false);

  const MAA_AIRPORT_COORDS = { lat: 12.9941, lng: 80.1709 };

  useEffect(() => {
    if (activeTab !== 'outstation') return;
    const drop = (outstationDrop || '').trim();
    if (!drop && !(originCoords && destCoords)) {
      setResolvedRouteDistance({ oneWayKm: null, source: 'none' });
      return;
    }

    let cancelled = false;
    const currentKey = `${(outstationPickup || 'Chennai').trim().toLowerCase()}|${drop.toLowerCase()}`;
    const timer = setTimeout(async () => {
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
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, outstationPickup, outstationDrop, originCoords, destCoords]);

  useEffect(() => {
    if (activeTab !== 'airport') return;
    const addr = (airportDropAddress || '').trim();
    if (!addr && !airportCoords) {
      setResolvedAirportDistance({ oneWayKm: null, plazas: [], verified: false, source: 'none' });
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await resolveExactRouteDistance({
        originText: 'Chennai Airport (MAA)',
        destText: addr,
        originCoords: MAA_AIRPORT_COORDS,
        destCoords: airportCoords,
      });
      if (!cancelled && result) {
        setResolvedAirportDistance(result);
        setSelectedRouteIndex(0);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, airportDropAddress, airportCoords]);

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
  }, [outstationPickup, outstationDrop, outstationDays, shortenPlaceName, effectiveRouteDistance]);

  // Check if drop location entered for outstation is actually within Chennai (only when pickup is also in Chennai)
  const isDropInChennai = useMemo(() => {
    if (!outstationDrop || activeTab !== 'outstation') return false;
    if (!isChennaiOrigin(outstationPickup)) return false;
    const raw = outstationDrop.toLowerCase().trim();
    for (const key of Object.keys(KNOWN_DESTINATIONS)) {
      if (raw.includes(key)) return false;
    }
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
      'karur', 'namakkal', 'pudukkottai', 'karaikudi', 'sivakasi', 'virudhunagar'
    ];
    if (outstationCities.some(city => raw.includes(city))) return false;
    return CHENNAI_LOCAL_KEYWORDS.some(loc => raw.includes(loc));
  }, [outstationDrop, activeTab]);

  // Destination select / change handler
  const handleDestinationSelect = (destination) => {
    setOutstationDrop(destination);
    setValidationError('');

    const raw = (destination || '').toLowerCase().trim();
    let destMinDays = initialDays ? Number(initialDays) : 1;
    let foundDest = null;
    if (isChennaiOrigin(outstationPickup)) {
      for (const [key, dest] of Object.entries(KNOWN_DESTINATIONS)) {
        if (raw.includes(key)) {
          destMinDays = Math.max(destMinDays, dest.defaultDays || 1);
          foundDest = dest;
          break;
        }
      }
    }

    if (pickupDateTime && destMinDays > outstationDays) {
      const newReturn = getDefaultReturnDateTime(pickupDateTime, destMinDays);
      setReturnDateTime(newReturn);
      setOutstationDays(destMinDays);
      const destLabel = foundDest?.name || destination;
      setClampedNotice(
        `${destLabel} requires a minimum ${destMinDays}-day round trip. Return date set to ${formatDateTimeDisplay(newReturn)}.`
      );
    } else {
      setClampedNotice('');
    }
  };

  // Minimum realistic return date/time for outstation
  const minReturnDateTime = useMemo(() => {
    if (!pickupDateTime) return '';
    return getMinReturnDateTime(
      pickupDateTime,
      resolvedDestination.name || outstationDrop,
      resolvedDestination.roundTripKm,
      minDaysForTrip
    );
  }, [pickupDateTime, resolvedDestination, outstationDrop, minDaysForTrip]);

  // Handle pickup change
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

  // Handle pickup change and auto-shift return date
  const handlePickupChange = (val) => {
    setPickupDateTime(val);
    setValidationError('');
    setClampedNotice('');
    if (!val) return;

    const pDate = new Date(val);
    const now = new Date();
    if (pDate.getTime() < now.getTime() - 5 * 60 * 1000) {
      setValidationError('Pickup date & time cannot be in the past');
    }

    // Maintain current duration or destination minimum days (whichever is larger)
    const effectiveDays = Math.max(outstationDays || 1, minDaysForTrip || 1);
    const shiftedReturn = getDefaultReturnDateTime(val, effectiveDays);
    setReturnDateTime(shiftedReturn);
    setOutstationDays(effectiveDays);
  };

  // Handle return change and update duration with strict minimum clamping
  const handleReturnChange = (val) => {
    setValidationError('');
    if (!val) {
      setReturnDateTime('');
      setClampedNotice('');
      return;
    }

    const minReturn = getMinReturnDateTime(
      pickupDateTime,
      resolvedDestination.name || outstationDrop,
      resolvedDestination.roundTripKm,
      minDaysForTrip
    );

    // If user typed/picked a return earlier than allowed minimum
    if (minReturn && val < minReturn) {
      const clampedReturn = getDefaultReturnDateTime(pickupDateTime, minDaysForTrip);
      setReturnDateTime(clampedReturn);
      setOutstationDays(minDaysForTrip);
      const destName = resolvedDestination.name || outstationDrop || 'Outstation trip';
      const kmText = resolvedDestination.roundTripKm ? `~${resolvedDestination.roundTripKm.toLocaleString('en-IN')} km` : '';
      setClampedNotice(
        `${destName} ${kmText ? `(${kmText}) ` : ''}requires a minimum ${minDaysForTrip}-day round trip. Return date set to ${formatDateTimeDisplay(clampedReturn)}.`
      );
      return;
    }

    // Valid return date
    setClampedNotice('');
    setReturnDateTime(val);
    if (pickupDateTime) {
      const days = getDaysBetween(pickupDateTime, val);
      setOutstationDays(Math.max(minDaysForTrip, days));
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

    const advance = 500;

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

      if (isRound) {
        const pkgKm = computeRoundTripPackageKm(
          resolvedDestination.oneWayKm > 0 ? resolvedDestination.oneWayKm : 0,
          minDailyKm,
          outstationDays
        );
        const minPackageKm = pkgKm.minPackageKm;
        const billedKm = Math.max(pkgKm.billedKm, resolvedDestination.roundTripKm || 0);
        const remainingKm = Math.max(0, billedKm - minPackageKm);
        const minPackageCost = minPackageKm * ratePerKm;
        const remainingKmCost = remainingKm * ratePerKm;
        const kmCost = minPackageCost + remainingKmCost;
        const totalBata = outstationDays * bataPerDay;
        const tollResult = calculateExactRouteToll({
          plazas: effectiveRouteDistance?.plazas,
          verified: effectiveRouteDistance?.verified,
          destinationText: outstationDrop,
          originText: outstationPickup || 'Chennai',
          vehicleNameOrId: vKey,
          tripType: 'round',
          durationHours: tripDurationHours,
          days: outstationDays,
        });
        const includedToll = tollResult.verified ? tollResult.exactToll : 0;
        
        const stateCode = resolveEffectivePermitState(resolvedDestination.stateCode, effectiveRouteDistance);
        const isInterstate = Boolean(stateCode && stateCode !== 'TN');
        const vehicleCategory = vehicleMeta.category || 'sedan';
        const permitBreakdown = isInterstate ? getStatePermitBreakdown(stateCode, vehicleCategory, outstationTripType === 'round' ? outstationDays : 1, tariffConfig) : null;
        const statePermit = permitBreakdown?.statePermit || 0;
        const hillInfo = getHillChargeForRoute(
          outstationDrop || resolvedDestination.name,
          vKey,
          null,
          destCoords || effectiveRouteDistance?.destCoords || null,
          effectiveRouteDistance
        );
        const hillCharge = hillInfo.hillCharge || 0;
        const baseSubtotal = kmCost + totalBata + statePermit + includedToll + hillCharge;
        const taxableAmount = kmCost + totalBata + includedToll + hillCharge;
        const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
        const totalFare = baseSubtotal + gstAmount;

        const originName = formatRouteEndpoint(outstationPickup, 'Chennai');
        const destName = resolvedDestination.name || formatRouteEndpoint(outstationDrop, 'Outstation');

        return {
          billedKm,
          minPackageKm,
          remainingKm,
          minPackageCost,
          remainingKmCost,
          ratePerKm,
          extraKmRate: ratePerKm,
          kmCost,
          driverBata: totalBata,
          includedToll,
          tollResult,
          isInterstate,
          stateCode,
          statePermit,
          permitBreakdown,
          routeLabel: effectiveRouteDistance?.routeLabel || null,
          entryCheckpost: effectiveRouteDistance?.entryCheckpost || null,
          routeAlternatives: effectiveRouteDistance?.alternatives || [],
          hillCharge,
          isHillStation: hillInfo.isHillStation,
          hillAcPolicy: hillInfo.acPolicy,
          baseSubtotal,
          taxableAmount,
          gstAmount,
          totalFare,
          advance,
          originName,
          destName,
          tripTypeTag: `Round Trip (${outstationDays} Day${outstationDays > 1 ? 's' : ''})`,
          routeSummary: `${originName} ⇄ ${destName}`,
          tripSubtext: `Includes ${billedKm} km (${outstationDays} Day${outstationDays > 1 ? 's' : ''}) • Extra: ₹${ratePerKm}/km`,
          metaDateStr: formattedReturnDate
            ? `Pickup: ${formattedPickupDate}\nReturn: ${formattedReturnDate}\nRound Trip (${outstationDays} Day${outstationDays > 1 ? 's' : ''}) • ~${billedKm} km`
            : `Pickup: ${formattedPickupDate} • Round Trip • ~${billedKm} km`
        };
      } else {
        // One-Way Drop
        const minDropKm = vConfig.min_drop_km || (vehicleMeta.category === 'tempo' ? 250 : 130);
        const estimatedKm = resolvedDestination.oneWayKm || minDropKm;
        const minPackageKm = minDropKm;
        const billedKm = Math.max(estimatedKm, minDropKm);
        const remainingKm = Math.max(0, billedKm - minPackageKm);
        const minPackageCost = minPackageKm * ratePerKm;
        const remainingKmCost = remainingKm * ratePerKm;
        const kmCost = minPackageCost + remainingKmCost;
        const totalBata = bataPerDay;
        const tollResult = calculateExactRouteToll({
          plazas: effectiveRouteDistance?.plazas,
          verified: effectiveRouteDistance?.verified,
          destinationText: outstationDrop,
          originText: outstationPickup || 'Chennai',
          vehicleNameOrId: vKey,
          tripType: 'oneway',
          durationHours: 12,
          days: 1,
        });
        const includedToll = tollResult.verified ? tollResult.exactToll : 0;
        const stateCode = resolveEffectivePermitState(resolvedDestination.stateCode, effectiveRouteDistance);
        const isInterstate = Boolean(stateCode && stateCode !== 'TN');
        const vehicleCategory = vehicleMeta.category || 'sedan';
        const permitBreakdown = isInterstate ? getStatePermitBreakdown(stateCode, vehicleCategory, outstationTripType === 'round' ? outstationDays : 1, tariffConfig) : null;
        const statePermit = permitBreakdown?.statePermit || 0;
        const hillInfo = getHillChargeForRoute(
          outstationDrop || resolvedDestination.name,
          vKey,
          null,
          destCoords || effectiveRouteDistance?.destCoords || null,
          effectiveRouteDistance
        );
        const hillCharge = hillInfo.hillCharge || 0;
        const baseSubtotal = kmCost + totalBata + statePermit + includedToll + hillCharge;
        const taxableAmount = kmCost + totalBata + includedToll + hillCharge;
        const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
        const totalFare = baseSubtotal + gstAmount;

        const originName = formatRouteEndpoint(outstationPickup, 'Chennai');
        const destName = resolvedDestination.name || formatRouteEndpoint(outstationDrop, 'Outstation');

        return {
          billedKm,
          minPackageKm,
          remainingKm,
          minPackageCost,
          remainingKmCost,
          ratePerKm,
          extraKmRate: ratePerKm,
          kmCost,
          driverBata: totalBata,
          includedToll,
          tollResult,
          isInterstate,
          stateCode,
          statePermit,
          permitBreakdown,
          routeLabel: effectiveRouteDistance?.routeLabel || null,
          entryCheckpost: effectiveRouteDistance?.entryCheckpost || null,
          routeAlternatives: effectiveRouteDistance?.alternatives || [],
          hillCharge,
          isHillStation: hillInfo.isHillStation,
          hillAcPolicy: hillInfo.acPolicy,
          baseSubtotal,
          taxableAmount,
          gstAmount,
          totalFare,
          advance,
          originName,
          destName,
          tripTypeTag: 'One-Way Drop',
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
        ? `${localOrigin} • Chennai Local (${pkg.label})`
        : `Chennai Local (${pkg.label})`;

      return {
        billedKm: pkg.km,
        packageHours: pkg.hours,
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
        tripTypeTag: `Local Rental (${pkg.hours} Hrs / ${pkg.km} Km)`,
        routeSummary: localRouteSummary,
        tripSubtext: `Includes ${pkg.hours} Hrs / ${pkg.km} KM • Extra: ₹${extraKmRate}/km, ₹${extraHrRate}/hr`,
        metaDateStr: `Pickup: ${formattedPickupDate} • City Rental • ${pkg.label}`
      };
    } else {
      // Airport Tab — supports both Chennai City Flat Zones and any South India Outstation transfer
      const rawDest = (airportDropAddress || '').toLowerCase();
      const matchedOutstationKey = Object.keys(KNOWN_DESTINATIONS).find(k => rawDest.includes(k));
      const matchedOutstation = matchedOutstationKey ? KNOWN_DESTINATIONS[matchedOutstationKey] : null;
      const liveOneWayKm = Number(effectiveAirportDistance?.oneWayKm) || 0;
      const isOutstationAirport = (liveOneWayKm > 50) || Boolean(matchedOutstation);

      if (isOutstationAirport) {
        const effectiveOneWayKm = (liveOneWayKm > 0 && effectiveAirportDistance?.source !== 'known')
          ? liveOneWayKm
          : (matchedOutstation?.oneWayKm || liveOneWayKm);
        const minDropKm = vConfig.min_drop_km || (vehicleMeta.category === 'tempo' ? 250 : 130);
        const minPackageKm = minDropKm;
        const billedKm = Math.max(effectiveOneWayKm, minDropKm);
        const remainingKm = Math.max(0, billedKm - minPackageKm);
        // Airport outstation transfers cover empty return via a 1.5x round-trip per-km rate on actual one-way km
        const ratePerKm = vConfig.airport_outstation_rate || Math.round((vConfig.round_trip_rate || 14) * 1.5);
        const minPackageCost = minPackageKm * ratePerKm;
        const remainingKmCost = remainingKm * ratePerKm;
        const kmCost = minPackageCost + remainingKmCost;
        const driverBata = vConfig.driver_bata || 500;
        const tollResult = calculateExactRouteToll({
          plazas: effectiveAirportDistance?.plazas,
          verified: effectiveAirportDistance?.verified,
          destinationText: airportDropAddress || matchedOutstation?.name || '',
          originText: 'Chennai',
          vehicleNameOrId: vKey,
          tripType: 'oneway',
          durationHours: 12,
          days: 1,
        });
        const includedToll = tollResult.verified ? tollResult.exactToll : 0;
        const baseStateCode = matchedOutstation?.stateCode || detectDestinationStateCode(airportDropAddress || '', tariffConfig);
        const stateCode = resolveEffectivePermitState(baseStateCode, effectiveAirportDistance);
        const isInterstate = Boolean(stateCode && stateCode !== 'TN');
        const vehicleCategory = vehicleMeta.category || 'sedan';
        const permitBreakdown = isInterstate ? getStatePermitBreakdown(stateCode, vehicleCategory, 1, tariffConfig) : null;
        const statePermit = permitBreakdown?.statePermit || 0;
        const hillInfo = getHillChargeForRoute(
          airportDropAddress || matchedOutstation?.name || '',
          vKey,
          null,
          airportCoords || effectiveAirportDistance?.destCoords || null,
          effectiveAirportDistance
        );
        const hillCharge = hillInfo.hillCharge || 0;
        const baseSubtotal = kmCost + driverBata + statePermit + includedToll + hillCharge;
        const taxableAmount = kmCost + driverBata + includedToll + hillCharge;
        const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
        const totalFare = baseSubtotal + gstAmount;

        const isAirportPickup = airportDirection === 'from_airport' || airportDirection === 'pickup';
        const rawAirportFormatted = formatRouteEndpoint(airportDropAddress, '');
        const airportParts = rawAirportFormatted.split(',').map((s) => s.trim()).filter(Boolean);
        const resolvedPlaceName = (matchedOutstation && airportParts.length <= 1)
          ? matchedOutstation.name
          : (rawAirportFormatted || matchedOutstation?.name || 'Outstation');
        const originName = isAirportPickup ? 'Chennai Airport (MAA)' : resolvedPlaceName;
        const destName = isAirportPickup ? resolvedPlaceName : 'Chennai Airport (MAA)';

        return {
          billedKm,
          minPackageKm,
          remainingKm,
          minPackageCost,
          remainingKmCost,
          ratePerKm,
          extraKmRate: ratePerKm,
          kmCost,
          driverBata,
          includedToll,
          tollResult,
          hillCharge,
          isHillStation: hillInfo.isHillStation,
          isInterstate,
          stateCode,
          statePermit,
          permitBreakdown,
          routeLabel: effectiveAirportDistance?.routeLabel || null,
          entryCheckpost: effectiveAirportDistance?.entryCheckpost || null,
          routeAlternatives: effectiveAirportDistance?.alternatives || [],
          baseSubtotal,
          taxableAmount,
          gstAmount,
          totalFare,
          advance,
          originName,
          destName,
          tripTypeTag: isAirportPickup ? 'Airport Pickup' : 'Airport Drop',
          routeSummary: `${originName} ➔ ${destName}`,
          tripSubtext: `Includes ${billedKm} km Airport Transfer • Extra: ₹${ratePerKm}/km`,
          metaDateStr: `Pickup: ${formattedPickupDate} • ${isAirportPickup ? 'Airport Pickup' : 'Airport Drop'} • ~${billedKm} km`
        };
      } else {
        // City Airport Flat Zone Transfer (Auto-resolve zone from address or live km)
        let matchedZone = null;
        const destLower = rawDest;
        if (destLower.includes('t. nagar') || destLower.includes('t nagar') || destLower.includes('anna nagar') || destLower.includes('egmore') || destLower.includes('adyar') || destLower.includes('mylapore') || destLower.includes('nungambakkam') || destLower.includes('central') || destLower.includes('triplicane') || destLower.includes('royapettah') || destLower.includes('kodambakkam') || destLower.includes('besant nagar')) {
          matchedZone = AIRPORT_ZONES.find(z => z.key === 'central') || AIRPORT_ZONES[1];
        } else if (destLower.includes('ambattur') || destLower.includes('avadi') || destLower.includes('madhavaram') || destLower.includes('red hills') || destLower.includes('kolathur') || destLower.includes('porur') || destLower.includes('poonamallee')) {
          matchedZone = AIRPORT_ZONES.find(z => z.key === 'north_west') || AIRPORT_ZONES[2];
        } else if (destLower.includes('omr') || destLower.includes('perungudi') || destLower.includes('thoraipakkam') || destLower.includes('sholinganallur') || destLower.includes('siruseri') || destLower.includes('navalur')) {
          matchedZone = AIRPORT_ZONES.find(z => z.key === 'omr') || AIRPORT_ZONES[3];
        } else if (destLower.includes('ecr') || destLower.includes('injambakkam') || destLower.includes('neelankarai') || destLower.includes('akkarai') || destLower.includes('kovalam') || destLower.includes('mahabalipuram')) {
          matchedZone = AIRPORT_ZONES.find(z => z.key === 'ecr') || AIRPORT_ZONES[4];
        } else if (destLower.includes('medavakkam') || destLower.includes('tambaram') || destLower.includes('guindy') || destLower.includes('velachery') || destLower.includes('chromepet') || destLower.includes('pallavaram') || destLower.includes('alandur')) {
          matchedZone = AIRPORT_ZONES.find(z => z.key === 'south') || AIRPORT_ZONES[0];
        } else if (liveOneWayKm > 0) {
          if (liveOneWayKm <= 16) matchedZone = AIRPORT_ZONES[0];
          else if (liveOneWayKm <= 24) matchedZone = AIRPORT_ZONES[1];
          else if (liveOneWayKm <= 31) matchedZone = AIRPORT_ZONES[3];
          else if (liveOneWayKm <= 37) matchedZone = AIRPORT_ZONES[2];
          else matchedZone = AIRPORT_ZONES[4];
        }
        const zone = matchedZone || AIRPORT_ZONES[0];
        let fare = Math.round(zone.sedan * vehicleMeta.airportMultiplier);
        if (vehicleMeta.airportMinFare && fare < vehicleMeta.airportMinFare) {
          fare = vehicleMeta.airportMinFare;
        }
        const baseSubtotal = fare;
        const taxableAmount = fare;
        const gstAmount = needGst ? Math.round(taxableAmount * 0.05) : 0;
        const totalFare = baseSubtotal + gstAmount;

        const isAirportPickup = airportDirection === 'from_airport' || airportDirection === 'pickup';
        const cleanAddress = formatRouteEndpoint(airportDropAddress, 'Chennai Destination');

        const originName = isAirportPickup ? 'Chennai Airport (MAA)' : cleanAddress;
        const destName = isAirportPickup ? cleanAddress : 'Chennai Airport (MAA)';

        return {
          billedKm: zone.km,
          kmCost: fare,
          driverBata: 0,
          isInterstate: false,
          stateCode: 'TN',
          statePermit: 0,
          baseSubtotal,
          taxableAmount,
          gstAmount,
          totalFare,
          advance,
          originName,
          destName,
          tripTypeTag: isAirportPickup ? 'Airport Pickup' : 'Airport Drop',
          routeSummary: `${originName} ➔ ${destName}`,
          tripSubtext: `Fixed Flat Fare · Free Flight Delay Buffer`,
          metaDateStr: `Pickup: ${formattedPickupDate} • ${isAirportPickup ? 'Airport Pickup' : 'Airport Drop'}`
        };
      }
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
    outstationPickup,
    formattedPickupDate,
    formattedReturnDate,
    needGst
  ]);

  // Log calculation event silently for lead capture
  const logCalculationEvent = (vehicleName, fare, overrideQuoteId = null, eventStatus = 'Calculated (No WhatsApp)') => {
    try {
      const activeQuoteId = overrideQuoteId || quoteRefId;
      const payload = {
        calculatorEngine: 'Kalidass Unified Booking Engine',
        tripType: activeTab === 'outstation' ? (outstationTripType === 'round' ? 'Outstation Round Trip' : 'One-Way Drop') : activeTab,
        pickup: outstationPickup,
        drop: outstationDrop || (activeTab === 'local' ? 'Chennai Local' : activeTab === 'airport' ? 'Chennai Airport' : 'Outstation'),
        vehicle: vehicleName,
        distanceKm: currentBreakdown.billedKm || 'N/A',
        estimatedFare: fare,
        status: eventStatus,
        meta: {
          quoteRefId: activeQuoteId,
          tab: activeTab,
          days: outstationDays,
          pickupDate: formattedPickupDate,
          returnDate: (activeTab === 'outstation' && outstationTripType === 'round') ? formattedReturnDate : '',
          needGst
        }
      };
      if (typeof window !== 'undefined' && typeof window.trackSiteActivity === 'function') {
        window.trackSiteActivity(payload);
      } else {
        navigator.sendBeacon?.('/api/record-calculation', JSON.stringify(payload));
      }
    } catch (_) {}
  };

  // Dispatches booking intent to server & Google Sheets in the background while native <a> opens WhatsApp immediately
  const handleWhatsAppBookClick = (_e, vehicleName, fare) => {
    const usedQuoteId = quoteRefId;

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
      ? `\n• GST (5% ITC): +₹${currentBreakdown.gstAmount.toLocaleString('en-IN')}`
      : '';
    const gstinLine = needGst && companyGstin.trim()
      ? `\n• GSTIN: ${companyGstin.trim()}`
      : '';

    // Clean, line-by-line WhatsApp format matching Rate Summary
    if (isLocal) {
      const pkgHours = currentBreakdown.packageHours || 8;
      const pkgKm = currentBreakdown.billedKm || 80;
      const pickupTime = formattedPickupDate || 'As requested';

      return `Hi Kalidass Travels, please check cab availability:

*Chennai Local (${pkgHours} Hr / ${pkgKm} Km)*
• Pickup: ${pickupTime}
• Cab: ${selectedVehicle.name} AC

*Rate Summary*
• Package Fare: ₹${(currentBreakdown.kmCost || totalFareNum).toLocaleString('en-IN')}${gstLine}${gstinLine}

*Estimated Total: ${fareFormatted}*
+ Toll & Parking as per actual

*Over-limit (if exceeded):*
• Extra Distance: ₹${currentBreakdown.extraKmRate || 15}/km
• Extra Time: ₹${currentBreakdown.extraHrRate || 150}/hr

• Advance: ${advanceAmount} (on confirm)
• Balance: ${balanceAmount} (at trip end)

Ref: ${cleanRef}`;
    }

    if (isAirport) {
      const pickupTime = formattedPickupDate || 'As requested';
      const routeText = currentBreakdown.routeSummary || 'Airport Transfer';
      const isOutstationAirport = Boolean(currentBreakdown.ratePerKm);
      const hasVerifiedToll = Boolean(currentBreakdown.tollResult?.verified && currentBreakdown.includedToll > 0);
      const airportFareLines = isOutstationAirport
        ? [
            currentBreakdown.remainingKm > 0
              ? `• ${Math.round(currentBreakdown.billedKm)} km × ₹${currentBreakdown.ratePerKm}/km = ₹${(currentBreakdown.kmCost ?? 0).toLocaleString('en-IN')}`
              : `• Minimum ${Math.round(currentBreakdown.minPackageKm || currentBreakdown.billedKm)} km × ₹${currentBreakdown.ratePerKm}/km = ₹${(currentBreakdown.minPackageCost ?? currentBreakdown.kmCost ?? 0).toLocaleString('en-IN')}`,
            ...(currentBreakdown.driverBata > 0 ? [`• Driver Bata (1 Day) = ₹${currentBreakdown.driverBata.toLocaleString('en-IN')}`] : []),
            ...(hasVerifiedToll ? [`• Tolls (${currentBreakdown.tollResult.plazaCount} Plazas) = ₹${currentBreakdown.includedToll.toLocaleString('en-IN')}`] : []),
            ...(currentBreakdown.isInterstate && currentBreakdown.statePermit > 0 ? [`• State Entry Permit (${currentBreakdown.stateCode}) = ₹${currentBreakdown.statePermit.toLocaleString('en-IN')}`] : []),
          ].join('\n')
        : `• Transfer Fare = ₹${(currentBreakdown.kmCost || totalFareNum).toLocaleString('en-IN')}`;
      const airportExtrasLine = hasVerifiedToll
        ? '+ Airport Parking as per actual'
        : '+ Toll & Airport Parking as per actual';

      return `Hi Kalidass Travels, please check cab availability:

*${routeText}*
• Pickup: ${pickupTime}
• Cab: ${selectedVehicle.name} AC

*Rate Summary*
${airportFareLines}${gstLine}${gstinLine}

*Estimated Total: ${fareFormatted}*
${airportExtrasLine}

• Advance: ${advanceAmount} (on confirm)
• Balance: ${balanceAmount} (at trip end)

Ref: ${cleanRef}`;
    }

    // Outstation Trips (Round Trip or One-Way Drop)
    const isRound = outstationTripType === 'round';
    const billedKm = currentBreakdown.billedKm || 250;
    const ratePerKm = currentBreakdown.ratePerKm || currentBreakdown.extraKmRate || 14;
    const kmCost = currentBreakdown.kmCost || (billedKm * ratePerKm);
    const driverBata = currentBreakdown.driverBata || 500;
    const tripModeStr = isRound
      ? `Round Trip • ${outstationDays} Day${outstationDays > 1 ? 's' : ''}`
      : 'One-Way Drop';

    const returnLine = isRound && formattedReturnDate
      ? `\n• Return: ${formattedReturnDate}`
      : '';

    const permitLine = currentBreakdown.isInterstate && currentBreakdown.statePermit > 0
      ? `\n• State Entry Tax (${currentBreakdown.stateCode}): ₹${currentBreakdown.statePermit.toLocaleString('en-IN')}`
      : '';

    const hillLine = currentBreakdown.hillCharge > 0
      ? `\n• Hill / Ghat Charges: ₹${currentBreakdown.hillCharge.toLocaleString('en-IN')}`
      : '';

    const hillNote = currentBreakdown.isHillStation
      ? `\n_(Note: AC off during steep uphill ghat climbs)_`
      : '';

    const tollVerified = Boolean(currentBreakdown.tollResult?.verified && currentBreakdown.includedToll > 0);
    const tollBillingLine = tollVerified
      ? `\n• Tolls (${currentBreakdown.tollResult.plazaCount} Plazas): ₹${currentBreakdown.includedToll.toLocaleString('en-IN')}`
      : '';
    const extraLabel = tollVerified ? 'Parking' : 'Toll & Parking';

    const minPackageKm = currentBreakdown.minPackageKm || billedKm;
    const remainingKm = currentBreakdown.remainingKm || 0;
    const minPackageCost = currentBreakdown.minPackageCost ?? kmCost;
    const baseFareLines = remainingKm > 0
      ? `• ${Math.round(billedKm)} km × ₹${ratePerKm}/km = ₹${kmCost.toLocaleString('en-IN')}`
      : `• Minimum ${Math.round(minPackageKm)} km × ₹${ratePerKm}/km = ₹${minPackageCost.toLocaleString('en-IN')}`;

    return `Hi Kalidass Travels, please check cab availability:

*${currentBreakdown.routeSummary || 'Outstation Trip'}*
${tripModeStr}
• Pickup: ${formattedPickupDate || 'As requested'}${returnLine}
• Cab: ${selectedVehicle.name} AC

*Rate Summary*
${baseFareLines}
• Driver Bata (${isRound ? `${outstationDays} Day${outstationDays > 1 ? 's' : ''}` : '1 Day'}): ₹${driverBata.toLocaleString('en-IN')}${tollBillingLine}${permitLine}${hillLine}${gstLine}${gstinLine}

*Estimated Total: ${fareFormatted}*
+ ${extraLabel} as per actual${hillNote}

*Over-limit (beyond ${billedKm} km):*
• Extra Distance: ₹${currentBreakdown.extraKmRate || ratePerKm}/km

• Advance: ${advanceAmount} (on confirm)
• Balance: ${balanceAmount} (at trip end)

Ref: ${cleanRef}`;
  };

  const handleCalculateClick = async () => {
    const now = new Date();

    // Validate required fields before proceeding
    if (activeTab === 'outstation') {
      if (!hideDestination && (!outstationDrop || !outstationDrop.trim())) {
        setValidationError('Please enter your destination city / drop location');
        dropInputRef.current?.focus();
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
      if (!hideDestination && isDropInChennai) {
        setValidationError(`"${outstationDrop.split(',')[0]}" is inside Chennai city limits. Outstation round trips are for inter-city travel (min 250 km/day). Please switch to Local Package or choose an outstation city.`);
        return;
      }
      const normPickupCity = (outstationPickup || '').split(',')[0].trim().toLowerCase();
      const normDropCity = (outstationDrop || '').split(',')[0].trim().toLowerCase();
      if (!hideDestination && normPickupCity && normDropCity && normPickupCity === normDropCity) {
        setValidationError('Pickup and destination cities cannot be the same for an outstation trip. Please enter a different destination or switch to Local Package.');
        dropInputRef.current?.focus();
        return;
      }
      if (outstationTripType === 'round') {
        if (!returnDateTime) {
          setValidationError('Please select return date & time to calculate round-trip fare');
          return;
        }
        if (new Date(returnDateTime).getTime() <= new Date(pickupDateTime).getTime()) {
          setValidationError('Return date & time must be after pickup date & time');
          return;
        }
        if (minReturnDateTime && returnDateTime < minReturnDateTime) {
          const destName = resolvedDestination.name || outstationDrop || 'This destination';
          setValidationError(`${destName} requires a minimum ${minDaysForTrip}-day round trip. Earliest return date & time is ${formatDateTimeDisplay(minReturnDateTime)}.`);
          return;
        }
      }
    } else if (activeTab === 'local') {
      if (!outstationPickup || !outstationPickup.trim()) {
        setValidationError('Please enter your pickup area in Chennai');
        if (localPickupInputRef.current) {
          localPickupInputRef.current.focus();
          try {
            localPickupInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } catch (_) {}
        }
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
        setValidationError('Please enter your destination / hotel / area in Chennai');
        if (airportLocationInputRef.current) {
          airportLocationInputRef.current.focus();
          try {
            airportLocationInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } catch (_) {}
        }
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

    // Ensure live route distance is resolved before showing fare results for any South India location
    if (activeTab === 'airport' && !resolvedAirportDistance?.oneWayKm && airportDropAddress.trim()) {
      setIsResolvingRoute(true);
      try {
        const res = await resolveExactRouteDistance({
          originText: 'Chennai Airport (MAA)',
          destText: airportDropAddress.trim(),
          originCoords: MAA_AIRPORT_COORDS,
          destCoords: airportCoords,
        });
        if (res) setResolvedAirportDistance(res);
      } finally {
        setIsResolvingRoute(false);
      }
    } else if (activeTab === 'outstation' && outstationDrop.trim()) {
      const currentRouteKey = `${(outstationPickup || 'Chennai').trim().toLowerCase()}|${outstationDrop.trim().toLowerCase()}`;
      if (!resolvedRouteDistance?.oneWayKm || resolvedRouteDistance?.resolvedForKey !== currentRouteKey) {
        setIsResolvingRoute(true);
        try {
          const res = await resolveExactRouteDistance({
            originText: outstationPickup || 'Chennai',
            destText: outstationDrop.trim(),
            originCoords,
            destCoords,
          });
          if (res) {
            setResolvedRouteDistance({ ...res, resolvedForKey: currentRouteKey });
            setSelectedRouteIndex(0);
          }
        } finally {
          setIsResolvingRoute(false);
        }
      }
    }

    setValidationError('');
    setViewMode('results');
    logCalculationEvent(selectedVehicle?.fullName || 'Cab', currentBreakdown?.totalFare || 0, null, 'Calculated (No WhatsApp)');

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
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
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

  const waHref = buildWhatsAppUrl(getWhatsAppMessage());

  const trustStrip = (
    <div
      aria-label="Service guarantees"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-1.5 px-2.5 rounded-m3-md bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200"
    >
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
        <span>Clean AC Cabs</span>
      </span>
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
        <span>Verified Drivers</span>
      </span>
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
        <span>Free Cancellation</span>
      </span>
    </div>
  );

  const paymentRulesBox = (
    <div
      className="p-3 rounded-m3-lg bg-slate-50/70 dark:bg-m3-surface-container-low border border-m3-outline-variant/60 text-[11px] sm:text-xs space-y-1"
      itemProp="priceSpecification"
      itemScope
      itemType="https://schema.org/UnitPriceSpecification"
    >
      <meta itemProp="name" content="Booking Confirmation Advance" />
      <meta itemProp="priceCurrency" content="INR" />
      <meta itemProp="price" content={String(currentBreakdown.advance || 0)} />
      <meta itemProp="priceType" content="https://schema.org/DownPayment" />
      <div className="font-bold text-slate-800 dark:text-gray-200 uppercase tracking-wider text-[10px]">
        Booking &amp; Payment
      </div>
      <div className="space-y-0.5 text-slate-700 dark:text-gray-300" itemProp="description">
        <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
          • Zero advance to check availability.
        </div>
        <div>• {currentBreakdown.advance} INR advance after you confirm.</div>
        <div>• Balance at end of trip (UPI, Card, EMI, Cash).</div>
      </div>
    </div>
  );

  const callFallbackLink = (
    <div className="text-center pt-0.5">
      <a
        href={`tel:${WHATSAPP_CONFIG.phone}`}
        onClick={() => logCalculationEvent(selectedVehicle.fullName, currentBreakdown.totalFare, null, 'Call Clicked')}
        className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 transition-colors py-1 cursor-pointer"
      >
        <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
        <span>Need help? Call +91 89395 39211</span>
      </a>
    </div>
  );

  return (
    <div ref={containerRef} id={engineId} data-hydrated={mounted ? "true" : undefined} className={`w-full max-w-2xl mx-auto transition-all duration-200 ${variant === 'card' ? 'bg-white dark:bg-m3-surface rounded-2xl shadow-xl border border-slate-200/90 dark:border-m3-outline-variant/60 ring-1 ring-black/5 overflow-hidden' : ''}`}>
      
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

          {/* 1. M3 Segmented Button */}
          {shouldRenderTabs && (
            activeTab !== 'airport' ? (
              <div 
                className="grid grid-cols-2 w-full rounded-m3-full border border-slate-300 dark:border-m3-outline divide-x divide-slate-300 dark:divide-m3-outline overflow-hidden bg-slate-50 dark:bg-m3-surface min-h-[40px] select-none"
                role="tablist"
                aria-label="Trip Category"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'outstation'}
                  onClick={() => setActiveTab('outstation')}
                  className={`py-2 px-3 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    activeTab === 'outstation'
                      ? 'bg-blue-600 text-white font-semibold shadow-xs'
                      : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <Car className="w-3.5 h-3.5 shrink-0" />
                  <span>Outstation</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'local'}
                  onClick={() => setActiveTab('local')}
                  className={`py-2 px-3 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    activeTab === 'local'
                      ? 'bg-blue-600 text-white font-semibold shadow-xs'
                      : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Local Package</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-m3-full text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-300">
                <Plane className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Airport Arrival Pickup (MAA Terminal 1, 2 &amp; 4)</span>
              </div>
            )
          )}

          {/* 2. Outstation Form Fields */}
          {activeTab === 'outstation' && (
            <div className="space-y-3.5">

              {/* Pickup Location */}
              <div>
                <label htmlFor="pickup-input" className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  <span>Pickup Location</span>
                </label>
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
                    }}
                    placeholder={pickupPlaceholder || "e.g. Chennai, Bangalore, Madurai, Coimbatore"}
                    className="w-full pl-3.5 pr-20 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white placeholder-slate-400 focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                    {outstationPickup && (
                      <button
                        type="button"
                        onClick={() => {
                          setOriginCoords(null);
                          setOutstationPickup('');
                          pickupInputRef.current?.focus();
                        }}
                        className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                        aria-label="Clear pickup"
                      >
                        ✕
                      </button>
                    )}
                    <div className="w-8 h-8 flex items-center justify-center pointer-events-none">
                      <MapPin className="w-4 h-4 text-blue-600" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Drop Location */}
              {!hideDestination && (
                <div>
                  <label htmlFor="drop-input" className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                    <Navigation className="w-3.5 h-3.5 text-slate-500 rotate-45" />
                    <span>Destination</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="drop-input"
                      ref={dropInputRef}
                      type="text"
                      data-autocomplete-input="true"
                      autoComplete="off"
                      value={outstationDrop}
                      onFocus={handleInputFocus}
                      onChange={(e) => {
                        setDestCoords(null);
                        handleDestinationSelect(e.target.value);
                      }}
                      placeholder={dropPlaceholder || "e.g. Pondicherry, Tirupati, Bangalore, Madurai"}
                      className={`w-full pl-3.5 pr-20 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm border rounded-m3-sm font-medium transition-all ${
                        validationError && !outstationDrop.trim()
                          ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600 bg-m3-surface-container-low'
                          : isDropInChennai
                          ? 'border-amber-500 focus:border-amber-600 focus:bg-amber-50/20 bg-m3-surface-container-low'
                          : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface bg-m3-surface-container-low dark:bg-m3-surface-container-low text-m3-on-surface dark:text-white placeholder-slate-400'
                      }`}
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                      {outstationDrop && (
                        <button
                          type="button"
                          onClick={() => {
                            setDestCoords(null);
                            setOutstationDrop('');
                            dropInputRef.current?.focus();
                          }}
                          className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                          aria-label="Clear drop location"
                        >
                          ✕
                        </button>
                      )}
                      <div className="w-8 h-8 flex items-center justify-center pointer-events-none">
                        <MapPin className="w-4 h-4 text-blue-600" />
                      </div>
                    </div>
                  </div>

                  {isDropInChennai && (
                    <div className="mt-2 p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-m3-md text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-fadeIn">
                      <div className="flex items-start gap-1.5">
                        <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          <strong>{outstationDrop.split(',')[0]}</strong> is inside Chennai city limits. Outstation fares require a minimum 250 km/day billing. For local travel within Chennai, switch to <strong>Local Package</strong> or <strong>Airport Transfer</strong>.
                        </span>
                      </div>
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
                    </div>
                  )}
                </div>
              )}

              {/* Popular Chips (M3 Wrapping Suggestion Chip Row) */}
              {!hideDestination && showPopularChips && (
                <div className="flex items-start gap-2 pt-0.5">
                  <span className="shrink-0 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                    POPULAR:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                    {['Tirupati', 'Kanchipuram', 'Pondicherry', 'Mahabalipuram', 'Kumbakonam', 'Bangalore'].map(city => (
                      <button
                        key={city}
                        type="button"
                        onClick={() => handleDestinationSelect(city)}
                        className={`shrink-0 min-h-[30px] px-2.5 py-1 text-[11px] sm:text-xs rounded-m3-full border transition-all duration-150 cursor-pointer active:scale-95 inline-flex items-center justify-center whitespace-nowrap focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none ${
                          outstationDrop.toLowerCase().includes(city.toLowerCase())
                            ? 'bg-blue-600 border-blue-600 text-white font-semibold shadow-xs'
                            : 'bg-white dark:bg-m3-surface border-slate-300 dark:border-m3-outline-variant text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-m3-surface-container-high font-medium'
                        }`}
                      >
                        {city}
                      </button>
                    ))}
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
              {clampedNotice && (
                <div className="mt-2 p-2 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-m3-sm text-[11px] text-blue-800 dark:text-blue-300 flex items-center gap-1.5 animate-fadeIn">
                  <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>{clampedNotice}</span>
                </div>
              )}
            </div>
          )}

          {/* 3. Local Rental Form Fields */}
          {activeTab === 'local' && (
            <div className="space-y-3.5">
              <div>
                <label htmlFor="local-package-select" className="block text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  Select City Hourly Package
                </label>
                <select
                  id="local-package-select"
                  value={localPackageKey}
                  onChange={(e) => setLocalPackageKey(e.target.value)}
                  className="w-full px-3 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-bold cursor-pointer focus:outline-none focus:border-2 focus:border-blue-600 transition-all"
                >
                  {LOCAL_PACKAGES.map(pkg => (
                    <option key={pkg.key} value={pkg.key}>{pkg.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="local-pickup-input" className="block text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  Pickup Area in Chennai
                </label>
                <div className="relative flex items-center">
                  <input
                    id="local-pickup-input"
                    ref={localPickupInputRef}
                    type="text"
                    data-autocomplete-input="true"
                    autoComplete="off"
                    value={outstationPickup}
                    onFocus={handleInputFocus}
                    onChange={(e) => {
                      setOutstationPickup(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                    placeholder="e.g. Medavakkam, T. Nagar, Velachery"
                    className={`w-full pl-3.5 pr-10 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border rounded-m3-sm text-m3-on-surface dark:text-white placeholder-slate-400 focus:outline-none focus:border-2 transition-all ${
                      validationError && !outstationPickup.trim()
                        ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600'
                        : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface'
                    }`}
                  />
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                    <MapPin className="w-4 h-4 text-blue-600" />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="local-datetime-input" className="flex items-center gap-1 text-[11px] font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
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
            </div>
          )}

          {/* 4. Airport Form Fields */}
          {activeTab === 'airport' && (
            <div className="space-y-3.5">
              {/* Airport Origin */}
              <div>
                <label htmlFor="airport-origin-hub" className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  <Plane className="w-3.5 h-3.5 text-blue-600" />
                  <span>From (Airport Pickup Hub)</span>
                </label>
                <input
                  id="airport-origin-hub"
                  type="text"
                  disabled
                  value="Chennai International Airport (MAA)"
                  aria-label="From (Airport Pickup Hub)"
                  className="w-full px-3.5 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium cursor-not-allowed opacity-90"
                />
              </div>

              {/* Airport Destination */}
              <div>
                <label htmlFor="airport-dest-input" className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                  <span>To (Your Destination / Hotel / City)</span>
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
                      setResolvedAirportDistance({ oneWayKm: null, plazas: [], verified: false, source: 'none' });
                      if (validationError) setValidationError('');
                    }}
                    placeholder="Enter hotel / area / destination city"
                    className={`w-full pl-3.5 pr-10 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border rounded-m3-sm text-m3-on-surface dark:text-white placeholder-slate-400 font-medium focus:outline-none focus:border-2 transition-all ${
                      validationError && !airportDropAddress.trim()
                        ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600'
                        : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface'
                    }`}
                  />
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                    <MapPin className="w-4 h-4 text-blue-600" />
                  </div>
                </div>

                {/* Popular Chennai Area Quick-Chips (M3 Wrapping Suggestion Chip Row) */}
                <div className="flex items-start gap-2 pt-1.5">
                  <span className="shrink-0 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                    POPULAR:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                    {['T. Nagar', 'Central / Egmore', 'OMR / Perungudi', 'Velachery', 'Anna Nagar', 'Mahabalipuram'].map(area => {
                      const keyWord = area.split('/')[0].trim().toLowerCase();
                      const isSelected = airportDropAddress.toLowerCase().includes(keyWord);
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => {
                            setAirportDropAddress(area);
                            setAirportCoords(null);
                            setResolvedAirportDistance({ oneWayKm: null, plazas: [], verified: false, source: 'none' });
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
                    value={flightNumber}
                    onChange={(e) => setFlightNumber(e.target.value)}
                    placeholder="e.g. 6E-241"
                    className="w-full px-2.5 min-h-[46px] sm:min-h-[48px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium placeholder-slate-400 focus:outline-none focus:border-2 focus:border-blue-600 transition-all"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Primary View Instant Fare Button (M3 High-Emphasis Filled Button with 48+dp touch target) */}
          <div className="pt-2 text-center space-y-2">
            {validationError && (
              <div
                id="booking-validation-alert"
                role="alert"
                className="p-2.5 rounded-m3-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-center gap-1.5 font-semibold animate-fadeIn"
              >
                <span>⚠️</span>
                <span>{validationError}</span>
              </div>
            )}

            <button
              type="button"
              id={activeTab === 'airport' ? 'get-flat-fare-btn' : (engineId !== 'fare-calculator' ? `${engineId}-btn` : (serviceSlug ? 'btn-calculate-fare' : 'view-fare-btn'))}
              onClick={handleCalculateClick}
              disabled={isResolvingRoute}
              className="w-full min-h-[50px] sm:min-h-[52px] px-6 rounded-m3-full font-bold text-sm sm:text-base tracking-wide transition-all flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] disabled:opacity-70 text-white shadow-m3-1 hover:shadow-m3-2 cursor-pointer"
            >
              <span>{isResolvingRoute ? 'Calculating Route Distance...' : (ctaText || (effectiveLockDestination ? 'Check Fare & Book Cab →' : 'View Instant Fare & Book →'))}</span>
            </button>
            <p className="text-xs text-m3-on-surface-variant dark:text-slate-400">
              No phone number required to check fare • Instant online quote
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
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODE B: THE RATE SUMMARY CARD (Approved, Preserved, In-place)
          ───────────────────────────────────────────────────────────── */}
      {viewMode === 'results' && (() => {
        const pageUrl = typeof window !== 'undefined' ? window.location.href : 'https://kalidasstravels.in/';
        const rateSummarySchema = buildBookingRateSummarySchema({
          breakdown: currentBreakdown,
          vehicle: selectedVehicle,
          activeTab,
          outstationTripType,
          outstationDays,
          needGst,
          pageUrl,
        });
        return (
        <div 
          ref={summaryCardRef}
          id="fare-result-summary-card" 
          className="bg-white dark:bg-m3-surface p-4 sm:p-6 space-y-3.5 animate-fadeIn transition-opacity duration-200 ease-out"
          itemScope
          itemType="https://schema.org/Offer"
        >
          {rateSummarySchema && (
            <script
              type="application/ld+json"
              data-schema="booking-rate-summary"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(rateSummarySchema) }}
            />
          )}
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
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-m3-on-surface-variant dark:text-gray-400 font-medium">
                  <span>Pickup: {formattedPickupDate}</span>
                  {activeTab === 'outstation' && outstationTripType === 'round' && formattedReturnDate ? (
                    <>
                      <span>•</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Return: {formattedReturnDate}</span>
                    </>
                  ) : null}
                  <span>•</span>
                  <span className="text-blue-700 dark:text-blue-400 font-semibold">{currentBreakdown.tripTypeTag || (activeTab === 'airport' ? 'Airport Transfer' : 'Outstation')}</span>
                  {currentBreakdown.billedKm ? (
                    <>
                      <span>•</span>
                      <span>~{Math.round(currentBreakdown.billedKm)} km</span>
                    </>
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
                <div className="flex flex-wrap gap-1.5">
                  {LOCAL_PACKAGES.map((pkg) => {
                    const isSelectedPkg = localPackageKey === pkg.key;
                    return (
                      <button
                        key={pkg.key}
                        type="button"
                        onClick={() => setLocalPackageKey(pkg.key)}
                        className={`px-2.5 py-1 rounded-m3-full text-xs font-bold transition-all cursor-pointer active:scale-95 flex items-center gap-1 ${
                          isSelectedPkg
                            ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-600/30'
                            : 'bg-white dark:bg-m3-surface text-slate-700 dark:text-slate-300 border border-m3-outline-variant/80 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50/50'
                        }`}
                      >
                        <span>{pkg.hours} Hrs / {pkg.km} Km</span>
                      </button>
                    );
                  })}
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
                <div className="flex items-center justify-between text-[11px] font-bold text-m3-on-surface-variant dark:text-gray-400 uppercase tracking-wider mb-2">
                  <span className="flex items-center gap-1.5">
                    {isTempoOnly ? <Users className="w-4 h-4 text-blue-600" /> : <Car className="w-4 h-4 text-blue-600" />}
                    <span>{isTempoOnly ? 'Select Tempo Traveller / Van:' : 'Select Vehicle:'}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-normal text-slate-400 hidden sm:inline">
                      Swipe or tap to switch vehicle
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (vehicleScrollerRef.current) {
                            vehicleScrollerRef.current.scrollBy({ left: -180, behavior: 'smooth' });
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
                            vehicleScrollerRef.current.scrollBy({ left: 180, behavior: 'smooth' });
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
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setSelectedVehicleKey(item.key);
                          if (outstationTripType === 'oneway' && !isVehicleEligibleForOneWay(item.key, item)) {
                            setOutstationTripType('round');
                          }
                        }}
                        className={`min-w-[155px] sm:min-w-[172px] p-3 sm:p-3.5 rounded-m3-md border shrink-0 transition-all cursor-pointer text-left snap-start active:scale-95 flex flex-col justify-between ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/90 dark:bg-blue-950/60 shadow-m3-0 ring-2 ring-blue-600/30'
                            : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/50 bg-white dark:bg-m3-surface hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {/* Header: Radio selection circle only (Zero duplicate seater pill) */}
                        <div className="flex items-center justify-end w-full">
                          <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                            isSelected 
                              ? 'border-blue-600 bg-blue-600' 
                              : 'border-slate-300 dark:border-slate-600 bg-transparent'
                          }`}>
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>

                        {/* Prominent Vehicle Showcase Stage */}
                        <div className="h-20 sm:h-24 flex items-center justify-center my-1.5 w-full px-1 overflow-hidden">
                          <img
                            src={item.image}
                            alt={item.name}
                            className="max-w-full max-h-full w-auto h-auto object-contain transition-transform group-hover:scale-105 drop-shadow-xs"
                            loading="lazy"
                            width={getFleetImageDimensions(item.image, 150).width}
                            height={getFleetImageDimensions(item.image, 150).height}
                          />
                        </div>

                        {/* Vehicle Details & Single Bold Capacity Line ("Seats + Bags") */}
                        <div className="mt-1 leading-tight">
                          <div className={`text-xs sm:text-sm font-extrabold ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-900 dark:text-white'}`}>
                            {item.name}
                          </div>
                          <div className="text-xs sm:text-[13px] font-bold text-slate-700 dark:text-slate-200 mt-1 whitespace-nowrap">
                            {item.seats} Seats + {item.bags ? `${item.bags} Bags` : (item.seats >= 12 ? '10 Bags' : '2 Bags')}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Local / Airport Rate Breakdown Card */}
              <div className="p-3.5 rounded-m3-lg border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 space-y-2 bg-white dark:bg-m3-surface-container-low shadow-m3-0">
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
                            : `${selectedVehicle.name} (${currentBreakdown.tripTypeTag} • Up to ${currentBreakdown.billedKm} Km)`}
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

                  {currentBreakdown.ratePerKm && (
                    <>
                      {!(currentBreakdown.tollResult?.verified && currentBreakdown.includedToll > 0) && (
                        <div className="flex justify-between items-center py-0.5 text-slate-600 dark:text-gray-400">
                          <span>Tolls</span>
                          <span className="font-semibold">Extra</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center py-0.5 text-slate-600 dark:text-gray-400">
                        <span>Parking</span>
                        <span className="font-semibold">Extra</span>
                      </div>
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
                        Estimated Total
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
                        {currentBreakdown.tollResult?.verified
                          ? '+ Parking as per actual'
                          : '+ Toll & Parking as per actual slip'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* STEP 3A: Standalone Over-limit Rates Card */}
              <div className="p-3 rounded-m3-lg bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/70 dark:border-m3-outline-variant/50 text-[11px] sm:text-xs space-y-1">
                <div className="font-bold text-slate-800 dark:text-gray-200 uppercase tracking-wider text-[10px]">
                  Over-limit Rates (Only if you exceed package)
                </div>
                <div className="space-y-0.5 text-slate-700 dark:text-gray-300">
                  <div itemProp="priceSpecification" itemScope itemType="https://schema.org/UnitPriceSpecification">
                    <meta itemProp="name" content="Over-limit Extra Distance Rate" />
                    <meta itemProp="priceCurrency" content="INR" />
                    <meta itemProp="price" content={String(currentBreakdown.extraKmRate || 15)} />
                    <meta itemProp="unitCode" content="KMT" />
                    • Extra Distance: ₹{currentBreakdown.extraKmRate || 15} / km
                  </div>
                  <div itemProp="priceSpecification" itemScope itemType="https://schema.org/UnitPriceSpecification">
                    <meta itemProp="name" content="Over-limit Extra Time Rate" />
                    <meta itemProp="priceCurrency" content="INR" />
                    <meta itemProp="price" content={String(currentBreakdown.extraHrRate || 150)} />
                    <meta itemProp="unitCode" content="HUR" />
                    • Extra Time: ₹{currentBreakdown.extraHrRate || 150} / hr
                  </div>
                </div>
              </div>

              {/* STEP 3B: Standalone Booking & Payment Rules */}
              {paymentRulesBox}

              {/* Trust Strip + Dynamic Direct Booking CTA */}
              <div className="pt-1 space-y-2">
                {trustStrip}

                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  data-direct-whatsapp="true"
                  onClick={(e) => handleWhatsAppBookClick(e, selectedVehicle.fullName, currentBreakdown.totalFare)}
                  className="w-full min-h-[48px] sm:min-h-[50px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-m3-full bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold text-sm shadow-m3-1 hover:shadow-m3-2 hover:-translate-y-0.5 transition-all active:scale-[0.98] cursor-pointer border border-[#20bd5a]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#25D366]"
                >
                  <WhatsAppIcon variant="white" className="w-5 h-5 shrink-0" />
                  <span>Confirm on WhatsApp</span>
                </a>

                {callFallbackLink}
              </div>
            </>
          ) : (
            /* ───────────────────────────────────────────────────────────
               LAYOUT 2: OUTSTATION TRIPS (Classic Transparent Standard)
               ─────────────────────────────────────────────────────────── */
            <>
              {/* STEP 1: Compact Horizontal Vehicle Switcher on TOP */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-m3-on-surface-variant dark:text-gray-400 uppercase tracking-wider mb-2">
                  <span className="flex items-center gap-1.5">
                    {isTempoOnly ? <Users className="w-4 h-4 text-blue-600" /> : <Car className="w-4 h-4 text-blue-600" />}
                    <span>{isTempoOnly ? 'Select Tempo Traveller / Van:' : 'Select Vehicle:'}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-normal text-slate-400 hidden sm:inline">
                      Tap or swipe to switch vehicle
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (vehicleScrollerRef.current) {
                            vehicleScrollerRef.current.scrollBy({ left: -160, behavior: 'smooth' });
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
                            vehicleScrollerRef.current.scrollBy({ left: 160, behavior: 'smooth' });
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
                  className="flex gap-2 overflow-x-auto no-scrollbar py-1 scroll-smooth"
                >
                  {activeVehicleList.map((item) => {
                    const isSelected = selectedVehicleKey === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setSelectedVehicleKey(item.key);
                          if (outstationTripType === 'oneway' && !isVehicleEligibleForOneWay(item.key, item)) {
                            setOutstationTripType('round');
                          }
                        }}
                        className={`group relative flex items-center gap-2 px-2.5 py-1.5 rounded-m3-md border shrink-0 transition-all cursor-pointer min-h-[48px] sm:min-h-[52px] active:scale-95 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/90 dark:bg-blue-950/60 shadow-m3-0 ring-1 ring-blue-600/30'
                            : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/50 bg-white dark:bg-m3-surface hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-20 sm:w-24 h-12 sm:h-14 object-contain shrink-0 transition-transform group-hover:scale-105"
                          loading="lazy"
                          width={getFleetImageDimensions(item.image, 96).width}
                          height={getFleetImageDimensions(item.image, 96).height}
                        />
                        <div className="text-left leading-tight pr-0.5">
                          <div className={`text-xs font-bold whitespace-nowrap ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-800 dark:text-gray-200'}`}>
                            {item.name}
                          </div>
                          <div className="text-[10px] text-slate-600 dark:text-slate-300 font-medium mt-0.5 whitespace-nowrap flex items-center gap-1">
                            <span>{item.seats} Seats</span>
                            <span>•</span>
                            <span>{item.bags ? `${item.bags} Bags` : (item.seats >= 12 ? '10+ Bags' : '2 Bags')}</span>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STEP 2: Bill Receipt (Outstation multi-day / per-km math) */}
              <div className="p-3.5 rounded-m3-lg border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 space-y-2 bg-white dark:bg-m3-surface-container-low shadow-m3-0">
                <div className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-gray-300">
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
                          ? `Cab Fare (${Math.round(currentBreakdown.billedKm)} km × ₹${currentBreakdown.ratePerKm || 14}/km)`
                          : `Minimum Package (${Math.round(currentBreakdown.minPackageKm)} km × ₹${currentBreakdown.ratePerKm || 14}/km)`}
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

                  {currentBreakdown.tollResult?.verified && currentBreakdown.includedToll > 0 ? (
                    renderVerifiedTollRow(true)
                  ) : (activeTab === 'outstation' || Boolean(currentBreakdown.ratePerKm)) && (
                    <div className="flex justify-between items-center py-0.5">
                      <span>Tolls (FASTag)</span>
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        Extra as per actual
                      </span>
                    </div>
                  )}

                  {renderStatePermitRow()}

                  {(currentBreakdown.routeLabel || currentBreakdown.entryCheckpost) && (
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
                                    {isSelected ? '● ' : '○ '}{alt.routeLabel} ({alt.oneWayKm} km • {alt.plazaCount} plazas)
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
                        Estimated Total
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
                        {currentBreakdown.tollResult?.verified
                          ? '+ Parking as per actual'
                          : '+ Toll & Parking as per actual slip'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* STEP 3A: Standalone Over-limit Rates Card */}
              <div className="p-3 rounded-m3-lg bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/70 dark:border-m3-outline-variant/50 text-[11px] sm:text-xs space-y-1">
                <div className="font-bold text-slate-800 dark:text-gray-200 uppercase tracking-wider text-[10px]">
                  Over-limit Rates (Beyond {currentBreakdown.billedKm ? `${Math.round(currentBreakdown.billedKm)} km` : 'Package'})
                </div>
                <div className="space-y-0.5 text-slate-700 dark:text-gray-300">
                  <div itemProp="priceSpecification" itemScope itemType="https://schema.org/UnitPriceSpecification">
                    <meta itemProp="name" content="Over-limit Extra Distance Rate" />
                    <meta itemProp="priceCurrency" content="INR" />
                    <meta itemProp="price" content={String(currentBreakdown.extraKmRate || 14)} />
                    <meta itemProp="unitCode" content="KMT" />
                    • Extra Distance: ₹{currentBreakdown.extraKmRate || 14} / km
                  </div>
                </div>
              </div>

              {/* STEP 3B: Standalone Booking & Payment Rules */}
              {paymentRulesBox}

              {/* STEP 4: Trust Strip & Action CTAs */}
              <div className="pt-0.5 space-y-2">
                {trustStrip}

                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  data-direct-whatsapp="true"
                  onClick={(e) => handleWhatsAppBookClick(e, selectedVehicle.fullName, currentBreakdown.totalFare)}
                  className="w-full min-h-[48px] sm:min-h-[50px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-m3-full bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold text-xs sm:text-sm shadow-m3-1 hover:shadow-m3-2 hover:-translate-y-0.5 transition-all active:scale-[0.98] cursor-pointer border border-[#20bd5a]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#25D366]"
                >
                  <WhatsAppIcon variant="white" className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>Confirm on WhatsApp</span>
                </a>

                {callFallbackLink}
              </div>
            </>
          )}
        </div>
        );
      })()}
    </div>
  );
}
