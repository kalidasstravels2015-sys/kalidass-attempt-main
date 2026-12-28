/**
 * International & Domestic Luggage & Boot Space Engine for Kalidass Travels.
 * Uses real airline suitcase dimensions/weights + actual Indian cab boot constraints
 * (including CNG cylinder impact in commercial sedans & 3rd-row fold in SUVs/MUVs).
 */

export const BAG_SIZE_EXAMPLES = [
  {
    id: 'large',
    title: 'Large Check-in',
    airlineSpec: '28–30" (71–76 cm) • 23–32 kg',
    everydayDesc: 'International check-in suitcase (waist-high, heavy).',
  },
  {
    id: 'medium',
    title: 'Medium Suitcase',
    airlineSpec: '24–26" (61–66 cm) • 15–20 kg',
    everydayDesc: 'Standard check-in trolley (knee-high).',
  },
  {
    id: 'small',
    title: 'Cabin / Small Bag',
    airlineSpec: '20" (55 cm) • 7–10 kg',
    everydayDesc: 'Overhead carry-on trolley, duffle, or backpack.',
  },
];

export const VEHICLE_LUGGAGE_PROFILES = {
  sedan: {
    groupLabel: 'Sedan (Dzire / Etios)',
    maxSeats: 4,
    cngMaxBig: 0,
    cngMaxMedium: 1,
    cngMaxUnits: 2.6,
    nonCngMaxBig: 2,
    nonCngMaxUnits: 5.3,
    shortCardHint: 'CNG: 1 med + 2 cabin | Non-CNG: 2 large',
    honestOneLiner:
      'Most Chennai sedans run on CNG (gas tank in boot) — fits 1 medium + 2 cabin bags, NO 23 kg large suitcases. Need full boot for 2 large suitcases? Request Petrol/Diesel Sedan.',
    guideRows: [
      {
        label: 'Regular CNG Sedan (Most Common)',
        capacity: '1 medium (15–20 kg) + 2 cabin bags (NO large 23–32 kg suitcases)',
        note: 'CNG cylinder occupies half the boot.',
      },
      {
        label: 'Petrol / Diesel Sedan (On Request)',
        capacity: '2 large (23–32 kg) + 2 cabin bags',
        note: 'Full empty boot. Tick "Request Petrol/Diesel Sedan" when booking.',
      },
    ],
  },
  suv: {
    groupLabel: '6-Seater SUV (Ertiga / Carens)',
    maxSeats: 6,
    foldedSeatPaxMax: 4,
    foldedMaxBig: 4,
    foldedMaxUnits: 8.8,
    foldedCarrierMaxBig: 6,
    foldedCarrierMaxUnits: 13.8,
    fullSeatsMaxBig: 1,
    fullSeatsMaxUnits: 3.3,
    fullSeatsCarrierMaxBig: 4,
    fullSeatsCarrierMaxUnits: 9.8,
    shortCardHint: '1–4 pax: 4 large | 5–6 pax: 1 large (+ carrier)',
    honestOneLiner:
      'For 1–4 passengers, we fold the 3rd row flat (fits 4 large 23 kg suitcases). For 5–6 passengers, boot behind 3rd row fits 1 large — add a Roof Carrier for more.',
    guideRows: [
      {
        label: '1 to 4 Passengers (3rd row folded flat)',
        capacity: '4 large (23–32 kg) + 1–2 cabin bags',
        note: 'Ideal for international arrivals & families with heavy luggage.',
      },
      {
        label: '5 to 6 Passengers (All 3 rows up)',
        capacity: '1 large (or 2 medium) + 2 cabin bags',
        note: 'Need more space? Request a Roof Carrier (fits +3 extra large suitcases).',
      },
    ],
  },
  muv: {
    groupLabel: '7-Seater Innova / Crysta / Hycross',
    maxSeats: 7,
    foldedSeatPaxMax: 4,
    foldedMaxBig: 5,
    foldedMaxUnits: 11.8,
    foldedCarrierMaxBig: 8,
    foldedCarrierMaxUnits: 17.8,
    fullSeatsMaxBig: 2,
    fullSeatsMaxUnits: 5.6,
    fullSeatsCarrierMaxBig: 6,
    fullSeatsCarrierMaxUnits: 13.8,
    shortCardHint: '1–4 pax: 5 large | 5–7 pax: 2 large (+ carrier)',
    honestOneLiner:
      'For 1–4 passengers, 3rd row folds for 5 large 23–32 kg suitcases. For 5–7 passengers, fits 2 large + 2 cabin bags (or up to 6 large with Roof Carrier).',
    guideRows: [
      {
        label: '1 to 4 Passengers (3rd row folded)',
        capacity: '5 large (23–32 kg) + 2–3 cabin bags',
        note: 'Best comfort for international travelers with heavy check-in luggage.',
      },
      {
        label: '5 to 7 Passengers (All 3 rows up)',
        capacity: '2 large (or 3 medium) + 2 cabin bags',
        note: 'More bags? Add an optional Roof Carrier (fits +4 extra large suitcases).',
      },
    ],
  },
  tempo: {
    groupLabel: 'Tempo Traveller (12 to 14 Seater)',
    maxSeats: 14,
    fullSeatsMaxBig: 12,
    fullSeatsMaxUnits: 26,
    shortCardHint: '10–12 large suitcases + cabin bags',
    honestOneLiner:
      'Dedicated rear luggage bay + roof carrier — easily fits 10–12 large international suitcases for groups.',
    guideRows: [
      {
        label: 'Full Group (12–14 Passengers)',
        capacity: '10–12 large (23–32 kg) + cabin bags',
        note: 'Separate rear luggage bay + full roof rack included.',
      },
    ],
  },
  coach: {
    groupLabel: 'Large Coach / Urbania / Mini Bus (12–26 Seater)',
    maxSeats: 26,
    fullSeatsMaxBig: 20,
    fullSeatsMaxUnits: 44,
    shortCardHint: '12–20+ large suitcases + cabin bags',
    honestOneLiner:
      'Large dedicated luggage bay and carrier — easily handles 12 to 20+ large suitcases for big groups.',
    guideRows: [
      {
        label: 'Full Group (12–26 Passengers)',
        capacity: '12–20+ large (23–32 kg) + cabin bags',
        note: 'Ample storage for weddings, delegations, and international tours.',
      },
    ],
  },
};

export function getLuggageCategory(vehicle) {
  if (!vehicle) return 'sedan';
  const cat = String(vehicle.category || '').toLowerCase();
  const key = String(vehicle.key || vehicle.name || '').toLowerCase();
  if (cat === 'sedan' || key.includes('dzire') || key.includes('etios') || key.includes('sedan')) return 'sedan';
  if (cat === 'suv' || key.includes('ertiga') || key.includes('carens')) return 'suv';
  if (cat === 'muv' || key.includes('innova') || key.includes('crysta') || key.includes('hycross')) return 'muv';
  if (cat === 'tempo' || key.includes('12-seater') || key.includes('14-seater') || key.includes('tempo')) return 'tempo';
  return 'coach';
}

export function getVehicleLuggageProfile(vehicle) {
  const cat = getLuggageCategory(vehicle);
  return VEHICLE_LUGGAGE_PROFILES[cat] || VEHICLE_LUGGAGE_PROFILES.sedan;
}

/**
 * Evaluate whether a vehicle comfortably fits the customer's exact
 * passengers + Large (23–32 kg) + Medium (15–20 kg) + Cabin/Small (7–10 kg) + bulky item.
 */
export function evaluateVehicleLuggageFit({
  vehicle,
  passengers = 2,
  bigBags = 0,
  mediumBags = 0,
  smallBags = 0,
  hasExtraItems = false,
  needNonCngSedan = false,
  needRoofCarrier = false,
}) {
  const cat = getLuggageCategory(vehicle);
  const profile = VEHICLE_LUGGAGE_PROFILES[cat] || VEHICLE_LUGGAGE_PROFILES.sedan;
  const seats = Number(vehicle?.seats) || profile.maxSeats || 4;
  const pax = Math.max(1, Number(passengers) || 1);
  const big = Math.max(0, Number(bigBags) || 0);
  const med = Math.max(0, Number(mediumBags) || 0);
  const small = Math.max(0, Number(smallBags) || 0);
  const effectiveBig = big + (hasExtraItems ? 1 : 0);
  const totalBags = big + med + small + (hasExtraItems ? 1 : 0);

  // Real volume units: Large (28-30") = 2.0, Medium (24-26") = 1.25, Cabin (20") = 0.65
  const totalUnits = effectiveBig * 2.0 + med * 1.25 + small * 0.65;

  // 1. Seat capacity check first
  if (pax > seats) {
    let suggestedVehicleKey = 'Maruti Ertiga';
    if (pax > 6 && pax <= 7) suggestedVehicleKey = 'Innova';
    else if (pax > 7 && pax <= 12) suggestedVehicleKey = 'Tempo Traveller';
    else if (pax > 12 && pax <= 17) suggestedVehicleKey = '17-Seater Executive Force Tempo';
    else if (pax > 17) suggestedVehicleKey = '20-Seater Grand Force Tempo';

    return {
      status: 'upgrade',
      shortBadge: `Max ${seats} pax`,
      badge: `Seats max ${seats} people`,
      message: `${vehicle?.name || 'This cab'} seats up to ${seats} passengers. For ${pax} people, choose a larger vehicle below.`,
      suggestedVehicleKey,
      canFixWithNonCng: false,
      canFixWithRoofCarrier: false,
    };
  }

  // 2. Zero bags entered yet — honest prompt instead of fake "small bags fit"
  if (totalBags === 0) {
    return {
      status: 'comfortable',
      shortBadge: 'Fits',
      badge: `Seats ${pax} comfortably`,
      message: `Seats ${pax} ${pax === 1 ? 'passenger' : 'passengers'} comfortably. Add your suitcases above to verify exact boot space.`,
      suggestedVehicleKey: null,
      canFixWithNonCng: false,
      canFixWithRoofCarrier: false,
    };
  }

  // 3. Sedan (CNG vs Petrol/Diesel on request)
  if (cat === 'sedan') {
    const fitsCng = effectiveBig === 0 && med <= profile.cngMaxMedium && totalUnits <= profile.cngMaxUnits;
    if (fitsCng) {
      return {
        status: 'comfortable',
        shortBadge: 'Fits',
        badge: 'Fits in CNG Sedan',
        message: 'Fits comfortably even in a regular CNG Sedan boot.',
        suggestedVehicleKey: null,
        canFixWithNonCng: false,
        canFixWithRoofCarrier: false,
      };
    }

    const fitsNonCng = effectiveBig <= profile.nonCngMaxBig && totalUnits <= profile.nonCngMaxUnits;
    if (fitsNonCng) {
      if (needNonCngSedan) {
        return {
          status: 'comfortable',
          shortBadge: 'Fits (Non-CNG)',
          badge: 'Fits in Petrol/Diesel Sedan',
          message: 'Fits cleanly in a Petrol/Diesel Sedan (no CNG cylinder in boot). Noted on your booking.',
          suggestedVehicleKey: null,
          canFixWithNonCng: false,
          canFixWithRoofCarrier: false,
        };
      }
      return {
        status: 'tight',
        shortBadge: 'Needs Non-CNG',
        badge: 'Needs Petrol/Diesel Sedan',
        message:
          'Regular CNG Sedans have a gas tank in the boot, so large/multiple check-in bags won’t fit. Request a Petrol/Diesel Sedan or switch to Ertiga.',
        suggestedVehicleKey: 'Maruti Ertiga',
        canFixWithNonCng: true,
        canFixWithRoofCarrier: false,
      };
    }

    return {
      status: 'upgrade',
      shortBadge: 'Boot too small',
      badge: 'Too much luggage for Sedan',
      message: `Your luggage exceeds any Sedan boot. Switch to Ertiga (3rd row folded) or Innova for comfortable international luggage space.`,
      suggestedVehicleKey: 'Maruti Ertiga',
      canFixWithNonCng: false,
      canFixWithRoofCarrier: false,
    };
  }

  // 4. 6-Seater SUV (Ertiga / Carens)
  if (cat === 'suv') {
    const canFoldBackSeat = pax <= profile.foldedSeatPaxMax;
    if (canFoldBackSeat) {
      if (effectiveBig <= profile.foldedMaxBig && totalUnits <= profile.foldedMaxUnits) {
        return {
          status: 'comfortable',
          shortBadge: 'Fits (seat folded)',
          badge: 'Fits easily (3rd row folded)',
          message: `With ${pax} ${pax === 1 ? 'passenger' : 'passengers'}, we fold the 3rd row flat — plenty of boot room for your bags.`,
          suggestedVehicleKey: null,
          canFixWithNonCng: false,
          canFixWithRoofCarrier: false,
        };
      }
      if (effectiveBig <= profile.foldedCarrierMaxBig && totalUnits <= profile.foldedCarrierMaxUnits) {
        if (needRoofCarrier) {
          return {
            status: 'comfortable',
            shortBadge: 'Fits (+ Carrier)',
            badge: 'Fits with Roof Carrier',
            message: 'Fits with 3rd row folded + Roof Carrier on top. Noted on your booking.',
            suggestedVehicleKey: null,
            canFixWithNonCng: false,
            canFixWithRoofCarrier: false,
          };
        }
        return {
          status: 'tight',
          shortBadge: 'Needs Carrier',
          badge: 'Needs Roof Carrier or Innova',
          message: 'Heavy luggage load for Ertiga. Add a Roof Carrier or switch to Innova for wider boot space.',
          suggestedVehicleKey: 'Innova',
          canFixWithNonCng: false,
          canFixWithRoofCarrier: true,
        };
      }
      return {
        status: 'upgrade',
        shortBadge: 'Too small',
        badge: 'Upgrade recommended',
        message: 'Too many large suitcases for Ertiga. Switch to Innova (with Roof Carrier) or Tempo Traveller.',
        suggestedVehicleKey: 'Innova',
        canFixWithNonCng: false,
        canFixWithRoofCarrier: false,
      };
    }

    // 5 to 6 passengers seated (3rd row UP)
    if (effectiveBig <= profile.fullSeatsMaxBig && totalUnits <= profile.fullSeatsMaxUnits) {
      return {
        status: 'comfortable',
        shortBadge: 'Fits',
        badge: 'Fits comfortably',
        message: `Fits behind the 3rd row with ${pax} passengers seated.`,
        suggestedVehicleKey: null,
        canFixWithNonCng: false,
        canFixWithRoofCarrier: false,
      };
    }
    if (effectiveBig <= profile.fullSeatsCarrierMaxBig && totalUnits <= profile.fullSeatsCarrierMaxUnits) {
      if (needRoofCarrier) {
        return {
          status: 'comfortable',
          shortBadge: 'Fits (+ Carrier)',
          badge: 'Fits with Roof Carrier',
          message: `With ${pax} passengers seated, extra suitcases go on the Roof Carrier. We’ll dispatch a carrier-equipped SUV.`,
          suggestedVehicleKey: null,
          canFixWithNonCng: false,
          canFixWithRoofCarrier: false,
        };
      }
      return {
        status: 'tight',
        shortBadge: 'Needs Carrier',
        badge: 'Needs Roof Carrier',
        message: `With ${pax} passengers seated, space behind the 3rd row is limited. Add a Roof Carrier or switch to Innova.`,
        suggestedVehicleKey: 'Innova',
        canFixWithNonCng: false,
        canFixWithRoofCarrier: true,
      };
    }
    return {
      status: 'upgrade',
      shortBadge: 'Too small',
      badge: 'Too tight — upgrade',
      message: `For ${pax} passengers + this luggage, Ertiga will be cramped. Switch to Innova (+ Carrier) or 12-Seater Tempo.`,
      suggestedVehicleKey: 'Innova',
      canFixWithNonCng: false,
      canFixWithRoofCarrier: false,
    };
  }

  // 5. 7-Seater MUV (Innova / Crysta / Hycross)
  if (cat === 'muv') {
    const canFoldBackSeat = pax <= profile.foldedSeatPaxMax;
    if (canFoldBackSeat) {
      if (effectiveBig <= profile.foldedMaxBig && totalUnits <= profile.foldedMaxUnits) {
        return {
          status: 'comfortable',
          shortBadge: 'Fits (seat folded)',
          badge: 'Fits easily (3rd row folded)',
          message: `With ${pax} ${pax === 1 ? 'passenger' : 'passengers'}, 3rd row folds flat — spacious room for international suitcases.`,
          suggestedVehicleKey: null,
          canFixWithNonCng: false,
          canFixWithRoofCarrier: false,
        };
      }
      if (effectiveBig <= profile.foldedCarrierMaxBig && totalUnits <= profile.foldedCarrierMaxUnits) {
        if (needRoofCarrier) {
          return {
            status: 'comfortable',
            shortBadge: 'Fits (+ Carrier)',
            badge: 'Fits with Roof Carrier',
            message: 'Fits with 3rd row folded + Roof Carrier on top.',
            suggestedVehicleKey: null,
            canFixWithNonCng: false,
            canFixWithRoofCarrier: false,
          };
        }
        return {
          status: 'tight',
          shortBadge: 'Needs Carrier',
          badge: 'Add Roof Carrier',
          message: 'Heavy luggage load — add a Roof Carrier or choose a 12-Seater Tempo Traveller.',
          suggestedVehicleKey: 'Tempo Traveller',
          canFixWithNonCng: false,
          canFixWithRoofCarrier: true,
        };
      }
      return {
        status: 'upgrade',
        shortBadge: 'Too small',
        badge: 'Pick Tempo Traveller',
        message: 'Too many large suitcases for Innova. A 12-Seater Tempo Traveller has a full rear luggage bay.',
        suggestedVehicleKey: 'Tempo Traveller',
        canFixWithNonCng: false,
        canFixWithRoofCarrier: false,
      };
    }

    // 5 to 7 passengers seated
    if (effectiveBig <= profile.fullSeatsMaxBig && totalUnits <= profile.fullSeatsMaxUnits) {
      return {
        status: 'comfortable',
        shortBadge: 'Fits',
        badge: 'Fits comfortably',
        message: `Fits cleanly behind the 3rd row with ${pax} passengers seated.`,
        suggestedVehicleKey: null,
        canFixWithNonCng: false,
        canFixWithRoofCarrier: false,
      };
    }
    if (effectiveBig <= profile.fullSeatsCarrierMaxBig && totalUnits <= profile.fullSeatsCarrierMaxUnits) {
      if (needRoofCarrier) {
        return {
          status: 'comfortable',
          shortBadge: 'Fits (+ Carrier)',
          badge: 'Fits with Roof Carrier',
          message: `With ${pax} passengers seated, extra suitcases go on the Roof Carrier. We’ll dispatch an Innova with carrier.`,
          suggestedVehicleKey: null,
          canFixWithNonCng: false,
          canFixWithRoofCarrier: false,
        };
      }
      return {
        status: 'tight',
        shortBadge: 'Needs Carrier',
        badge: 'Needs Roof Carrier',
        message: `With ${pax} passengers seated, boot fits 2 large bags. Add a Roof Carrier for extra suitcases.`,
        suggestedVehicleKey: 'Tempo Traveller',
        canFixWithNonCng: false,
        canFixWithRoofCarrier: true,
      };
    }
    return {
      status: 'upgrade',
      shortBadge: 'Too small',
      badge: 'Pick Tempo Traveller',
      message: `For ${pax} passengers + this luggage, a 12-Seater Tempo Traveller will be much more comfortable.`,
      suggestedVehicleKey: 'Tempo Traveller',
      canFixWithNonCng: false,
      canFixWithRoofCarrier: false,
    };
  }

  // 6. Tempo Traveller / Coach
  const maxCoachBig = Number(vehicle?.bags) || profile.fullSeatsMaxBig || 12;
  const maxCoachUnits = profile.fullSeatsMaxUnits || maxCoachBig * 2.1;
  if (effectiveBig <= maxCoachBig && totalUnits <= maxCoachUnits) {
    return {
      status: 'comfortable',
      shortBadge: 'Fits easily',
      badge: 'Fits easily',
      message: 'Dedicated rear luggage bay + roof rack easily fits your group’s suitcases.',
      suggestedVehicleKey: null,
      canFixWithNonCng: false,
      canFixWithRoofCarrier: false,
    };
  }
  return {
    status: 'tight',
    shortBadge: 'Confirm space',
    badge: 'Confirm on WhatsApp',
    message: 'Extra-heavy group luggage — confirm exact bag count on WhatsApp so we arrange extra carrier space.',
    suggestedVehicleKey: null,
    canFixWithNonCng: false,
    canFixWithRoofCarrier: false,
  };
}

/**
 * Evaluate & rank all available vehicles against the customer's passenger + luggage counts.
 */
export function evaluateFleetLuggageMatches({
  vehicles = [],
  passengers = 2,
  bigBags = 0,
  mediumBags = 0,
  smallBags = 0,
  hasExtraItems = false,
  needNonCngSedan = false,
  needRoofCarrier = false,
}) {
  return vehicles.map((vehicle) => ({
    vehicle,
    fit: evaluateVehicleLuggageFit({
      vehicle,
      passengers,
      bigBags,
      mediumBags,
      smallBags,
      hasExtraItems,
      needNonCngSedan,
      needRoofCarrier,
    }),
  }));
}

/**
 * Format compact WhatsApp lines (<= 35 chars/line) when customer fills luggage details.
 */
export function buildWhatsAppLuggageLines({
  enabled = false,
  passengers = 2,
  bigBags = 0,
  mediumBags = 0,
  smallBags = 0,
  hasExtraItems = false,
  needNonCngSedan = false,
  needRoofCarrier = false,
  isSedan = false,
  isSuvOrMuv = false,
}) {
  const lines = [];
  if (enabled) {
    const bagParts = [];
    if (bigBags > 0) bagParts.push(`${bigBags} Large(23kg+)`);
    if (mediumBags > 0) bagParts.push(`${mediumBags} Med(15kg)`);
    if (smallBags > 0) bagParts.push(`${smallBags} Cabin`);
    if (hasExtraItems) bagParts.push('+ Stroller/Box');
    const bagsStr = bagParts.length > 0 ? bagParts.join(', ') : 'No check-in bags';
    lines.push(`Pax: ${passengers} | Bags: ${bagsStr}`);
  }
  if (isSedan && needNonCngSedan) {
    lines.push('Note: Petrol/Diesel Sedan (No CNG)');
  }
  if (isSuvOrMuv && needRoofCarrier) {
    lines.push('Note: Roof Carrier requested');
  }
  return lines.length > 0 ? `\n${lines.join('\n')}` : '';
}
