import type { APIRoute } from 'astro';
import tariffConfig from '../../data/tariff_config.json';
import { VINTAGE_EVENT_FLEET, VINTAGE_BOOKING_TERMS } from '../../data/vintageFleet.js';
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
      booking_advance_inr: oneWayEligible ? 500 : 1000,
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
      image: meta.image,
      url: /hycross/i.test(model)
        ? "https://kalidasstravels.in/services/innova-hycross-rental-chennai/"
        : /tempo|urbania|mini bus/i.test(model)
          ? "https://kalidasstravels.in/services/tempo-traveller-rental-chennai/"
          : "https://kalidasstravels.in/fleet/"
    };
  });

  const specialty_wedding_fleet = VINTAGE_EVENT_FLEET.map((car) => ({
    id: car.id,
    model: car.name,
    category: car.apiCategory,
    seats: car.capacityNumber,
    pkg_6h_60km_inr: car.base6hPrice,
    pkg_8h_80km_inr: car.base8hPrice,
    extra_hr_inr: car.extraHourRate,
    extra_km_inr: car.extraKmRate,
    billing_basis: "shed-to-shed",
    advance_inr: VINTAGE_BOOKING_TERMS.advanceInr,
    url: `https://kalidasstravels.in/services/vintage-luxury-wedding-cars/#card-${car.id}`,
    image: `https://kalidasstravels.in${car.image}`
  }));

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
