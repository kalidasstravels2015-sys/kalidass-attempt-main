/**
 * Builds a Schema.org-compliant JSON-LD Offer + UnitPriceSpecification + TaxiService
 * structured data object for the live BookingEngine Rate Summary.
 *
 * Used by BookingEngine.jsx across Airport, Local Hourly, Outstation, Tempo Traveller,
 * and Tour booking flows so every rendered rate summary is machine-readable.
 */

import tariffConfig from '../data/tariffConfig.generated.js';

const PROVIDER_REF = {
  '@type': 'LocalBusiness',
  '@id': 'https://kalidasstravels.in/#localbusiness',
  name: 'Kalidass Travels',
  url: 'https://kalidasstravels.in',
  telephone: '+91-89395-39211',
  priceRange: '₹₹',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'United Colony, BHEL Nagar, Medavakkam',
    addressLocality: 'Chennai',
    addressRegion: 'TN',
    postalCode: '600100',
    addressCountry: 'IN',
  },
};

/**
 * Build a valid Schema.org UnitPriceSpecification entry.
 */
function buildPriceSpec({
  name,
  price,
  description,
  unitCode,
  quantityValue,
  priceType,
  url,
}) {
  const spec = {
    '@type': 'UnitPriceSpecification',
    name,
    priceCurrency: 'INR',
    price: Number(price),
  };
  if (description) spec.description = description;
  if (unitCode) spec.unitCode = unitCode;
  if (quantityValue !== undefined && quantityValue !== null && Number(quantityValue) > 0) {
    spec.referenceQuantity = {
      '@type': 'QuantitativeValue',
      value: Number(quantityValue),
      ...(unitCode ? { unitCode } : {}),
    };
  }
  if (priceType) spec.priceType = priceType;
  if (url) spec.url = url;
  return spec;
}

/**
 * Generates the Schema.org Offer JSON-LD object for the active BookingEngine Rate Summary.
 *
 * @param {object} params
 * @param {object} params.breakdown - currentBreakdown from BookingEngine
 * @param {object} params.vehicle - selectedVehicle object
 * @param {string} params.activeTab - 'airport' | 'local' | 'outstation'
 * @param {string} params.outstationTripType - 'round' | 'oneway'
 * @param {number} params.outstationDays - number of days for round trip
 * @param {boolean} params.needGst - whether 5% GST is toggled on
 * @param {string} params.pageUrl - current page URL (optional)
 * @returns {object|null}
 */
export function buildBookingRateSummarySchema({
  breakdown,
  vehicle,
  activeTab = 'outstation',
  outstationTripType = 'round',
  outstationDays = 1,
  needGst = false,
  pageUrl = 'https://kalidasstravels.in/',
}) {
  if (!breakdown || !vehicle || !(breakdown.totalFare > 0)) return null;

  const isLocal = activeTab === 'local';
  const isAirport = activeTab === 'airport';
  const isRound = !isLocal && !isAirport && outstationTripType === 'round';
  const routeLabel = breakdown.routeSummary || (isLocal ? 'Chennai Local Hourly Rental' : 'Cab Transfer');

  const specs = [];

  // 1. Base / Cab Fare
  const baseFareAmount =
    breakdown.minPackageKm && !(breakdown.remainingKm > 0)
      ? breakdown.minPackageCost ?? breakdown.kmCost
      : breakdown.kmCost;

  if (baseFareAmount > 0) {
    if (isLocal) {
      specs.push(
        buildPriceSpec({
          name: `Package Fare (${breakdown.packageHours || 8} Hrs / ${breakdown.billedKm || 80} Km)`,
          price: baseFareAmount,
          unitCode: 'HUR',
          quantityValue: breakdown.packageHours || 8,
          description: `${vehicle.name} local hourly package up to ${breakdown.billedKm || 80} km`,
        })
      );
    } else if (breakdown.ratePerKm) {
      const billedKm = Math.round(
        breakdown.remainingKm > 0
          ? breakdown.billedKm
          : breakdown.minPackageKm || breakdown.billedKm || 0
      );
      specs.push(
        buildPriceSpec({
          name:
            breakdown.remainingKm > 0
              ? `Cab Fare (${billedKm} km × ₹${breakdown.ratePerKm}/km)`
              : `Minimum Package (${billedKm} km × ₹${breakdown.ratePerKm}/km)`,
          price: baseFareAmount,
          unitCode: 'KMT',
          quantityValue: billedKm,
          description: `₹${breakdown.ratePerKm}/km for ${billedKm} km`,
        })
      );
    } else {
      specs.push(
        buildPriceSpec({
          name: `Transfer Fare (${breakdown.tripTypeTag || 'Airport Transfer'})`,
          price: baseFareAmount,
          unitCode: 'KMT',
          quantityValue: breakdown.billedKm || undefined,
          description: `Fixed zone transfer up to ${breakdown.billedKm || 0} km`,
        })
      );
    }
  }

  // 2. Driver Bata
  if (breakdown.driverBata > 0) {
    const daysLabel = isRound ? `${outstationDays} Day${outstationDays > 1 ? 's' : ''}` : '1 Day';
    specs.push(
      buildPriceSpec({
        name: `Driver Bata (${daysLabel})`,
        price: breakdown.driverBata,
        unitCode: 'DAY',
        quantityValue: isRound ? outstationDays : 1,
      })
    );
  }

  // 3. Verified FASTag Tolls (1-day included OR multi-day pre-booking estimate)
  if (breakdown.tollResult?.verified && breakdown.includedToll > 0) {
    specs.push(
      buildPriceSpec({
        name: `Tolls Included (${breakdown.tollResult.plazaCount} Plazas • ${breakdown.tollResult.returnRule || 'FASTag'})`,
        price: breakdown.includedToll,
        description: breakdown.routeLabel ? `Route: ${breakdown.routeLabel}` : 'NHAI FASTag verified toll plazas',
      })
    );
  } else if (breakdown.tollResult?.verified && breakdown.tollResult?.exactToll > 0) {
    specs.push(
      buildPriceSpec({
        name: `Est. FASTag Tolls (${breakdown.tollResult.totalCrossings || breakdown.tollResult.plazaCount} Plazas • Payable at actuals)`,
        price: breakdown.tollResult.exactToll,
        description: 'Pre-calculated NHAI FASTag toll estimate along Google route; paid directly at actuals.',
      })
    );
  }

  // 4. State Entry Tax / Permit
  if (breakdown.isInterstate && breakdown.statePermit > 0) {
    specs.push(
      buildPriceSpec({
        name: `State Entry Permit (${breakdown.stateCode || 'Interstate'})`,
        price: breakdown.statePermit,
        description: breakdown.entryCheckpost ? `Checkpost: ${breakdown.entryCheckpost}` : undefined,
      })
    );
  }

  // 5. Hill / Ghat Surcharge
  if (breakdown.hillCharge > 0) {
    specs.push(
      buildPriceSpec({
        name: 'Hill / Ghat Charges',
        price: breakdown.hillCharge,
      })
    );
  }

  // 5b. Official AAI Chennai Airport Parking / FASTag Pass-Through (Zero Markup)
  if (isAirport && breakdown.airportParking > 0) {
    specs.push(
      buildPriceSpec({
        name: `AAI Airport Parking / FASTag (est., settled at actuals)`,
        price: breakdown.airportParking,
        description:
          'Official Airports Authority of India (AAI) Chennai Airport MLCP & commercial pickup entry FASTag pass-through (zero markup, settled strictly at actual receipt; ₹0 on Airport Drop).',
        url: breakdown.airportParkingSourceUrl || 'https://chennaiinternationalairport.com/mlcp',
      })
    );
  }

  // 6. Optional 5% GST
  if (needGst && breakdown.gstAmount > 0) {
    specs.push(
      buildPriceSpec({
        name: 'GST Tax (5% ITC Invoice)',
        price: breakdown.gstAmount,
      })
    );
  }

  // 7. Over-limit unit rates
  if (breakdown.extraKmRate > 0) {
    specs.push(
      buildPriceSpec({
        name: 'Over-limit Extra Distance Rate',
        price: breakdown.extraKmRate,
        unitCode: 'KMT',
        quantityValue: 1,
        description: `Applies beyond ${Math.round(breakdown.billedKm || 0)} km package`,
      })
    );
  }
  if (isLocal && breakdown.extraHrRate > 0) {
    specs.push(
      buildPriceSpec({
        name: 'Over-limit Extra Time Rate',
        price: breakdown.extraHrRate,
        unitCode: 'HUR',
        quantityValue: 1,
        description: `Applies beyond ${breakdown.packageHours || 8} hours`,
      })
    );
  }
  const nightCharge = Number(tariffConfig.policies?.night_driving_charge) || 150;
  const nightWindow = (tariffConfig.policies?.night_window || '10:00 PM to 5:00 AM').replace(/\s+to\s+/i, ' – ');
  if (nightCharge > 0 && !(breakdown.nightDrivingCharge > 0)) {
    specs.push(
      buildPriceSpec({
        name: 'Over-limit Night Driving Rate',
        price: nightCharge,
        unitCode: 'DAY',
        quantityValue: 1,
        description: `Applies only if driven between ${nightWindow}`,
      })
    );
  }

  // 8. Booking Advance
  if (breakdown.advance > 0) {
    specs.push(
      buildPriceSpec({
        name: 'Booking Confirmation Advance',
        price: breakdown.advance,
        priceType: 'https://schema.org/DownPayment',
        description: 'Zero advance to check availability; deducted from final bill; refundable up to 6h prior',
      })
    );
  }

  const serviceName = `${vehicle.name} (${vehicle.seats} Seats • ${vehicle.bags || (vehicle.seats >= 12 ? 10 : 2)} Bags) — ${routeLabel}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'Offer',
    '@id': `${pageUrl.split('#')[0]}#live-rate-summary`,
    name: `Rate Summary: ${routeLabel} (${vehicle.name})`,
    description: `Estimated total ₹${breakdown.totalFare.toLocaleString('en-IN')} for ${serviceName}. ${
      breakdown.includedToll > 0
        ? 'Includes verified FASTag tolls.'
        : breakdown.tollResult?.exactToll > 0
          ? `Est. FASTag tolls ~₹${breakdown.tollResult.exactToll.toLocaleString('en-IN')} (${breakdown.tollResult.totalCrossings || breakdown.tollResult.plazaCount} plazas, payable at actuals).`
          : 'Tolls & parking as per actual.'
    }`,
    priceCurrency: 'INR',
    price: Number(breakdown.totalFare),
    availability: 'https://schema.org/InStock',
    url: pageUrl,
    seller: PROVIDER_REF,
    itemOffered: {
      '@type': 'TaxiService',
      name: serviceName,
      serviceType: isAirport
        ? 'Airport Transfer Taxi'
        : isLocal
        ? 'Local Hourly Cab Rental'
        : 'Outstation Cab Service',
      provider: PROVIDER_REF,
      areaServed: {
        '@type': 'Place',
        name: routeLabel,
      },
    },
    priceSpecification: specs,
  };
}
