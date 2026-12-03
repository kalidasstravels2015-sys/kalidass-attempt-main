const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { html } = require('satori-html');
const satori = require('satori').default || require('satori');

const serviceDetails = JSON.parse(fs.readFileSync('src/data/serviceDetails.json', 'utf8'));

const categoryHubs = {
  "corporate": {
    slug: "corporate",
    title: "Corporate Cab & Employee Transport Services in Chennai",
    category: "Corporate Mobility",
    route: "Chennai • Pan-City",
    startingPrice: "₹42,000",
    priceSub: "Monthly Retainer",
    includes: [
      "24/7 Routed Employee Shift Commute with GPS",
      "Monthly Executive Car Retainer + Chauffeur",
      "100% Compliant Corporate GST Invoicing"
    ],
    heroImage: "/images/services/corporate.webp"
  },
  "chennai-airport-taxi": {
    slug: "chennai-airport-taxi",
    title: "Chennai Airport Taxi & VIP Airport Transfers (MAA)",
    category: "Airport Transfers",
    route: "MAA → Doorstep Chennai",
    startingPrice: "₹650",
    priceSub: "Flat Airport Fare",
    includes: [
      "5–10 Min Rapid Dispatch from MAA Terminal",
      "Real-Time Flight Delay Tracking (Zero Penalty)",
      "Meet & Greet with Personalized Name Placard"
    ],
    heroImage: "/images/services/airport-transfer.webp"
  },
  "acting-drivers": {
    slug: "acting-drivers",
    title: "Verified Acting Drivers in Chennai for Your Personal Car",
    category: "Acting Drivers",
    route: "Chennai • Doorstep Pickup",
    startingPrice: "₹600",
    priceSub: "4h City Duty",
    includes: [
      "Manual, Automatic & Luxury EV Transmission Expertise",
      "Police-Verified & Background Screened Chauffeurs",
      "Zero Surge Pricing During Rain or Peak Traffic"
    ],
    heroImage: "/images/services/acting-drivers.webp"
  },
  "outstation-cabs": {
    slug: "outstation-cabs",
    title: "Outstation Cabs from Chennai – Flat Rates & Round Trips",
    category: "Outstation Cabs",
    route: "Chennai → Tamil Nadu & Beyond",
    startingPrice: "₹14/km",
    priceSub: "Transparent Billing",
    includes: [
      "Doorstep Pickup Anywhere Across Chennai & Suburbs",
      "AC Sedan, Ertiga, Innova Crysta & Tempo Traveller",
      "Experienced Highway Chauffeurs & 24/7 Support"
    ],
    heroImage: "/images/temple/mahabalipuram-ecr-temples.webp"
  },
  "temple-tours": {
    slug: "temple-tours",
    title: "Tamil Nadu & South India Temple Tour Packages from Chennai",
    category: "Temple Tours",
    route: "Chennai → South India Temples",
    startingPrice: "₹3,500",
    priceSub: "Round-Trip Flat",
    includes: [
      "Tirupati, Navagraha, Thiruvannamalai, Rameswaram & Madurai",
      "All Interstate Permits, Tolls & Driver Bata Included",
      "Doorstep Home Pickup & Temple Darshan Timings Guidance"
    ],
    heroImage: "/images/services/temple-tours.webp"
  },
  "popular-destinations": {
    slug: "popular-destinations",
    title: "Popular Outstation Travel Destinations from Chennai",
    category: "Outstation Travel",
    route: "Chennai → Top Destinations",
    startingPrice: "₹14/km",
    priceSub: "Flat Transparent Rates",
    includes: [
      "Top Routes Across Tamil Nadu, AP, Kerala & Karnataka",
      "Sanitized AC Sedans, SUVs & Executive Innova Crysta",
      "Zero Surge Guarantee, Upfront Fares & 24/7 Support"
    ],
    heroImage: "/images/hero/coimbatore.webp"
  },
  "services": {
    slug: "services",
    title: "Premium Travel & Chauffeur Services in Chennai",
    category: "Kalidass Travels",
    route: "Chennai • South India",
    startingPrice: "₹650",
    priceSub: "Starting Fares",
    includes: [
      "Airport Transfers, Outstation Cabs & Temple Tours",
      "Police-Verified Professional Chauffeurs for Your Car",
      "4.9 ★ Rated • 1,500+ Happy Devotees & Travelers"
    ],
    heroImage: "/images/services/airport-transfer.webp"
  },
  "calculator": {
    slug: "calculator",
    title: "Chennai Taxi Fare Calculator & Trip Cost Estimator",
    category: "Fare Calculator",
    route: "Instant Fare Estimate • Zero Surge",
    startingPrice: "₹600",
    priceSub: "Starting Estimate",
    includes: [
      "Real-Time Fare Estimation for City, Outstation & Airport",
      "Driver Bata, Tolls & Permit Calculations Included",
      "Instant 1-Click WhatsApp Booking Confirmation"
    ],
    heroImage: "/images/services/airport-transfer.webp"
  },
  "tariff": {
    slug: "tariff",
    title: "Chennai Taxi & Outstation Cab Tariff Card (Per-KM & Hourly)",
    category: "Tariff & Rates",
    route: "Chennai • Tamil Nadu & South India",
    startingPrice: "₹14/km",
    priceSub: "Zero Surge Rates",
    includes: [
      "5h/50km & 10h/100km Local Packages from ₹1,500",
      "Transparent Per-Km Outstation Billing • Zero Hidden Costs",
      "Sedans, Ertiga, Innova Crysta & Tempo Travellers"
    ],
    heroImage: "/images/services/corporate.webp"
  },
  "fleet": {
    slug: "fleet",
    title: "Premium Commercial Taxi & Cab Fleet in Chennai",
    category: "Our Fleet",
    route: "Chennai • Commercial AITP Fleet",
    startingPrice: "₹14/km",
    priceSub: "Starting Rates",
    includes: [
      "Swift Dzire, Etios, Ertiga, Innova Crysta & Tempo Traveller",
      "Sanitized AC Cabs with Police-Verified Chauffeurs",
      "24/7 Breakdown Backup & Doorstep Dispatch"
    ],
    heroImage: "/images/services/corporate.webp"
  }
};

const tourImages = {
  "tirupati-package": "/images/temple/tirupati-balaji.webp",
  "thiruvannamalai-girivalam-trip": "/images/temple/thiruvannamalai-girivalam.webp",
  "rameswaram-2-days": "/images/temple/rameswaram.webp",
  "tiruchendur-temple-tour": "/images/temple/tiruchendur-murugan.webp",
  "navagraha-tour": "/images/temple/navagraha.webp",
  "kanchipuram-temple-trip": "/images/temple/kanchipuram-temple.webp",
  "chidambaram-temple-trip": "/images/temple/chidambaram-natarajar-temple.webp",
  "sabarimala-trip": "/images/temple/sabarimala-temple.webp",
  "pondicherry-one-day-trip": "/images/temple/pondicherry.webp",
  "vellore-golden-temple": "/images/temple/vellore-golden.webp",
  "mahabalipuram-ecr-temple-route": "/images/temple/mahabalipuram-ecr-temples.webp",
  "one-day-chennai-city-tour": "/images/temple/chennai-city.webp",
  "driver-car-for-weddings": "/images/services/corporate.webp",
  "chennai-airport-taxi-transfers": "/images/services/airport-transfer.webp",
  "chennai-to-yelagiri-hills": "/images/hero/coimbatore.webp",
  "yelagiri-hills-weekend": "/images/hero/coimbatore.webp",
  "yercaud-hills-weekend": "/images/hero/coimbatore.webp",
  "chennai-to-velankanni": "/images/temple/velankanni.webp",
  "chennai-to-munnar": "/images/hero/munnar.webp",
  "chennai-to-coorg": "/images/hero/coorg.webp",
  "chennai-to-srikalahasti": "/images/temple/srikalahasti.webp",
  "chennai-to-kanipakam": "/images/temple/kanipakam.webp",
  "chennai-to-palani": "/images/temple/palani.webp",
  "chennai-to-hogenakkal": "/images/hero/hogenakkal.webp",
  "chennai-to-kolli-hills": "/images/hero/kolli-hills.webp",
  "chennai-to-valparai": "/images/hero/valparai.webp",
  "chennai-to-pollachi": "/images/hero/pollachi.webp",
  "chennai-to-courtallam": "/images/hero/courtallam.webp",
  "chennai-to-wayanad": "/images/hero/wayanad.webp",
  "chennai-to-thekkady": "/images/hero/munnar.webp",
  "chennai-to-alleppey": "/images/hero/alleppey.webp",
  "chennai-to-kanyakumari": "/images/hero/kanyakumari.webp",
  "chennai-to-thanjavur": "/images/hero/airavatesvara.webp",
  "chennai-to-karaikudi": "/images/hero/madurai.webp",
  "chennai-to-coimbatore": "/images/hero/coimbatore.webp",
  "chennai-to-salem": "/images/hero/outstation-highway.webp",
  "chennai-to-erode": "/images/hero/outstation-highway.webp",
  "chennai-to-tirunelveli": "/images/hero/kanyakumari.webp",
  "chennai-to-kochi": "/images/hero/alleppey.webp",
  "chennai-to-vijayawada": "/images/hero/outstation-highway.webp",
  "chennai-to-hyderabad": "/images/hero/outstation-highway.webp",
  "chennai-to-nellore": "/images/hero/outstation-highway.webp",
  "chennai-to-ooty-taxi": "/images/hero/munnar.webp",
  "chennai-to-kodaikanal-taxi": "/images/hero/valparai.webp",
  "chennai-to-mysore-taxi": "/images/hero/coorg.webp",
  "chennai-to-trichy-taxi": "/images/hero/airavatesvara.webp",
  "chennai-to-madurai-taxi": "/images/hero/madurai.webp",
};

const categoryImages = {
  "Acting Drivers": "/images/services/acting-drivers.webp",
  "Acting Driver Services": "/images/services/acting-drivers.webp",
  "Outstation Cabs": "/images/temple/mahabalipuram-ecr-temples.webp",
  "Popular Destinations": "/images/hero/coimbatore.webp",
  "Temple Tours": "/images/services/temple-tours.webp",
  "Corporate Mobility": "/images/services/corporate.webp",
  "Corporate Travel": "/images/services/corporate.webp",
  "Airport Transfers": "/images/services/airport-transfer.webp",
  "Premium Fleet Rental": "/images/services/corporate.webp"
};

function getAccentTheme(category) {
  const cat = category.toLowerCase();
  if (cat.includes("temple") || cat.includes("pilgrimage") || cat.includes("weekend") || cat.includes("outstation travel") || cat.includes("popular")) {
    return {
      primary: "#F59E0B",
      glow: "rgba(245,158,11,0.18)",
      chipBg: "rgba(245,158,11,0.15)",
      chipBorder: "rgba(245,158,11,0.45)",
      chipText: "#FDE68A",
      priceBorder: "rgba(245,158,11,0.4)",
      priceBg: "rgba(245,158,11,0.12)",
    };
  }
  if (cat.includes("airport") || cat.includes("calculator") || cat.includes("fare") || cat.includes("tariff")) {
    return {
      primary: "#10B981",
      glow: "rgba(16,185,129,0.18)",
      chipBg: "rgba(16,185,129,0.15)",
      chipBorder: "rgba(16,185,129,0.45)",
      chipText: "#A7F3D0",
      priceBorder: "rgba(16,185,129,0.4)",
      priceBg: "rgba(16,185,129,0.12)",
    };
  }
  if (cat.includes("corporate") || cat.includes("fleet")) {
    return {
      primary: "#8B5CF6",
      glow: "rgba(139,92,246,0.18)",
      chipBg: "rgba(139,92,246,0.15)",
      chipBorder: "rgba(139,92,246,0.45)",
      chipText: "#DDD6FE",
      priceBorder: "rgba(139,92,246,0.4)",
      priceBg: "rgba(139,92,246,0.12)",
    };
  }
  if (cat.includes("acting driver")) {
    return {
      primary: "#3B82F6",
      glow: "rgba(59,130,246,0.18)",
      chipBg: "rgba(59,130,246,0.15)",
      chipBorder: "rgba(59,130,246,0.45)",
      chipText: "#BFDBFE",
      priceBorder: "rgba(59,130,246,0.4)",
      priceBg: "rgba(59,130,246,0.12)",
    };
  }
  return {
    primary: "#F87171",
    glow: "rgba(248,113,113,0.18)",
    chipBg: "rgba(239,68,68,0.16)",
    chipBorder: "rgba(248,113,113,0.45)",
    chipText: "#FECACA",
    priceBorder: "rgba(248,113,113,0.38)",
    priceBg: "rgba(239,68,68,0.12)",
  };
}

const priorityHeaderRegexes = [
  /flat/i, /fare/i, /cost/i, /package/i, /charge/i, /sedan/i, /hatchback/i,
  /swift/i, /etios/i, /price/i, /rate/i
];

function extractStartingPrice(svc) {
  if (!svc.tariff?.rows || svc.tariff.rows.length === 0) return null;
  const headers = svc.tariff.headers || [];
  const rows = svc.tariff.rows;

  let targetColIdx = -1;
  for (const regex of priorityHeaderRegexes) {
    const idx = headers.findIndex((h) => regex.test(h) && !/rate\/km/i.test(h) && !/night/i.test(h));
    if (idx !== -1) { targetColIdx = idx; break; }
  }

  let minPrice = Infinity;
  for (const row of rows) {
    let cellsToCheck = targetColIdx !== -1 && row[targetColIdx] !== undefined
      ? [row[targetColIdx]]
      : [...row].reverse();

    for (const cell of cellsToCheck) {
      const cellStr = String(cell);
      if (!cellStr.includes("₹")) continue;
      const matches = [...cellStr.matchAll(/₹\s*([0-9,]+)/g)];
      if (matches.length > 0) {
        const num = parseInt(matches[0][1].replace(/,/g, ""), 10);
        if (!isNaN(num) && num > 0) {
          if (num < 100 && (/trip|tour|package|drop|wedding/i.test(svc.slug) || /temple/i.test(svc.category))) continue;
          if (num < minPrice) minPrice = num;
        }
      }
    }
  }
  return minPrice !== Infinity ? String(minPrice) : null;
}

const checkSvg = (color) => `
  <svg viewBox="0 0 20 20" width="16" height="16" fill="${color}" style="margin-right:8px;flex-shrink:0;">
    <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/>
  </svg>
`;

const starSvg = `
  <svg viewBox="0 0 20 20" width="26" height="26" fill="#FBBF24" style="margin-right:8px;flex-shrink:0;">
    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
  </svg>
`;

const routeSvg = (color) => `
  <svg viewBox="0 0 20 20" width="14" height="14" fill="${color}" style="margin-right:7px;flex-shrink:0;">
    <path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"/>
  </svg>
`;

async function main() {
  const fontBoldPath = path.resolve("./public/fonts/PlusJakartaSans-Bold.ttf");
  const fontBoldData = fs.readFileSync(fontBoldPath);
  const fontSemiBoldPath = path.resolve("./public/fonts/PlusJakartaSans-SemiBold.ttf");
  const fontSemiBoldData = fs.readFileSync(fontSemiBoldPath);

  const logoMarkPath = path.resolve("./public/images/logo-mark.png");
  const logoPngPath = path.resolve("./public/images/logo.png");
  const chosenPath = fs.existsSync(logoMarkPath) ? logoMarkPath : logoPngPath;
  const logoBuffer = fs.readFileSync(chosenPath);
  const logoPng = await sharp(logoBuffer).png().toBuffer();
  const logoBase64 = `data:image/png;base64,${logoPng.toString("base64")}`;

  const heroCache = new Map();
  async function getHero(heroImage) {
    if (heroCache.has(heroImage)) return heroCache.get(heroImage);
    const imagePath = path.resolve(`./public${heroImage}`);
    let b64 = "";
    if (fs.existsSync(imagePath)) {
      const fb = fs.readFileSync(imagePath);
      const jb = await sharp(fb)
        .resize({ width: 1200, height: 630, fit: "cover", position: "center" })
        .jpeg({ quality: 80 })
        .toBuffer();
      b64 = `data:image/jpeg;base64,${jb.toString("base64")}`;
    }
    heroCache.set(heroImage, b64);
    return b64;
  }

  const allSlugs = [...new Set([
    ...serviceDetails.map(s => s.slug),
    ...Object.keys(categoryHubs)
  ])];

  console.log(`Generating ${allSlugs.length} OG images...`);
  fs.mkdirSync('public/og', { recursive: true });
  if (fs.existsSync('dist')) {
    fs.mkdirSync('dist/og', { recursive: true });
  }

  for (const slug of allSlugs) {
    const service = serviceDetails.find(s => s.slug === slug);
    const hub = categoryHubs[slug];

    let title = "", category = "", route = "", startingPrice = "", priceSub = "", includes = [], heroImage = "";

    if (service) {
      title = service.title;
      category = service.category;
      if (service.origin && service.destination) {
        route = `${service.origin} → ${service.destination}`;
      } else if (service.origin) {
        route = `${service.origin} • Doorstep Pickup`;
      } else {
        route = "Chennai • Doorstep Pickup";
      }
      heroImage = tourImages[service.slug] || categoryImages[service.category] || "/images/services/temple-tours.webp";

      const raw = service.includes || [];
      includes = raw.slice(0, 3).map(inc => inc.length > 52 ? inc.slice(0, 50) + "…" : inc);
      while (includes.length < 3) {
        if (category.includes("Temple") || category.includes("Pilgrimage")) {
          includes.push(["All Tolls, AP Permit & Driver Bata Included", "AC Sedan, Ertiga & Innova Crysta", "Police-Verified Executive Chauffeurs"][includes.length] || "");
        } else if (category.includes("Acting")) {
          includes.push(["Hourly (4h/8h) & Outstation Duties", "Manual, Automatic & EV Transmission", "Police-Verified Screened Chauffeurs"][includes.length] || "");
        } else {
          includes.push(["Sanitized AC Fleet with Pro Chauffeur", "Transparent Fixed Rates • Zero Surge", "24/7 Support & Breakdown Backup"][includes.length] || "");
        }
      }

      const extracted = extractStartingPrice(service);
      if (extracted) {
        startingPrice = `₹${parseInt(extracted).toLocaleString("en-IN")}`;
      } else if (service.slug.startsWith("acting-driver")) {
        startingPrice = "₹600";
      } else if (service.slug.includes("airport")) {
        startingPrice = "₹1,200";
      } else {
        startingPrice = "₹14/km";
      }

      if (category === "Temple Tours" || category === "Popular Destinations") {
        priceSub = "Round-Trip Flat Fare";
      } else if (category.includes("Acting") || category.includes("Corporate")) {
        priceSub = "Starting Fare";
      } else if (category.includes("Airport")) {
        priceSub = "Flat Airport Fare";
      } else {
        priceSub = "Transparent Rate";
      }
    } else if (hub) {
      title = hub.title;
      category = hub.category;
      route = hub.route;
      startingPrice = hub.startingPrice;
      priceSub = hub.priceSub;
      includes = hub.includes;
      heroImage = hub.heroImage;
    }

    const accent = getAccentTheme(category);
    const imageBuffer = await getHero(heroImage);

    let priceFeature = "AC Cab • Tolls & Permits Incl.";
    let trustTitle = "Guaranteed On-Time";
    let trustSub = "Zero Surge • Professional Driver";
    let brandTag = "PREMIUM CHAUFFEUR FLEET";
    let brandSub = "Tamil Nadu & South India";

    const catLower = category.toLowerCase();
    if (catLower.includes("acting")) {
      priceFeature = "Your Car • Manual / Auto / EV";
      trustTitle = "Police-Verified";
      trustSub = "Background-Checked Drivers";
      brandTag = "ACTING CHAUFFEUR SERVICE";
      brandSub = "City Duty & Outstation";
    } else if (catLower.includes("airport")) {
      priceFeature = "Terminal Pickup • Zero Waiting Fee";
      trustTitle = "Flight Delay Tracking";
      trustSub = "Zero Penalty Guarantee";
      brandTag = "VIP AIRPORT TRANSFERS";
      brandSub = "Chennai International (MAA)";
    } else if (catLower.includes("corporate")) {
      priceFeature = "GST Invoicing • Monthly Retainer";
      trustTitle = "24/7 Dedicated Ops";
      trustSub = "Compliant Executive Fleet";
      brandTag = "CORPORATE MOBILITY";
      brandSub = "Employee Transport & Cabs";
    } else if (catLower.includes("calculator") || catLower.includes("tariff")) {
      priceFeature = "Transparent Billing • Zero Surge";
      trustTitle = "Instant Fare Quote";
      trustSub = "Zero Hidden Charges";
      brandTag = "KALIDASS TRANSPARENT TARIFF";
      brandSub = "Per-KM & Flat Package Rates";
    }

    const htmlString = `
      <div style="
        display: flex;
        width: 1200px;
        height: 630px;
        position: relative;
        overflow: hidden;
        font-family: 'Plus Jakarta Sans';
        background-color: #0C111D;
      ">
        ${imageBuffer ? `<img src="${imageBuffer}" style="position:absolute;top:0;left:0;width:1200px;height:630px;object-fit:cover;" />` : ""}

        <!-- Prominent Kalidass Travels Logo Pill (No text overlays) -->
        <div style="display:flex;flex-direction:row;position:absolute;top:0;left:0;width:1200px;padding:40px 44px;align-items:center;">
          <div style="display:flex;align-items:center;background-color:rgba(255,255,255,0.96);padding:14px 28px;border-radius:9999px;box-shadow:0 8px 24px rgba(0,0,0,0.38);border:1px solid rgba(255,255,255,0.6);">
            ${logoBase64 ? `<img src="${logoBase64}" style="height:52px;object-fit:contain;" />` : `<span style="color:#0B132B;font-size:26px;font-weight:800;">Kalidass Travels</span>`}
          </div>
        </div>
      </div>
    `;

    const markup = html(htmlString);
    const svg = await satori(markup, {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Plus Jakarta Sans", data: fontBoldData, style: "normal", weight: 800 },
        { name: "Plus Jakarta Sans", data: fontSemiBoldData, style: "normal", weight: 600 },
      ],
    });

    const jpeg = await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
    fs.writeFileSync(`public/og/${slug}.jpg`, jpeg);
    if (fs.existsSync('dist/og')) {
      fs.writeFileSync(`dist/og/${slug}.jpg`, jpeg);
    }
    process.stdout.write(`✓ ${slug}.jpg (${(jpeg.length / 1024).toFixed(1)} KB)\n`);
  }

  console.log(`\nAll ${allSlugs.length} OG images successfully generated to public/og and dist/og!`);
}

main().catch(console.error);
