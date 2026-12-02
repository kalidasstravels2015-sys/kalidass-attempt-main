// src/lib/aiConciergeEngine.ts
// 100% Grounded, Autonomous AI Concierge Engine for Kalidass Travels
// Works completely standalone without external API keys using verified website rate cards.

import { TOUR_CONFIGS } from '../data/tourBookingConfigs.js';
import tariffConfig from '../data/tariff_config.json' with { type: 'json' };
import { getStatePermitForRoute } from '../utils/masterTariff.js';
import siteContent from '../data/siteContent.json' with { type: 'json' };
import tnBusFares from '../data/tnBusFares.json' with { type: 'json' };
import tripsData from '../data/trips.json' with { type: 'json' };

export interface ChatAttachment {
  name: string;
  mimeType: string;
  data?: string;
  size?: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'model' | 'system';
  content: string;
  attachments?: ChatAttachment[];
}

export interface ConversationState {
  activeDestination: string | null;
  serviceType: 'tour' | 'outstation' | 'local' | 'airport' | 'acting_driver' | 'corporate' | 'policy' | 'greeting' | null;
  durationDays: number | null;
  durationHours: number | null;
  vehicles: string[];
  pickupLocation: string | null;
  language: 'en' | 'ta' | 'tanglish';
  isOneWay: boolean;
  passengerCount: number | null;
}

// Known round-trip and one-way distances from Chennai (km)
export const KNOWN_DISTANCES_FROM_CHENNAI: Record<string, number> = {
  chennai: 0,
  tirupati: 155,
  tirumala: 175,
  pondicherry: 155,
  puducherry: 155,
  bangalore: 346,
  bengaluru: 346,
  vellore: 137,
  kanchipuram: 75,
  mahabalipuram: 56,
  mamallapuram: 56,
  trichy: 332,
  tiruchirappalli: 332,
  madurai: 462,
  coimbatore: 505,
  salem: 340,
  thanjavur: 342,
  tanjore: 342,
  tirunelveli: 624,
  kanyakumari: 708,
  rameshwaram: 575,
  rameswaram: 575,
  tiruchendur: 635,
  thiruchendur: 635,
  kodaikanal: 530,
  ooty: 555,
  munnar: 580,
  mysore: 480,
  mysuru: 480,
  thiruvannamalai: 195,
  tiruvannamalai: 195,
  chidambaram: 215,
  pichavaram: 225,
  kumbakonam: 298,
  nagapattinam: 315,
  velankanni: 325,
  yelagiri: 230,
  yercaud: 365,
  sabarimala: 650,
  pamba: 650,
  nilakkal: 640,
  hosur: 305,
  krishnagiri: 260,
  dharmapuri: 300,
  erode: 395,
  tirupur: 460,
  dindigul: 420,
  karur: 375,
  cuddalore: 180,
  villupuram: 165,
  chengalpattu: 55,
  sriperumbudur: 45,
  arakkonam: 70,
  tiruttani: 85,
  srikalahasti: 115,
  kalahasti: 115,
  vijayawada: 450,
  nellore: 175,
  hyderabad: 630
};

// Chennai Airport transfer rates table (Sedan, Ertiga, Innova)
const AIRPORT_RATES: Record<string, { sedan: number; ertiga: number; innova: number }> = {
  velachery: { sedan: 650, ertiga: 850, innova: 1100 },
  tambaram: { sedan: 550, ertiga: 750, innova: 950 },
  tnagar: { sedan: 700, ertiga: 900, innova: 1200 },
  annanagar: { sedan: 800, ertiga: 1050, innova: 1350 },
  sholinganallur: { sedan: 750, ertiga: 950, innova: 1250 },
  porur: { sedan: 650, ertiga: 850, innova: 1100 },
  medavakkam: { sedan: 700, ertiga: 900, innova: 1200 },
  omr: { sedan: 750, ertiga: 950, innova: 1250 },
  guindy: { sedan: 500, ertiga: 700, innova: 900 },
  central: { sedan: 850, ertiga: 1100, innova: 1400 },
  egmore: { sedan: 800, ertiga: 1050, innova: 1350 },
  koyambedu: { sedan: 750, ertiga: 950, innova: 1250 },
  adyar: { sedan: 700, ertiga: 900, innova: 1200 },
  mylapore: { sedan: 750, ertiga: 950, innova: 1250 },
  chromepet: { sedan: 450, ertiga: 600, innova: 800 },
  pallavaram: { sedan: 400, ertiga: 550, innova: 750 },
  default: { sedan: 650, ertiga: 850, innova: 1100 }
};

export function isTamilText(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(text);
}

export function isTanglishText(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('evlo') ||
    lower.includes('eppadi') ||
    lower.includes('sollunga') ||
    lower.includes('irunthu') ||
    lower.includes('naal') ||
    lower.includes('kattanam') ||
    lower.includes('vanakkam') ||
    lower.includes('iruka') ||
    lower.includes('poganum') ||
    lower.includes('kudunga')
  );
}

// Build pre-filled WhatsApp link
export function generateWhatsAppLink(text: string): string {
  const cleanPhone = '918939539211';
  const encoded = encodeURIComponent(text.trim())
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
  return `https://wa.me/${cleanPhone}?text=${encoded}`;
}

// Extract conversation state across multiple turns
export function parseConversationState(messages: ChatMessage[], pageContext?: any): ConversationState {
  const state: ConversationState = {
    activeDestination: null,
    serviceType: null,
    durationDays: null,
    durationHours: null,
    vehicles: [],
    pickupLocation: null,
    language: 'en',
    isOneWay: false,
    passengerCount: null,
  };

  for (const m of messages) {
    if (m.role !== 'user') continue;
    const text = m.content || '';
    const lower = text.toLowerCase();

    // Language detection
    if (isTamilText(text)) {
      state.language = 'ta';
    } else if (isTanglishText(text)) {
      state.language = 'tanglish';
    }

    // Trip type / one way detection
    if (lower.includes('one way') || lower.includes('drop only') || lower.includes('drop taxi') || lower.includes('ஒரு வழி')) {
      state.isOneWay = true;
    } else if (lower.includes('round trip') || lower.includes('two way') || lower.includes('return') || lower.includes('இரு வழி')) {
      state.isOneWay = false;
    }

    // Passenger count
    const paxMatch = text.match(/(\d+)\s*(?:pax|people|persons?|passengers?|members?|பேர்|நபர்கள்)/i);
    if (paxMatch) {
      state.passengerCount = parseInt(paxMatch[1], 10);
    }

    // Duration in Days detection
    const daysMatch = lower.match(/(\d+)\s*(?:days?|day|நாட்கள்|நாட்களுக்கு|நாளுக்கு|நாள்)/i);
    if (daysMatch) {
      state.durationDays = parseInt(daysMatch[1], 10);
    } else if (lower.includes('same day') || lower.includes('1-day') || lower.includes('1 day') || lower.includes('one day') || lower.includes('ஒரு நாள்')) {
      state.durationDays = 1;
    } else if (lower.includes('2-day') || lower.includes('2 day') || lower.includes('two day') || lower.includes('2 நாள்') || lower.includes('2 நாட்கள்') || lower.includes('இரண்டு நாள்')) {
      state.durationDays = 2;
    } else if (lower.includes('3-day') || lower.includes('3 day') || lower.includes('three day') || lower.includes('3 நாள்') || lower.includes('3 நாட்கள்') || lower.includes('மூன்று நாள்')) {
      state.durationDays = 3;
    }

    // Vehicle detection in current turn
    const turnVehicles: string[] = [];
    if (lower.includes('sedan') || lower.includes('dzire') || lower.includes('etios') || lower.includes('செடான்')) {
      turnVehicles.push('sedan');
    }
    if (lower.includes('ertiga') || lower.includes('xl6') || lower.includes('எர்டிகா')) {
      turnVehicles.push('ertiga');
    }
    if (lower.includes('crysta') || lower.includes('கிரிஸ்டா')) {
      turnVehicles.push('crysta');
    } else if (lower.includes('innova') || lower.includes('இன்னோவா')) {
      turnVehicles.push('innova');
    }
    if (lower.includes('tempo') || lower.includes('traveller') || lower.includes('டெம்போ') || lower.includes('van')) {
      turnVehicles.push('tempo');
    }

    if (turnVehicles.length > 0) {
      state.vehicles = turnVehicles;
    }

    // Duration in Hours detection (Local rental)
    const hoursMatch = lower.match(/(\d+)\s*(?:hrs?|hours?|மணி|மணிநேரம்)/);
    if (hoursMatch) {
      state.durationHours = parseInt(hoursMatch[1], 10);
    }

    // Destination & Service Type detection
    if (lower.includes('tirupati') || lower.includes('tirumala') || lower.includes('balaji') || lower.includes('திருப்பதி')) {
      state.activeDestination = 'tirupati';
      state.serviceType = 'tour';
    } else if (lower.includes('chidambaram') || lower.includes('pichavaram') || lower.includes('சிதம்பரம்')) {
      state.activeDestination = 'chidambaram';
      state.serviceType = 'tour';
    } else if (lower.includes('thiruvannamalai') || lower.includes('tiruvannamalai') || lower.includes('girivalam') || lower.includes('திருவண்ணாமலை')) {
      state.activeDestination = 'thiruvannamalai';
      state.serviceType = 'tour';
    } else if (lower.includes('kanchipuram') || lower.includes('kanchi') || lower.includes('kancheepuram') || lower.includes('kanchee') || lower.includes('kanchepuram') || lower.includes('kanjipuram') || lower.includes('kanji') || lower.includes('kanhipuram') || lower.includes('காஞ்சிபுரம்') || lower.includes('காஞ்சி') || lower.includes('kamakshi') || lower.includes('ekambareswarar')) {
      state.activeDestination = 'kanchipuram';
      state.serviceType = 'tour';
    } else if (lower.includes('navagraha') || lower.includes('kumbakonam') || lower.includes('நவக்கிரக') || lower.includes('கும்பகோணம்')) {
      state.activeDestination = 'navagraha';
      state.serviceType = 'tour';
    } else if (lower.includes('rameswaram') || lower.includes('rameshwaram') || lower.includes('dhanushkodi') || lower.includes('ராமேஸ்வரம்')) {
      state.activeDestination = 'rameswaram';
      state.serviceType = 'tour';
    } else if (lower.includes('tiruchendur') || lower.includes('thiruchendur') || lower.includes('tiruchedur') || lower.includes('nava tirupathi') || lower.includes('kulasekarapattinam') || lower.includes('திருச்செந்தூர்')) {
      state.activeDestination = 'tiruchendur';
      state.serviceType = 'tour';
    } else if (lower.includes('sabarimala') || lower.includes('pamba') || lower.includes('ஐயப்பன்') || lower.includes('சபரிமலை')) {
      state.activeDestination = 'sabarimala';
      state.serviceType = 'tour';
    } else if (lower.includes('vellore') || lower.includes('golden temple') || lower.includes('வேலூர்')) {
      state.activeDestination = 'vellore';
      state.serviceType = 'tour';
    } else if (lower.includes('pondy') || lower.includes('pondicherry') || lower.includes('puducherry') || lower.includes('பாண்டிச்சேரி')) {
      state.activeDestination = 'pondicherry';
      state.serviceType = 'tour';
    } else if (lower.includes('munnar') || lower.includes('moonar') || lower.includes('மூணார்')) {
      state.activeDestination = 'munnar';
      state.serviceType = 'tour';
    } else if (lower.includes('coorg') || lower.includes('madikeri') || lower.includes('கூர்க்')) {
      state.activeDestination = 'coorg';
      state.serviceType = 'tour';
    } else if (lower.includes('ooty') || lower.includes('udhagamandalam') || lower.includes('ஊட்டி')) {
      state.activeDestination = 'ooty';
      state.serviceType = 'tour';
    } else if (lower.includes('kodaikanal') || lower.includes('கொடைக்கானல்')) {
      state.activeDestination = 'kodaikanal';
      state.serviceType = 'tour';
    } else if (lower.includes('velankanni') || lower.includes('வேளாங்கண்ணி')) {
      state.activeDestination = 'velankanni';
      state.serviceType = 'tour';
    } else if (lower.includes('thirukadaiyur') || lower.includes('thirukkadaiyur')) {
      state.activeDestination = 'thirukadaiyur';
      state.serviceType = 'tour';
    } else if (lower.includes('srikalahasti') || lower.includes('kalahasti') || lower.includes('காளஹஸ்தி')) {
      state.activeDestination = 'srikalahasti';
      state.serviceType = 'tour';
    } else if (lower.includes('kanipakam') || lower.includes('காணிப்பாக்கம்')) {
      state.activeDestination = 'kanipakam';
      state.serviceType = 'tour';
    } else if (lower.includes('madurai') || lower.includes('மதுரை')) {
      state.activeDestination = 'madurai';
      state.serviceType = 'tour';
    } else if (lower.includes('trichy') || lower.includes('tiruchirappalli') || lower.includes('திருச்சி')) {
      state.activeDestination = 'trichy';
      state.serviceType = 'tour';
    } else if (lower.includes('mysore') || lower.includes('mysuru') || lower.includes('மைசூர்')) {
      state.activeDestination = 'mysore';
      state.serviceType = 'tour';
    } else if (lower.includes('airport') || lower.includes('flight') || lower.includes('விமான நிலையம்') || lower.includes('ஏர்போர்ட்')) {
      state.serviceType = 'airport';
      state.activeDestination = 'airport';
    } else if (lower.includes('acting driver') || lower.includes('driver for my car') || lower.includes('chauffeur') || lower.includes('ஆக்டிங் டிரைவர்')) {
      state.serviceType = 'acting_driver';
      state.activeDestination = 'acting_driver';
    } else if (lower.includes('corporate') || lower.includes('employee transport') || lower.includes('ets') || lower.includes('monthly car')) {
      state.serviceType = 'corporate';
    } else if (lower.includes('local') || lower.includes('hourly') || lower.includes('city rental') || lower.includes('4hr') || lower.includes('8hr') || lower.includes('10hr') || lower.includes('12hr')) {
      state.serviceType = 'local';
    } else {
      // Check for known outstation cities
      for (const city of Object.keys(KNOWN_DISTANCES_FROM_CHENNAI)) {
        if (city === 'chennai') continue;
        if (lower.includes(city)) {
          state.activeDestination = city;
          state.serviceType = 'outstation';
          break;
        }
      }
    }

    // Check for Chennai pickup hubs
    for (const hub of Object.keys(AIRPORT_RATES)) {
      if (hub === 'default') continue;
      if (lower.includes(hub)) {
        state.pickupLocation = hub;
        break;
      }
    }
  }

  // Augment state with active on-screen page context if user query lacks explicit overrides
  if (pageContext) {
    if (!state.activeDestination && (pageContext.destination || pageContext.serviceSlug)) {
      const destStr = ((pageContext.destination || '') + ' ' + (pageContext.serviceSlug || '')).toLowerCase();
      if (destStr.includes('tirupati') || destStr.includes('tirumala') || destStr.includes('balaji')) {
        state.activeDestination = 'tirupati';
        state.serviceType = 'tour';
      } else if (destStr.includes('pondicherry') || destStr.includes('pondy') || destStr.includes('puducherry')) {
        state.activeDestination = 'pondicherry';
        state.serviceType = 'tour';
      } else if (destStr.includes('chidambaram') || destStr.includes('pichavaram')) {
        state.activeDestination = 'chidambaram';
        state.serviceType = 'tour';
      } else if (destStr.includes('thiruvannamalai') || destStr.includes('tiruvannamalai') || destStr.includes('girivalam')) {
        state.activeDestination = 'thiruvannamalai';
        state.serviceType = 'tour';
      } else if (destStr.includes('kanchipuram') || destStr.includes('kanchi') || destStr.includes('kancheepuram') || destStr.includes('kanchee') || destStr.includes('kanchepuram') || destStr.includes('kanjipuram') || destStr.includes('kanji') || destStr.includes('kanhipuram') || destStr.includes('காஞ்சிபுரம்') || destStr.includes('காஞ்சி')) {
        state.activeDestination = 'kanchipuram';
        state.serviceType = 'tour';
      } else if (destStr.includes('navagraha') || destStr.includes('kumbakonam')) {
        state.activeDestination = 'navagraha';
        state.serviceType = 'tour';
      } else if (destStr.includes('rameswaram') || destStr.includes('rameshwaram')) {
        state.activeDestination = 'rameswaram';
        state.serviceType = 'tour';
      } else if (destStr.includes('tiruchendur') || destStr.includes('thiruchendur')) {
        state.activeDestination = 'tiruchendur';
        state.serviceType = 'tour';
      } else if (destStr.includes('sabarimala') || destStr.includes('pamba')) {
        state.activeDestination = 'sabarimala';
        state.serviceType = 'tour';
      } else if (destStr.includes('vellore')) {
        state.activeDestination = 'vellore';
        state.serviceType = 'tour';
      } else if (destStr.includes('local') || pageContext.engine === 'LocalRental') {
        state.activeDestination = 'local';
        state.serviceType = 'local';
      } else if (destStr.includes('airport')) {
        state.activeDestination = 'airport';
        state.serviceType = 'airport';
      } else {
        const words = destStr.split(/[\s,]+/);
        for (const w of words) {
          if (KNOWN_DISTANCES_FROM_CHENNAI[w] !== undefined) {
            state.activeDestination = w;
            state.serviceType = 'outstation';
            break;
          }
        }
      }
    }

    if (state.vehicles.length === 0 && (pageContext.vehicleName || pageContext.vehicleId)) {
      const vStr = ((pageContext.vehicleName || '') + ' ' + (pageContext.vehicleId || '')).toLowerCase();
      if (vStr.includes('dzire') || vStr.includes('etios') || vStr.includes('sedan')) state.vehicles = ['sedan'];
      else if (vStr.includes('ertiga') || vStr.includes('xl6')) state.vehicles = ['ertiga'];
      else if (vStr.includes('crysta')) state.vehicles = ['crysta'];
      else if (vStr.includes('innova')) state.vehicles = ['innova'];
      else if (vStr.includes('tempo')) state.vehicles = ['tempo'];
    }

    if (!state.durationDays && pageContext.durationDays) {
      state.durationDays = pageContext.durationDays;
    }
    if (!state.durationHours && pageContext.durationHours) {
      state.durationHours = pageContext.durationHours;
    }
  }

  return state;
}

// Generate intelligent contextual response when user has an active on-screen calculation
function getOnScreenContextReply(
  state: ConversationState,
  pageContext: any,
  lastUserMsg: string,
  isTa: boolean
): string | null {
  if (!pageContext || !pageContext.totalFare) return null;

  const qLow = lastUserMsg.toLowerCase();
  const asksFor2Days = qLow.includes('2 day') || qLow.includes('two day') || qLow.includes('2-day') || qLow.includes('2 நாள்') || qLow.includes('2 நாட்கள்');
  const asksPrice = qLow.includes('price') || qLow.includes('cost') || qLow.includes('fare') || qLow.includes('rate') || qLow.includes('how much') || qLow.includes('quote') || qLow.includes('evlo') || qLow.includes('kattanam') || qLow.includes('tariff');
  const asksExplain = qLow.includes('explain') || qLow.includes('why') || qLow.includes('breakup') || qLow.includes('breakdown') || qLow.includes('details') || qLow.includes('screen') || qLow.includes('quote');

  const isRelevant = asksFor2Days || asksPrice || asksExplain || qLow.includes('this trip') || qLow.includes('my trip') || qLow.includes('selected') || qLow.includes('booking');
  if (!isRelevant) return null;

  const dest = pageContext.destination || (pageContext.serviceTitle ? pageContext.serviceTitle.replace(/Chennai to /i, '') : 'your trip');
  const vehicle = pageContext.vehicleName || 'Swift Dzire / Etios';
  const fare = pageContext.formattedFare || `₹${pageContext.totalFare?.toLocaleString('en-IN')}`;
  const durLabel = pageContext.durationLabel || `${pageContext.durationHours || 24} hrs`;
  const subText = pageContext.durationSubText || (pageContext.isProRata ? '1 Night Stay' : '');

  // Case 1: Pro-Rata (e.g. 36 hours / 1 Night Stay, user asks "for 2 days" or asks price)
  if (pageContext.isProRata) {
    const hrs = pageContext.durationHours || 36;
    const extraHrs = pageContext.extraHours || (hrs - 24);
    const savings = pageContext.savings ? `₹${pageContext.savings.toLocaleString('en-IN')}` : '₹1,750';
    const capFare = pageContext.maxCapFare ? `₹${pageContext.maxCapFare.toLocaleString('en-IN')}` : '₹9,500';

    const waMsg = `Hi Kalidass Travels, I have configured a ${durLabel} trip to ${dest} (${fare} for ${vehicle}). Please confirm availability.`;
    const waUrl = generateWhatsAppLink(waMsg);

    if (isTa) {
      return (
        `உங்கள் திரையில் தேர்ந்தெடுக்கப்பட்ட பயண அட்டவணை: **${durLabel} (${hrs} மணிநேரம் / ${subText || '1 இரவு தங்குதல்'})**:\n\n` +
        `• **திரையில் உள்ள புரோ-ரேட்டா கட்டணம்:** **${fare}** (${vehicle})\n` +
        `  உங்கள் பயணம் முழு 48 மணிநேரம் இல்லாமல் **${hrs} மணிநேரம்** மட்டுமே என்பதால், காளிதாஸ் டிராவல்ஸ் நியாயமான புரோ-ரேட்டா முறையில் கணக்கிட்டு முழு 2-நாள் கட்டணத்தை விட **${savings} மிச்சப்படுத்துகிறது**!\n\n` +
        `• **முழு 48-மணிநேர 2-நாள் பேக்கேஜ்:**\n` +
        `  நீங்கள் காரை முழு 48 மணிநேரமும் (2 முழு நாள்கள்) பயன்படுத்த விரும்பினால்:\n` +
        `  - **Swift Dzire / Etios (4 Seats):** ₹9,500\n` +
        `  - **Maruti Ertiga / XL6 (6 Seats):** ₹11,500\n` +
        `  - **Toyota Innova (7 Seats):** ₹12,500\n` +
        `  - **Innova Crysta:** ₹16,000\n\n` +
        `✅ **உள்ளடக்கம்:** சுத்தமான ஏசி கார், டிரைவர் பேட்டா, ஆந்திரா பெர்மிட் & திருமலை மலைப்பாதை அனுமதி.\n` +
        `🛡️ **பாலிசி:** காரை உறுதிசெய்து லாக் செய்ய **₹500 முன்பணம்** மட்டுமே. மீதமுள்ள தொகை பயண முடிவில்!\n\n` +
        `[👉 வாட்ஸ்அப்பில் முன்பதிவு செய்ய](${waUrl})`
      );
    }

    return (
      `I see your selected schedule on screen is **${durLabel}** (${hrs} hours${subText ? ` / ${subText}` : ''}) for **${dest}**:\n\n` +
      `• **Your On-Screen Pro-Rata Fare:** **${fare}** for **${vehicle}**\n` +
      `  Because your trip duration is **${hrs} hours** (rather than the full 48 hours), our transparent tariff charges you pro-rata for 1 Day + ${extraHrs} hrs, **saving you ${savings}** compared to the full 2-day package!\n\n` +
      `• **Full 48-Hour 2-Day Package Rates:**\n` +
      `  If you require the cab for the complete 48 hours (e.g. 2 full calendar days or returning late night on Day 2):\n` +
      `  - **Swift Dzire / Etios (4 Seats):** ₹9,500\n` +
      `  - **Maruti Ertiga / XL6 (6 Seats):** ₹11,500\n` +
      `  - **Toyota Innova (7 Seats):** ₹12,500\n` +
      `  - **Toyota Innova Crysta (7 Seats):** ₹16,000\n` +
      `  - **Tempo Traveller (12 Seats):** ₹19,500\n\n` +
      `✅ **Inclusions:** Dedicated AC Cab & Experienced Chauffeur, Fuel, AP State Border Permit, Tirumala Ghat Road ascent, and Driver Bata.\n` +
      `🛡️ **Policy:** Nominal **₹500 advance** to confirm & lock cab (avoids last-minute cancellation). Remaining balance paid post-trip!\n\n` +
      `[👉 Confirm Booking on WhatsApp](${waUrl})`
    );
  }

  // Case 2: Standard 1-Day on screen and customer asking "for 2 days"
  const is1Day = pageContext.durationDays === 1 || pageContext.durationHours <= 24;
  if (is1Day && asksFor2Days) {
    const waMsg = `Hi Kalidass Travels, I want to upgrade my ${dest} package from 1-day to 2-day. Please share availability.`;
    const waUrl = generateWhatsAppLink(waMsg);

    return (
      `On your screen, you currently have the **1-Day Package (${fare})** for **${vehicle}**.\n\n` +
      `If you'd like to extend to our official **2-Day Package** for **${dest}**, here are the fixed rates:\n\n` +
      `• **Swift Dzire / Etios (4 Seats):** ₹9,500\n` +
      `• **Maruti Ertiga / XL6 (6 Seats):** ₹11,500\n` +
      `• **Toyota Innova (7 Seats):** ₹12,500\n` +
      `• **Toyota Innova Crysta (7 Seats):** ₹16,000\n` +
      `• **Tempo Traveller (12 Seats):** ₹19,500\n\n` +
      `✅ **Inclusions:** Dedicated AC cab & chauffeur for 2 days. Driver bata included.\n` +
      `🛡️ **Policy:** ₹500 advance to confirm & lock cab. Balance paid post-trip!\n\n` +
      `[👉 Confirm 2-Day Package on WhatsApp](${waUrl})`
    );
  }

  // Case 3: Direct explanation of on-screen quote
  const waMsg = `Hi Kalidass Travels, I have a quote of ${fare} for ${dest} (${vehicle}). Please confirm cab availability.`;
  const waUrl = generateWhatsAppLink(waMsg);

  return (
    `Here is the verified breakdown for your on-screen quote of **${fare}** for **${dest}** (${vehicle}):\n\n` +
    `• **Vehicle:** ${vehicle} (${pageContext.passengers || '4'} Passengers)\n` +
    `• **Duration:** ${durLabel}${subText ? ` (${subText})` : ''}\n` +
    `• **Total Fare:** **${fare}**\n` +
    (pageContext.distanceKm ? `• **Distance:** ~${pageContext.distanceKm} km\n` : '') +
    `\n✅ **Transparent Pricing:** No hidden charges. Only nominal ₹500 advance to lock cab; pay balance directly after trip completion!\n\n` +
    `[👉 Confirm Booking on WhatsApp](${waUrl})`
  );
}

// Generate intelligent response based on conversation history, state, and on-screen context
export function processAiConciergeQuery(messages: ChatMessage[], pageContext?: any): { reply: string; source: string; meta?: any } {
  if (!messages || messages.length === 0) {
    return { reply: getHelpMenu('en'), source: 'autonomous_engine' };
  }

  const lastUserObj = [...messages].reverse().find((m) => m.role === 'user');
  const lastUserMessage = lastUserObj?.content || '';
  const lastAttachments = lastUserObj?.attachments || [];
  const state = parseConversationState(messages, pageContext);
  const qLower = lastUserMessage.toLowerCase();
  const isTa = state.language === 'ta';

  // If user uploaded attachments without specific text that matches a route, acknowledge them warmly
  if (lastAttachments.length > 0 && (!qLower.trim() || qLower.includes('attach') || qLower.includes('pdf') || qLower.includes('image') || qLower.includes('analyze'))) {
    const fileNames = lastAttachments.map((a) => `📎 **${a.name}**`).join(', ');
    const waUrl = generateWhatsAppLink(`Hi Kalidass Travels, I have a travel file (${lastAttachments.map((a) => a.name).join(', ')}) and would like a cab quote.`);
    return {
      reply:
        `Thanks for sharing ${fileNames}! 🙌\n\n` +
        `Tell me your **pickup point, destination, travel dates, and group size** (or tap an option below), and I'll calculate the exact fare right away.\n\n` +
        `• **Sedan (4+1):** ₹14/km (Min 250 km/day, ₹500 bata/day)\n` +
        `• **Ertiga (6+1):** ₹17/km (Min 250 km/day, ₹500 bata/day)\n` +
        `• **Innova Crysta (7+1):** ₹22/km (Min 250 km/day, ₹700 bata/day)\n\n` +
        `[👉 Send directly on WhatsApp](${waUrl})`,
      source: 'autonomous_engine',
      meta: { type: 'attachment_ack', files: lastAttachments.map((a) => a.name) }
    };
  }

  // ─── 1. POLICY, TRUST, ADVANCE & CANCELLATION INQUIRIES ─────────────────────────
  if (
    qLower.includes('advance') ||
    qLower.includes('deposit') ||
    qLower.includes('lock cab') ||
    qLower.includes('முன்பணம்') ||
    qLower.includes('advance evlo')
  ) {
    return {
      reply: getAdvancePolicyReply(isTa, state.activeDestination),
      source: 'autonomous_engine',
      meta: { type: 'policy', topic: 'advance' }
    };
  }

  // ─── 1.5. ACTIVE ON-SCREEN CALCULATION CONTEXT AWARENESS ────────────────────────
  if (pageContext && pageContext.totalFare) {
    const contextReply = getOnScreenContextReply(state, pageContext, lastUserMessage, isTa);
    if (contextReply) {
      return {
        reply: contextReply,
        source: 'contextual_engine',
        meta: { type: 'on_screen_context', fare: pageContext.totalFare, isProRata: pageContext.isProRata }
      };
    }
  }

  if (
    qLower.includes('cancel') ||
    qLower.includes('refund') ||
    qLower.includes('ரத்து') ||
    qLower.includes('திருப்பிக்கொடு')
  ) {
    return {
      reply: getCancellationPolicyReply(isTa),
      source: 'autonomous_engine',
      meta: { type: 'policy', topic: 'cancellation' }
    };
  }

  if (
    qLower.includes('driver safe') ||
    qLower.includes('driver verification') ||
    qLower.includes('night travel') ||
    qLower.includes('pvc') ||
    qLower.includes('safe') ||
    qLower.includes('பாதுகாப்பு') ||
    qLower.includes('டிரைவர்')
  ) {
    if (qLower.includes('driver') && !qLower.includes('acting driver') && (qLower.includes('safe') || qLower.includes('police') || qLower.includes('language') || qLower.includes('speak') || qLower.includes('who is') || qLower.includes('ratings'))) {
      return {
        reply: getDriverSafetyReply(isTa),
        source: 'autonomous_engine',
        meta: { type: 'policy', topic: 'driver_safety' }
      };
    }
  }

  if (
    qLower.includes('toll') ||
    qLower.includes('permit') ||
    qLower.includes('parking') ||
    qLower.includes('bata') ||
    qLower.includes('inclusion') ||
    qLower.includes('டூல்') ||
    qLower.includes('அனுமதி')
  ) {
    return {
      reply: getInclusionPolicyReply(isTa, state.activeDestination, state.durationDays || 1),
      source: 'autonomous_engine',
      meta: { type: 'policy', topic: 'inclusions' }
    };
  }

  // ─── 1.8. COMPLEX MULTI-DAY TOUR PLANNING & ITINERARIES ─────────────────────
  const isMultiDayPlanQuery =
    qLower.includes('itinerary') ||
    qLower.includes('tour plan') ||
    qLower.includes('plan my tour') ||
    qLower.includes('multi day') ||
    qLower.includes('multi-day') ||
    qLower.includes('multiple places') ||
    qLower.includes('multiple temples') ||
    qLower.includes('circuit') ||
    qLower.includes('சுற்றுலா திட்டம்') ||
    ((state.durationDays && state.durationDays >= 2) && (qLower.includes('plan') || qLower.includes('darshan') || qLower.includes('temple') || qLower.includes('places') || qLower.includes('visit')));

  if (isMultiDayPlanQuery) {
    const multiDayReply = getComplexMultiDayTourPlan(state, isTa, lastUserMessage);
    return {
      reply: multiDayReply,
      source: 'autonomous_multiday_planner',
      meta: { type: 'multi_day_tour_plan', days: state.durationDays || 3 }
    };
  }

  // ─── 2. FIXED TEMPLE / TOUR PACKAGES ──────────────────────────────────────────
  if (state.serviceType === 'tour' || state.activeDestination === 'tirupati' || state.activeDestination === 'chidambaram' || state.activeDestination === 'thiruvannamalai' || state.activeDestination === 'kanchipuram' || state.activeDestination === 'navagraha' || state.activeDestination === 'rameswaram' || state.activeDestination === 'tiruchendur' || state.activeDestination === 'sabarimala' || state.activeDestination === 'vellore' || state.activeDestination === 'pondicherry') {
    const quote = getTourPackageQuote(state, isTa);
    if (quote) {
      return { reply: quote, source: 'autonomous_engine', meta: { type: 'tour_quote', destination: state.activeDestination, days: state.durationDays || 1 } };
    }
  }

  // ─── 3. LOCAL CHENNAI HOURLY RENTALS ─────────────────────────────────────────
  if (state.serviceType === 'local' || qLower.includes('local') || qLower.includes('hourly') || qLower.includes('சென்னை லோக்கல்')) {
    return {
      reply: getLocalRentalQuote(state, isTa),
      source: 'autonomous_engine',
      meta: { type: 'local_quote', hours: state.durationHours || 8 }
    };
  }

  // ─── 4. CHENNAI AIRPORT TRANSFERS ────────────────────────────────────────────
  if (state.serviceType === 'airport' || qLower.includes('airport') || qLower.includes('flight') || qLower.includes('ஏர்போர்ட்')) {
    return {
      reply: getAirportTransferQuote(state, isTa),
      source: 'autonomous_engine',
      meta: { type: 'airport_quote', pickup: state.pickupLocation || 'Chennai City' }
    };
  }

  // ─── 5. ACTING DRIVER SERVICE ────────────────────────────────────────────────
  if (state.serviceType === 'acting_driver' || qLower.includes('acting driver') || qLower.includes('ஆக்டிங் டிரைவர்')) {
    return {
      reply: getActingDriverQuote(state, isTa),
      source: 'autonomous_engine',
      meta: { type: 'acting_driver_quote' }
    };
  }

  // ─── 6. CORPORATE MOBILITY ───────────────────────────────────────────────────
  if (state.serviceType === 'corporate' || qLower.includes('corporate') || qLower.includes('monthly rental') || qLower.includes('ets')) {
    return {
      reply: getCorporateQuote(isTa),
      source: 'autonomous_engine',
      meta: { type: 'corporate_quote' }
    };
  }

  // ─── 7. OUTSTATION DYNAMIC DISTANCE CALCULATION ──────────────────────────────
  if (state.activeDestination && KNOWN_DISTANCES_FROM_CHENNAI[state.activeDestination] !== undefined) {
    return {
      reply: getOutstationDynamicQuote(state, isTa),
      source: 'autonomous_engine',
      meta: { type: 'outstation_quote', destination: state.activeDestination, days: state.durationDays || 1 }
    };
  }

  // ─── 8. GENERAL OUTSTATION TARIFF CARD ───────────────────────────────────────
  if (qLower.includes('outstation') || qLower.includes('per km') || qLower.includes('tariff') || qLower.includes('rate card') || qLower.includes('வெளியூர்')) {
    return {
      reply: getGeneralOutstationTariff(isTa),
      source: 'autonomous_engine',
      meta: { type: 'general_outstation_tariff' }
    };
  }

  // ─── 9. CONTEXTUAL FALLBACK / SMART PROMPT ──────────────────────────────────
  return {
    reply: getContextualHelp(state, isTa),
    source: 'autonomous_engine',
    meta: { type: 'menu' }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// QUOTE BUILDERS & KNOWLEDGE FORMATTERS
// ─────────────────────────────────────────────────────────────────────────────

function getComplexMultiDayTourPlan(state: ConversationState, isTa: boolean, query: string): string {
  const qLower = (query || '').toLowerCase();

  let title = 'South Tamil Nadu Heritage & Spiritual Tour';
  let circuit = 'Chennai ➔ Madurai ➔ Rameshwaram ➔ Kanyakumari';
  let days = state.durationDays || 3;
  let totalKm = 1450;

  if (qLower.includes('navagraha') || qLower.includes('kumbakonam') || qLower.includes('9 temple') || qLower.includes('நவக்கிரக')) {
    title = 'Kumbakonam Navagraha 9 Temples Tour';
    circuit = 'Chennai ➔ Vaitheeswaran Koil ➔ Kumbakonam ➔ Thanjavur';
    days = state.durationDays || 3;
    totalKm = 780;
  } else if (qLower.includes('tirupati') || qLower.includes('kalahasti') || qLower.includes('திருப்பதி')) {
    title = 'Tirupati Balaji & Kalahasti 2-Day Darshan';
    circuit = 'Chennai ➔ Tirumala ➔ Tirupati ➔ Srikalahasti';
    days = 2;
    totalKm = 380;
  } else if (qLower.includes('pondy') || qLower.includes('pondicherry') || qLower.includes('chidambaram') || qLower.includes('pichavaram')) {
    title = 'Pondicherry, Pichavaram & Chidambaram Heritage Tour';
    circuit = 'Chennai ➔ Mahabalipuram ➔ Pondicherry ➔ Pichavaram ➔ Chidambaram';
    days = 2;
    totalKm = 520;
  } else if (qLower.includes('ooty') || qLower.includes('kodaikanal') || qLower.includes('munnar') || qLower.includes('hill')) {
    title = 'Ooty, Coonoor & Mudumalai Hill Station Retreat';
    circuit = 'Chennai ➔ Coimbatore ➔ Ooty ➔ Coonoor ➔ Mudumalai';
    days = state.durationDays || 4;
    totalKm = 1250;
  } else if (qLower.includes('tiruvannamalai') || qLower.includes('thiruvannamalai') || qLower.includes('girivalam') || qLower.includes('kanchipuram')) {
    title = 'Kanchipuram & Thiruvannamalai Girivalam Divine Tour';
    circuit = 'Chennai ➔ Kanchipuram ➔ Vellore Golden Temple ➔ Thiruvannamalai';
    days = 2;
    totalKm = 460;
  } else if (state.activeDestination) {
    const destName = state.activeDestination.toUpperCase();
    title = `${destName} ${days}-Day Extended Tour`;
    circuit = `Chennai ➔ ${destName} Sightseeing & Temples ➔ Return`;
    totalKm = Math.max((KNOWN_DISTANCES_FROM_CHENNAI[state.activeDestination] || 350) * 2, days * 250);
  }

  // Tariff rules: Min 250 km/day for cars, 300 km/day for tempo
  const billedKm = Math.max(totalKm, days * 250);
  const billedKmTempo = Math.max(totalKm, days * 300);

  const sedanFare = billedKm * 14 + days * 500;
  const ertigaFare = billedKm * 17 + days * 500;
  const crystaFare = billedKm * 22 + days * 700;
  const tempoFare = billedKmTempo * 24 + days * 800;

  let scheduleItems: any[] = [];
  if (title.includes('Navagraha')) {
    scheduleItems = [
      {
        day: 1,
        title: 'Vaitheeswaran Koil & Coastal Navagrahas',
        route: 'Chennai ➔ Sirkazhi ➔ Vaitheeswaran Koil (~260 km)',
        morning: '5:30 AM departure via NH 45/ECR. 10:30 AM Angarakan (Chevvai) Darshan at Vaitheeswaran Koil.',
        afternoon: 'Tiruvenkadu (Budhan) Darshan. 2:00 PM traditional South Indian lunch.',
        evening: 'Keezhaperumpallam (Kethu) & Thirunallar (Saneeswaran) evening darshan (opens 4:30 PM).',
        nightHalt: 'Kumbakonam Hotel'
      },
      {
        day: 2,
        title: 'Kumbakonam Core Planetary Temples',
        route: 'Kumbakonam local circuit (~90 km)',
        morning: '6:30 AM Thingalur (Chandran) & Alangudi (Guru) morning special abishekam.',
        afternoon: 'Rest during 12:30 PM - 4:00 PM temple closure. Relaxed lunch.',
        evening: 'Suriyanar Koil (Sun Temple) & Kanjanoor (Sukran). 7:30 PM visit Mahamaham Tank.',
        nightHalt: 'Kumbakonam Hotel'
      },
      {
        day: 3,
        title: 'Thirunageswaram & Thanjavur Grand Temple',
        route: 'Kumbakonam ➔ Thanjavur ➔ Chennai (~380 km)',
        morning: '7:00 AM Thirunageswaram (Raahu) Milk Abishekam (miraculous blue milk ritual).',
        afternoon: 'Thanjavur Brihadeeswarar Big Temple UNESCO marvel.',
        evening: 'Return highway drive to Chennai with dinner stop at Tindivanam.',
        nightHalt: 'Chennai Home Drop'
      }
    ];
  } else if (title.includes('Tirupati')) {
    scheduleItems = [
      {
        day: 1,
        title: 'Chennai to Tirumala Ascent',
        route: 'Chennai ➔ Tirupati ➔ Tirumala (~165 km, ~4 hrs)',
        morning: '6:00 AM departure via Tiruvallur highway. Ghat road ascent at Alipiri.',
        afternoon: 'Hotel check-in on hills or downhill. Tonsure / hair offering and Pushkarini bath.',
        evening: 'Special Entry Darshan (₹300 ticket or Divya Darshan) & Laddu Prasadam collection.',
        nightHalt: 'Tirupati / Tirumala Hotel'
      },
      {
        day: 2,
        title: 'Padmavathi Temple & Srikalahasti Rahu-Ketu Kshetra',
        route: 'Tirupati ➔ Tiruchanur ➔ Srikalahasti ➔ Chennai (~190 km)',
        morning: '7:30 AM Tiruchanur Goddess Padmavathi Ammavari Darshan.',
        afternoon: 'Drive to Srikalahasti (Vayu Lingam temple). Special Rahu-Ketu Sarpa Dosha Nivarana Pooja.',
        evening: 'Smooth highway return drop to your Chennai doorstep.',
        nightHalt: 'Chennai Home Drop'
      }
    ];
  } else {
    scheduleItems = [
      {
        day: 1,
        title: 'Chennai to Madurai Cultural Capital',
        route: 'Chennai ➔ Trichy ➔ Madurai (~460 km, ~7.5 hrs)',
        morning: '5:30 AM early start via NH 45 Grand Southern Trunk road. Tindivanam breakfast stop.',
        afternoon: 'Srirangam Ranganathaswamy Temple darshan. Madurai arrival by 4:00 PM.',
        evening: '6:00 PM Madurai Meenakshi Amman Temple Golden Lotus Tank & Night Palliarai Pooja.',
        nightHalt: 'Madurai Hotel'
      },
      {
        day: 2,
        title: 'Madurai to Rameshwaram Island',
        route: 'Madurai ➔ Ramanathapuram ➔ Rameshwaram (~175 km, ~3.5 hrs)',
        morning: '6:00 AM journey to Rameshwaram. Scenic drive across Pamban Sea Bridge.',
        afternoon: 'Agni Theertham sea bath, 22 sacred wells (Theerthams) dip & Ramanathaswamy Darshan.',
        evening: 'Dhanushkodi ghost town drive, Ram Setu zero point sunset & Dr. APJ Abdul Kalam Memorial.',
        nightHalt: 'Rameshwaram Hotel'
      },
      {
        day: 3,
        title: 'Tiruchendur Murugan Sea Temple & Kanyakumari / Return',
        route: 'Rameshwaram ➔ Tiruchendur ➔ Kanyakumari (~320 km)',
        morning: '6:30 AM Lord Murugan Sea-Shore Temple Darshan at Tiruchendur.',
        afternoon: 'Travel to Kanyakumari, Vivekananda Rock Memorial ferry & Thiruvalluvar Statue.',
        evening: 'Sunset viewing at Triveni Sangam (confluence of 3 seas). Onward or return drop.',
        nightHalt: 'Kanyakumari / Return Drop'
      }
    ];
  }

  const planJson = {
    title,
    days,
    circuit,
    totalKm,
    vehicles: [
      { id: 'sedan', name: 'Swift Dzire / Etios', pax: '4+1', fare: sedanFare, perKm: '₹14/km', bata: days * 500, luggage: '2 Medium Suitcases' },
      { id: 'ertiga', name: 'Maruti Ertiga AC', pax: '6+1', fare: ertigaFare, perKm: '₹17/km', bata: days * 500, luggage: 'Rooftop Luggage Carrier Included' },
      { id: 'crysta', name: 'Innova Crysta AC', pax: '7+1', fare: crystaFare, perKm: '₹22/km', bata: days * 700, luggage: 'Spacious Boot & Reclining Seats' },
      { id: 'tempo', name: 'Tempo Traveller 12S', pax: '12+1', fare: tempoFare, perKm: '₹24/km', bata: days * 800, luggage: 'Separate Rear Luggage Bay' }
    ],
    schedule: scheduleItems
  };

  const jsonStr = JSON.stringify(planJson);

  const waPromptMsg = `Hi Kalidass Travels, I would like to book the ${title} (${days} Days, ${circuit}). Please check driver availability.`;
  const waUrl = generateWhatsAppLink(waPromptMsg);

  if (isTa) {
    return (
      `**${title} (${days}-நாட்கள் சுற்றுலா திட்டம் & கட்டண விவரம்):**\n\n` +
      `• **பாதை (Circuit):** ${circuit}\n` +
      `• **மொத்த தொலைவு:** ~${totalKm} கி.மீ (குறைந்தபட்சம் ${billedKm} கி.மீ/நாள் கணக்கீடு)\n` +
      `• **வாகனம் & டிரைவர்:** சுத்தமான ஏசி வாகனம் மற்றும் அனுபவமிக்க டிரைவர் அனைத்து ${days} நாள்களும் உங்களுடன் இருப்பார்.\n\n` +
      `**கட்டண மதிப்பீடு:**\n` +
      `• **Swift Dzire / Etios (4+1):** ₹${sedanFare.toLocaleString('en-IN')}\n` +
      `• **Maruti Ertiga AC (6+1):** ₹${ertigaFare.toLocaleString('en-IN')} (கேரியர் வசதி)\n` +
      `• **Innova Crysta AC (7+1):** ₹${crystaFare.toLocaleString('en-IN')} (சொகுசு இருக்கைகள்)\n` +
      `• **Tempo Traveller (12+1):** ₹${tempoFare.toLocaleString('en-IN')}\n\n` +
      `🛡️ **முன்பதிவு உத்தரவாதம்:** ₹500 முன்பணம் செலுத்தி காரை லாக் செய்யலாம்.\n\n` +
      `[👉 வாட்ஸ்அப்பில் உறுதிப்படுத்தவும்](${waUrl})\n\n` +
      `:::ITINERARY_PLAN:::${jsonStr}:::END_ITINERARY_PLAN:::`
    );
  }

  return (
    `Here is your customized **${title} (${days} Days / ${days - 1} Nights)** day-by-day itinerary and fare estimate:\n\n` +
    `• **Circuit:** ${circuit}\n` +
    `• **Total Estimated Distance:** ~${totalKm} km (~${billedKm} km minimum billing @ 250 km/day)\n` +
    `• **Chauffeur & Cab:** Dedicated AC vehicle stays with you 24/7 for all ${days} days with zero extra hourly charges.\n\n` +
    `**ESTIMATED TOTAL FARE BREAKDOWN:**\n` +
    `• **Swift Dzire / Etios (4+1):** ₹${sedanFare.toLocaleString('en-IN')} (₹14/km + ₹${days * 500} bata)\n` +
    `• **Maruti Ertiga AC (6+1):** ₹${ertigaFare.toLocaleString('en-IN')} (₹17/km + ₹${days * 500} bata + carrier)\n` +
    `• **Innova Crysta AC (7+1):** ₹${crystaFare.toLocaleString('en-IN')} (₹22/km + ₹${days * 700} bata)\n` +
    `• **Tempo Traveller (12+1):** ₹${tempoFare.toLocaleString('en-IN')} (₹24/km + ₹${days * 800} bata)\n\n` +
    `🛡️ **Booking Policy:** ₹500 advance locks your vehicle. Remaining balance paid post-trip to driver.\n\n` +
    `[👉 Confirm This Tour on WhatsApp](${waUrl})\n\n` +
    `:::ITINERARY_PLAN:::${jsonStr}:::END_ITINERARY_PLAN:::`
  );
}

function calculateMultiDayTourRate(v: any, numDays: number): number {
  if (v.rates?.[numDays]) {
    return v.rates[numDays];
  }
  const availableDays = Object.keys(v.rates || {})
    .map(Number)
    .filter((n) => !Number.isNaN(n))
    .sort((a, b) => a - b);
  if (numDays <= 3) {
    if (v.rates?.[1]) return v.rates[1] * numDays;
    if (availableDays.length > 0) return v.rates[availableDays[0]];
    return 0;
  }
  const extraDays = numDays - 3;
  const day2 = v.rates?.[2] || v.rates?.[1] || 0;
  const day1 = v.rates?.[1] || 0;
  const extraPerDay = (day2 - day1) > 0 ? (day2 - day1) : ((v.rates?.[3] || day2) - day2);
  const base3 = v.rates?.[3] || (day1 * 3);
  return base3 + (extraDays * extraPerDay);
}

function getTourPackageQuote(state: ConversationState, isTa: boolean): string | null {
  const dest = state.activeDestination || 'tirupati';

  // Map destination to TOUR_CONFIG key
  const tourMap: Record<string, string> = {
    tirupati: 'tirupati-package',
    chidambaram: 'chidambaram-temple-trip',
    thiruvannamalai: 'thiruvannamalai-girivalam-trip',
    kanchipuram: 'kanchipuram-temple-trip',
    navagraha: 'navagraha-tour',
    rameswaram: 'rameswaram-2-days',
    tiruchendur: 'tiruchendur-temple-tour',
    sabarimala: 'sabarimala-trip',
    vellore: 'vellore-golden-temple',
    pondicherry: 'pondicherry-one-day-trip',
    thirukadaiyur: 'chennai-to-thirukadaiyur',
    velankanni: 'chennai-to-velankanni',
    munnar: 'chennai-to-munnar',
    moonar: 'chennai-to-munnar',
    coorg: 'chennai-to-coorg',
    madikeri: 'chennai-to-coorg',
    ooty: 'chennai-to-ooty-taxi',
    kodaikanal: 'chennai-to-kodaikanal-taxi',
    mysore: 'chennai-to-mysore-taxi',
    trichy: 'chennai-to-trichy-taxi',
    madurai: 'chennai-to-madurai-taxi',
    srikalahasti: 'chennai-to-srikalahasti',
    kanipakam: 'chennai-to-kanipakam',
    palani: 'chennai-to-palani',
    hogenakkal: 'chennai-to-hogenakkal',
    'kolli hills': 'chennai-to-kolli-hills',
    valparai: 'chennai-to-valparai',
    pollachi: 'chennai-to-pollachi',
    courtallam: 'chennai-to-courtallam',
    wayanad: 'chennai-to-wayanad',
    thekkady: 'chennai-to-thekkady',
    alleppey: 'chennai-to-alleppey',
    kanyakumari: 'chennai-to-kanyakumari',
    thanjavur: 'chennai-to-thanjavur',
    karaikudi: 'chennai-to-karaikudi',
    coimbatore: 'chennai-to-coimbatore',
    salem: 'chennai-to-salem',
    erode: 'chennai-to-erode',
    tirunelveli: 'chennai-to-tirunelveli',
    kochi: 'chennai-to-kochi',
    vijayawada: 'chennai-to-vijayawada',
    hyderabad: 'chennai-to-hyderabad',
    nellore: 'chennai-to-nellore'
  };

  const configKey = tourMap[dest] || 'tirupati-package';
  const config = (TOUR_CONFIGS as any)[configKey];

  if (!config) return null;

  const defaultDays = config.recommendedHours ? Math.max(Math.round(config.recommendedHours / 24), 1) : 1;
  const days = Math.max(state.durationDays || defaultDays, 1);

  const title = config.serviceTitle || `Chennai to ${dest.toUpperCase()} Tour`;
  const vehicles = config.vehicles || [];

  // Filter vehicles if customer specified preference
  let filteredVehicles = vehicles;
  if (state.vehicles && state.vehicles.length > 0) {
    filteredVehicles = vehicles.filter((v: any) => {
      const vId = (v.id || '').toLowerCase();
      const vName = (v.name || '').toLowerCase();
      return state.vehicles.some(
        (pref) =>
          vId.includes(pref) ||
          vName.includes(pref) ||
          (pref === 'sedan' && (vId === 'dzire' || vName.includes('etios'))) ||
          (pref === 'ertiga' && (vId === 'ertiga' || vName.includes('xl6'))) ||
          (pref === 'innova' && vId === 'innova') ||
          (pref === 'crysta' && (vId === 'crysta' || vName.includes('crysta'))) ||
          (pref === 'tempo' && (vId.includes('tempo') || vName.includes('tempo')))
      );
    });
    if (filteredVehicles.length === 0) filteredVehicles = vehicles;
  }

  // Format quotes list
  let lines: string[] = [];
  filteredVehicles.forEach((v: any) => {
    const rate = calculateMultiDayTourRate(v, days);
    const name = v.name || v.shortName || 'Cab';
    const tag = v.tag ? ` *(${v.tag})*` : '';
    lines.push(`• **${name} (${v.capacity} Seats):** ₹${rate.toLocaleString('en-IN')}${tag}`);
  });

  const tourSlug = tourMap[dest] || 'tirupati-package';
  const pageLink = `/services/${tourSlug}/?days=${days}`;
  const whatsappMsg = `Hi Kalidass Travels, I want to book Chennai to ${dest.toUpperCase()} - ${days} Days package. Please confirm availability.`;
  const waUrl = generateWhatsAppLink(whatsappMsg);

  const DEST_NAMES_TA: Record<string, string> = {
    tirupati: 'திருப்பதி',
    tirumala: 'திருமலை',
    chidambaram: 'சிதம்பரம்',
    pichavaram: 'பிச்சாவரம்',
    thiruvannamalai: 'திருவண்ணாமலை',
    tiruvannamalai: 'திருவண்ணாமலை',
    kanchipuram: 'காஞ்சிபுரம்',
    navagraha: 'கும்பகோணம் நவக்கிரக',
    kumbakonam: 'கும்பகோணம்',
    rameswaram: 'ராமேஸ்வரம்',
    rameshwaram: 'ராமேஸ்வரம்',
    tiruchendur: 'திருச்செந்தூர் முருகன் கோவில்',
    thiruchendur: 'திருச்செந்தூர் முருகன் கோவில்',
    sabarimala: 'சபரிமலை',
    vellore: 'வேலூர் பொற்கோவில்',
    pondicherry: 'பாண்டிச்சேரி',
    puducherry: 'பாண்டிச்சேரி',
    bangalore: 'பெங்களூரு',
    bengaluru: 'பெங்களூரு',
    madurai: 'மதுரை',
    coimbatore: 'கோயம்புத்தூர்',
    trichy: 'திருச்சி',
    salem: 'சேலம்',
    ooty: 'ஊட்டி',
    kodaikanal: 'கொடைக்கானல்',
    munnar: 'மூணார்',
    coorg: 'கூர்க்',
    velankanni: 'வேளாங்கண்ணி',
    kanyakumari: 'கன்யாகுமரி'
  };

  const destTa = DEST_NAMES_TA[dest] || dest.toUpperCase();

  if (isTa) {
    const durationLabel = days === 1 ? '1-நாள்' : `${days}-நாட்கள்`;
    return (
      `சென்னை ⇄ **${destTa} ${durationLabel} பேக்கேஜ்** அதிகாரப்பூர்வ கட்டணங்கள்:\n\n` +
      `${lines.join('\n')}\n\n` +
      `✅ **உள்ளடக்கம்:** சுத்தமான ஏசி வாகனம், டிரைவர் பேட்டா, திருமலை மலைப்பாதை அனுமதி & சுங்கக் கட்டணம் (1-நாள் பேக்கேஜில் அடங்கும்).\n` +
      `🛡️ **முன்பதிவு உத்தரவாதம்:** ₹500 முன்பணம் செலுத்தி காரை லாக் செய்யலாம் (கடைசி நேர ரத்து தவிர்க்க). மீதமுள்ள தொகை பயண முடிவில்!\n\n` +
      `[👉 ${durationLabel} கால்குலேட்டரில் பார்க்க](${pageLink})\n\n` +
      `[👉 வாட்ஸ்அப்பில் உறுதிப்படுத்தவும்](${waUrl})`
    );
  }

  const durationLabel = days === 1 ? '1-Day' : `${days}-Day`;
  const inclusionNote =
    dest === 'tirupati' && days === 1
      ? 'Fuel, FASTag Tolls, AP Border Permit, Tirumala Ghat Road ascent & Driver Bata.'
      : dest === 'tirupati'
        ? `Dedicated AC cab & experienced chauffeur staying with you for all ${days} days, Tirumala Ghat Road ascent & Driver Bata.`
        : config.inclusions?.multiDay || config.inclusions?.standard || `Dedicated AC cab & experienced chauffeur staying with you for all ${days} days & Driver Bata.`;

  return (
    `Here are our official **Chennai ⇄ ${dest.toUpperCase()} ${durationLabel} Package** rates:\n\n` +
    `${lines.join('\n')}\n\n` +
    `✅ **Inclusions:** ${inclusionNote}\n` +
    `🛡️ **Policy:** Nominal ₹500 advance to confirm & lock cab (avoids last-minute cancellation). Remaining balance paid post-trip!\n\n` +
    `[👉 Open ${dest.toUpperCase()} ${durationLabel} Calculator & View Live Quote](${pageLink})\n\n` +
    `[👉 Confirm Booking on WhatsApp](${waUrl})`
  );
}

function getOutstationDynamicQuote(state: ConversationState, isTa: boolean): string {
  const dest = state.activeDestination || 'bangalore';
  const oneWayKm = KNOWN_DISTANCES_FROM_CHENNAI[dest] || 300;
  const isOneWay = state.isOneWay;
  const days = Math.max(state.durationDays || Math.ceil((oneWayKm * (isOneWay ? 1 : 2)) / 300), 1);

  const totalKm = isOneWay ? oneWayKm : oneWayKm * 2;
  const billedKmCar = Math.max(totalKm, days * 250);
  const billedKmTempo = Math.max(totalKm, days * 300);

  // Exact calculations based on Master Tariff (including State Entry Permit)
  const sedanPermit = getStatePermitForRoute({ destinationText: dest, vehicleIdOrName: 'Swift Dzire' }).amount || 0;
  const ertigaPermit = getStatePermitForRoute({ destinationText: dest, vehicleIdOrName: 'Maruti Ertiga' }).amount || 0;
  const innovaPermit = getStatePermitForRoute({ destinationText: dest, vehicleIdOrName: 'Innova' }).amount || 0;
  const crystaPermit = getStatePermitForRoute({ destinationText: dest, vehicleIdOrName: 'Innova Crysta' }).amount || 0;
  const tempoPermit = getStatePermitForRoute({ destinationText: dest, vehicleIdOrName: 'Tempo Traveller' }).amount || 0;
  const urbaniaPermit = getStatePermitForRoute({ destinationText: dest, vehicleIdOrName: 'Force Urbania' }).amount || 0;

  const sedanCost = billedKmCar * 14 + days * 500 + sedanPermit;
  const ertigaCost = billedKmCar * 17 + days * 500 + ertigaPermit;
  const innovaCost = billedKmCar * 20 + days * 600 + innovaPermit;
  const crystaCost = billedKmCar * 22 + days * 700 + crystaPermit;
  const tempoCost = billedKmTempo * 24 + days * 800 + tempoPermit;
  const urbaniaCost = billedKmTempo * 38 + days * 1100 + urbaniaPermit;

  // Vehicle lines mapping
  const vehicleQuotesEn: Record<string, string> = {
    sedan: `• **AC Sedan (Dzire / Etios - 4 Seats):** ~₹${sedanCost.toLocaleString('en-IN')} (₹14/km + ₹${days * 500} Bata${sedanPermit > 0 ? ` + ₹${sedanPermit} State Permit` : ''})`,
    ertiga: `• **Maruti Ertiga / XL6 (6 Seats):** ~₹${ertigaCost.toLocaleString('en-IN')} (₹17/km + ₹${days * 500} Bata${ertigaPermit > 0 ? ` + ₹${ertigaPermit} State Permit` : ''})`,
    innova: `• **Toyota Innova (7 Seats):** ~₹${innovaCost.toLocaleString('en-IN')} (₹20/km + ₹${days * 600} Bata${innovaPermit > 0 ? ` + ₹${innovaPermit} State Permit` : ''})`,
    crysta: `• **Toyota Innova Crysta (7 Seats):** ~₹${crystaCost.toLocaleString('en-IN')} (₹22/km + ₹${days * 700} Bata${crystaPermit > 0 ? ` + ₹${crystaPermit} State Permit` : ''})`,
    tempo: `• **Tempo Traveller (12 Seats):** ~₹${tempoCost.toLocaleString('en-IN')} (₹24/km + ₹${days * 800} Bata${tempoPermit > 0 ? ` + ₹${tempoPermit} State Permit` : ''})`,
    urbania: `• **Force Urbania VIP Luxury (12+1 Seats):** ~₹${urbaniaCost.toLocaleString('en-IN')} (₹38/km + ₹${days * 1100} Bata${urbaniaPermit > 0 ? ` + ₹${urbaniaPermit} State Permit` : ''})`
  };

  const vehicleQuotesTa: Record<string, string> = {
    sedan: `• **AC Sedan (Dzire / Etios - 4 Seats):** ~₹${sedanCost.toLocaleString('en-IN')} (₹14/கி.மீ + ₹${days * 500} பேட்டா${sedanPermit > 0 ? ` + ₹${sedanPermit} மாநில அனுமதி` : ''})`,
    ertiga: `• **Maruti Ertiga / XL6 (6 Seats):** ~₹${ertigaCost.toLocaleString('en-IN')} (₹17/கி.மீ + ₹${days * 500} பேட்டா${ertigaPermit > 0 ? ` + ₹${ertigaPermit} மாநில அனுமதி` : ''})`,
    innova: `• **Toyota Innova (7 Seats):** ~₹${innovaCost.toLocaleString('en-IN')} (₹20/கி.மீ + ₹${days * 600} பேட்டா${innovaPermit > 0 ? ` + ₹${innovaPermit} மாநில அனுமதி` : ''})`,
    crysta: `• **Toyota Innova Crysta (7 Seats):** ~₹${crystaCost.toLocaleString('en-IN')} (₹22/கி.மீ + ₹${days * 700} பேட்டா${crystaPermit > 0 ? ` + ₹${crystaPermit} மாநில அனுமதி` : ''})`,
    tempo: `• **Tempo Traveller (12 Seats):** ~₹${tempoCost.toLocaleString('en-IN')} (₹24/கி.மீ + ₹${days * 800} பேட்டா${tempoPermit > 0 ? ` + ₹${tempoPermit} மாநில அனுமதி` : ''})`,
    urbania: `• **Force Urbania VIP Luxury (12+1 சொகுசு வேன்):** ~₹${urbaniaCost.toLocaleString('en-IN')} (₹38/கி.மீ + ₹${days * 1100} பேட்டா${urbaniaPermit > 0 ? ` + ₹${urbaniaPermit} மாநில அனுமதி` : ''})`
  };

  let selectedVehicles = Object.keys(vehicleQuotesEn);
  if (state.vehicles && state.vehicles.length > 0) {
    const matched = state.vehicles.filter((v) => vehicleQuotesEn[v]);
    if (matched.length > 0) selectedVehicles = matched;
  }

  const linesEn = selectedVehicles.map((k) => vehicleQuotesEn[k]).join('\n');
  const linesTa = selectedVehicles.map((k) => vehicleQuotesTa[k]).join('\n');

  const tripTypeLabel = isOneWay ? 'One-Way Drop' : `${days}-Day Round Trip`;
  const whatsappMsg = `Hi Kalidass Travels, I need a quote for Chennai to ${dest.toUpperCase()} (${tripTypeLabel}, ~${totalKm} km).`;
  const waUrl = generateWhatsAppLink(whatsappMsg);

  if (isTa) {
    return (
      `சென்னை ➔ **${dest.toUpperCase()} (${tripTypeLabel} ~${totalKm} கி.மீ)** மதிப்பீட்டு கட்டணங்கள்:\n\n` +
      `${linesTa}\n\n` +
      `📋 **விவரங்கள்:** குறைந்தபட்சம் 250 கி.மீ/நாள் கணக்கீடு. சுங்கக் கட்டணம் (FASTag Plazas) மற்றும் பார்க்கிங் நேரடி கட்டணம்.\n` +
      `🛡️ **உத்தரவாதம்:** ₹500 முன்பணம் செலுத்தி காரை லாக் செய்யலாம். மீதமுள்ள தொகை பயண முடிவில்!\n\n` +
      `[👉 வாட்ஸ்அப்பில் உறுதிப்படுத்தவும்](${waUrl})`
    );
  }

  return (
    `Here is the customized quote for **Chennai ⇄ ${dest.toUpperCase()} (${tripTypeLabel} ~${totalKm} km)**:\n\n` +
    `${linesEn}\n\n` +
    `📋 **Tariff Rules:**\n` +
    `• Minimum billing: 250 km / calendar day (300 km for Tempo Traveller).\n` +
    `• Highway FASTag tolls & interstate state permits payable at actuals.\n` +
    `🛡️ **Policy:** ₹500 advance to confirm & lock cab (prevents last-minute cancellation). Remaining balance post-trip!\n\n` +
    `[👉 Confirm Booking on WhatsApp](${waUrl})`
  );
}

function getLocalRentalQuote(state: ConversationState, isTa: boolean): string {
  const hours = state.durationHours || 8;
  const is4Hr = hours <= 4;
  const is8Hr = hours > 4 && hours <= 8;

  const whatsappMsg = `Hi Kalidass Travels, I need Chennai Local Rental (${hours} hrs) package. Please confirm booking.`;
  const waUrl = generateWhatsAppLink(whatsappMsg);

  if (isTa) {
    return (
      `**சென்னை நகர லோக்கல் வாடகை பேக்கேஜ்கள் (Chennai City Hourly Rentals):**\n\n` +
      `• **AC Sedan (Dzire / Etios):**\n` +
      `  - 4 மணிநேரம் / 40 கி.மீ: ₹1,350 (கூடுதல் கி.மீ: ₹15 | மணி: ₹150)\n` +
      `  - 8 மணிநேரம் / 80 கி.மீ: ₹2,200 (மிகப் பிரபலம்)\n` +
      `  - 10 மணிநேரம் / 100 கி.மீ: ₹2,600\n\n` +
      `• **Maruti Ertiga (6 சீட்டர்):**\n` +
      `  - 4 மணிநேரம் / 40 கி.மீ: ₹1,700 (கூடுதல் கி.மீ: ₹17 | மணி: ₹200)\n` +
      `  - 8 மணிநேரம் / 80 கி.மீ: ₹2,800\n\n` +
      `• **Toyota Innova (7 சீட்டர்):**\n` +
      `  - 8 மணிநேரம் / 80 கி.மீ: ₹3,200 | Innova Crysta: ₹4,500\n\n` +
      `🛡️ **உத்தரவாதம்:** உள்ளூர் வாடகைக்கு ₹0 முன்பணம் — பயண முடிவில் முழு கட்டணம் செலுத்தலாம்!\n\n` +
      `[👉 வாட்ஸ்அப்பில் புக் செய்ய](${waUrl})`
    );
  }

  return (
    `Here are our official **Chennai City Local Rental Packages**:\n\n` +
    `• **AC Sedan (Dzire / Etios):**\n` +
    `  - 4 hrs / 40 km: ₹1,350 (Extra km: ₹15 | Extra hr: ₹150)\n` +
    `  - 8 hrs / 80 km: ₹2,200 *(Most Popular for City Shopping & Meetings)*\n` +
    `  - 10 hrs / 100 km: ₹2,600\n` +
    `  - 12 hrs / 120 km: ₹3,050\n\n` +
    `• **Maruti Ertiga / XL6 (6 Seats):**\n` +
    `  - 4 hrs / 40 km: ₹1,700 (Extra km: ₹17 | Extra hr: ₹200)\n` +
    `  - 8 hrs / 80 km: ₹2,800\n` +
    `  - 10 hrs / 100 km: ₹3,400\n\n` +
    `• **Toyota Innova / Crysta:**\n` +
    `  - Innova (8 hrs / 80 km): ₹3,200\n` +
    `  - Innova Crysta (8 hrs / 80 km): ₹4,500\n\n` +
    `🛡️ **Policy:** ₹500 advance to confirm & lock cab (100% deducted from bill; balance after trip)!\n\n` +
    `[👉 Book on WhatsApp](${waUrl})`
  );
}

function getAirportTransferQuote(state: ConversationState, isTa: boolean): string {
  const pickup = (state.pickupLocation || 'velachery').toLowerCase();
  const rates = AIRPORT_RATES[pickup] || AIRPORT_RATES['default'];
  const hubName = pickup.charAt(0).toUpperCase() + pickup.slice(1);

  const whatsappMsg = `Hi Kalidass Travels, I need Chennai Airport transfer to/from ${hubName}. Please confirm.`;
  const waUrl = generateWhatsAppLink(whatsappMsg);

  if (isTa) {
    return (
      `**சென்னை விமான நிலைய (MAA Airport) டாக்சி கட்டணங்கள் (${hubName}):**\n\n` +
      `• **AC Sedan (Dzire / Etios - 4 Seats):** ₹${rates.sedan}\n` +
      `• **Maruti Ertiga (6 Seats):** ₹${rates.ertiga}\n` +
      `• **Toyota Innova (7 Seats):** ₹${rates.innova}\n\n` +
      `✈️ **விமான நிலைய பிரத்யேக உத்தரவாதங்கள்:**\n` +
      `• **முன்கூட்டியே ஓட்டுநர் விவரங்கள்:** உங்கள் புறப்படும் விமான நிலையத்தில் நீங்கள் **விமானத்தில் ஏறும் முன்பே (Before Takeoff)** ஓட்டுநர் பெயர், எண் மற்றும் கார் விவரங்கள் வாட்ஸ்அப்பில் அனுப்பப்படும்!\n` +
      `• நேரடி விமான ரேடார் கண்காணிப்பு — விமான தாமதத்திற்கு கூடுதல் காத்திருப்பு கட்டணம் இல்லை (₹0 Waiting Charge).\n` +
      `• 24/7 டெர்மினல் வருகை வாசலில் வரவேற்பு & உடனடி பிக்கப்.\n` +
      `🛡️ **முன்பணம்:** ₹500 முன்பணம் லாக் செய்ய (பில்லில் கழிக்கப்படும்) — மீதம் பயண முடிவில்.\n\n` +
      `[👉 வாட்ஸ்அப்பில் டாக்சி புக் செய்ய](${waUrl})`
    );
  }

  return (
    `Here are our fixed **Chennai Airport (MAA) Taxi Transfer** rates to/from **${hubName}**:\n\n` +
    `• **AC Sedan (Dzire / Etios - 4 Seats):** ₹${rates.sedan}\n` +
    `• **Maruti Ertiga / XL6 (6 Seats):** ₹${rates.ertiga}\n` +
    `• **Toyota Innova (7 Seats):** ₹${rates.innova}\n\n` +
    `✈️ **Airport Operational Guarantees:**\n` +
    `• **Chauffeur Details Before Takeoff:** Driver details (chauffeur name, mobile, vehicle number) are sent on WhatsApp **before your flight takes off** from your origin airport — offering 100% peace of mind before boarding!\n` +
    `• **Live Flight Radar Tracking:** Zero waiting charge penalty for flight delays.\n` +
    `• 24/7 doorstep pickup or terminal exit greeting.\n` +
    `🛡️ **Payment:** ₹500 advance deposit to lock cab (deducted from bill) — pay balance after drop.\n\n` +
    `[👉 Book Airport Cab on WhatsApp](${waUrl})`
  );
}

function getActingDriverQuote(state: ConversationState, isTa: boolean): string {
  const isTaQuery = isTa;
  const whatsappMsg = `Hi Kalidass Travels, I want to hire an Acting Driver for my personal car.`;
  const waUrl = generateWhatsAppLink(whatsappMsg);

  if (isTaQuery) {
    return (
      `**சொந்த காருக்கான ஆக்டிங் டிரைவர் கட்டணங்கள் (Acting Driver Service in Chennai):**\n\n` +
      `• **சென்னை நகரத்திற்குள் (City Duty):**\n` +
      `  - 4 மணிநேரம்: ₹750 (கூடுதல் மணி: ₹120)\n` +
      `  - 8 மணிநேரம்: ₹1,200 (முழு நாள் பணி)\n` +
      `  - இரவு நேர ஓட்டுநர் கட்டணம் (10:00 PM - 5:00 AM): ₹150\n\n` +
      `• **வெளியூர் பயணம் (Outstation Round Trip - உணவு பேட்டா உட்பட):**\n` +
      `  - **Hatchback & Sedan:** ₹1,700 / நாள் (₹1,400 பேட்டா + ₹300 உணவு)\n` +
      `  - **Compact SUV (Ertiga / Creta):** ₹1,800 / நாள் (₹1,500 பேட்டா + ₹300 உணவு)\n` +
      `  - **Premium SUV (Innova Crysta):** ₹1,900 / நாள் (₹1,600 பேட்டா + ₹300 உணவு)\n` +
      `  - **Luxury European (BMW / Audi):** ₹2,200 / நாள் (₹1,900 பேட்டா + ₹300 உணவு)\n\n` +
      `• **வெளியூர் ஒரு வழி டிராப் (One-Way Relocation):** தூரத்திற்கு ஏற்ப டிரைவர் பேட்டா + அரசு SETC பேருந்து கட்டணம் + உணவு (பாண்டிச்சேரி ₹1,900 | பெங்களூரு ₹2,820 | மதுரை ₹3,750).\n\n` +
      `👮 **பாதுகாப்பு:** அனைத்து ஓட்டுநர்களும் தமிழ்நாடு போலீஸ் சரிபார்ப்பு சான்றிதழ் (PVC Verified) பெற்றவர்கள் மற்றும் Manual, Automatic (AT/DCT), EV நிபுணர்கள்.\n` +
      `🛡️ **பாலிசி:** ₹500 முன்பணம் லாக் செய்ய (பில்லில் கழிக்கப்படும்) — மீதமுள்ள தொகை பணி முடிந்த பின்!\n\n` +
      `[👉 வாட்ஸ்அப்பில் டிரைவரை அழைக்க](${waUrl})`
    );
  }

  return (
    `Here are our verified **Acting Driver Services** for your personal car (MT / AT / EV):\n\n` +
    `• **Chennai City Duty:**\n` +
    `  - 4 Hours: ₹750 (Extra hour: ₹120)\n` +
    `  - 8 Hours: ₹1,200 *(Full Day Duty)*\n` +
    `  - Night drive allowance (10:00 PM - 5:00 AM): ₹150\n\n` +
    `• **Outstation Round Trip (Your Car - Driver meals included):**\n` +
    `  - **Hatchback & Sedan:** ₹1,700 / day (₹1,400 base bata + ₹300 food)\n` +
    `  - **Compact SUV / MPV (Ertiga, Creta, Seltos):** ₹1,800 / day (₹1,500 bata + ₹300 food)\n` +
    `  - **Premium SUV / MUV (Innova Crysta, Fortuner):** ₹1,900 / day (₹1,600 bata + ₹300 food)\n` +
    `  - **Luxury European (BMW, Mercedes-Benz, Audi):** ₹2,200 / day (₹1,900 bata + ₹300 food)\n` +
    `  - *Night Stay:* Free driver dormitory at hotels (TNCDBR rules); ₹300/night lodging allowance if private stay has no dorm.\n\n` +
    `• **Outstation One-Way Drop:** Tiered Driver Bata (1.0x–2.5x by distance) + Return Govt SETC Bus Ticket + Food Allowance (e.g., Pondicherry ₹1,900 | Bangalore ₹2,820 | Madurai ₹3,750).\n\n` +
    `👮 **Safety & Verification:**\n` +
    `• 100% Police Clearance Certificate (PVC Cleared) professional chauffeurs.\n` +
    `• Experienced with manual, automatic (CVT, DCT, Torque Converter), and EV vehicles.\n` +
    `🛡️ **Policy:** **₹500 advance deposit** to lock driver (deducted from bill) — balance after service completion!\n\n` +
    `[👉 Book Driver on WhatsApp](${waUrl})`
  );
}

function getCorporateQuote(isTa: boolean): string {
  const waUrl = generateWhatsAppLink('Hi Kalidass Travels, We would like to inquire about Corporate Cab Services & Monthly Car Rental.');
  if (isTa) {
    return (
      `**கார்ப்பரேட் மொபிலிட்டி & மாதாந்திர கார் வாடகை (Corporate & ETS):**\n\n` +
      `• **ஊழியர் பிக்கப் & டிராப் (ETS):** OMR, Guindy, Ambattur IT பார்க் ஊழியர்களுக்கான ஷிப்ட் போக்குவரத்து.\n` +
      `• **மாதாந்திர நிர்வாகி கார் (Monthly Retainer):** பிரத்யேக ஓட்டுநருடன் கூடிய Dzire, Etios, Innova Crysta.\n` +
      `• **100% ஜிஎஸ்டி இன்வாய்ஸ்:** முறையான பில்லிங் மற்றும் ஜிஎஸ்டி வரவு.\n\n` +
      `[👉 வாட்ஸ்அப்பில் தொடர்பு கொள்ள](${waUrl})`
    );
  }

  return (
    `**Corporate Mobility & Monthly Car Retainer Services:**\n\n` +
    `• **Employee Transport Services (ETS):** Punctual shift commute for IT corridors (OMR, Guindy, Porur).\n` +
    `• **Monthly Executive Cabs:** Dedicated chauffeur with sedan or Innova Crysta on monthly retainer.\n` +
    `• **Compliance & GST:** 100% itemized invoicing with GST compliance for seamless company expense claims.\n\n` +
    `[👉 Inquire on WhatsApp](${waUrl})`
  );
}

function getAdvancePolicyReply(isTa: boolean, destination: string | null): string {
  const destName = destination ? destination.toUpperCase() : 'your journey';
  const waUrl = generateWhatsAppLink(`Hi Kalidass Travels, I want to pay ₹500 advance and lock my cab for ${destName}.`);

  if (isTa) {
    return (
      `🛡️ **Kalidass Travels முன்பணம் கொள்கை (Advance Payment Policy):**\n\n` +
      `1. **₹500 மட்டுமே முன்பணம்:** அனைத்து பயணங்களுக்கும் உங்கள் காரை பிரத்யேகமாக லாக் செய்யவும், கடைசி நேர ரத்துகளைத் தவிர்க்கவும் ₹500 மட்டுமே பெறப்படுகிறது.\n` +
      `2. **பில்லில் கழித்தல் உத்தரவாதம்:** இந்த ₹500 கூடுதல் கட்டணம் அல்ல — இது உங்கள் மொத்த பயணக் கட்டணத்தில் கழிக்கப்படும் (மொத்த கட்டணம் − ₹500 முன்பணம் = மீதமுள்ள நிகரத் தொகை பயண முடிவில் டிரைவரிடம் செலுத்தலாம்).\n` +
      `3. **100% ரீஃபண்ட்:** பயணத்திற்கு 6 மணிநேரம் முன்பு ரத்து செய்தால் ₹500 முழுமையாக திரும்ப வழங்கப்படும்.\n\n` +
      `[👉 ₹500 செலுத்தி காரை லாக் செய்ய வாட்ஸ்அப் செல்லவும்](${waUrl})`
    );
  }

  return (
    `🛡️ **Kalidass Travels Advance Payment Policy:**\n\n` +
    `1. **Nominal ₹500 Advance:** For all trips and packages (${destName}), we collect only **₹500 advance** to lock your cab and schedule your verified chauffeur. This protects against last-minute cancellations.\n` +
    `2. **100% Deducted from Final Bill:** The ₹500 advance is NOT an extra fee — it is deducted from your quoted total (e.g. Total Fare − ₹500 Advance = Net Balance payable directly to chauffeur upon trip completion).\n` +
    `3. **100% Refund Guarantee:** If canceled up to 6 hours before departure, your ₹500 advance is fully refunded immediately.\n\n` +
    `[👉 Pay ₹500 Advance & Lock Cab on WhatsApp](${waUrl})`
  );
}

function getCancellationPolicyReply(isTa: boolean): string {
  const waUrl = generateWhatsAppLink('Hi Kalidass Travels, I have a question regarding trip cancellation.');
  if (isTa) {
    return (
      `🛡️ **ரத்து மற்றும் ரீஃபண்ட் கொள்கை (Cancellation & Refund Policy):**\n\n` +
      `• **வெளியூர் & கோவில் சுற்றுலா:** பயண தொடக்கத்திற்கு **6 மணிநேரம் முன்பு வரை** ரத்து செய்தால், நீங்கள் செலுத்திய ₹500 முன்பணம் 100% முழுமையாக திருப்பித் தரப்படும்.\n` +
      `• **6 மணிநேரத்திற்குள் ரத்து:** டிரைவர் ஒதுக்கீடு இழப்பீடாக ₹500 பிடிக்கப்படும்.\n` +
      `• **லோக்கல் வாடகை & ஆக்டிங் டிரைவர்:** பயணத்திற்கு 2 மணிநேரம் முன்பு வரை எந்த கட்டணமும் இன்றி இலவசமாக ரத்து செய்யலாம்.\n\n` +
      `[👉 உதவிக்கு வாட்ஸ்அப் தொடர்பு கொள்ளவும்](${waUrl})`
    );
  }

  return (
    `🛡️ **Kalidass Travels Cancellation & Refund Policy:**\n\n` +
    `• **Outstation & Tour Packages:** Cancel up to **6 hours prior to journey departure** for a **100% full refund** of your ₹500 advance deposit.\n` +
    `• **Late Cancellations (< 6 hours):** If canceled within 6 hours or upon last-minute passenger no-show, ₹500 is retained towards driver scheduling compensation.\n` +
    `• **Local City & Acting Drivers:** Free cancellation up to 2 hours before scheduled pickup time.\n\n` +
    `[👉 Contact Support on WhatsApp](${waUrl})`
  );
}

function getDriverSafetyReply(isTa: boolean): string {
  const drivers = siteContent.drivers || [];
  const driverNames = drivers.slice(0, 4).map((d: any) => d.name).join(', ');
  const waUrl = generateWhatsAppLink('Hi Kalidass Travels, I would like to know more about chauffeur safety for our family trip.');

  if (isTa) {
    return (
      `👮 **ஓட்டுநர் பாதுகாப்பு & சரிபார்ப்பு (Driver Safety Protocols):**\n\n` +
      `• **காவல்துறை சரிபார்ப்பு:** எங்கள் அனைத்து ஓட்டுநர்களும் (${driverNames} போன்ற 11+ ஓட்டுநர்கள்) தமிழ்நாடு போலீஸ் PVC சரிபார்ப்பு பெற்றவர்கள்.\n` +
      `• **அனுபவம்:** குறைந்தபட்சம் 5 முதல் 25+ ஆண்டுகள் நெடுஞ்சாலை ஓட்டுநர் அனுபவம் கொண்ட குடும்ப நட்பு ஓட்டுநர்கள்.\n` +
      `• **பன்மொழி திறன்:** தமிழ், ஆங்கிலம், மற்றும் இந்தி சரளமாக பேசக்கூடியவர்கள்.\n` +
      `• **இரவு நேர பாதுகாப்பு:** மது அருந்தாத, சோர்வு மேலாண்மை நெறிமுறைகளைப் பின்பற்றும் தொழில்முறை ஓட்டுநர்கள்.\n\n` +
      `[👉 வாட்ஸ்அப்பில் தொடர்பு கொள்ள](${waUrl})`
    );
  }

  return (
    `👮 **Kalidass Travels Chauffeur Safety & Verification Standards:**\n\n` +
    `• **Police Background Cleared (PVC):** 100% of our chauffeurs (${driverNames}, etc.) undergo rigorous background verification.\n` +
    `• **5 to 25+ Years Experience:** Disciplined highway driving with proven safety records for family & senior citizen travel.\n` +
    `• **Multilingual:** Fluent in Tamil, English, and Hindi for seamless communication.\n` +
    `• **Zero Alcohol & Night Safety:** Strict fatigue management, punctual arrival, and sanitized air-conditioned vehicles.\n\n` +
    `[👉 Speak with Us on WhatsApp](${waUrl})`
  );
}

function getInclusionPolicyReply(isTa: boolean, destination: string | null, days: number): string {
  const isTirupati1Day = destination === 'tirupati' && days === 1;

  if (isTirupati1Day) {
    if (isTa) {
      return (
        `✅ **திருப்பதி 1-நாள் பேக்கேஜ் உள்ளடக்கம் (All-Inclusive):**\n\n` +
        `• டீசல்/பெட்ரோல் எரிபொருள் கட்டணம் அடங்கும்.\n` +
        `• தேசிய நெடுஞ்சாலை சுங்க கட்டணம் (NH Tolls) அடங்கும்.\n` +
        `• ஆந்திர எல்லை நுழைவு வரி அனுமதி (AP State Permit) அடங்கும்.\n` +
        `• திருமலை மலைப்பாதை அனுமதி & கட்டணம் அடங்கும்.\n` +
        `• ஓட்டுநர் பேட்டா அடங்கும்.\n` +
        `*(தரிசன டிக்கெட்டுகள் மற்றும் உணவு பயணிகளுடையது)*`
      );
    }
    return (
      `✅ **Chennai ⇄ Tirupati 1-Day Package Inclusions (All-Inclusive):**\n\n` +
      `• Vehicle hire & round-trip fuel included.\n` +
      `• NH FASTag highway toll plaza fees included.\n` +
      `• Andhra Pradesh Interstate State Border Permit included.\n` +
      `• Tirumala Ghat Road ascent entry & driver bata included.\n` +
      `*(Darshan tickets & personal food expenses are to be arranged directly by passengers).*`
    );
  }

  if (isTa) {
    return (
      `📋 **கட்டண உள்ளடக்கம் & கூடுதல் விவரங்கள் (Tariff Inclusions):**\n\n` +
      `• **அடங்கியவை:** வாகனம் வாடகை, எரிபொருள் மற்றும் டிரைவர் தினசரி பேட்டா.\n` +
      `• **நேரடி கட்டணங்கள்:** நெடுஞ்சாலை டோல் (FASTag Plazas), பார்க்கிங் மற்றும் வெளிமாநில எல்லை அனுமதி வரி (தேவைப்படின்) அசல் ரசீது படி நேரடி கட்டணம்.\n` +
      `🛡️ ₹500 முன்பணம் செலுத்தி காரை லாக் செய்யலாம், மீதமுள்ள தொகை பயண முடிவில்.`
    );
  }

  return (
    `📋 **Tariff Inclusions & Transparent Billing:**\n\n` +
    `• **Included in Quote:** Dedicated AC cab, complete vehicle fuel, driver daily bata, and official State Entry Permit (Parivahan Checkpost Tax where applicable).\n` +
    `• **Payable at Actuals:** Highway FASTag tolls and airport/parking charges are payable directly as per actual receipts.\n` +
    `🛡️ ₹500 advance locks cab, balance post-trip!`
  );
}

function getGeneralOutstationTariff(isTa: boolean): string {
  const waUrl = generateWhatsAppLink('Hi Kalidass Travels, I would like to get a quote for outstation cab booking.');
  if (isTa) {
    return (
      `Here are our official **Outstation Tariff Rates**:\n\n` +
      `• **Swift Dzire / Etios (4 Seats):** ₹14 / கி.மீ (டிரைவர் பேட்டா ₹500/நாள்)\n` +
      `• **Maruti Ertiga (6 Seats):** ₹17 / கி.மீ (டிரைவர் பேட்டா ₹500/நாள்)\n` +
      `• **Toyota Innova (7 Seats):** ₹20 / கி.மீ (டிரைவர் பேட்டா ₹600/நாள்)\n` +
      `• **Toyota Innova Crysta (7 Seats):** ₹22 / கி.மீ (டிரைவர் பேட்டா ₹700/நாள்)\n` +
      `• **Tempo Traveller (12 Seats):** ₹24 / கி.மீ (டிரைவர் பேட்டா ₹800/நாள்)\n\n` +
      `📋 ஒரு நாளைக்கு குறைந்தபட்சம் 250 கி.மீ (டெம்போ 300 கி.மீ). ₹500 முன்பணம் செலுத்தி காரை லாக் செய்யலாம்.\n\n` +
      `📲 [👉 வாட்ஸ்அப்பில் புக் செய்ய](${waUrl})`
    );
  }

  return (
    `Here are our official **Outstation & Intercity Tariff Rates**:\n\n` +
    `• **Swift Dzire / Etios (4 Seats):** ₹14 / km (Min 250 km/day, Driver Bata ₹500/day)\n` +
    `• **Maruti Ertiga / XL6 (6 Seats):** ₹17 / km (Min 250 km/day, Driver Bata ₹500/day)\n` +
    `• **Toyota Innova (7 Seats):** ₹20 / km (Min 250 km/day, Driver Bata ₹600/day)\n` +
    `• **Toyota Innova Crysta (7 Seats):** ₹22 / km (Min 250 km/day, Driver Bata ₹700/day)\n` +
    `• **Tempo Traveller (12 Seats):** ₹24 / km (Min 300 km/day, Driver Bata ₹800/day)\n\n` +
    `🛡️ **Guarantee:** ₹500 advance to confirm & lock cab (avoids last-minute cancellation). Remaining balance post-trip.\n\n` +
    `📲 [👉 Book on WhatsApp](${waUrl})`
  );
}

function getContextualHelp(state: ConversationState, isTa: boolean): string {
  const waUrl = generateWhatsAppLink('Hi Kalidass Travels, I need travel assistance.');
  if (isTa) {
    return (
      `வணக்கம்! Kalidass Travels கட்டணங்களை உடனுக்குடன் கணக்கிடலாம்:\n\n` +
      `• 🕉️ **திருப்பதி 1 அல்லது 2-நாள்:** Sedan ₹6,000 | Ertiga ₹7,500 (2-நாள்: ₹9,500 / ₹11,500)\n` +
      `• ⏱️ **சென்னை லோக்கல் 8hr:** Sedan ₹2,200 | Ertiga ₹2,800\n` +
      `• 🛣️ **வெளியூர் (Outstation):** ₹14/கி.மீ Sedan | ₹17/கி.மீ Ertiga | ₹20/கி.மீ Innova\n` +
      `• 🏖️ **பாண்டிச்சேரி:** Sedan ₹4,500 | Ertiga ₹5,800\n` +
      `• ✈️ **சென்னை ஏர்போர்ட் டாக்ஸி:** ₹500 முதல் ₹800 வரை\n\n` +
      `உங்கள் பயண இடம் அல்லது விருப்பத்தை டைப் செய்யவும் (அல்லது மைக் பட்டனைத் தட்டி குரல் மூலமாகவும் பேசலாம்)!`
    );
  }

  return (
    `I can instantly quote fares for you using Kalidass Travels' rate card:\n\n` +
    `• 🕉️ **Tirupati Balaji (1, 2 or 3 Days):** Sedan ₹6,000 / ₹9,500 | Ertiga ₹7,500 / ₹11,500\n` +
    `• ⏱️ **Local Chennai (4hr / 8hr / 10hr):** Sedan ₹2,200 | Ertiga ₹2,800 (8hr pkg)\n` +
    `• 🛣️ **Outstation Intercity:** ₹14/km Sedan | ₹17/km Ertiga | ₹20/km Innova\n` +
    `• 🏖️ **Pondicherry, Chidambaram, Navagraha, Rameswaram, etc.**\n` +
    `• ✈️ **Chennai Airport Taxi (MAA):** Fixed transfers across all localities\n` +
    `• 👮 **Acting Drivers:** For your personal car from ₹500 (city) / ₹1,100 (outstation)\n\n` +
    `Tell me your travel destination or vehicle preference to get started!`
  );
}

function getHelpMenu(lang: string): string {
  return (
    `Vanakkam! I am here to help you 24/7 with Kalidass Travels fares and bookings.\n\n` +
    `Which trip can I assist you with today?\n` +
    `• 🕉️ Tirupati Balaji (1, 2 or 3 Days)\n` +
    `• ⏱️ Local Chennai Hourly Rental\n` +
    `• 🛣️ Outstation to Bangalore, Pondy, Madurai, Coimbatore, etc.\n` +
    `• ✈️ Chennai Airport Transfers\n` +
    `• 👮 Acting Drivers for your car`
  );
}
