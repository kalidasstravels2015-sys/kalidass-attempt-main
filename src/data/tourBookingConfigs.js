// Master Tour Booking Configurations for Kalidass Travels Tour Engines
// Strictly adheres to Motor Vehicles Rules, Consumer Protection Act, and .agents/rules/booking-engine-specifications.md
import tariffConfig from './tariff_config.json' with { type: 'json' };
import { computeOutstationRoundTripEstimate, resolveEngineVehicleKey } from '../utils/outstationFareHelper.js';

export const TOUR_CONFIGS = {
  'tirupati-package': {
    slug: 'tirupati-package',
    stateCode: 'AP',
    serviceTitle: 'Chennai to Tirupati Cab & Balaji Darshan Taxi Package',
    engineTitle: 'Book Chennai to Tirupati',
    subtitle: 'Dedicated Cab Service Only • We do not provide Darshan tickets',
    destination: {
      name: 'Tirupati Balaji & Tirumala Hills',
      roundTripKm: 320,
      editable: false
    },
    minRealisticHours: 12,
    recommendedHours: 15,
    advisoryText: 'Chennai ⇄ Tirupati is ~320 km round trip (approx. 8–9 hrs highway & ghat road driving + temple darshan). Recommended same-day return window is 14–16 hours (minimum 12 hours required).',
    inclusions: {
      standard: 'Covers FASTag Tolls + AP State Entry Permit + Hill Climb + Driver Bata + Parking',
      multiDay: 'Covers Cab, Hill Climb, Driver Bata & AP State Entry Permit • Tolls & Parking Extra'
    },
    itemizedInclusions: [
      { label: 'Tirumala Ghat Road Ascent & Hill Climb:', value: '₹0', multiDayValue: '₹0' },
      { label: 'NH FASTag Tolls & AP State Entry Permit:', value: '₹0', multiDayValue: 'Extra' },
      { label: 'Tirupati & TTD Hilltop Parking:', value: '₹0', multiDayValue: 'Extra' }
    ],
    eventPrefix: 'tirupati_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 6000, 2: 9500, 3: 13200 },
        vehicleHire: { 1: 5000, 2: 7700, 3: 10400 },
        driverBata: { 1: 1000, 2: 1800, 3: 2800 },
        extraHourRate: 200
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 7500, 2: 11500, 3: 15800 },
        vehicleHire: { 1: 6300, 2: 9300, 3: 12500 },
        driverBata: { 1: 1200, 2: 2200, 3: 3300 },
        extraHourRate: 250
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 8500, 2: 12500, 3: 17500 },
        vehicleHire: { 1: 7100, 2: 10100, 3: 13900 },
        driverBata: { 1: 1400, 2: 2400, 3: 3600 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 10000, 2: 16000, 3: 22500 },
        vehicleHire: { 1: 8400, 2: 13000, 3: 18000 },
        driverBata: { 1: 1600, 2: 3000, 3: 4500 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 12500, 2: 19500, 3: 27000 },
        vehicleHire: { 1: 10500, 2: 15700, 3: 21500 },
        driverBata: { 1: 2000, 2: 3800, 3: 5500 },
        extraHourRate: 400
      },
      {
        id: 'tempo17',
        name: '17-Seater Tempo Traveller',
        shortName: 'Large Coach',
        capacity: 17,
        luggage: '12 Bags',
        tag: 'Large Group',
        rates: { 1: 16500, 2: 24500, 3: 33500 },
        vehicleHire: { 1: 14000, 2: 20000, 3: 27000 },
        driverBata: { 1: 2500, 2: 4500, 3: 6500 },
        extraHourRate: 500
      }
    ]
  },

  'chidambaram-temple-trip': {
    slug: 'chidambaram-temple-trip',
    serviceTitle: 'Chennai to Chidambaram Natarajar Temple & Pichavaram Tour',
    engineTitle: 'Book Chennai to Chidambaram',
    subtitle: 'Round trip private AC cab package • Fixed transparent tariff & zero hidden charges',
    destination: {
      name: 'Chidambaram & Pichavaram',
      roundTripKm: 450,
      editable: false
    },
    minRealisticHours: 14,
    recommendedHours: 16,
    advisoryText: 'Chennai to Chidambaram round trip covers ~450 km (~8-9 hrs driving + temple darshan & Pichavaram). Minimum realistic round trip duration is 14 hours. Please verify return schedule if planning same-day return.',
    inclusions: {
      standard: 'Covers ECR & NH 32 Tolls + Pichavaram Stop + Driver Bata',
      multiDay: 'Covers Cab, Pichavaram Stop & Driver Halting Bata • Tolls Extra'
    },
    itemizedInclusions: [
      { label: 'ECR & NH 32 Highway Tolls:', value: '₹0', multiDayValue: 'Extra' },
      { label: 'Pichavaram Mangrove Boating Coordination:', value: '₹0', multiDayValue: '₹0' }
    ],
    eventPrefix: 'chidambaram_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 7400, 2: 9800, 3: 12200 },
        vehicleHire: { 1: 6200, 2: 8200, 3: 10200 },
        driverBata: { 1: 1200, 2: 1600, 3: 2000 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 9200, 2: 12000, 3: 14800 },
        vehicleHire: { 1: 7800, 2: 10200, 3: 12600 },
        driverBata: { 1: 1400, 2: 1800, 3: 2200 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 11000, 2: 14500, 3: 18000 },
        vehicleHire: { 1: 9400, 2: 12500, 3: 15600 },
        driverBata: { 1: 1600, 2: 2000, 3: 2400 },
        extraHourRate: 200
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 13000, 2: 17500, 3: 22000 },
        vehicleHire: { 1: 11200, 2: 15200, 3: 19200 },
        driverBata: { 1: 1800, 2: 2300, 3: 2800 },
        extraHourRate: 250
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 15800, 2: 21500, 3: 27200 },
        vehicleHire: { 1: 13600, 2: 18500, 3: 23400 },
        driverBata: { 1: 2200, 2: 3000, 3: 3800 },
        extraHourRate: 350
      }
    ]
  },

  'thiruvannamalai-girivalam-trip': {
    slug: 'thiruvannamalai-girivalam-trip',
    serviceTitle: 'Chennai to Thiruvannamalai Girivalam & Arunachaleswarar Tour',
    engineTitle: 'Book Chennai to Thiruvannamalai',
    subtitle: 'Round trip private AC cab package • Fixed transparent tariff & zero hidden charges',
    destination: {
      name: 'Arunachaleswarar & Girivalam',
      roundTripKm: 390,
      editable: false
    },
    minRealisticHours: 14,
    recommendedHours: 16,
    advisoryText: 'Chennai to Thiruvannamalai round trip covers ~390 km (~7-8 hrs driving + temple darshan & 14 km Girivalam). Recommended round trip window is 14–16 hours.',
    inclusions: {
      standard: 'Covers GST & NH Tolls + 14 km Girivalam Standby + Driver Bata',
      multiDay: 'Covers Cab & 14 km Girivalam Standby + Halting Bata • Tolls Extra'
    },
    itemizedInclusions: [
      { label: 'NH 48 / NH 77 Highway Tolls:', value: '₹0', multiDayValue: 'Extra' },
      { label: '14 km Girivalam Outer Ring Standby:', value: '₹0', multiDayValue: '₹0' }
    ],
    eventPrefix: 'thiruvannamalai_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 6500, 2: 8900, 3: 11500 },
        vehicleHire: { 1: 5400, 2: 7400, 3: 9600 },
        driverBata: { 1: 1100, 2: 1500, 3: 1900 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 7900, 2: 10900, 3: 13900 },
        vehicleHire: { 1: 6600, 2: 9200, 3: 11800 },
        driverBata: { 1: 1300, 2: 1700, 3: 2100 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 9300, 2: 12900, 3: 16500 },
        vehicleHire: { 1: 7800, 2: 10900, 3: 14100 },
        driverBata: { 1: 1500, 2: 2000, 3: 2400 },
        extraHourRate: 200
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 11100, 2: 15500, 3: 19900 },
        vehicleHire: { 1: 9400, 2: 13300, 3: 17200 },
        driverBata: { 1: 1700, 2: 2200, 3: 2700 },
        extraHourRate: 250
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 13500, 2: 18900, 3: 24300 },
        vehicleHire: { 1: 11500, 2: 16100, 3: 20700 },
        driverBata: { 1: 2000, 2: 2800, 3: 3600 },
        extraHourRate: 350
      }
    ]
  },

  'kanchipuram-temple-trip': {
    slug: 'kanchipuram-temple-trip',
    serviceTitle: 'Chennai to Kanchipuram Temple & Silk Weavers Day Trip',
    engineTitle: 'Book Chennai to Kanchipuram',
    subtitle: 'Round trip private AC cab package • Fixed transparent tariff & zero hidden charges',
    destination: {
      name: 'Kanchipuram & Silk Weavers',
      roundTripKm: 250,
      editable: false
    },
    minRealisticHours: 8,
    recommendedHours: 10,
    advisoryText: 'Chennai to Kanchipuram 1-day package covers up to 250 km (300 km for Tempo) including Kailasanathar, Ekambareswarar, Kamakshi Amman, Varadharaja Perumal & Silk saree weaver visits. Recommended window is 8–10 hours.',
    inclusions: {
      standard: 'Covers NH 48 Tolls + Weaver Waiting + Driver Bata',
      multiDay: 'Covers Cab, Weaver Waiting & Halting Bata • Tolls Extra'
    },
    itemizedInclusions: [
      { label: 'NH 48 Sriperumbudur Highway Tolls:', value: '₹0', multiDayValue: 'Extra' },
      { label: 'Temple Parking & Weaver Co-op Standby:', value: '₹0', multiDayValue: '₹0' }
    ],
    eventPrefix: 'kanchipuram_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 4075, 2: 8000, 3: 12000 },
        vehicleHire: { 1: 3575, 2: 7000, 3: 10500 },
        driverBata: { 1: 500, 2: 1000, 3: 1500 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 4825, 2: 9500, 3: 14250 },
        vehicleHire: { 1: 4325, 2: 8500, 3: 12750 },
        driverBata: { 1: 500, 2: 1000, 3: 1500 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 5675, 2: 11200, 3: 16800 },
        vehicleHire: { 1: 5075, 2: 10000, 3: 15000 },
        driverBata: { 1: 600, 2: 1200, 3: 1800 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 6275, 2: 12400, 3: 18600 },
        vehicleHire: { 1: 5575, 2: 11000, 3: 16500 },
        driverBata: { 1: 700, 2: 1400, 3: 2100 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 8255, 2: 16000, 3: 24000 },
        vehicleHire: { 1: 7455, 2: 14400, 3: 21600 },
        driverBata: { 1: 800, 2: 1600, 3: 2400 },
        extraHourRate: 400
      }
    ]
  },

  'navagraha-tour': {
    slug: 'navagraha-tour',
    serviceTitle: 'Chennai to Kumbakonam 9 Navagraha Temples Pilgrimage Tour',
    engineTitle: 'Book Kumbakonam Navagraha Tour',
    subtitle: 'Round trip private AC cab package • Fixed transparent tariff & zero hidden charges',
    destination: {
      name: '9 Navagraha Temples Circuit',
      roundTripKm: 680,
      editable: false,
      isCircuit: true
    },
    minRealisticHours: 36,
    recommendedHours: 48,
    advisoryText: 'Chennai to Kumbakonam Navagraha circuit covers ~680–750 km visiting all 9 planetary temples without backtracking. Minimum 2 Days (36 hrs) is mandatory to complete all shrines peacefully.',
    inclusions: {
      standard: 'Covers 9 Temples Circuit & Fuel • Highway Tolls & Driver Bata at Actuals',
      multiDay: 'Covers Cab & 9 Temples Circuit • Highway Tolls & Driver Bata at Actuals'
    },
    itemizedInclusions: [
      { label: 'All 9 Planetary Temples Sequential Route:', value: '₹0', multiDayValue: '₹0' },
      { label: 'NH 32 / NH 36 Highway FASTag Tolls:', value: 'Extra', multiDayValue: 'Extra' },
      { label: 'Chauffeur Outstation Duty & Halting Bata:', value: 'Extra', multiDayValue: 'Extra' }
    ],
    eventPrefix: 'navagraha_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 12000, 2: 12000, 3: 16500 },
        vehicleHire: { 1: 10000, 2: 10000, 3: 13800 },
        driverBata: { 1: 2000, 2: 2000, 3: 2700 },
        extraHourRate: 200
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 14800, 2: 14800, 3: 19800 },
        vehicleHire: { 1: 12400, 2: 12400, 3: 16600 },
        driverBata: { 1: 2400, 2: 2400, 3: 3200 },
        extraHourRate: 250
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 16500, 2: 16500, 3: 22500 },
        vehicleHire: { 1: 13900, 2: 13900, 3: 19000 },
        driverBata: { 1: 2600, 2: 2600, 3: 3500 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 19800, 2: 19800, 3: 26500 },
        vehicleHire: { 1: 16800, 2: 16800, 3: 22600 },
        driverBata: { 1: 3000, 2: 3000, 3: 3900 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 24500, 2: 24500, 3: 33000 },
        vehicleHire: { 1: 20900, 2: 20900, 3: 28200 },
        driverBata: { 1: 3600, 2: 3600, 3: 4800 },
        extraHourRate: 400
      }
    ]
  },

  'rameswaram-2-days': {
    slug: 'rameswaram-2-days',
    serviceTitle: 'Chennai to Rameswaram & Dhanushkodi 2-Day Yatra Package',
    engineTitle: 'Book Chennai to Rameswaram',
    subtitle: 'Round trip private AC cab package • Fixed transparent tariff & zero hidden charges',
    destination: {
      name: 'Ramanathaswamy & Dhanushkodi',
      roundTripKm: 1150,
      editable: false,
      isCircuit: true
    },
    minRealisticHours: 48,
    recommendedHours: 72,
    advisoryText: 'Chennai to Rameswaram round trip is ~1,150–1,200 km (~10 hrs driving each way + 22 theertham holy baths, Pamban bridge & Dhanushkodi). Minimum 2 Days (48 hrs) is strictly required.',
    inclusions: {
      standard: 'Covers 1,200 km Run & Fuel • NH Tolls & Driver Bata Extra',
      multiDay: 'Covers Cab & 1,200 km Run • NH Tolls & Driver Bata Extra'
    },
    itemizedInclusions: [
      { label: 'Dhanushkodi / Arichal Munai Waiting:', value: '₹0', multiDayValue: '₹0' },
      { label: 'NH 45 / NH 87 Highway FASTag Tolls:', value: 'Extra', multiDayValue: 'Extra' },
      { label: 'Chauffeur Outstation Duty & Halting Bata:', value: 'Extra', multiDayValue: 'Extra' }
    ],
    eventPrefix: 'rameswaram_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 18500, 2: 18500, 3: 24500 },
        vehicleHire: { 1: 15700, 2: 15700, 3: 20900 },
        driverBata: { 1: 2800, 2: 2800, 3: 3600 },
        extraHourRate: 200
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 22500, 2: 22500, 3: 29500 },
        vehicleHire: { 1: 19100, 2: 19100, 3: 25100 },
        driverBata: { 1: 3400, 2: 3400, 3: 4400 },
        extraHourRate: 250
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 25000, 2: 25000, 3: 33000 },
        vehicleHire: { 1: 21200, 2: 21200, 3: 28100 },
        driverBata: { 1: 3800, 2: 3800, 3: 4900 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 30000, 2: 30000, 3: 39500 },
        vehicleHire: { 1: 25600, 2: 25600, 3: 33800 },
        driverBata: { 1: 4400, 2: 4400, 3: 5700 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 35000, 2: 35000, 3: 46000 },
        vehicleHire: { 1: 29800, 2: 29800, 3: 39300 },
        driverBata: { 1: 5200, 2: 5200, 3: 6700 },
        extraHourRate: 400
      }
    ]
  },

  'sabarimala-trip': {
    slug: 'sabarimala-trip',
    stateCode: 'KL',
    serviceTitle: 'Chennai to Sabarimala Pilgrimage Cab Package',
    engineTitle: 'Book Chennai to Sabarimala',
    subtitle: 'Round trip private AC cab package • Fixed transparent tariff & zero hidden charges',
    destination: {
      name: 'Nilakkal & Pamba Base Camp',
      roundTripKm: 1350,
      editable: false,
      isCircuit: true
    },
    minRealisticHours: 48,
    recommendedHours: 72,
    advisoryText: 'Chennai to Sabarimala (Pamba / Nilakkal) round trip is ~1,350 km through Western Ghats routes. Minimum 3 Days (48–72 hrs) is required for safe driving and darshan.',
    inclusions: {
      standard: 'Covers 1,350 km Run, Fuel, Driver Bata, Kerala State Entry Permit & Est. FASTag Tolls • Parking Extra at Actuals',
      multiDay: 'Covers Cab, 1,350 km Run, Driver Bata, Kerala State Entry Permit & Est. FASTag Tolls • Parking Extra at Actuals'
    },
    itemizedInclusions: [
      { label: 'Kerala State Entry Permit (Parivahan):', value: 'Included in Estimate', multiDayValue: 'Included in Estimate' },
      { label: 'Est. NH FASTag Tolls:', value: 'Included in Estimate', multiDayValue: 'Included in Estimate' },
      { label: 'Chauffeur Outstation Duty & Halting Bata:', value: 'Included', multiDayValue: 'Included' }
    ],
    eventPrefix: 'sabarimala_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 22500, 2: 22500, 3: 22500 },
        vehicleHire: { 1: 19000, 2: 19000, 3: 19000 },
        driverBata: { 1: 3500, 2: 3500, 3: 3500 },
        extraHourRate: 200
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 26500, 2: 26500, 3: 26500 },
        vehicleHire: { 1: 22500, 2: 22500, 3: 22500 },
        driverBata: { 1: 4000, 2: 4000, 3: 4000 },
        extraHourRate: 250
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 29500, 2: 29500, 3: 29500 },
        vehicleHire: { 1: 25000, 2: 25000, 3: 25000 },
        driverBata: { 1: 4500, 2: 4500, 3: 4500 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 34500, 2: 34500, 3: 34500 },
        vehicleHire: { 1: 29500, 2: 29500, 3: 29500 },
        driverBata: { 1: 5000, 2: 5000, 3: 5000 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 42000, 2: 42000, 3: 42000 },
        vehicleHire: { 1: 36000, 2: 36000, 3: 36000 },
        driverBata: { 1: 6000, 2: 6000, 3: 6000 },
        extraHourRate: 400
      }
    ]
  },

  'vellore-golden-temple': {
    slug: 'vellore-golden-temple',
    serviceTitle: 'Chennai to Vellore Sripuram Golden Temple Cab Package',
    engineTitle: 'Book Chennai to Vellore',
    subtitle: 'Round trip private AC cab package • Fixed transparent tariff & zero hidden charges',
    destination: {
      name: 'Sripuram Golden Temple & Fort',
      roundTripKm: 280,
      editable: false
    },
    minRealisticHours: 10,
    recommendedHours: 12,
    advisoryText: 'Chennai to Vellore round trip covers ~280 km (~5 hrs driving + Sripuram Golden Temple spiritual darshan & Vellore Fort visit). Recommended window is 10–12 hours.',
    inclusions: {
      standard: 'Covers NH 48 Tolls + Golden Temple Waiting + Driver Bata',
      multiDay: 'Covers Cab, Golden Temple Waiting & Halting Bata • Tolls Extra'
    },
    itemizedInclusions: [
      { label: 'NH 48 Sriperumbudur & Walajah Tolls:', value: '₹0', multiDayValue: 'Extra' },
      { label: 'Golden Temple & Jalakandeswarar Waiting:', value: '₹0', multiDayValue: '₹0' }
    ],
    eventPrefix: 'vellore_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 4800, 2: 7000, 3: 9400 },
        vehicleHire: { 1: 3900, 2: 5700, 3: 7700 },
        driverBata: { 1: 900, 2: 1300, 3: 1700 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 6200, 2: 8900, 3: 11800 },
        vehicleHire: { 1: 5100, 2: 7400, 3: 9900 },
        driverBata: { 1: 1100, 2: 1500, 3: 1900 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 7400, 2: 10600, 3: 14000 },
        vehicleHire: { 1: 6100, 2: 8800, 3: 11800 },
        driverBata: { 1: 1300, 2: 1800, 3: 2200 },
        extraHourRate: 200
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 9200, 2: 13000, 3: 17000 },
        vehicleHire: { 1: 7700, 2: 11000, 3: 14500 },
        driverBata: { 1: 1500, 2: 2000, 3: 2500 },
        extraHourRate: 250
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 11500, 2: 16200, 3: 21200 },
        vehicleHire: { 1: 9700, 2: 13700, 3: 18100 },
        driverBata: { 1: 1800, 2: 2500, 3: 3100 },
        extraHourRate: 300
      }
    ]
  },

  'pondicherry-one-day-trip': {
    slug: 'pondicherry-one-day-trip',
    serviceTitle: 'Chennai to Pondicherry Taxi & Sightseeing Tour',
    engineTitle: 'Book Chennai to Pondicherry',
    subtitle: 'ECR Scenic Highway • Auroville • French White Town • Transparent Fixed Fares',
    destination: {
      name: 'Pondicherry & French Town',
      roundTripKm: 310,
      editable: true,
      defaultDrop: 'French White Town / Promenade Beach, Pondicherry',
      dropPlaceholder: 'e.g. French White Town, Auroville, or Hotel'
    },
    minRealisticHours: 11,
    recommendedHours: 13,
    advisoryText: 'Chennai to Pondicherry round trip covers ~310 km via East Coast Road (~6-7 hrs driving + beach, Auroville & French Quarter exploration). Recommended window is 12–14 hours.',
    inclusions: {
      standard: 'Covers ECR Tolls + Beach Promenade + Driver Bata',
      multiDay: 'Covers Cab, Beach Promenade & Halting Bata • Tolls Extra'
    },
    itemizedInclusions: [
      { label: 'East Coast Road (ECR) Highway Tolls:', value: '₹0', multiDayValue: 'Extra' },
      { label: 'Auroville & French Quarter Standby:', value: '₹0', multiDayValue: '₹0' }
    ],
    eventPrefix: 'pondy_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 4500, 2: 6800, 3: 9200 },
        vehicleHire: { 1: 3700, 2: 5600, 3: 7600 },
        driverBata: { 1: 800, 2: 1200, 3: 1600 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 5800, 2: 8500, 3: 11200 },
        vehicleHire: { 1: 4800, 2: 7100, 3: 9400 },
        driverBata: { 1: 1000, 2: 1400, 3: 1800 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 7000, 2: 10200, 3: 13500 },
        vehicleHire: { 1: 5800, 2: 8500, 3: 11400 },
        driverBata: { 1: 1200, 2: 1700, 3: 2100 },
        extraHourRate: 200
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 8800, 2: 12500, 3: 16500 },
        vehicleHire: { 1: 7400, 2: 10600, 3: 14200 },
        driverBata: { 1: 1400, 2: 1900, 3: 2300 },
        extraHourRate: 250
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 11000, 2: 15500, 3: 20500 },
        vehicleHire: { 1: 9300, 2: 13200, 3: 17600 },
        driverBata: { 1: 1700, 2: 2300, 3: 2900 },
        extraHourRate: 300
      }
    ]
  },

  'tiruchendur-temple-tour': {
    slug: 'tiruchendur-temple-tour',
    serviceTitle: 'Chennai to Tiruchendur Murugan Temple Cab Package',
    engineTitle: 'Book Chennai to Tiruchendur',
    subtitle: 'Round trip private AC cab • Senior-friendly zero-climb seashore temple • Transparent Pricing',
    destination: {
      name: 'Tiruchendur, Kulasekarapattinam & Nava Tirupathi',
      roundTripKm: 1280,
      editable: false,
      isCircuit: true
    },
    minRealisticHours: 36,
    recommendedHours: 60,
    advisoryText: 'Chennai to Tiruchendur round trip is ~1,280 km (~10–11 hrs each way via NH 38). Minimum 2 Days (36–48 hrs) required; 3 Days (60–72 hrs) is strongly recommended for senior citizens and Nava Tirupathi darshan.',
    inclusions: {
      standard: 'Covers 1,280 km Run, Fuel, Kulasekarapattinam & Vanathirupathi • Tolls & Bata Extra',
      multiDay: 'Covers Cab, 1,280+ km Run & Nava Tirupathi Circuit • Tolls & Bata Extra'
    },
    itemizedInclusions: [
      { label: 'Kulasekarapattinam (14 km) & Vanathirupathi Visit:', value: '₹0', multiDayValue: '₹0' },
      { label: 'NH 38 Highway FASTag Tolls & Temple Parking:', value: 'Extra', multiDayValue: 'Extra' },
      { label: 'Chauffeur Outstation Duty & Halting Bata:', value: 'Extra', multiDayValue: 'Extra' }
    ],
    eventPrefix: 'tiruchendur_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 19500, 2: 19500, 3: 23000, 4: 26500 },
        vehicleHire: { 1: 16500, 2: 16500, 3: 19400, 4: 22300 },
        driverBata: { 1: 3000, 2: 3000, 3: 3600, 4: 4200 },
        extraHourRate: 200
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 23500, 2: 23500, 3: 27500, 4: 31500 },
        vehicleHire: { 1: 19900, 2: 19900, 3: 23100, 4: 26300 },
        driverBata: { 1: 3600, 2: 3600, 3: 4400, 4: 5200 },
        extraHourRate: 250
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 26500, 2: 26500, 3: 31000, 4: 35500 },
        vehicleHire: { 1: 22500, 2: 22500, 3: 26100, 4: 29700 },
        driverBata: { 1: 4000, 2: 4000, 3: 4900, 4: 5800 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 31500, 2: 31500, 3: 36500, 4: 41500 },
        vehicleHire: { 1: 26900, 2: 26900, 3: 30800, 4: 34700 },
        driverBata: { 1: 4600, 2: 4600, 3: 5700, 4: 6800 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 37000, 2: 37000, 3: 43000, 4: 49000 },
        vehicleHire: { 1: 31600, 2: 31600, 3: 36300, 4: 41000 },
        driverBata: { 1: 5400, 2: 5400, 3: 6700, 4: 8000 },
        extraHourRate: 400
      }
    ]
  },

  'madurai-meenakshi-temple-tour': {
    slug: 'madurai-meenakshi-temple-tour',
    serviceTitle: 'Chennai to Madurai Meenakshi Amman Temple Tour Package',
    engineTitle: 'Book Chennai to Madurai Temple Tour',
    subtitle: 'Dedicated Cab & Tempo • Meenakshi Amman, Alagar Kovil & Thiruparankundram • Transparent Pricing',
    destination: {
      name: 'Madurai Meenakshi Amman, Thiruparankundram & Alagar Kovil',
      roundTripKm: 924,
      editable: false,
      isCircuit: true
    },
    minRealisticHours: 36,
    recommendedHours: 48,
    advisoryText: 'Chennai to Madurai round trip is ~924 km (~7–8 hrs driving each way via NH 38 / NH 45). 2 Days (36–48 hrs) is ideal for Meenakshi Amman, Thiruparankundram, and Alagar Kovil. 3 Days recommended for senior citizens or adding Pazhamudircholai.',
    inclusions: {
      standard: 'Covers 924 km Run, Fuel, Meenakshi Amman, Alagar Kovil & Thiruparankundram Circuit • Tolls & Bata Extra',
      multiDay: 'Covers Cab, 924+ km Run, Local Temple Sightseeing & Night Halts • Tolls & Bata Extra'
    },
    itemizedInclusions: [
      { label: 'Thiruparankundram & Alagar Kovil Circuit:', value: '₹0', multiDayValue: '₹0' },
      { label: 'NH 38 / NH 45 FASTag Tolls & Temple Parking:', value: 'Extra', multiDayValue: 'Extra' },
      { label: 'Chauffeur Outstation Duty & Halting Bata:', value: 'Extra', multiDayValue: 'Extra' }
    ],
    eventPrefix: 'madurai_temple_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 15000, 2: 15000, 3: 18800 },
        vehicleHire: { 1: 13200, 2: 13200, 3: 16000 },
        driverBata: { 1: 1800, 2: 1800, 3: 2800 },
        extraHourRate: 200
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 18000, 2: 18000, 3: 22500 },
        vehicleHire: { 1: 15800, 2: 15800, 3: 19500 },
        driverBata: { 1: 2200, 2: 2200, 3: 3000 },
        extraHourRate: 250
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Elders Choice',
        rates: { 1: 21000, 2: 21000, 3: 26000 },
        vehicleHire: { 1: 18600, 2: 18600, 3: 22600 },
        driverBata: { 1: 2400, 2: 2400, 3: 3400 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Toyota Innova Crysta',
        shortName: 'Luxury MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 24000, 2: 24000, 3: 30000 },
        vehicleHire: { 1: 21200, 2: 21200, 3: 26200 },
        driverBata: { 1: 2800, 2: 2800, 3: 3800 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Darshan',
        rates: { 1: 26500, 2: 26500, 3: 33000 },
        vehicleHire: { 1: 23300, 2: 23300, 3: 28600 },
        driverBata: { 1: 3200, 2: 3200, 3: 4400 },
        extraHourRate: 400
      }
    ]
  },

  'chennai-to-thirukadaiyur': {
    slug: 'chennai-to-thirukadaiyur',
    serviceTitle: 'Chennai to Thirukadaiyur Temple & Marriage Anniversary Cab Package',
    engineTitle: 'Book Chennai to Thirukadaiyur',
    subtitle: 'Sri Amirthakadeswarar & Abhirami Amman Temple • 550 Km Round Trip Outstation Tariff',
    destination: {
      name: 'Thirukadaiyur Abhirami Amman Temple',
      roundTripKm: 550,
      editable: false
    },
    minRealisticHours: 14,
    recommendedHours: 36,
    advisoryText: 'Chennai to Thirukadaiyur round trip is ~550 km (~5.5–6.5 hrs driving each way via ECR/Chidambaram). Ideal for 1-Day darshan or 2-Day/1-Night Marriage Anniversary, Shashtiabdapoorthi & Sadhabishekam rituals.',
    inclusions: {
      standard: 'Covers 550 Km Round Trip + Driver Bata • Tolls & Parking Extra',
      multiDay: 'Covers Cab, 550 Km Run (600 Km Tempo) & Driver Bata • Tolls & Parking Extra'
    },
    itemizedInclusions: [
      { label: 'Local Temple & Mandapam Transfers:', value: '₹0', multiDayValue: '₹0' },
      { label: 'Driver Bata Included in Package:', value: '₹0', multiDayValue: '₹0' },
      { label: 'ECR / NH FASTag Tolls & Parking:', value: 'Actuals', multiDayValue: 'Actuals' }
    ],
    eventPrefix: 'thirukadaiyur_temple_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 8200, 2: 8700, 3: 12000 },
        vehicleHire: { 1: 7700, 2: 7700, 3: 10500 },
        driverBata: { 1: 500, 2: 1000, 3: 1500 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 9850, 2: 10350, 3: 14250 },
        vehicleHire: { 1: 9350, 2: 9350, 3: 12750 },
        driverBata: { 1: 500, 2: 1000, 3: 1500 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Senior Friendly',
        rates: { 1: 11600, 2: 12200, 3: 16800 },
        vehicleHire: { 1: 11000, 2: 11000, 3: 15000 },
        driverBata: { 1: 600, 2: 1200, 3: 1800 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Innova Crysta',
        shortName: 'Luxury MPV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Anniversary VIP',
        rates: { 1: 12800, 2: 13500, 3: 18600 },
        vehicleHire: { 1: 12100, 2: 12100, 3: 16500 },
        driverBata: { 1: 700, 2: 1400, 3: 2100 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Joint Family',
        rates: { 1: 14000, 2: 16000, 3: 24000 },
        vehicleHire: { 1: 13200, 2: 14400, 3: 21600 },
        driverBata: { 1: 800, 2: 1600, 3: 2400 },
        extraHourRate: 400
      },
      {
        id: 'tempo14',
        name: '14-Seater Tempo Traveller',
        shortName: '14S Tempo',
        capacity: 14,
        luggage: '10 Bags',
        tag: 'Extended Family',
        rates: { 1: 14550, 2: 16600, 3: 24900 },
        vehicleHire: { 1: 13750, 2: 15000, 3: 22500 },
        driverBata: { 1: 800, 2: 1600, 3: 2400 },
        extraHourRate: 400
      },
      {
        id: 'tempo17',
        name: '17-Seater Tempo Traveller',
        shortName: '17S Tempo',
        capacity: 17,
        luggage: '12 Bags',
        tag: 'Group Celebration',
        rates: { 1: 15100, 2: 17200, 3: 25800 },
        vehicleHire: { 1: 14300, 2: 15600, 3: 23400 },
        driverBata: { 1: 800, 2: 1600, 3: 2400 },
        extraHourRate: 400
      },
      {
        id: 'urbania',
        name: 'Force Urbania (16+1 VIP)',
        shortName: 'Force Urbania',
        capacity: 16,
        luggage: '12 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 22000, 2: 25000, 3: 37500 },
        vehicleHire: { 1: 20900, 2: 22800, 3: 34200 },
        driverBata: { 1: 1100, 2: 2200, 3: 3300 },
        extraHourRate: 600
      },
      {
        id: 'tempo20',
        name: '20-Seater Grand Tempo',
        shortName: '20S Tempo',
        capacity: 20,
        luggage: '15 Bags',
        tag: 'Large Group',
        rates: { 1: 17400, 2: 19800, 3: 29700 },
        vehicleHire: { 1: 16500, 2: 18000, 3: 27000 },
        driverBata: { 1: 900, 2: 1800, 3: 2700 },
        extraHourRate: 500
      },
      {
        id: 'minibus26',
        name: '26-Seater Mini Bus',
        shortName: '26S Mini Bus',
        capacity: 26,
        luggage: '20 Bags',
        tag: 'Full Family Bus',
        rates: { 1: 20800, 2: 27200, 3: 40800 },
        vehicleHire: { 1: 19800, 2: 25200, 3: 37800 },
        driverBata: { 1: 1000, 2: 2000, 3: 3000 },
        extraHourRate: 600
      }
    ]
  },

  'chennai-to-velankanni': {
    slug: 'chennai-to-velankanni',
    stateCode: 'TN',
    serviceTitle: 'Chennai to Velankanni Basilica Pilgrimage Cab Package',
    engineTitle: 'Book Chennai to Velankanni',
    subtitle: 'Basilica of Our Lady of Good Health • 680 Km Round Trip Outstation Tariff',
    destination: {
      name: 'Velankanni Basilica Shrine',
      roundTripKm: 680,
      editable: false
    },
    minRealisticHours: 24,
    recommendedHours: 36,
    advisoryText: 'Chennai to Velankanni round trip is ~680 km (~6.5–7.5 hrs driving each way via ECR / Pondicherry–Karaikal–Nagapattinam). Recommended 2 Days / 1 Night for peaceful Holy Mass and Morning Star Church visit.',
    inclusions: {
      standard: 'Covers 680 Km Round Trip + Driver Bata • Tolls & Parking Extra',
      multiDay: 'Covers Cab, 680 Km Run & Driver Bata • Tolls & Parking Extra'
    },
    itemizedInclusions: [
      { label: 'Velankanni Basilica & Morning Star Transfers:', value: '₹0', multiDayValue: '₹0' },
      { label: 'Driver Bata Included in Package:', value: '₹0', multiDayValue: '₹0' },
      { label: 'ECR / NH FASTag Tolls & Parking:', value: 'Extra', multiDayValue: 'Extra' }
    ],
    eventPrefix: 'velankanni_shrine_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 1: 10020, 2: 10520, 3: 12000 },
        vehicleHire: { 1: 9520, 2: 9520, 3: 10500 },
        driverBata: { 1: 500, 2: 1000, 3: 1500 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 1: 12060, 2: 12560, 3: 14250 },
        vehicleHire: { 1: 11560, 2: 11560, 3: 12750 },
        driverBata: { 1: 500, 2: 1000, 3: 1500 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Senior Friendly',
        rates: { 1: 14200, 2: 14800, 3: 16800 },
        vehicleHire: { 1: 13600, 2: 13600, 3: 15000 },
        driverBata: { 1: 600, 2: 1200, 3: 1800 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Innova Crysta',
        shortName: 'Luxury MPV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Comfort',
        rates: { 1: 15660, 2: 16360, 3: 18600 },
        vehicleHire: { 1: 14960, 2: 14960, 3: 16500 },
        driverBata: { 1: 700, 2: 1400, 3: 2100 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Parish Group',
        rates: { 1: 17120, 2: 17920, 3: 24000 },
        vehicleHire: { 1: 16320, 2: 16320, 3: 21600 },
        driverBata: { 1: 800, 2: 1600, 3: 2400 },
        extraHourRate: 400
      },
      {
        id: 'tempo14',
        name: '14-Seater Tempo Traveller',
        shortName: '14S Tempo',
        capacity: 14,
        luggage: '10 Bags',
        tag: 'Extended Family',
        rates: { 1: 17800, 2: 18600, 3: 24900 },
        vehicleHire: { 1: 17000, 2: 17000, 3: 22500 },
        driverBata: { 1: 800, 2: 1600, 3: 2400 },
        extraHourRate: 400
      },
      {
        id: 'tempo17',
        name: '17-Seater Tempo Traveller',
        shortName: '17S Tempo',
        capacity: 17,
        luggage: '12 Bags',
        tag: 'Group Yatra',
        rates: { 1: 18480, 2: 19280, 3: 25800 },
        vehicleHire: { 1: 17680, 2: 17680, 3: 23400 },
        driverBata: { 1: 800, 2: 1600, 3: 2400 },
        extraHourRate: 400
      },
      {
        id: 'urbania',
        name: 'Force Urbania (16+1 VIP)',
        shortName: 'Force Urbania',
        capacity: 16,
        luggage: '12 Bags',
        tag: 'VIP Luxury',
        rates: { 1: 26940, 2: 28040, 3: 37500 },
        vehicleHire: { 1: 25840, 2: 25840, 3: 34200 },
        driverBata: { 1: 1100, 2: 2200, 3: 3300 },
        extraHourRate: 600
      },
      {
        id: 'tempo20',
        name: '20-Seater Grand Tempo',
        shortName: '20S Tempo',
        capacity: 20,
        luggage: '15 Bags',
        tag: 'Large Group',
        rates: { 1: 21300, 2: 22200, 3: 29700 },
        vehicleHire: { 1: 20400, 2: 20400, 3: 27000 },
        driverBata: { 1: 900, 2: 1800, 3: 2700 },
        extraHourRate: 500
      },
      {
        id: 'minibus26',
        name: '26-Seater Mini Bus',
        shortName: '26S Mini Bus',
        capacity: 26,
        luggage: '20 Bags',
        tag: 'Full Parish Bus',
        rates: { 1: 25480, 2: 27200, 3: 40800 },
        vehicleHire: { 1: 24480, 2: 25200, 3: 37800 },
        driverBata: { 1: 1000, 2: 2000, 3: 3000 },
        extraHourRate: 600
      }
    ]
  },

  'chennai-to-munnar': {
    slug: 'chennai-to-munnar',
    stateCode: 'KL',
    serviceTitle: 'Chennai to Munnar Tea Hills Weekend Cab Package',
    engineTitle: 'Book Chennai to Munnar',
    subtitle: 'Kerala Western Ghats Retreat • 1,180 Km Round Trip Outstation Tariff',
    destination: {
      name: 'Munnar Tea Hills',
      roundTripKm: 1180,
      editable: false
    },
    minRealisticHours: 48,
    recommendedHours: 72,
    advisoryText: 'Chennai to Munnar is ~1,180 km round trip (~11–12 hrs driving each way via Trichy–Dindigul–Theni–Bodimettu Ghat). Recommended 3 Days / 2 Nights so you cross Bodimettu Ghat in daylight.',
    inclusions: {
      standard: 'Covers 1,180 Km Round Trip + Driver Bata • KL Permit & Tolls Extra',
      multiDay: 'Covers Cab, 1,180 Km Run & Driver Bata • KL Permit & Tolls Extra'
    },
    itemizedInclusions: [
      { label: 'Munnar Sightseeing & Ghat Standby:', value: '₹0', multiDayValue: '₹0' },
      { label: 'Driver Bata Included in Package:', value: '₹0', multiDayValue: '₹0' },
      { label: 'Kerala Border Permit & FASTag Tolls:', value: 'Extra', multiDayValue: 'Extra' }
    ],
    eventPrefix: 'munnar_weekend_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 2: 17520, 3: 18020, 4: 18520 },
        vehicleHire: { 2: 16520, 3: 16520, 4: 16520 },
        driverBata: { 2: 1000, 3: 1500, 4: 2000 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 2: 21060, 3: 21560, 4: 22060 },
        vehicleHire: { 2: 20060, 3: 20060, 4: 20060 },
        driverBata: { 2: 1000, 3: 1500, 4: 2000 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Hill Comfort',
        rates: { 2: 24800, 3: 25400, 4: 26000 },
        vehicleHire: { 2: 23600, 3: 23600, 4: 23600 },
        driverBata: { 2: 1200, 3: 1800, 4: 2400 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Innova Crysta',
        shortName: 'Luxury MPV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 2: 27360, 3: 28060, 4: 28760 },
        vehicleHire: { 2: 25960, 3: 25960, 4: 25960 },
        driverBata: { 2: 1400, 3: 2100, 4: 2800 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Getaway',
        rates: { 2: 29920, 3: 30720, 4: 32000 },
        vehicleHire: { 2: 28320, 3: 28320, 4: 28800 },
        driverBata: { 2: 1600, 3: 2400, 4: 3200 },
        extraHourRate: 400
      },
      {
        id: 'tempo14',
        name: '14-Seater Tempo Traveller',
        shortName: '14S Tempo',
        capacity: 14,
        luggage: '10 Bags',
        tag: 'Extended Family',
        rates: { 2: 31100, 3: 31900, 4: 33200 },
        vehicleHire: { 2: 29500, 3: 29500, 4: 30000 },
        driverBata: { 2: 1600, 3: 2400, 4: 3200 },
        extraHourRate: 400
      },
      {
        id: 'tempo17',
        name: '17-Seater Tempo Traveller',
        shortName: '17S Tempo',
        capacity: 17,
        luggage: '12 Bags',
        tag: 'Large Group',
        rates: { 2: 32280, 3: 33080, 4: 34400 },
        vehicleHire: { 2: 30680, 3: 30680, 4: 31200 },
        driverBata: { 2: 1600, 3: 2400, 4: 3200 },
        extraHourRate: 400
      },
      {
        id: 'urbania',
        name: 'Force Urbania (16+1 VIP)',
        shortName: 'Force Urbania',
        capacity: 16,
        luggage: '12 Bags',
        tag: 'VIP Luxury',
        rates: { 2: 47040, 3: 48140, 4: 50000 },
        vehicleHire: { 2: 44840, 3: 44840, 4: 45600 },
        driverBata: { 2: 2200, 3: 3300, 4: 4400 },
        extraHourRate: 600
      },
      {
        id: 'tempo20',
        name: '20-Seater Grand Tempo',
        shortName: '20S Tempo',
        capacity: 20,
        luggage: '15 Bags',
        tag: 'Corporate Offsite',
        rates: { 2: 37200, 3: 38100, 4: 39600 },
        vehicleHire: { 2: 35400, 3: 35400, 4: 36000 },
        driverBata: { 2: 1800, 3: 2700, 4: 3600 },
        extraHourRate: 500
      },
      {
        id: 'minibus26',
        name: '26-Seater Mini Bus',
        shortName: '26S Mini Bus',
        capacity: 26,
        luggage: '20 Bags',
        tag: 'Team Bus',
        rates: { 2: 44480, 3: 45480, 4: 54400 },
        vehicleHire: { 2: 42480, 3: 42480, 4: 50400 },
        driverBata: { 2: 2000, 3: 3000, 4: 4000 },
        extraHourRate: 600
      }
    ]
  },

  'chennai-to-coorg': {
    slug: 'chennai-to-coorg',
    stateCode: 'KA',
    serviceTitle: 'Chennai to Coorg (Madikeri) Weekend Cab Package',
    engineTitle: 'Book Chennai to Coorg',
    subtitle: 'Kodagu Coffee Estates & Waterfalls • 1,180 Km Round Trip Outstation Tariff',
    destination: {
      name: 'Coorg (Madikeri)',
      roundTripKm: 1180,
      editable: false
    },
    minRealisticHours: 48,
    recommendedHours: 72,
    advisoryText: 'Chennai to Coorg (Madikeri) is ~1,180 km round trip (~10–11 hrs driving each way via Bengaluru–Mysore Expressway–Kushalnagar). Recommended 3 Days / 2 Nights for Abbey Falls, Raja Seat & Golden Temple.',
    inclusions: {
      standard: 'Covers 1,180 Km Round Trip + Driver Bata • KA Permit & Tolls Extra',
      multiDay: 'Covers Cab, 1,180 Km Run & Driver Bata • KA Permit & Tolls Extra'
    },
    itemizedInclusions: [
      { label: 'Coorg Local Sightseeing Standby:', value: '₹0', multiDayValue: '₹0' },
      { label: 'Driver Bata Included in Package:', value: '₹0', multiDayValue: '₹0' },
      { label: 'Karnataka Permit & FASTag Tolls:', value: 'Extra', multiDayValue: 'Extra' }
    ],
    eventPrefix: 'coorg_weekend_engine',
    vehicles: [
      {
        id: 'dzire',
        name: 'Swift Dzire / Toyota Etios',
        shortName: 'AC Sedan',
        capacity: 4,
        luggage: '2 Bags',
        tag: 'Best Value',
        rates: { 2: 17520, 3: 18020, 4: 18520 },
        vehicleHire: { 2: 16520, 3: 16520, 4: 16520 },
        driverBata: { 2: 1000, 3: 1500, 4: 2000 },
        extraHourRate: 150
      },
      {
        id: 'ertiga',
        name: 'Maruti Ertiga / XL6',
        shortName: 'Comfort SUV',
        capacity: 6,
        luggage: '3 Bags',
        tag: 'Family Favorite',
        rates: { 2: 21060, 3: 21560, 4: 22060 },
        vehicleHire: { 2: 20060, 3: 20060, 4: 20060 },
        driverBata: { 2: 1000, 3: 1500, 4: 2000 },
        extraHourRate: 200
      },
      {
        id: 'innova',
        name: 'Toyota Innova',
        shortName: 'Spacious MUV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'Hill Comfort',
        rates: { 2: 24800, 3: 25400, 4: 26000 },
        vehicleHire: { 2: 23600, 3: 23600, 4: 23600 },
        driverBata: { 2: 1200, 3: 1800, 4: 2400 },
        extraHourRate: 250
      },
      {
        id: 'crysta',
        name: 'Innova Crysta',
        shortName: 'Luxury MPV',
        capacity: 7,
        luggage: '4 Bags',
        tag: 'VIP Luxury',
        rates: { 2: 27360, 3: 28060, 4: 28760 },
        vehicleHire: { 2: 25960, 3: 25960, 4: 25960 },
        driverBata: { 2: 1400, 3: 2100, 4: 2800 },
        extraHourRate: 350
      },
      {
        id: 'tempo12',
        name: '12-Seater Tempo Traveller',
        shortName: 'Mini Coach',
        capacity: 12,
        luggage: '8 Bags',
        tag: 'Group Getaway',
        rates: { 2: 29920, 3: 30720, 4: 32000 },
        vehicleHire: { 2: 28320, 3: 28320, 4: 28800 },
        driverBata: { 2: 1600, 3: 2400, 4: 3200 },
        extraHourRate: 400
      },
      {
        id: 'tempo14',
        name: '14-Seater Tempo Traveller',
        shortName: '14S Tempo',
        capacity: 14,
        luggage: '10 Bags',
        tag: 'Extended Family',
        rates: { 2: 31100, 3: 31900, 4: 33200 },
        vehicleHire: { 2: 29500, 3: 29500, 4: 30000 },
        driverBata: { 2: 1600, 3: 2400, 4: 3200 },
        extraHourRate: 400
      },
      {
        id: 'tempo17',
        name: '17-Seater Tempo Traveller',
        shortName: '17S Tempo',
        capacity: 17,
        luggage: '12 Bags',
        tag: 'Large Group',
        rates: { 2: 32280, 3: 33080, 4: 34400 },
        vehicleHire: { 2: 30680, 3: 30680, 4: 31200 },
        driverBata: { 2: 1600, 3: 2400, 4: 3200 },
        extraHourRate: 400
      },
      {
        id: 'urbania',
        name: 'Force Urbania (16+1 VIP)',
        shortName: 'Force Urbania',
        capacity: 16,
        luggage: '12 Bags',
        tag: 'VIP Luxury',
        rates: { 2: 47040, 3: 48140, 4: 50000 },
        vehicleHire: { 2: 44840, 3: 44840, 4: 45600 },
        driverBata: { 2: 2200, 3: 3300, 4: 4400 },
        extraHourRate: 600
      },
      {
        id: 'tempo20',
        name: '20-Seater Grand Tempo',
        shortName: '20S Tempo',
        capacity: 20,
        luggage: '15 Bags',
        tag: 'Corporate Offsite',
        rates: { 2: 37200, 3: 38100, 4: 39600 },
        vehicleHire: { 2: 35400, 3: 35400, 4: 36000 },
        driverBata: { 2: 1800, 3: 2700, 4: 3600 },
        extraHourRate: 500
      },
      {
        id: 'minibus26',
        name: '26-Seater Mini Bus',
        shortName: '26S Mini Bus',
        capacity: 26,
        luggage: '20 Bags',
        tag: 'Team Bus',
        rates: { 2: 44480, 3: 45480, 4: 54400 },
        vehicleHire: { 2: 42480, 3: 42480, 4: 50400 },
        driverBata: { 2: 2000, 3: 3000, 4: 4000 },
        extraHourRate: 600
      }
    ]
  },

  'chennai-to-srikalahasti': {
    "slug": "chennai-to-srikalahasti",
    "stateCode": "AP",
    "serviceTitle": "Chennai to Srikalahasti Rahu Ketu Temple Cab Package",
    "engineTitle": "Book Chennai to Srikalahasti",
    "subtitle": "Via NH 16 (Tada–Sullurpeta–Naidupeta) • 230 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Srikalahasti",
      "roundTripKm": 230,
      "editable": false
    },
    "minRealisticHours": 10,
    "recommendedHours": 12,
    "advisoryText": "Chennai to Srikalahasti round trip is ~230 km (Via NH 16 (Tada–Sullurpeta–Naidupeta)). Recommended 1 Day itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 230 Km Round Trip + Driver Bata • AP Permit & Tolls Extra",
      "multiDay": "Covers Cab, 230 Km Run & Driver Bata • AP Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Srikalahasti Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "AP Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_srikalahasti_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 4000,
          "2": 8000,
          "3": 12000
        },
        "vehicleHire": {
          "1": 3500,
          "2": 7000,
          "3": 10500
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 4750,
          "2": 9500,
          "3": 14250
        },
        "vehicleHire": {
          "1": 4250,
          "2": 8500,
          "3": 12750
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 5600,
          "2": 11200,
          "3": 16800
        },
        "vehicleHire": {
          "1": 5000,
          "2": 10000,
          "3": 15000
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 6200,
          "2": 12400,
          "3": 18600
        },
        "vehicleHire": {
          "1": 5500,
          "2": 11000,
          "3": 16500
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 8000,
          "2": 16000,
          "3": 24000
        },
        "vehicleHire": {
          "1": 7200,
          "2": 14400,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 8300,
          "2": 16600,
          "3": 24900
        },
        "vehicleHire": {
          "1": 7500,
          "2": 15000,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 8600,
          "2": 17200,
          "3": 25800
        },
        "vehicleHire": {
          "1": 7800,
          "2": 15600,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 12500,
          "2": 25000,
          "3": 37500
        },
        "vehicleHire": {
          "1": 11400,
          "2": 22800,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 9900,
          "2": 19800,
          "3": 29700
        },
        "vehicleHire": {
          "1": 9000,
          "2": 18000,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 13600,
          "2": 27200,
          "3": 40800
        },
        "vehicleHire": {
          "1": 12600,
          "2": 25200,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-kanipakam': {
    "slug": "chennai-to-kanipakam",
    "stateCode": "AP",
    "serviceTitle": "Chennai to Kanipakam Vinayaka Temple Cab Package",
    "engineTitle": "Book Chennai to Kanipakam",
    "subtitle": "Via NH 48 (Vellore–Chittoor) • 330 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Kanipakam",
      "roundTripKm": 330,
      "editable": false
    },
    "minRealisticHours": 10,
    "recommendedHours": 12,
    "advisoryText": "Chennai to Kanipakam round trip is ~330 km (Via NH 48 (Vellore–Chittoor)). Recommended 1 Day itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 330 Km Round Trip + Driver Bata • AP Permit & Tolls Extra",
      "multiDay": "Covers Cab, 330 Km Run & Driver Bata • AP Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Kanipakam Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "AP Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_kanipakam_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 5120,
          "2": 8000,
          "3": 12000
        },
        "vehicleHire": {
          "1": 4620,
          "2": 7000,
          "3": 10500
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 6110,
          "2": 9500,
          "3": 14250
        },
        "vehicleHire": {
          "1": 5610,
          "2": 8500,
          "3": 12750
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 7200,
          "2": 11200,
          "3": 16800
        },
        "vehicleHire": {
          "1": 6600,
          "2": 10000,
          "3": 15000
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 7960,
          "2": 12400,
          "3": 18600
        },
        "vehicleHire": {
          "1": 7260,
          "2": 11000,
          "3": 16500
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 8720,
          "2": 16000,
          "3": 24000
        },
        "vehicleHire": {
          "1": 7920,
          "2": 14400,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 9050,
          "2": 16600,
          "3": 24900
        },
        "vehicleHire": {
          "1": 8250,
          "2": 15000,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 9380,
          "2": 17200,
          "3": 25800
        },
        "vehicleHire": {
          "1": 8580,
          "2": 15600,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 13640,
          "2": 25000,
          "3": 37500
        },
        "vehicleHire": {
          "1": 12540,
          "2": 22800,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 10800,
          "2": 19800,
          "3": 29700
        },
        "vehicleHire": {
          "1": 9900,
          "2": 18000,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 13600,
          "2": 27200,
          "3": 40800
        },
        "vehicleHire": {
          "1": 12600,
          "2": 25200,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-palani': {
    "slug": "chennai-to-palani",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Palani Murugan Temple Pilgrimage Cab Package",
    "engineTitle": "Book Chennai to Palani",
    "subtitle": "Via NH 32 / NH 38 (Trichy–Dindigul–Oddanchatram) • 970 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Palani",
      "roundTripKm": 970,
      "editable": false
    },
    "minRealisticHours": 36,
    "recommendedHours": 48,
    "advisoryText": "Chennai to Palani round trip is ~970 km (Via NH 32 / NH 38 (Trichy–Dindigul–Oddanchatram)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 970 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 970 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Palani Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_palani_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 14080,
          "2": 14580,
          "3": 15080
        },
        "vehicleHire": {
          "1": 13580,
          "2": 13580,
          "3": 13580
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 16990,
          "2": 17490,
          "3": 17990
        },
        "vehicleHire": {
          "1": 16490,
          "2": 16490,
          "3": 16490
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 20000,
          "2": 20600,
          "3": 21200
        },
        "vehicleHire": {
          "1": 19400,
          "2": 19400,
          "3": 19400
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 22040,
          "2": 22740,
          "3": 23440
        },
        "vehicleHire": {
          "1": 21340,
          "2": 21340,
          "3": 21340
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 24080,
          "2": 24880,
          "3": 25680
        },
        "vehicleHire": {
          "1": 23280,
          "2": 23280,
          "3": 23280
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 25050,
          "2": 25850,
          "3": 26650
        },
        "vehicleHire": {
          "1": 24250,
          "2": 24250,
          "3": 24250
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 26020,
          "2": 26820,
          "3": 27620
        },
        "vehicleHire": {
          "1": 25220,
          "2": 25220,
          "3": 25220
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 37960,
          "2": 39060,
          "3": 40160
        },
        "vehicleHire": {
          "1": 36860,
          "2": 36860,
          "3": 36860
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 30000,
          "2": 30900,
          "3": 31800
        },
        "vehicleHire": {
          "1": 29100,
          "2": 29100,
          "3": 29100
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 35920,
          "2": 36920,
          "3": 40800
        },
        "vehicleHire": {
          "1": 34920,
          "2": 34920,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-hogenakkal': {
    "slug": "chennai-to-hogenakkal",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Hogenakkal Waterfalls Weekend Cab Package",
    "engineTitle": "Book Chennai to Hogenakkal",
    "subtitle": "Via NH 48 (Vellore–Krishnagiri–Dharmapuri) • 654 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Hogenakkal",
      "roundTripKm": 654,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 30,
    "advisoryText": "Chennai to Hogenakkal round trip is ~654 km (Via NH 48 (Vellore–Krishnagiri–Dharmapuri)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 654 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 654 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Hogenakkal Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_hogenakkal_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 9656,
          "2": 10156,
          "3": 12000
        },
        "vehicleHire": {
          "1": 9156,
          "2": 9156,
          "3": 10500
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 11618,
          "2": 12118,
          "3": 14250
        },
        "vehicleHire": {
          "1": 11118,
          "2": 11118,
          "3": 12750
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 13680,
          "2": 14280,
          "3": 16800
        },
        "vehicleHire": {
          "1": 13080,
          "2": 13080,
          "3": 15000
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 15088,
          "2": 15788,
          "3": 18600
        },
        "vehicleHire": {
          "1": 14388,
          "2": 14388,
          "3": 16500
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 16496,
          "2": 17296,
          "3": 24000
        },
        "vehicleHire": {
          "1": 15696,
          "2": 15696,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 17150,
          "2": 17950,
          "3": 24900
        },
        "vehicleHire": {
          "1": 16350,
          "2": 16350,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 17804,
          "2": 18604,
          "3": 25800
        },
        "vehicleHire": {
          "1": 17004,
          "2": 17004,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 25952,
          "2": 27052,
          "3": 37500
        },
        "vehicleHire": {
          "1": 24852,
          "2": 24852,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 20520,
          "2": 21420,
          "3": 29700
        },
        "vehicleHire": {
          "1": 19620,
          "2": 19620,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 24544,
          "2": 27200,
          "3": 40800
        },
        "vehicleHire": {
          "1": 23544,
          "2": 25200,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-kolli-hills': {
    "slug": "chennai-to-kolli-hills",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Kolli Hills (70 Hairpin Bends) Weekend Cab",
    "engineTitle": "Book Chennai to Kolli Hills",
    "subtitle": "Via NH 32 / NH 79 (Ulundurpet–Attur–Rasipuram) • 750 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Kolli Hills",
      "roundTripKm": 750,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 40,
    "advisoryText": "Chennai to Kolli Hills round trip is ~750 km (Via NH 32 / NH 79 (Ulundurpet–Attur–Rasipuram)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 750 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 750 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Kolli Hills Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_kolli_hills_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 11000,
          "2": 11500,
          "3": 12000
        },
        "vehicleHire": {
          "1": 10500,
          "2": 10500,
          "3": 10500
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 13250,
          "2": 13750,
          "3": 14250
        },
        "vehicleHire": {
          "1": 12750,
          "2": 12750,
          "3": 12750
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 15600,
          "2": 16200,
          "3": 16800
        },
        "vehicleHire": {
          "1": 15000,
          "2": 15000,
          "3": 15000
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 17200,
          "2": 17900,
          "3": 18600
        },
        "vehicleHire": {
          "1": 16500,
          "2": 16500,
          "3": 16500
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 18800,
          "2": 19600,
          "3": 24000
        },
        "vehicleHire": {
          "1": 18000,
          "2": 18000,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 19550,
          "2": 20350,
          "3": 24900
        },
        "vehicleHire": {
          "1": 18750,
          "2": 18750,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 20300,
          "2": 21100,
          "3": 25800
        },
        "vehicleHire": {
          "1": 19500,
          "2": 19500,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 29600,
          "2": 30700,
          "3": 37500
        },
        "vehicleHire": {
          "1": 28500,
          "2": 28500,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 23400,
          "2": 24300,
          "3": 29700
        },
        "vehicleHire": {
          "1": 22500,
          "2": 22500,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 28000,
          "2": 29000,
          "3": 40800
        },
        "vehicleHire": {
          "1": 27000,
          "2": 27000,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-valparai': {
    "slug": "chennai-to-valparai",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Valparai Tea Hills & 40 Hairpin Bends Cab",
    "engineTitle": "Book Chennai to Valparai",
    "subtitle": "Via NH 32 / NH 79 (Salem–Pollachi–Aliyar–40 Hairpins) • 1,200 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Valparai",
      "roundTripKm": 1200,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Valparai round trip is ~1,200 km (Via NH 32 / NH 79 (Salem–Pollachi–Aliyar–40 Hairpins)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,200 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 1,200 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Valparai Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_valparai_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 17800,
          "3": 18300,
          "4": 18800
        },
        "vehicleHire": {
          "2": 16800,
          "3": 16800,
          "4": 16800
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 21400,
          "3": 21900,
          "4": 22400
        },
        "vehicleHire": {
          "2": 20400,
          "3": 20400,
          "4": 20400
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 25200,
          "3": 25800,
          "4": 26400
        },
        "vehicleHire": {
          "2": 24000,
          "3": 24000,
          "4": 24000
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 27800,
          "3": 28500,
          "4": 29200
        },
        "vehicleHire": {
          "2": 26400,
          "3": 26400,
          "4": 26400
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 30400,
          "3": 31200,
          "4": 32000
        },
        "vehicleHire": {
          "2": 28800,
          "3": 28800,
          "4": 28800
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 31600,
          "3": 32400,
          "4": 33200
        },
        "vehicleHire": {
          "2": 30000,
          "3": 30000,
          "4": 30000
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 32800,
          "3": 33600,
          "4": 34400
        },
        "vehicleHire": {
          "2": 31200,
          "3": 31200,
          "4": 31200
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 47800,
          "3": 48900,
          "4": 50000
        },
        "vehicleHire": {
          "2": 45600,
          "3": 45600,
          "4": 45600
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 37800,
          "3": 38700,
          "4": 39600
        },
        "vehicleHire": {
          "2": 36000,
          "3": 36000,
          "4": 36000
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 45200,
          "3": 46200,
          "4": 54400
        },
        "vehicleHire": {
          "2": 43200,
          "3": 43200,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-pollachi': {
    "slug": "chennai-to-pollachi",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Pollachi, Aliyar Dam & Topslip Cab Package",
    "engineTitle": "Book Chennai to Pollachi",
    "subtitle": "Via NH 32 / NH 79 (Trichy–Dindigul–Palani or Salem–Coimbatore) • 1,080 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Pollachi",
      "roundTripKm": 1080,
      "editable": false
    },
    "minRealisticHours": 36,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Pollachi round trip is ~1,080 km (Via NH 32 / NH 79 (Trichy–Dindigul–Palani or Salem–Coimbatore)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,080 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 1,080 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Pollachi Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_pollachi_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 16120,
          "3": 16620,
          "4": 17120
        },
        "vehicleHire": {
          "2": 15120,
          "3": 15120,
          "4": 15120
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 19360,
          "3": 19860,
          "4": 20360
        },
        "vehicleHire": {
          "2": 18360,
          "3": 18360,
          "4": 18360
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 22800,
          "3": 23400,
          "4": 24000
        },
        "vehicleHire": {
          "2": 21600,
          "3": 21600,
          "4": 21600
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 25160,
          "3": 25860,
          "4": 26560
        },
        "vehicleHire": {
          "2": 23760,
          "3": 23760,
          "4": 23760
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 27520,
          "3": 28320,
          "4": 32000
        },
        "vehicleHire": {
          "2": 25920,
          "3": 25920,
          "4": 28800
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 28600,
          "3": 29400,
          "4": 33200
        },
        "vehicleHire": {
          "2": 27000,
          "3": 27000,
          "4": 30000
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 29680,
          "3": 30480,
          "4": 34400
        },
        "vehicleHire": {
          "2": 28080,
          "3": 28080,
          "4": 31200
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 43240,
          "3": 44340,
          "4": 50000
        },
        "vehicleHire": {
          "2": 41040,
          "3": 41040,
          "4": 45600
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 34200,
          "3": 35100,
          "4": 39600
        },
        "vehicleHire": {
          "2": 32400,
          "3": 32400,
          "4": 36000
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 40880,
          "3": 41880,
          "4": 54400
        },
        "vehicleHire": {
          "2": 38880,
          "3": 38880,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-courtallam': {
    "slug": "chennai-to-courtallam",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Courtallam (Kutralam) Waterfalls Cab Package",
    "engineTitle": "Book Chennai to Courtallam",
    "subtitle": "Via NH 32 / NH 38 (Trichy–Madurai–Rajapalayam–Tenkasi) • 1,210 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Courtallam",
      "roundTripKm": 1210,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Courtallam round trip is ~1,210 km (Via NH 32 / NH 38 (Trichy–Madurai–Rajapalayam–Tenkasi)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,210 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 1,210 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Courtallam Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_courtallam_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 17940,
          "3": 18440,
          "4": 18940
        },
        "vehicleHire": {
          "2": 16940,
          "3": 16940,
          "4": 16940
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 21570,
          "3": 22070,
          "4": 22570
        },
        "vehicleHire": {
          "2": 20570,
          "3": 20570,
          "4": 20570
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 25400,
          "3": 26000,
          "4": 26600
        },
        "vehicleHire": {
          "2": 24200,
          "3": 24200,
          "4": 24200
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 28020,
          "3": 28720,
          "4": 29420
        },
        "vehicleHire": {
          "2": 26620,
          "3": 26620,
          "4": 26620
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 30640,
          "3": 31440,
          "4": 32240
        },
        "vehicleHire": {
          "2": 29040,
          "3": 29040,
          "4": 29040
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 31850,
          "3": 32650,
          "4": 33450
        },
        "vehicleHire": {
          "2": 30250,
          "3": 30250,
          "4": 30250
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 33060,
          "3": 33860,
          "4": 34660
        },
        "vehicleHire": {
          "2": 31460,
          "3": 31460,
          "4": 31460
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 48180,
          "3": 49280,
          "4": 50380
        },
        "vehicleHire": {
          "2": 45980,
          "3": 45980,
          "4": 45980
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 38100,
          "3": 39000,
          "4": 39900
        },
        "vehicleHire": {
          "2": 36300,
          "3": 36300,
          "4": 36300
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 45560,
          "3": 46560,
          "4": 54400
        },
        "vehicleHire": {
          "2": 43560,
          "3": 43560,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-wayanad': {
    "slug": "chennai-to-wayanad",
    "stateCode": "KL",
    "serviceTitle": "Chennai to Wayanad Hills Weekend Cab Package",
    "engineTitle": "Book Chennai to Wayanad",
    "subtitle": "Via NH 48 (Vellore–Krishnagiri–Mysore–Gundlupet–Sulthan Bathery) • 1,250 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Wayanad",
      "roundTripKm": 1250,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Wayanad round trip is ~1,250 km (Via NH 48 (Vellore–Krishnagiri–Mysore–Gundlupet–Sulthan Bathery)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,250 Km Round Trip + Driver Bata • KL Permit & Tolls Extra",
      "multiDay": "Covers Cab, 1,250 Km Run & Driver Bata • KL Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Wayanad Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "KL Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_wayanad_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 18500,
          "3": 19000,
          "4": 19500
        },
        "vehicleHire": {
          "2": 17500,
          "3": 17500,
          "4": 17500
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 22250,
          "3": 22750,
          "4": 23250
        },
        "vehicleHire": {
          "2": 21250,
          "3": 21250,
          "4": 21250
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 26200,
          "3": 26800,
          "4": 27400
        },
        "vehicleHire": {
          "2": 25000,
          "3": 25000,
          "4": 25000
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 28900,
          "3": 29600,
          "4": 30300
        },
        "vehicleHire": {
          "2": 27500,
          "3": 27500,
          "4": 27500
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 31600,
          "3": 32400,
          "4": 33200
        },
        "vehicleHire": {
          "2": 30000,
          "3": 30000,
          "4": 30000
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 32850,
          "3": 33650,
          "4": 34450
        },
        "vehicleHire": {
          "2": 31250,
          "3": 31250,
          "4": 31250
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 34100,
          "3": 34900,
          "4": 35700
        },
        "vehicleHire": {
          "2": 32500,
          "3": 32500,
          "4": 32500
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 49700,
          "3": 50800,
          "4": 51900
        },
        "vehicleHire": {
          "2": 47500,
          "3": 47500,
          "4": 47500
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 39300,
          "3": 40200,
          "4": 41100
        },
        "vehicleHire": {
          "2": 37500,
          "3": 37500,
          "4": 37500
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 47000,
          "3": 48000,
          "4": 54400
        },
        "vehicleHire": {
          "2": 45000,
          "3": 45000,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-thekkady': {
    "slug": "chennai-to-thekkady",
    "stateCode": "KL",
    "serviceTitle": "Chennai to Thekkady Periyar Wildlife Cab Package",
    "engineTitle": "Book Chennai to Thekkady",
    "subtitle": "Via NH 32 / NH 183 (Trichy–Dindigul–Theni–Cumbum–Kumily) • 1,190 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Thekkady",
      "roundTripKm": 1190,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Thekkady round trip is ~1,190 km (Via NH 32 / NH 183 (Trichy–Dindigul–Theni–Cumbum–Kumily)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,190 Km Round Trip + Driver Bata • KL Permit & Tolls Extra",
      "multiDay": "Covers Cab, 1,190 Km Run & Driver Bata • KL Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Thekkady Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "KL Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_thekkady_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 17660,
          "3": 18160,
          "4": 18660
        },
        "vehicleHire": {
          "2": 16660,
          "3": 16660,
          "4": 16660
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 21230,
          "3": 21730,
          "4": 22230
        },
        "vehicleHire": {
          "2": 20230,
          "3": 20230,
          "4": 20230
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 25000,
          "3": 25600,
          "4": 26200
        },
        "vehicleHire": {
          "2": 23800,
          "3": 23800,
          "4": 23800
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 27580,
          "3": 28280,
          "4": 28980
        },
        "vehicleHire": {
          "2": 26180,
          "3": 26180,
          "4": 26180
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 30160,
          "3": 30960,
          "4": 32000
        },
        "vehicleHire": {
          "2": 28560,
          "3": 28560,
          "4": 28800
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 31350,
          "3": 32150,
          "4": 33200
        },
        "vehicleHire": {
          "2": 29750,
          "3": 29750,
          "4": 30000
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 32540,
          "3": 33340,
          "4": 34400
        },
        "vehicleHire": {
          "2": 30940,
          "3": 30940,
          "4": 31200
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 47420,
          "3": 48520,
          "4": 50000
        },
        "vehicleHire": {
          "2": 45220,
          "3": 45220,
          "4": 45600
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 37500,
          "3": 38400,
          "4": 39600
        },
        "vehicleHire": {
          "2": 35700,
          "3": 35700,
          "4": 36000
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 44840,
          "3": 45840,
          "4": 54400
        },
        "vehicleHire": {
          "2": 42840,
          "3": 42840,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-alleppey': {
    "slug": "chennai-to-alleppey",
    "stateCode": "KL",
    "serviceTitle": "Chennai to Alleppey Backwaters Weekend Cab Package",
    "engineTitle": "Book Chennai to Alleppey",
    "subtitle": "Via NH 32 / NH 544 (Salem–Coimbatore–Palakkad–Thrissur–Kochi) • 1,480 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Alleppey",
      "roundTripKm": 1480,
      "editable": false
    },
    "minRealisticHours": 72,
    "recommendedHours": 96,
    "advisoryText": "Chennai to Alleppey round trip is ~1,480 km (Via NH 32 / NH 544 (Salem–Coimbatore–Palakkad–Thrissur–Kochi)). Recommended 4 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,480 Km Round Trip + Driver Bata • KL Permit & Tolls Extra",
      "multiDay": "Covers Cab, 1,480 Km Run & Driver Bata • KL Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Alleppey Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "KL Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_alleppey_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "3": 22220,
          "4": 22720,
          "5": 23220
        },
        "vehicleHire": {
          "3": 20720,
          "4": 20720,
          "5": 20720
        },
        "driverBata": {
          "3": 1500,
          "4": 2000,
          "5": 2500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "3": 26660,
          "4": 27160,
          "5": 27660
        },
        "vehicleHire": {
          "3": 25160,
          "4": 25160,
          "5": 25160
        },
        "driverBata": {
          "3": 1500,
          "4": 2000,
          "5": 2500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "3": 31400,
          "4": 32000,
          "5": 32600
        },
        "vehicleHire": {
          "3": 29600,
          "4": 29600,
          "5": 29600
        },
        "driverBata": {
          "3": 1800,
          "4": 2400,
          "5": 3000
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "3": 34660,
          "4": 35360,
          "5": 36060
        },
        "vehicleHire": {
          "3": 32560,
          "4": 32560,
          "5": 32560
        },
        "driverBata": {
          "3": 2100,
          "4": 2800,
          "5": 3500
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "3": 37920,
          "4": 38720,
          "5": 40000
        },
        "vehicleHire": {
          "3": 35520,
          "4": 35520,
          "5": 36000
        },
        "driverBata": {
          "3": 2400,
          "4": 3200,
          "5": 4000
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "3": 39400,
          "4": 40200,
          "5": 41500
        },
        "vehicleHire": {
          "3": 37000,
          "4": 37000,
          "5": 37500
        },
        "driverBata": {
          "3": 2400,
          "4": 3200,
          "5": 4000
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "3": 40880,
          "4": 41680,
          "5": 43000
        },
        "vehicleHire": {
          "3": 38480,
          "4": 38480,
          "5": 39000
        },
        "driverBata": {
          "3": 2400,
          "4": 3200,
          "5": 4000
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "3": 59540,
          "4": 60640,
          "5": 62500
        },
        "vehicleHire": {
          "3": 56240,
          "4": 56240,
          "5": 57000
        },
        "driverBata": {
          "3": 3300,
          "4": 4400,
          "5": 5500
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "3": 47100,
          "4": 48000,
          "5": 49500
        },
        "vehicleHire": {
          "3": 44400,
          "4": 44400,
          "5": 45000
        },
        "driverBata": {
          "3": 2700,
          "4": 3600,
          "5": 4500
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "3": 56280,
          "4": 57280,
          "5": 68000
        },
        "vehicleHire": {
          "3": 53280,
          "4": 53280,
          "5": 63000
        },
        "driverBata": {
          "3": 3000,
          "4": 4000,
          "5": 5000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-kanyakumari': {
    "slug": "chennai-to-kanyakumari",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Kanyakumari Sunrise & Triveni Sangam Cab",
    "engineTitle": "Book Chennai to Kanyakumari",
    "subtitle": "Via NH 32 / NH 44 (Trichy–Madurai–Tirunelveli) • 1,410 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Kanyakumari",
      "roundTripKm": 1410,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Kanyakumari round trip is ~1,410 km (Via NH 32 / NH 44 (Trichy–Madurai–Tirunelveli)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,410 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 1,410 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Kanyakumari Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_kanyakumari_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 20740,
          "3": 21240,
          "4": 21740
        },
        "vehicleHire": {
          "2": 19740,
          "3": 19740,
          "4": 19740
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 24970,
          "3": 25470,
          "4": 25970
        },
        "vehicleHire": {
          "2": 23970,
          "3": 23970,
          "4": 23970
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 29400,
          "3": 30000,
          "4": 30600
        },
        "vehicleHire": {
          "2": 28200,
          "3": 28200,
          "4": 28200
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 32420,
          "3": 33120,
          "4": 33820
        },
        "vehicleHire": {
          "2": 31020,
          "3": 31020,
          "4": 31020
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 35440,
          "3": 36240,
          "4": 37040
        },
        "vehicleHire": {
          "2": 33840,
          "3": 33840,
          "4": 33840
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 36850,
          "3": 37650,
          "4": 38450
        },
        "vehicleHire": {
          "2": 35250,
          "3": 35250,
          "4": 35250
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 38260,
          "3": 39060,
          "4": 39860
        },
        "vehicleHire": {
          "2": 36660,
          "3": 36660,
          "4": 36660
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 55780,
          "3": 56880,
          "4": 57980
        },
        "vehicleHire": {
          "2": 53580,
          "3": 53580,
          "4": 53580
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 44100,
          "3": 45000,
          "4": 45900
        },
        "vehicleHire": {
          "2": 42300,
          "3": 42300,
          "4": 42300
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 52760,
          "3": 53760,
          "4": 54760
        },
        "vehicleHire": {
          "2": 50760,
          "3": 50760,
          "4": 50760
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-thanjavur': {
    "slug": "chennai-to-thanjavur",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Thanjavur Big Temple & Palace Cab Package",
    "engineTitle": "Book Chennai to Thanjavur",
    "subtitle": "Via NH 32 / NH 36 (Villupuram–Vikravandi–Kumbakonam) • 690 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Thanjavur",
      "roundTripKm": 690,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 36,
    "advisoryText": "Chennai to Thanjavur round trip is ~690 km (Via NH 32 / NH 36 (Villupuram–Vikravandi–Kumbakonam)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 690 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 690 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Thanjavur Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_thanjavur_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 10160,
          "2": 10660,
          "3": 12000
        },
        "vehicleHire": {
          "1": 9660,
          "2": 9660,
          "3": 10500
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 12230,
          "2": 12730,
          "3": 14250
        },
        "vehicleHire": {
          "1": 11730,
          "2": 11730,
          "3": 12750
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 14400,
          "2": 15000,
          "3": 16800
        },
        "vehicleHire": {
          "1": 13800,
          "2": 13800,
          "3": 15000
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 15880,
          "2": 16580,
          "3": 18600
        },
        "vehicleHire": {
          "1": 15180,
          "2": 15180,
          "3": 16500
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 17360,
          "2": 18160,
          "3": 24000
        },
        "vehicleHire": {
          "1": 16560,
          "2": 16560,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 18050,
          "2": 18850,
          "3": 24900
        },
        "vehicleHire": {
          "1": 17250,
          "2": 17250,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 18740,
          "2": 19540,
          "3": 25800
        },
        "vehicleHire": {
          "1": 17940,
          "2": 17940,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 27320,
          "2": 28420,
          "3": 37500
        },
        "vehicleHire": {
          "1": 26220,
          "2": 26220,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 21600,
          "2": 22500,
          "3": 29700
        },
        "vehicleHire": {
          "1": 20700,
          "2": 20700,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 25840,
          "2": 27200,
          "3": 40800
        },
        "vehicleHire": {
          "1": 24840,
          "2": 25200,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-karaikudi': {
    "slug": "chennai-to-karaikudi",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Karaikudi Chettinad Heritage Cab Package",
    "engineTitle": "Book Chennai to Karaikudi",
    "subtitle": "Via NH 32 / NH 38 (Trichy–Pudukkottai–Karaikudi) • 830 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Karaikudi",
      "roundTripKm": 830,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 40,
    "advisoryText": "Chennai to Karaikudi round trip is ~830 km (Via NH 32 / NH 38 (Trichy–Pudukkottai–Karaikudi)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 830 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 830 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Karaikudi Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_karaikudi_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 12120,
          "2": 12620,
          "3": 13120
        },
        "vehicleHire": {
          "1": 11620,
          "2": 11620,
          "3": 11620
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 14610,
          "2": 15110,
          "3": 15610
        },
        "vehicleHire": {
          "1": 14110,
          "2": 14110,
          "3": 14110
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 17200,
          "2": 17800,
          "3": 18400
        },
        "vehicleHire": {
          "1": 16600,
          "2": 16600,
          "3": 16600
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 18960,
          "2": 19660,
          "3": 20360
        },
        "vehicleHire": {
          "1": 18260,
          "2": 18260,
          "3": 18260
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 20720,
          "2": 21520,
          "3": 24000
        },
        "vehicleHire": {
          "1": 19920,
          "2": 19920,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 21550,
          "2": 22350,
          "3": 24900
        },
        "vehicleHire": {
          "1": 20750,
          "2": 20750,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 22380,
          "2": 23180,
          "3": 25800
        },
        "vehicleHire": {
          "1": 21580,
          "2": 21580,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 32640,
          "2": 33740,
          "3": 37500
        },
        "vehicleHire": {
          "1": 31540,
          "2": 31540,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 25800,
          "2": 26700,
          "3": 29700
        },
        "vehicleHire": {
          "1": 24900,
          "2": 24900,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 30880,
          "2": 31880,
          "3": 40800
        },
        "vehicleHire": {
          "1": 29880,
          "2": 29880,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-coimbatore': {
    "slug": "chennai-to-coimbatore",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Coimbatore & Isha Adiyogi Cab Package",
    "engineTitle": "Book Chennai to Coimbatore",
    "subtitle": "Via NH 32 / NH 79 / NH 544 (Salem–Erode–Avinashi) • 1,010 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Coimbatore",
      "roundTripKm": 1010,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 48,
    "advisoryText": "Chennai to Coimbatore round trip is ~1,010 km (Via NH 32 / NH 79 / NH 544 (Salem–Erode–Avinashi)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,010 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 1,010 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Coimbatore Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_coimbatore_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 14640,
          "2": 15140,
          "3": 15640
        },
        "vehicleHire": {
          "1": 14140,
          "2": 14140,
          "3": 14140
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 17670,
          "2": 18170,
          "3": 18670
        },
        "vehicleHire": {
          "1": 17170,
          "2": 17170,
          "3": 17170
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 20800,
          "2": 21400,
          "3": 22000
        },
        "vehicleHire": {
          "1": 20200,
          "2": 20200,
          "3": 20200
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 22920,
          "2": 23620,
          "3": 24320
        },
        "vehicleHire": {
          "1": 22220,
          "2": 22220,
          "3": 22220
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 25040,
          "2": 25840,
          "3": 26640
        },
        "vehicleHire": {
          "1": 24240,
          "2": 24240,
          "3": 24240
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 26050,
          "2": 26850,
          "3": 27650
        },
        "vehicleHire": {
          "1": 25250,
          "2": 25250,
          "3": 25250
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 27060,
          "2": 27860,
          "3": 28660
        },
        "vehicleHire": {
          "1": 26260,
          "2": 26260,
          "3": 26260
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 39480,
          "2": 40580,
          "3": 41680
        },
        "vehicleHire": {
          "1": 38380,
          "2": 38380,
          "3": 38380
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 31200,
          "2": 32100,
          "3": 33000
        },
        "vehicleHire": {
          "1": 30300,
          "2": 30300,
          "3": 30300
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 37360,
          "2": 38360,
          "3": 40800
        },
        "vehicleHire": {
          "1": 36360,
          "2": 36360,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-salem': {
    "slug": "chennai-to-salem",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Salem & Mettur Dam Outstation Cab",
    "engineTitle": "Book Chennai to Salem",
    "subtitle": "Via NH 32 / NH 79 (Villupuram–Ulundurpet–Attur) • 680 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Salem",
      "roundTripKm": 680,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 24,
    "advisoryText": "Chennai to Salem round trip is ~680 km (Via NH 32 / NH 79 (Villupuram–Ulundurpet–Attur)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 680 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 680 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Salem Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_salem_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 10020,
          "2": 10520,
          "3": 12000
        },
        "vehicleHire": {
          "1": 9520,
          "2": 9520,
          "3": 10500
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 12060,
          "2": 12560,
          "3": 14250
        },
        "vehicleHire": {
          "1": 11560,
          "2": 11560,
          "3": 12750
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 14200,
          "2": 14800,
          "3": 16800
        },
        "vehicleHire": {
          "1": 13600,
          "2": 13600,
          "3": 15000
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 15660,
          "2": 16360,
          "3": 18600
        },
        "vehicleHire": {
          "1": 14960,
          "2": 14960,
          "3": 16500
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 17120,
          "2": 17920,
          "3": 24000
        },
        "vehicleHire": {
          "1": 16320,
          "2": 16320,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 17800,
          "2": 18600,
          "3": 24900
        },
        "vehicleHire": {
          "1": 17000,
          "2": 17000,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 18480,
          "2": 19280,
          "3": 25800
        },
        "vehicleHire": {
          "1": 17680,
          "2": 17680,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 26940,
          "2": 28040,
          "3": 37500
        },
        "vehicleHire": {
          "1": 25840,
          "2": 25840,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 21300,
          "2": 22200,
          "3": 29700
        },
        "vehicleHire": {
          "1": 20400,
          "2": 20400,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 25480,
          "2": 27200,
          "3": 40800
        },
        "vehicleHire": {
          "1": 24480,
          "2": 25200,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-erode': {
    "slug": "chennai-to-erode",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Erode & Bhavani Sangameswarar Outstation Cab",
    "engineTitle": "Book Chennai to Erode",
    "subtitle": "Via NH 32 / NH 79 / NH 544 (Salem–Bhavani) • 810 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Erode",
      "roundTripKm": 810,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 36,
    "advisoryText": "Chennai to Erode round trip is ~810 km (Via NH 32 / NH 79 / NH 544 (Salem–Bhavani)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 810 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 810 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Erode Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_erode_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 11840,
          "2": 12340,
          "3": 12840
        },
        "vehicleHire": {
          "1": 11340,
          "2": 11340,
          "3": 11340
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 14270,
          "2": 14770,
          "3": 15270
        },
        "vehicleHire": {
          "1": 13770,
          "2": 13770,
          "3": 13770
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 16800,
          "2": 17400,
          "3": 18000
        },
        "vehicleHire": {
          "1": 16200,
          "2": 16200,
          "3": 16200
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 18520,
          "2": 19220,
          "3": 19920
        },
        "vehicleHire": {
          "1": 17820,
          "2": 17820,
          "3": 17820
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 20240,
          "2": 21040,
          "3": 24000
        },
        "vehicleHire": {
          "1": 19440,
          "2": 19440,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 21050,
          "2": 21850,
          "3": 24900
        },
        "vehicleHire": {
          "1": 20250,
          "2": 20250,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 21860,
          "2": 22660,
          "3": 25800
        },
        "vehicleHire": {
          "1": 21060,
          "2": 21060,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 31880,
          "2": 32980,
          "3": 37500
        },
        "vehicleHire": {
          "1": 30780,
          "2": 30780,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 25200,
          "2": 26100,
          "3": 29700
        },
        "vehicleHire": {
          "1": 24300,
          "2": 24300,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 30160,
          "2": 31160,
          "3": 40800
        },
        "vehicleHire": {
          "1": 29160,
          "2": 29160,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-tirunelveli': {
    "slug": "chennai-to-tirunelveli",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Tirunelveli Nellaiappar Temple Outstation Cab",
    "engineTitle": "Book Chennai to Tirunelveli",
    "subtitle": "Via NH 32 / NH 44 (Trichy–Madurai–Kovilpatti) • 1,250 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Tirunelveli",
      "roundTripKm": 1250,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Tirunelveli round trip is ~1,250 km (Via NH 32 / NH 44 (Trichy–Madurai–Kovilpatti)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,250 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 1,250 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Tirunelveli Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_tirunelveli_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 18500,
          "3": 19000,
          "4": 19500
        },
        "vehicleHire": {
          "2": 17500,
          "3": 17500,
          "4": 17500
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 22250,
          "3": 22750,
          "4": 23250
        },
        "vehicleHire": {
          "2": 21250,
          "3": 21250,
          "4": 21250
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 26200,
          "3": 26800,
          "4": 27400
        },
        "vehicleHire": {
          "2": 25000,
          "3": 25000,
          "4": 25000
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 28900,
          "3": 29600,
          "4": 30300
        },
        "vehicleHire": {
          "2": 27500,
          "3": 27500,
          "4": 27500
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 31600,
          "3": 32400,
          "4": 33200
        },
        "vehicleHire": {
          "2": 30000,
          "3": 30000,
          "4": 30000
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 32850,
          "3": 33650,
          "4": 34450
        },
        "vehicleHire": {
          "2": 31250,
          "3": 31250,
          "4": 31250
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 34100,
          "3": 34900,
          "4": 35700
        },
        "vehicleHire": {
          "2": 32500,
          "3": 32500,
          "4": 32500
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 49700,
          "3": 50800,
          "4": 51900
        },
        "vehicleHire": {
          "2": 47500,
          "3": 47500,
          "4": 47500
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 39300,
          "3": 40200,
          "4": 41100
        },
        "vehicleHire": {
          "2": 37500,
          "3": 37500,
          "4": 37500
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 47000,
          "3": 48000,
          "4": 54400
        },
        "vehicleHire": {
          "2": 45000,
          "3": 45000,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-kochi': {
    "slug": "chennai-to-kochi",
    "stateCode": "KL",
    "serviceTitle": "Chennai to Kochi (Ernakulam) Fort Kochi Cab Package",
    "engineTitle": "Book Chennai to Kochi",
    "subtitle": "Via NH 32 / NH 544 (Salem–Coimbatore–Palakkad–Thrissur) • 1,380 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Kochi",
      "roundTripKm": 1380,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Kochi round trip is ~1,380 km (Via NH 32 / NH 544 (Salem–Coimbatore–Palakkad–Thrissur)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,380 Km Round Trip + Driver Bata • KL Permit & Tolls Extra",
      "multiDay": "Covers Cab, 1,380 Km Run & Driver Bata • KL Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Kochi Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "KL Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_kochi_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 20320,
          "3": 20820,
          "4": 21320
        },
        "vehicleHire": {
          "2": 19320,
          "3": 19320,
          "4": 19320
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 24460,
          "3": 24960,
          "4": 25460
        },
        "vehicleHire": {
          "2": 23460,
          "3": 23460,
          "4": 23460
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 28800,
          "3": 29400,
          "4": 30000
        },
        "vehicleHire": {
          "2": 27600,
          "3": 27600,
          "4": 27600
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 31760,
          "3": 32460,
          "4": 33160
        },
        "vehicleHire": {
          "2": 30360,
          "3": 30360,
          "4": 30360
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 34720,
          "3": 35520,
          "4": 36320
        },
        "vehicleHire": {
          "2": 33120,
          "3": 33120,
          "4": 33120
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 36100,
          "3": 36900,
          "4": 37700
        },
        "vehicleHire": {
          "2": 34500,
          "3": 34500,
          "4": 34500
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 37480,
          "3": 38280,
          "4": 39080
        },
        "vehicleHire": {
          "2": 35880,
          "3": 35880,
          "4": 35880
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 54640,
          "3": 55740,
          "4": 56840
        },
        "vehicleHire": {
          "2": 52440,
          "3": 52440,
          "4": 52440
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 43200,
          "3": 44100,
          "4": 45000
        },
        "vehicleHire": {
          "2": 41400,
          "3": 41400,
          "4": 41400
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 51680,
          "3": 52680,
          "4": 54400
        },
        "vehicleHire": {
          "2": 49680,
          "3": 49680,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-vijayawada': {
    "slug": "chennai-to-vijayawada",
    "stateCode": "AP",
    "serviceTitle": "Chennai to Vijayawada Kanaka Durga Temple Cab",
    "engineTitle": "Book Chennai to Vijayawada",
    "subtitle": "Via NH 16 (Nellore–Ongole–Guntur) • 910 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Vijayawada",
      "roundTripKm": 910,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 40,
    "advisoryText": "Chennai to Vijayawada round trip is ~910 km (Via NH 16 (Nellore–Ongole–Guntur)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 910 Km Round Trip + Driver Bata • AP Permit & Tolls Extra",
      "multiDay": "Covers Cab, 910 Km Run & Driver Bata • AP Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Vijayawada Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "AP Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_vijayawada_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 13240,
          "2": 13740,
          "3": 14240
        },
        "vehicleHire": {
          "1": 12740,
          "2": 12740,
          "3": 12740
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 15970,
          "2": 16470,
          "3": 16970
        },
        "vehicleHire": {
          "1": 15470,
          "2": 15470,
          "3": 15470
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 18800,
          "2": 19400,
          "3": 20000
        },
        "vehicleHire": {
          "1": 18200,
          "2": 18200,
          "3": 18200
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 20720,
          "2": 21420,
          "3": 22120
        },
        "vehicleHire": {
          "1": 20020,
          "2": 20020,
          "3": 20020
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 22640,
          "2": 23440,
          "3": 24240
        },
        "vehicleHire": {
          "1": 21840,
          "2": 21840,
          "3": 21840
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 23550,
          "2": 24350,
          "3": 25150
        },
        "vehicleHire": {
          "1": 22750,
          "2": 22750,
          "3": 22750
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 24460,
          "2": 25260,
          "3": 26060
        },
        "vehicleHire": {
          "1": 23660,
          "2": 23660,
          "3": 23660
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 35680,
          "2": 36780,
          "3": 37880
        },
        "vehicleHire": {
          "1": 34580,
          "2": 34580,
          "3": 34580
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 28200,
          "2": 29100,
          "3": 30000
        },
        "vehicleHire": {
          "1": 27300,
          "2": 27300,
          "3": 27300
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 33760,
          "2": 34760,
          "3": 40800
        },
        "vehicleHire": {
          "1": 32760,
          "2": 32760,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-hyderabad': {
    "slug": "chennai-to-hyderabad",
    "stateCode": "TS",
    "serviceTitle": "Chennai to Hyderabad Outstation & Ramoji Film City Cab",
    "engineTitle": "Book Chennai to Hyderabad",
    "subtitle": "Via NH 16 / NH 65 (Nellore–Ongole–Addanki–Nalgonda) • 1,260 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Hyderabad",
      "roundTripKm": 1260,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Hyderabad round trip is ~1,260 km (Via NH 16 / NH 65 (Nellore–Ongole–Addanki–Nalgonda)). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,260 Km Round Trip + Driver Bata • TS Permit & Tolls Extra",
      "multiDay": "Covers Cab, 1,260 Km Run & Driver Bata • TS Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Hyderabad Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "TS Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_hyderabad_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 18640,
          "3": 19140,
          "4": 19640
        },
        "vehicleHire": {
          "2": 17640,
          "3": 17640,
          "4": 17640
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 22420,
          "3": 22920,
          "4": 23420
        },
        "vehicleHire": {
          "2": 21420,
          "3": 21420,
          "4": 21420
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 26400,
          "3": 27000,
          "4": 27600
        },
        "vehicleHire": {
          "2": 25200,
          "3": 25200,
          "4": 25200
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 29120,
          "3": 29820,
          "4": 30520
        },
        "vehicleHire": {
          "2": 27720,
          "3": 27720,
          "4": 27720
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 31840,
          "3": 32640,
          "4": 33440
        },
        "vehicleHire": {
          "2": 30240,
          "3": 30240,
          "4": 30240
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 33100,
          "3": 33900,
          "4": 34700
        },
        "vehicleHire": {
          "2": 31500,
          "3": 31500,
          "4": 31500
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 34360,
          "3": 35160,
          "4": 35960
        },
        "vehicleHire": {
          "2": 32760,
          "3": 32760,
          "4": 32760
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 50080,
          "3": 51180,
          "4": 52280
        },
        "vehicleHire": {
          "2": 47880,
          "3": 47880,
          "4": 47880
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 39600,
          "3": 40500,
          "4": 41400
        },
        "vehicleHire": {
          "2": 37800,
          "3": 37800,
          "4": 37800
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 47360,
          "3": 48360,
          "4": 54400
        },
        "vehicleHire": {
          "2": 45360,
          "3": 45360,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-nellore': {
    "slug": "chennai-to-nellore",
    "stateCode": "AP",
    "serviceTitle": "Chennai to Nellore & Pulicat Lake Outstation Cab",
    "engineTitle": "Book Chennai to Nellore",
    "subtitle": "Via NH 16 (Gummidipoondi–Tada–Gudur) • 350 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Nellore",
      "roundTripKm": 350,
      "editable": false
    },
    "minRealisticHours": 10,
    "recommendedHours": 12,
    "advisoryText": "Chennai to Nellore round trip is ~350 km (Via NH 16 (Gummidipoondi–Tada–Gudur)). Recommended 1 Day itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 350 Km Round Trip + Driver Bata • AP Permit & Tolls Extra",
      "multiDay": "Covers Cab, 350 Km Run & Driver Bata • AP Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Nellore Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "AP Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_nellore_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 5400,
          "2": 8000,
          "3": 12000
        },
        "vehicleHire": {
          "1": 4900,
          "2": 7000,
          "3": 10500
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 6450,
          "2": 9500,
          "3": 14250
        },
        "vehicleHire": {
          "1": 5950,
          "2": 8500,
          "3": 12750
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 7600,
          "2": 11200,
          "3": 16800
        },
        "vehicleHire": {
          "1": 7000,
          "2": 10000,
          "3": 15000
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 8400,
          "2": 12400,
          "3": 18600
        },
        "vehicleHire": {
          "1": 7700,
          "2": 11000,
          "3": 16500
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 9200,
          "2": 16000,
          "3": 24000
        },
        "vehicleHire": {
          "1": 8400,
          "2": 14400,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 9550,
          "2": 16600,
          "3": 24900
        },
        "vehicleHire": {
          "1": 8750,
          "2": 15000,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 9900,
          "2": 17200,
          "3": 25800
        },
        "vehicleHire": {
          "1": 9100,
          "2": 15600,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 14400,
          "2": 25000,
          "3": 37500
        },
        "vehicleHire": {
          "1": 13300,
          "2": 22800,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 11400,
          "2": 19800,
          "3": 29700
        },
        "vehicleHire": {
          "1": 10500,
          "2": 18000,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 13600,
          "2": 27200,
          "3": 40800
        },
        "vehicleHire": {
          "1": 12600,
          "2": 25200,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-ooty-taxi': {
    "slug": "chennai-to-ooty-taxi",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Ooty Weekend Cab Package",
    "engineTitle": "Book Chennai to Ooty Nilgiris",
    "subtitle": "Via Salem–Mettupalayam–Coonoor Ghat • 1,110 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Ooty Nilgiris",
      "roundTripKm": 1110,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Ooty Nilgiris round trip is ~1,110 km (Via Salem–Mettupalayam–Coonoor Ghat). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,110 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 1,110 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Ooty Nilgiris Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_ooty_taxi_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 16540,
          "3": 17040,
          "4": 17540
        },
        "vehicleHire": {
          "2": 15540,
          "3": 15540,
          "4": 15540
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 19870,
          "3": 20370,
          "4": 20870
        },
        "vehicleHire": {
          "2": 18870,
          "3": 18870,
          "4": 18870
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 23400,
          "3": 24000,
          "4": 24600
        },
        "vehicleHire": {
          "2": 22200,
          "3": 22200,
          "4": 22200
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 25820,
          "3": 26520,
          "4": 27220
        },
        "vehicleHire": {
          "2": 24420,
          "3": 24420,
          "4": 24420
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 28240,
          "3": 29040,
          "4": 32000
        },
        "vehicleHire": {
          "2": 26640,
          "3": 26640,
          "4": 28800
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 29350,
          "3": 30150,
          "4": 33200
        },
        "vehicleHire": {
          "2": 27750,
          "3": 27750,
          "4": 30000
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 30460,
          "3": 31260,
          "4": 34400
        },
        "vehicleHire": {
          "2": 28860,
          "3": 28860,
          "4": 31200
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 44380,
          "3": 45480,
          "4": 50000
        },
        "vehicleHire": {
          "2": 42180,
          "3": 42180,
          "4": 45600
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 35100,
          "3": 36000,
          "4": 39600
        },
        "vehicleHire": {
          "2": 33300,
          "3": 33300,
          "4": 36000
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 41960,
          "3": 42960,
          "4": 54400
        },
        "vehicleHire": {
          "2": 39960,
          "3": 39960,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-kodaikanal-taxi': {
    "slug": "chennai-to-kodaikanal-taxi",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Kodaikanal Weekend Cab Package",
    "engineTitle": "Book Chennai to Kodaikanal Hills",
    "subtitle": "Via Trichy–Dindigul–Batlagundu Ghat • 1,056 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Kodaikanal Hills",
      "roundTripKm": 1056,
      "editable": false
    },
    "minRealisticHours": 48,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Kodaikanal Hills round trip is ~1,056 km (Via Trichy–Dindigul–Batlagundu Ghat). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 1,056 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 1,056 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Kodaikanal Hills Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_kodaikanal_taxi_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 15784,
          "3": 16284,
          "4": 16784
        },
        "vehicleHire": {
          "2": 14784,
          "3": 14784,
          "4": 14784
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 18952,
          "3": 19452,
          "4": 19952
        },
        "vehicleHire": {
          "2": 17952,
          "3": 17952,
          "4": 17952
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 22320,
          "3": 22920,
          "4": 23520
        },
        "vehicleHire": {
          "2": 21120,
          "3": 21120,
          "4": 21120
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 24632,
          "3": 25332,
          "4": 26032
        },
        "vehicleHire": {
          "2": 23232,
          "3": 23232,
          "4": 23232
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 26944,
          "3": 27744,
          "4": 32000
        },
        "vehicleHire": {
          "2": 25344,
          "3": 25344,
          "4": 28800
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 28000,
          "3": 28800,
          "4": 33200
        },
        "vehicleHire": {
          "2": 26400,
          "3": 26400,
          "4": 30000
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 29056,
          "3": 29856,
          "4": 34400
        },
        "vehicleHire": {
          "2": 27456,
          "3": 27456,
          "4": 31200
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 42328,
          "3": 43428,
          "4": 50000
        },
        "vehicleHire": {
          "2": 40128,
          "3": 40128,
          "4": 45600
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 33480,
          "3": 34380,
          "4": 39600
        },
        "vehicleHire": {
          "2": 31680,
          "3": 31680,
          "4": 36000
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 40016,
          "3": 41016,
          "4": 54400
        },
        "vehicleHire": {
          "2": 38016,
          "3": 38016,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-mysore-taxi': {
    "slug": "chennai-to-mysore-taxi",
    "stateCode": "KA",
    "serviceTitle": "Chennai to Mysore Weekend Cab Package",
    "engineTitle": "Book Chennai to Mysore Palace",
    "subtitle": "Via Bengaluru–Mysore Expressway • 960 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Mysore Palace",
      "roundTripKm": 960,
      "editable": false
    },
    "minRealisticHours": 36,
    "recommendedHours": 72,
    "advisoryText": "Chennai to Mysore Palace round trip is ~960 km (Via Bengaluru–Mysore Expressway). Recommended 3 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 960 Km Round Trip + Driver Bata • KA Permit & Tolls Extra",
      "multiDay": "Covers Cab, 960 Km Run & Driver Bata • KA Permit & Tolls Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Mysore Palace Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "KA Interstate Permit & FASTag Tolls:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_mysore_taxi_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "2": 14440,
          "3": 14940,
          "4": 16000
        },
        "vehicleHire": {
          "2": 13440,
          "3": 13440,
          "4": 14000
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "2": 17320,
          "3": 17820,
          "4": 19000
        },
        "vehicleHire": {
          "2": 16320,
          "3": 16320,
          "4": 17000
        },
        "driverBata": {
          "2": 1000,
          "3": 1500,
          "4": 2000
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "2": 20400,
          "3": 21000,
          "4": 22400
        },
        "vehicleHire": {
          "2": 19200,
          "3": 19200,
          "4": 20000
        },
        "driverBata": {
          "2": 1200,
          "3": 1800,
          "4": 2400
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 22520,
          "3": 23220,
          "4": 24800
        },
        "vehicleHire": {
          "2": 21120,
          "3": 21120,
          "4": 22000
        },
        "driverBata": {
          "2": 1400,
          "3": 2100,
          "4": 2800
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "2": 24640,
          "3": 25440,
          "4": 32000
        },
        "vehicleHire": {
          "2": 23040,
          "3": 23040,
          "4": 28800
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "2": 25600,
          "3": 26400,
          "4": 33200
        },
        "vehicleHire": {
          "2": 24000,
          "3": 24000,
          "4": 30000
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "2": 26560,
          "3": 27360,
          "4": 34400
        },
        "vehicleHire": {
          "2": 24960,
          "3": 24960,
          "4": 31200
        },
        "driverBata": {
          "2": 1600,
          "3": 2400,
          "4": 3200
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "2": 38680,
          "3": 39780,
          "4": 50000
        },
        "vehicleHire": {
          "2": 36480,
          "3": 36480,
          "4": 45600
        },
        "driverBata": {
          "2": 2200,
          "3": 3300,
          "4": 4400
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "2": 30600,
          "3": 31500,
          "4": 39600
        },
        "vehicleHire": {
          "2": 28800,
          "3": 28800,
          "4": 36000
        },
        "driverBata": {
          "2": 1800,
          "3": 2700,
          "4": 3600
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "2": 36560,
          "3": 40800,
          "4": 54400
        },
        "vehicleHire": {
          "2": 34560,
          "3": 37800,
          "4": 50400
        },
        "driverBata": {
          "2": 2000,
          "3": 3000,
          "4": 4000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-trichy-taxi': {
    "slug": "chennai-to-trichy-taxi",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Trichy & Srirangam Outstation Cab",
    "engineTitle": "Book Chennai to Trichy Srirangam",
    "subtitle": "Via NH 32 (Villupuram–Ulundurpet–Perambalur) • 664 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Trichy Srirangam",
      "roundTripKm": 664,
      "editable": false
    },
    "minRealisticHours": 24,
    "recommendedHours": 36,
    "advisoryText": "Chennai to Trichy Srirangam round trip is ~664 km (Via NH 32 (Villupuram–Ulundurpet–Perambalur)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 664 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 664 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Trichy Srirangam Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_trichy_taxi_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 9796,
          "2": 10296,
          "3": 12000
        },
        "vehicleHire": {
          "1": 9296,
          "2": 9296,
          "3": 10500
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 11788,
          "2": 12288,
          "3": 14250
        },
        "vehicleHire": {
          "1": 11288,
          "2": 11288,
          "3": 12750
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 13880,
          "2": 14480,
          "3": 16800
        },
        "vehicleHire": {
          "1": 13280,
          "2": 13280,
          "3": 15000
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 15308,
          "2": 16008,
          "3": 18600
        },
        "vehicleHire": {
          "1": 14608,
          "2": 14608,
          "3": 16500
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 16736,
          "2": 17536,
          "3": 24000
        },
        "vehicleHire": {
          "1": 15936,
          "2": 15936,
          "3": 21600
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 17400,
          "2": 18200,
          "3": 24900
        },
        "vehicleHire": {
          "1": 16600,
          "2": 16600,
          "3": 22500
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 18064,
          "2": 18864,
          "3": 25800
        },
        "vehicleHire": {
          "1": 17264,
          "2": 17264,
          "3": 23400
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 26332,
          "2": 27432,
          "3": 37500
        },
        "vehicleHire": {
          "1": 25232,
          "2": 25232,
          "3": 34200
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 20820,
          "2": 21720,
          "3": 29700
        },
        "vehicleHire": {
          "1": 19920,
          "2": 19920,
          "3": 27000
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 24904,
          "2": 27200,
          "3": 40800
        },
        "vehicleHire": {
          "1": 23904,
          "2": 25200,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  },

  'chennai-to-madurai-taxi': {
    "slug": "chennai-to-madurai-taxi",
    "stateCode": "TN",
    "serviceTitle": "Chennai to Madurai Outstation Cab Package",
    "engineTitle": "Book Chennai to Madurai Meenakshi",
    "subtitle": "Via NH 32 / NH 38 (Trichy–Melur) • 924 Km Round Trip Outstation Tariff",
    "destination": {
      "name": "Madurai Meenakshi",
      "roundTripKm": 924,
      "editable": false
    },
    "minRealisticHours": 36,
    "recommendedHours": 48,
    "advisoryText": "Chennai to Madurai Meenakshi round trip is ~924 km (Via NH 32 / NH 38 (Trichy–Melur)). Recommended 2 Days itinerary for comfortable travel and sightseeing.",
    "inclusions": {
      "standard": "Covers 924 Km Round Trip + Driver Bata • Tolls & Parking Extra",
      "multiDay": "Covers Cab, 924 Km Run & Driver Bata • Tolls & Parking Extra"
    },
    "itemizedInclusions": [
      {
        "label": "Madurai Meenakshi Local Transfers & Standby:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "Driver Bata Included in Package:",
        "value": "₹0",
        "multiDayValue": "₹0"
      },
      {
        "label": "FASTag Tolls & Parking:",
        "value": "Extra",
        "multiDayValue": "Extra"
      }
    ],
    "eventPrefix": "chennai_to_madurai_taxi_engine",
    "vehicles": [
      {
        "id": "dzire",
        "name": "Swift Dzire / Toyota Etios",
        "shortName": "AC Sedan",
        "capacity": 4,
        "luggage": "2 Bags",
        "tag": "Best Value",
        "rates": {
          "1": 13436,
          "2": 13936,
          "3": 14436
        },
        "vehicleHire": {
          "1": 12936,
          "2": 12936,
          "3": 12936
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 150
      },
      {
        "id": "ertiga",
        "name": "Maruti Ertiga / XL6 (SUV)",
        "shortName": "Comfort SUV",
        "capacity": 6,
        "luggage": "3 Bags",
        "tag": "Family Favorite",
        "rates": {
          "1": 16208,
          "2": 16708,
          "3": 17208
        },
        "vehicleHire": {
          "1": 15708,
          "2": 15708,
          "3": 15708
        },
        "driverBata": {
          "1": 500,
          "2": 1000,
          "3": 1500
        },
        "extraHourRate": 200
      },
      {
        "id": "innova",
        "name": "Toyota Innova",
        "shortName": "Spacious MUV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "Highway Comfort",
        "rates": {
          "1": 19080,
          "2": 19680,
          "3": 20280
        },
        "vehicleHire": {
          "1": 18480,
          "2": 18480,
          "3": 18480
        },
        "driverBata": {
          "1": 600,
          "2": 1200,
          "3": 1800
        },
        "extraHourRate": 250
      },
      {
        "id": "crysta",
        "name": "Innova Crysta",
        "shortName": "Luxury MPV",
        "capacity": 7,
        "luggage": "4 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 21028,
          "2": 21728,
          "3": 22428
        },
        "vehicleHire": {
          "1": 20328,
          "2": 20328,
          "3": 20328
        },
        "driverBata": {
          "1": 700,
          "2": 1400,
          "3": 2100
        },
        "extraHourRate": 350
      },
      {
        "id": "tempo12",
        "name": "12-Seater Tempo Traveller",
        "shortName": "Mini Coach",
        "capacity": 12,
        "luggage": "8 Bags",
        "tag": "Group Travel",
        "rates": {
          "1": 22976,
          "2": 23776,
          "3": 24576
        },
        "vehicleHire": {
          "1": 22176,
          "2": 22176,
          "3": 22176
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo14",
        "name": "14-Seater Tempo Traveller",
        "shortName": "14S Tempo",
        "capacity": 14,
        "luggage": "10 Bags",
        "tag": "Extended Family",
        "rates": {
          "1": 23900,
          "2": 24700,
          "3": 25500
        },
        "vehicleHire": {
          "1": 23100,
          "2": 23100,
          "3": 23100
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "tempo17",
        "name": "17-Seater Tempo Traveller",
        "shortName": "17S Tempo",
        "capacity": 17,
        "luggage": "12 Bags",
        "tag": "Group Yatra",
        "rates": {
          "1": 24824,
          "2": 25624,
          "3": 26424
        },
        "vehicleHire": {
          "1": 24024,
          "2": 24024,
          "3": 24024
        },
        "driverBata": {
          "1": 800,
          "2": 1600,
          "3": 2400
        },
        "extraHourRate": 400
      },
      {
        "id": "urbania",
        "name": "Force Urbania (16+1 VIP)",
        "shortName": "Force Urbania",
        "capacity": 16,
        "luggage": "12 Bags",
        "tag": "VIP Luxury",
        "rates": {
          "1": 36212,
          "2": 37312,
          "3": 38412
        },
        "vehicleHire": {
          "1": 35112,
          "2": 35112,
          "3": 35112
        },
        "driverBata": {
          "1": 1100,
          "2": 2200,
          "3": 3300
        },
        "extraHourRate": 600
      },
      {
        "id": "tempo20",
        "name": "20-Seater Grand Tempo",
        "shortName": "20S Tempo",
        "capacity": 20,
        "luggage": "15 Bags",
        "tag": "Large Group",
        "rates": {
          "1": 28620,
          "2": 29520,
          "3": 30420
        },
        "vehicleHire": {
          "1": 27720,
          "2": 27720,
          "3": 27720
        },
        "driverBata": {
          "1": 900,
          "2": 1800,
          "3": 2700
        },
        "extraHourRate": 500
      },
      {
        "id": "minibus26",
        "name": "26-Seater Mini Bus",
        "shortName": "26S Mini Bus",
        "capacity": 26,
        "luggage": "20 Bags",
        "tag": "Full Group Bus",
        "rates": {
          "1": 34264,
          "2": 35264,
          "3": 40800
        },
        "vehicleHire": {
          "1": 33264,
          "2": 33264,
          "3": 37800
        },
        "driverBata": {
          "1": 1000,
          "2": 2000,
          "3": 3000
        },
        "extraHourRate": 600
      }
    ]
  }
};

// Synchronize all tour vehicle tariffs and state codes from Single Master Tariff (src/data/tariff_config.json)
const masterTours = tariffConfig?.tour_packages || {};
for (const [slug, tourData] of Object.entries(TOUR_CONFIGS)) {
  const masterTour = masterTours[slug];
  if (masterTour) {
    if (masterTour.stateCode) {
      tourData.stateCode = masterTour.stateCode;
    }
    if (masterTour.roundTripKm && tourData.destination) {
      tourData.destination.roundTripKm = masterTour.roundTripKm;
    }
    if (masterTour.vehicles && Array.isArray(tourData.vehicles)) {
      tourData.vehicles = tourData.vehicles.map((veh) => {
        const mv = masterTour.vehicles[veh.id];
        if (!mv) return veh;
        return {
          ...veh,
          rates: mv.rates ? { ...veh.rates, ...mv.rates } : veh.rates,
          vehicleHire: mv.vehicleHire ? { ...veh.vehicleHire, ...mv.vehicleHire } : veh.vehicleHire,
          driverBata: mv.driverBata ? { ...veh.driverBata, ...mv.driverBata } : veh.driverBata,
          extraHourRate: mv.extraHourRate ?? veh.extraHourRate
        };
      });
    }
  }
}

// Ensure all Temple Tours include larger group coaches beyond 12-Seater (14S, 17S, Force Urbania, 20S, 26S Mini Bus)
const templeGroupSlugs = new Set([
  'tirupati-package',
  'navagraha-tour',
  'thiruvannamalai-girivalam-trip',
  'sabarimala-trip',
  'rameswaram-2-days',
  'kanchipuram-temple-trip',
  'chidambaram-temple-trip',
  'vellore-golden-temple',
  'tiruchendur-temple-tour',
  'madurai-meenakshi-temple-tour'
]);

const round50 = (n) => Math.round(n / 50) * 50;

for (const slug of templeGroupSlugs) {
  const tourData = TOUR_CONFIGS[slug];
  if (!tourData || !Array.isArray(tourData.vehicles)) continue;
  if (tourData.vehicles.some((v) => v.id === 'tempo14')) continue;
  const t12 = tourData.vehicles.find((v) => v.id === 'tempo12');
  if (!t12) continue;

  const baseKm = tourData.destination?.roundTripKm || 300;
  const scaleRates = (kmDelta, bataDeltaDay, minKmDay = 300) => {
    const out = {};
    const hire = {};
    const bata = {};
    for (const [dStr, r12] of Object.entries(t12.rates)) {
      const days = Number(dStr) || 1;
      const billKm = Math.max(baseKm, days * 300);
      const busKm = Math.max(baseKm, days * minKmDay);
      const total = round50(r12 + (busKm - billKm) * 24 + busKm * kmDelta + days * bataDeltaDay);
      const bVal = (t12.driverBata?.[days] ?? days * 800) + days * bataDeltaDay;
      out[days] = total;
      bata[days] = bVal;
      hire[days] = total - bVal;
    }
    return { rates: out, vehicleHire: hire, driverBata: bata };
  };

  const s14 = scaleRates(1, 0);
  const s17 = scaleRates(2, 0);
  const sUrb = scaleRates(14, 300);
  const s20 = scaleRates(6, 100);
  const s26 = scaleRates(12, 200, 350);

  tourData.vehicles.push(
    { id: 'tempo14', name: '14-Seater Tempo Traveller', shortName: '14S Tempo', capacity: 14, luggage: '10 Bags', tag: 'Extended Family', ...s14, extraHourRate: 400 },
    { id: 'tempo17', name: '17-Seater Tempo Traveller', shortName: '17S Tempo', capacity: 17, luggage: '12 Bags', tag: 'Group Yatra', ...s17, extraHourRate: 400 },
    { id: 'urbania', name: 'Force Urbania (16+1 VIP)', shortName: 'Force Urbania', capacity: 16, luggage: '12 Bags', tag: 'VIP Luxury', ...sUrb, extraHourRate: 600 },
    { id: 'tempo20', name: '20-Seater Grand Tempo', shortName: '20S Tempo', capacity: 20, luggage: '15 Bags', tag: 'Large Group', ...s20, extraHourRate: 500 },
    { id: 'minibus26', name: '26-Seater Mini Bus', shortName: '26S Mini Bus', capacity: 26, luggage: '20 Bags', tag: 'Full Family Bus', ...s26, extraHourRate: 600 }
  );
}

// Option A Canonical Sync: align every route in TOUR_CONFIGS to computeOutstationRoundTripEstimate()
for (const [slug, tourData] of Object.entries(TOUR_CONFIGS)) {
  const destHint = slug.replace(/-/g, ' ');
  const sedDefault = computeOutstationRoundTripEstimate({ destinationText: destHint, vehicleKey: 'sedan', tariffConfig });
  if (!sedDefault) continue;

  if (tourData.destination && sedDefault.billedKm) {
    tourData.destination.roundTripKm = sedDefault.billedKm;
  }

  const permitTxt = sedDefault.isInterstate ? ` + ${sedDefault.stateCode} State Permit` : '';
  const hillTxt = sedDefault.hillCharge ? ' + Hill Fee' : '';
  if (tourData.inclusions) {
    tourData.inclusions.standard = `Covers ${sedDefault.days === 1 ? 'Verified FASTag Tolls' : 'Approx. FASTag Tolls'}${permitTxt}${hillTxt} + Driver Bata • Parking at Actuals`;
    tourData.inclusions.multiDay = `Covers Cab, Driver Bata${permitTxt}${hillTxt} & Approx. FASTag Tolls • Parking at Actuals`;
  }

  if (Array.isArray(tourData.vehicles)) {
    for (const veh of tourData.vehicles) {
      const vKey = resolveEngineVehicleKey(veh.name || veh.id);
      if (!veh.rates) continue;
      for (const dStr of Object.keys(veh.rates)) {
        const dNum = Number(dStr) || sedDefault.days;
        const est = computeOutstationRoundTripEstimate({ destinationText: destHint, vehicleKey: vKey, days: dNum, tariffConfig });
        if (!est) continue;
        veh.rates[dNum] = est.totalFare;
        if (veh.driverBata) veh.driverBata[dNum] = est.driverBata;
        if (veh.vehicleHire) veh.vehicleHire[dNum] = est.totalFare - est.driverBata;
      }
    }
  }
}

