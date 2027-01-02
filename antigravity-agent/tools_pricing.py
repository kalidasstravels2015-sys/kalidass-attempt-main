"""
Kalidass Travels — Shared Pricing, Google Routes API v2, NHAI Toll, & Supabase Tools
for Google Antigravity SDK Agents (Customer & Admin).

Follows workspace rules:
- Google Routes API v2 (computeRoutes) FIRST for all outstation distances & tolls.
- Single source of truth: src/data/tariff_config.json & src/data/nhaiTollPlazas.json.
- Tiered booking advance: ₹500 for cars (<=7 seats), ₹1,000 for Tempo/Urbania/Mini Bus.
- Official UPI ID: saravn.appu@okhdfcbank | Helpline: +91 89395 39211.
- One-Way Drop eligibility: strictly cars <= 7 seats (never Tempo/Urbania/Mini Bus).
"""

from __future__ import annotations

import json
import math
import os
import urllib.parse
from pathlib import Path
from typing import Any

import httpx

BASE_DIR = Path(__file__).resolve().parent
DATA_CANDIDATES = [
    BASE_DIR / "data",
    BASE_DIR.parent / "src" / "data",
]

OFFICIAL_UPI = "saravn.appu@okhdfcbank"
OFFICIAL_PHONE_E164 = "918939539211"
OFFICIAL_PHONE_DISPLAY = "+91 89395 39211"


def _load_json(filename: str) -> Any:
    for folder in DATA_CANDIDATES:
        candidate = folder / filename
        if candidate.exists():
            return json.loads(candidate.read_text(encoding="utf-8"))
    return {}


TARIFF_CONFIG: dict[str, Any] = _load_json("tariff_config.json")
NHAI_TOLL_PLAZAS: list[dict[str, Any]] = _load_json("nhaiTollPlazas.json") or []


def _match_vehicle(vehicle_query: str) -> tuple[str, dict[str, Any]]:
    """Resolve user vehicle string to canonical key in tariff_config.json."""
    vehicles: dict[str, Any] = TARIFF_CONFIG.get("vehicles", {})
    if not vehicles:
        raise ValueError("tariff_config.json vehicles table is unavailable")

    q = (vehicle_query or "Swift Dzire").strip().lower()
    aliases = [
        (["crysta", "innova crysta"], "Innova Crysta"),
        (["hycross"], "Innova Hycross"),
        (["innova"], "Toyota Innova"),
        (["carens", "kia"], "Kia Carens"),
        (["ertiga", "suv", "6 seater", "7 seater"], "Maruti Ertiga"),
        (["urbania", "force urbania"], "Force Urbania 16-Seater"),
        (["26", "mini bus", "minibus", "bus"], "26-Seater Mini Bus"),
        (["20", "20s", "20 seater"], "20-Seater Tempo Traveller"),
        (["17", "17s", "17 seater", "18 seater"], "17-Seater Tempo Traveller"),
        (["14", "14s", "14 seater"], "14-Seater Tempo Traveller"),
        (["12", "12s", "12 seater", "tempo", "tt"], "12-Seater Tempo Traveller"),
        (["etios"], "Toyota Etios"),
        (["sedan", "dzire", "swift", "4 seater", "car"], "Swift Dzire"),
    ]
    for keys, target in aliases:
        if any(k in q for k in keys):
            if target in vehicles:
                return target, vehicles[target]
            # Fuzzy fallback by substring
            for vname, vdata in vehicles.items():
                if target.lower() in vname.lower():
                    return vname, vdata

    for vname, vdata in vehicles.items():
        if q in vname.lower():
            return vname, vdata

    first_name = next(iter(vehicles.keys()))
    return first_name, vehicles[first_name]


def _is_large_vehicle(vehicle_name: str) -> bool:
    low = vehicle_name.lower()
    return any(k in low for k in ("tempo", "urbania", "bus", "12", "14", "17", "20", "26"))


def _advance_for_vehicle(vehicle_name: str) -> int:
    return 1000 if _is_large_vehicle(vehicle_name) else 500


def _permit_bucket(vehicle_name: str) -> str:
    low = vehicle_name.lower()
    if "bus" in low or "urbania" in low or "20" in low or "26" in low:
        return "coach"
    if "tempo" in low or "12" in low or "14" in low or "17" in low:
        return "tempo"
    if "innova" in low or "crysta" in low or "hycross" in low:
        return "muv"
    if "ertiga" in low or "carens" in low:
        return "suv"
    return "sedan"


def _detect_states(stops: list[str]) -> list[str]:
    joined = " ".join(stops).lower()
    states: list[str] = []
    if any(k in joined for k in ("tirupati", "tirumala", "srikalahasti", "kanipakam", "nellore", "vijayawada", "andhra", "srisailam")):
        states.append("AP")
    if any(k in joined for k in ("pondicherry", "puducherry", "pondy", "auroville", "karaikal")):
        states.append("PY")
    if any(k in joined for k in ("bangalore", "bengaluru", "mysore", "mysuru", "coorg", "madikeri", "chikmagalur", "mangalore", "karnataka", "hosur")):
        states.append("KA")
    if any(k in joined for k in ("munnar", "kochi", "cochin", "alleppey", "alappuzha", "thekkady", "wayanad", "trivandrum", "sabarimala", "guruvayur", "kerala")):
        states.append("KL")
    if any(k in joined for k in ("hyderabad", "telangana", "warangal")):
        states.append("TS")
    return states


def _compute_google_routes_distance_and_toll(
    origin: str,
    stops: list[str],
    trip_type: str = "round",
) -> dict[str, Any]:
    """Call Google Routes API v2 (computeRoutes) for exact road distance & IN_FASTAG tolls."""
    api_key = os.getenv("GOOGLE_ROUTES_API_KEY", "").strip()
    if not api_key:
        return {"ok": False, "error": "GOOGLE_ROUTES_API_KEY is not configured on the server."}

    clean_stops = [s.strip() for s in stops if s and s.strip()]
    if not clean_stops:
        return {"ok": False, "error": "At least one destination stop is required."}

    if trip_type == "oneway":
        dest_addr = clean_stops[-1]
        intermediates = [{"address": s} for s in clean_stops[:-1]]
    else:
        dest_addr = origin
        intermediates = [{"address": s} for s in clean_stops]

    payload: dict[str, Any] = {
        "origin": {"address": origin},
        "destination": {"address": dest_addr},
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_UNAWARE",
        "extraComputations": ["TOLLS"],
        "routeModifiers": {
            "vehicleInfo": {"emissionType": "GASOLINE"},
            "tollPasses": ["IN_FASTAG"],
        },
        "units": "METRIC",
    }
    if intermediates:
        payload["intermediates"] = intermediates

    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.travelAdvisory.tollInfo",
    }

    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(
                "https://routes.googleapis.com/directions/v2:computeRoutes",
                headers=headers,
                json=payload,
            )
            if resp.status_code != 200:
                return {"ok": False, "error": f"Google Routes API HTTP {resp.status_code}: {resp.text[:250]}"}
            data = resp.json()
    except Exception as exc:
        return {"ok": False, "error": f"Google Routes API request failed: {exc}"}

    routes = data.get("routes") or []
    if not routes:
        return {"ok": False, "error": "Google Routes API returned no routes for those addresses."}

    route = routes[0]
    distance_km = math.ceil(float(route.get("distanceMeters", 0)) / 1000.0)
    duration_sec = int(str(route.get("duration", "0s")).rstrip("s") or 0)
    toll_inr = 0
    toll_info = (route.get("travelAdvisory") or {}).get("tollInfo") or {}
    for price in toll_info.get("estimatedPrice") or []:
        if price.get("currencyCode") == "INR":
            toll_inr += int(price.get("units", 0))

    return {
        "ok": True,
        "source": "google_routes_v2",
        "distance_km": distance_km,
        "duration_hours": round(duration_sec / 3600.0, 1),
        "google_fastag_toll_inr": toll_inr,
    }


def get_live_route_quote(
    origin: str,
    destination: str,
    vehicle: str = "Swift Dzire",
    days: int = 1,
    trip_type: str = "round",
    via_stops: str = "",
    include_admin_cogs: bool = False,
) -> str:
    """Calculate a verified Kalidass Travels outstation cab/Tempo Traveller fare using Google Routes API v2 and official master tariff_config.json.

    Args:
        origin: Starting pickup city or Chennai area (e.g. "Medavakkam, Chennai" or "Chennai Airport").
        destination: Primary destination (e.g. "Tirupati", "Pondicherry", "Kumbakonam").
        vehicle: Vehicle name or capacity (e.g. "Swift Dzire", "Maruti Ertiga", "Innova Crysta", "12-Seater Tempo Traveller", "17-Seater Tempo Traveller", "Force Urbania").
        days: Number of calendar days (1, 2, 3, etc.).
        trip_type: Either "round" (round trip) or "oneway" (one-way drop, strictly cars <= 7 seats only).
        via_stops: Optional comma-separated intermediate stops (e.g. "Kanchipuram, Vellore").
        include_admin_cogs: Internal flag; only set true for admin margin analysis.
    """
    vname, vdata = _match_vehicle(vehicle)
    days_int = max(1, int(days or 1))
    mode = "oneway" if str(trip_type).strip().lower() in ("oneway", "one-way", "drop") else "round"

    if mode == "oneway" and _is_large_vehicle(vname):
        return json.dumps({
            "error": (
                f"One-Way Drop is only available for cars up to 7 seats (Sedan, Ertiga, Carens, Innova, Crysta). "
                f"{vname} is strictly Round Trip Only. Please quote Round Trip or split into 2 cars."
            )
        })

    stops = [s.strip() for s in (via_stops or "").split(",") if s.strip()]
    stops.append(destination.strip())

    route = _compute_google_routes_distance_and_toll(origin.strip() or "Chennai, Tamil Nadu", stops, mode)
    if not route.get("ok"):
        return json.dumps({"ok": False, "error": route.get("error")})

    actual_km = int(route["distance_km"])
    min_km_per_day = int(vdata.get("min_km_per_day", 300 if _is_large_vehicle(vname) else 250))
    min_drop_km = int(vdata.get("min_drop_km", 130))

    if mode == "oneway":
        rate_per_km = int(vdata.get("one_way_rate", vdata.get("round_trip_rate", 14)))
        billable_km = max(actual_km, min_drop_km)
        bata_per_day = int(vdata.get("driver_bata", 600))
        total_bata = bata_per_day
    else:
        rate_per_km = int(vdata.get("round_trip_rate", 14))
        billable_km = max(actual_km, min_km_per_day * days_int)
        bata_per_day = int(vdata.get("driver_bata", 600))
        total_bata = bata_per_day * days_int

    base_fare = billable_km * rate_per_km

    # Interstate Parivahan permits
    states = _detect_states(stops)
    permit_bucket = _permit_bucket(vname)
    permits_cfg = TARIFF_CONFIG.get("state_permits", {})
    permit_breakdown: dict[str, int] = {}
    permit_total = 0
    for st in states:
        st_info = permits_cfg.get(st, {})
        st_rate = int((st_info.get("rates") or {}).get(permit_bucket, 0))
        if st_rate > 0:
            permit_breakdown[st] = st_rate
            permit_total += st_rate

    # Approximate FASTag tolls (Google Routes v2 IN_FASTAG; LCV multiplier ~1.6x for Tempo/Bus)
    raw_toll = int(route.get("google_fastag_toll_inr", 0))
    est_toll = int(round(raw_toll * 1.6)) if _is_large_vehicle(vname) else raw_toll

    # Ghat hill surcharge for hill stations
    joined_stops = " ".join(stops).lower()
    is_hill = any(h in joined_stops for h in ("ooty", "kodaikanal", "yercaud", "yelagiri", "munnar", "valparai", "kolli", "coorg"))
    hill_surcharge = (1500 if _is_large_vehicle(vname) else 500) if is_hill else 0

    total_fare = base_fare + total_bata + permit_total + hill_surcharge
    estimated_with_toll = total_fare + est_toll
    advance = _advance_for_vehicle(vname)

    result: dict[str, Any] = {
        "ok": True,
        "source": "google_routes_v2 + tariff_config.json",
        "origin": origin,
        "stops": stops,
        "trip_type": mode,
        "days": days_int,
        "vehicle": vname,
        "seats": vdata.get("seats", ""),
        "actual_road_km": actual_km,
        "billable_km": billable_km,
        "min_km_per_day": min_km_per_day,
        "rate_per_km": rate_per_km,
        "base_fare_inr": base_fare,
        "driver_bata_per_day_inr": bata_per_day,
        "total_driver_bata_inr": total_bata,
        "state_permits_inr": permit_breakdown,
        "permit_total_inr": permit_total,
        "hill_surcharge_inr": hill_surcharge,
        "estimated_fastag_toll_inr": est_toll,
        "fare_before_toll_inr": total_fare,
        "estimated_total_with_toll_inr": estimated_with_toll,
        "booking_advance_inr": advance,
        "balance_before_toll_inr": max(0, total_fare - advance),
        "upi_id": OFFICIAL_UPI,
        "helpline": OFFICIAL_PHONE_DISPLAY,
        "parking_note": "Parking as per actual slip",
    }

    if include_admin_cogs:
        # Rough direct COGS estimate for admin margin verification (Diesel @ ₹93.5/L)
        mileage = 9.0 if _is_large_vehicle(vname) else 15.0
        fuel_cogs = int(round((actual_km / mileage) * 93.5))
        direct_cogs = fuel_cogs + total_bata + permit_total
        gross_margin_inr = total_fare - direct_cogs
        margin_pct = round((gross_margin_inr / total_fare) * 100.0, 1) if total_fare else 0.0
        result["admin_cogs"] = {
            "est_fuel_inr": fuel_cogs,
            "driver_bata_inr": total_bata,
            "permits_inr": permit_total,
            "direct_cogs_inr": direct_cogs,
            "gross_margin_inr": gross_margin_inr,
            "gross_margin_pct": margin_pct,
        }

    return json.dumps(result, ensure_ascii=False)


def get_tariff_and_packages(category: str = "all") -> str:
    """Read official Kalidass Travels vehicle rates, local hourly packages, tour packages, and state permits from tariff_config.json.

    Args:
        category: One of "all", "vehicles", "tours", "permits".
    """
    cat = (category or "all").strip().lower()
    if cat == "vehicles":
        return json.dumps(TARIFF_CONFIG.get("vehicles", {}), ensure_ascii=False)
    if cat == "tours":
        return json.dumps(TARIFF_CONFIG.get("tour_packages", {}), ensure_ascii=False)
    if cat == "permits":
        return json.dumps(TARIFF_CONFIG.get("state_permits", {}), ensure_ascii=False)
    return json.dumps(
        {
            "vehicles": TARIFF_CONFIG.get("vehicles", {}),
            "state_permits": TARIFF_CONFIG.get("state_permits", {}),
            "tour_packages_count": len(TARIFF_CONFIG.get("tour_packages", {})),
            "tour_package_slugs": list((TARIFF_CONFIG.get("tour_packages") or {}).keys()),
            "policies": {
                "car_advance_inr": 500,
                "tempo_urbania_bus_advance_inr": 1000,
                "upi_id": OFFICIAL_UPI,
                "helpline": OFFICIAL_PHONE_DISPLAY,
                "cancellation": "100% refundable if cancelled 6+ hours before pickup",
            },
        },
        ensure_ascii=False,
    )


def get_whatsapp_booking_link(summary_message: str) -> str:
    """Generate an official pre-filled Kalidass Travels WhatsApp confirmation URL (+91 89395 39211).

    Args:
        summary_message: Short plain-text booking summary for WhatsApp.
    """
    encoded = urllib.parse.quote(summary_message.strip())
    return f"https://wa.me/{OFFICIAL_PHONE_E164}?text={encoded}"


def lookup_nhai_toll_plaza(query: str) -> str:
    """[ADMIN ONLY] Search nhaiTollPlazas.json by plaza name, highway, or state to verify FASTag slips and toll rates.

    Args:
        query: Plaza name, city, or highway keyword (e.g. "Paranur", "Vaniyambadi", "NH48").
    """
    q = (query or "").strip().lower()
    if not q:
        return json.dumps({"matches": [], "total_plazas": len(NHAI_TOLL_PLAZAS)})

    matches = []
    for p in NHAI_TOLL_PLAZAS:
        hay = json.dumps(p, ensure_ascii=False).lower()
        if q in hay:
            matches.append(p)
        if len(matches) >= 10:
            break
    return json.dumps({"query": query, "count": len(matches), "matches": matches}, ensure_ascii=False)


def list_dispatch_trips(limit: int = 15) -> str:
    """[ADMIN ONLY] Fetch recent dispatch trips from Supabase (dispatch_trips table) for live operations tracking.

    Args:
        limit: Maximum number of recent trips to return (default 15, max 50).
    """
    supa_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    supa_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supa_url or not supa_key:
        return json.dumps({"ok": False, "error": "Supabase credentials are not configured."})

    lim = max(1, min(int(limit or 15), 50))
    headers = {
        "apikey": supa_key,
        "Authorization": f"Bearer {supa_key}",
        "Accept": "application/json",
    }
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(
                f"{supa_url}/rest/v1/dispatch_trips?select=*&order=updated_at.desc&limit={lim}",
                headers=headers,
            )
            if resp.status_code != 200:
                return json.dumps({"ok": False, "error": f"Supabase HTTP {resp.status_code}: {resp.text[:200]}"})
            return json.dumps({"ok": True, "trips": resp.json()}, ensure_ascii=False)
    except Exception as exc:
        return json.dumps({"ok": False, "error": f"Supabase request failed: {exc}"})
