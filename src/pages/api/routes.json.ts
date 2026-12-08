import type { APIRoute } from 'astro';
import serviceDetails from '../../data/serviceDetails.json';
import { buildWhatsAppUrl } from '../../utils/whatsapp';

export const prerender = true;

function extractStartingPrice(service: any): string {
  const headers = service.tariff?.headers || [];
  const row = service.tariff?.rows?.[0] || [];
  
  const totalCostIdx = headers.findIndex((h: string) => /total cost|package cost|flat cost|fare/i.test(h));
  if (totalCostIdx !== -1 && row[totalCostIdx] && typeof row[totalCostIdx] === 'string' && row[totalCostIdx].includes('₹')) {
    return row[totalCostIdx];
  }
  
  const rateIdx = headers.findIndex((h: string) => /cost|rate|charges|fare/i.test(h));
  if (rateIdx !== -1 && row[rateIdx] && typeof row[rateIdx] === 'string' && row[rateIdx].includes('₹')) {
    return row[rateIdx];
  }
  
  const match = row.find((c: any) => typeof c === 'string' && /₹\s*[\d,]+/i.test(c));
  if (match) return match;
  
  return '₹14/km';
}

export const GET: APIRoute = async () => {
  const routes = serviceDetails.map((s) => ({
    slug: s.slug,
    title: s.title,
    category: s.category,
    origin: (s as any).origin || "Chennai",
    destination: (s as any).destination || "",
    overview: s.overview,
    starting_price_inr: extractStartingPrice(s),
    canonical_url: `https://kalidasstravels.in/services/${s.slug}/`,
    booking_whatsapp: buildWhatsAppUrl(s.whatsappMsg || `Hi Kalidass Travels, I would like to book ${s.title}.`)
  }));

  const dedicatedRoutes = [
    {
      slug: "vintage-luxury-wedding-cars",
      title: "Vintage & Luxury Wedding Car Rental Chennai",
      category: "Wedding & Luxury",
      origin: "Chennai",
      destination: "Chennai Wedding & Event Venues",
      overview: "Chauffeur-driven 6h/60km shed-to-shed wedding & event cars in Chennai: Mercedes E-Class / BMW 5 Series (₹14,000), Hindustan Contessa Classic (₹16,000), Audi A3 Cabriolet (₹24,000), Mercedes S-Class / BMW 7 Series (₹28,000), Open-Top Vintage Wedding Car (₹30,000), and guest convoys (₹8,500) with 30-min early staging & paint-safe floral mounts.",
      starting_price_inr: "₹14,000",
      canonical_url: "https://kalidasstravels.in/services/vintage-luxury-wedding-cars/",
      booking_whatsapp: buildWhatsAppUrl("Hi Kalidass Travels, I would like to book a Vintage / Luxury Wedding Car in Chennai.")
    },
    {
      slug: "mini-truck-rental-chennai",
      title: "Ashok Leyland Bada Dost i4 Open-Body Mini Truck (9.8 ft) — Chennai Cargo & Shifting",
      category: "Cargo & Shifting",
      origin: "Chennai",
      destination: "Chennai Local, Tamil Nadu & Bengaluru",
      overview: "9.8 ft x 5.7 ft open-body mini truck (1,860 kg payload) for 1/2 BHK shifting (from ₹1,500), Half-Day (from ₹2,200), Full-Day (₹3,000-₹4,000), Outstation goods & upright bike shifting (₹22/km + ₹800/day bata), and Monthly B2B GST contracts (from ₹75,000/mo).",
      starting_price_inr: "₹1,500",
      canonical_url: "https://kalidasstravels.in/mini-truck-rental-chennai/",
      booking_whatsapp: buildWhatsAppUrl("Hi Kalidass Travels, I would like to book the 9.8 ft Bada Dost open-body mini truck.")
    },
    {
      slug: "chennai-to-yelagiri-hills",
      title: "Chennai to Yelagiri Hills Outstation Cab & 2-Day Weekend Package",
      category: "Hill Stations",
      origin: "Chennai",
      destination: "Yelagiri Hills",
      overview: "2-Day Chennai to Yelagiri Hills round-trip AC cab package (500 km all-inclusive with NH-48 tolls, driver bata & hill fee) with ghat-certified chauffeurs.",
      starting_price_inr: "₹8,830",
      canonical_url: "https://kalidasstravels.in/services/chennai-to-yelagiri-hills/",
      booking_whatsapp: buildWhatsAppUrl("Hi Kalidass Travels, I would like to book a Chennai to Yelagiri Hills cab.")
    }
  ];

  const allRoutes = [...routes, ...dedicatedRoutes];

  return new Response(JSON.stringify({ routes: allRoutes, currency: "INR", site: "https://kalidasstravels.in" }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=86400"
    }
  });
};
