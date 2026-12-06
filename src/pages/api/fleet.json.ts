import type { APIRoute } from 'astro';
import tariffConfig from '../../data/tariff_config.json';
import { getVehicleMetadata } from '../../utils/vehicleMetadata';
import { isVehicleEligibleForOneWay } from '../../utils/routeDistanceAndToll';

export const prerender = true;

export const GET: APIRoute = async () => {
  const fleet = Object.entries(tariffConfig.vehicles).map(([model, data]) => {
    const meta = getVehicleMetadata(model, data);
    const oneWayEligible = isVehicleEligibleForOneWay(model, data);

    return {
      model,
      category: meta.category,
      seats: meta.seatCount,
      luggage_capacity: meta.luggage,
      rate_per_km_inr: data.round_trip_rate,
      one_way_eligible: oneWayEligible,
      one_way_rate_per_km_inr: oneWayEligible ? ((data as any).one_way_rate || data.round_trip_rate + 2) : null,
      driver_batta_per_day_inr: (data as any).driver_bata || 500,
      min_km_per_day: data.min_km_per_day || 250,
      local_hourly_packages_inr: {
        "4h_40km": (data as any).local_4hr_pkg || null,
        "5h_50km": (data as any).local_5hr_pkg || null,
        "8h_80km": (data as any).local_8hr_pkg || null,
        "10h_100km": (data as any).local_10hr_pkg || null,
        "12h_120km": (data as any).local_12hr_pkg || null,
        extra_km_rate: (data as any).extra_km_rate || null,
        extra_hr_rate: (data as any).extra_hr_rate || null
      },
      ac_type: meta.acType,
      best_for: meta.badge,
      image: meta.image
    };
  });

  const specialty_wedding_fleet = [
    {
      model: "Classic 1950s-60s Vintage Open-Top Convertible",
      category: "Vintage Wedding Car",
      seats: 3,
      pkg_4h_40km_inr: 18000,
      pkg_8h_80km_inr: 28000,
      extra_hr_inr: 2500,
      extra_km_inr: 250,
      advance_inr: 2000,
      url: "https://kalidasstravels.in/services/vintage-luxury-wedding-cars/",
      image: "https://kalidasstravels.in/images/vintage/royal-white-vintage-wedding-car.webp"
    },
    {
      model: "Audi A3 Cabriolet Open-Top Convertible",
      category: "Luxury Wedding Convertible",
      seats: 3,
      pkg_4h_40km_inr: 22000,
      pkg_8h_80km_inr: 32000,
      extra_hr_inr: 2800,
      extra_km_inr: 220,
      advance_inr: 2000,
      url: "https://kalidasstravels.in/services/vintage-luxury-wedding-cars/",
      image: "https://kalidasstravels.in/images/vintage/audi-cabriolet-wedding.webp"
    },
    {
      model: "Mercedes-Benz S-Class / BMW 7 Series",
      category: "Flagship Luxury Wedding Sedan",
      seats: 4,
      pkg_4h_40km_inr: 28000,
      pkg_8h_80km_inr: 42000,
      extra_hr_inr: 3500,
      extra_km_inr: 280,
      advance_inr: 2000,
      url: "https://kalidasstravels.in/services/vintage-luxury-wedding-cars/",
      image: "https://kalidasstravels.in/images/vintage/luxury-sedan-wedding.webp"
    },
    {
      model: "Wedding & Shoot Crew Convoy (Force Urbania / Innova Crysta)",
      category: "Wedding Convoy",
      seats: 12,
      pkg_4h_40km_inr: 6500,
      pkg_8h_80km_inr: 11400,
      extra_hr_inr: 900,
      extra_km_inr: 38,
      advance_inr: 2000,
      url: "https://kalidasstravels.in/services/vintage-luxury-wedding-cars/",
      image: "https://kalidasstravels.in/images/vintage/vintage-convertible-fleet.webp"
    }
  ];

  const cargo_fleet = [
    {
      model: "Ashok Leyland Bada Dost i4 Open-Body Mini Truck",
      category: "Commercial Goods Carrier",
      deck_dimensions_ft: "9.8 ft x 5.7 ft",
      payload_kg: 1860,
      local_point_to_point_from_inr: 1500,
      half_day_4_5h_40km_from_inr: 2200,
      full_day_8_10h_100km_range_inr: "3000-4000",
      outstation_rate_per_km_inr: 22,
      outstation_min_km_per_day: 250,
      outstation_driver_bata_inr: 800,
      monthly_b2b_from_inr: 75000,
      advance_inr: 2000,
      daytime_city_entry: true,
      rain_cover_and_ropes_included: true,
      gst_billing_available: true,
      url: "https://kalidasstravels.in/mini-truck-rental-chennai/",
      image: "https://kalidasstravels.in/images/cargo/bada-dost-i4-open-body.webp"
    }
  ];

  return new Response(
    JSON.stringify({ fleet, specialty_wedding_fleet, cargo_fleet, currency: "INR", site: "https://kalidasstravels.in" }, null, 2),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=86400"
      }
    }
  );
};
