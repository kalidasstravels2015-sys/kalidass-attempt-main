"""
Dual Google Antigravity SDK Agents for Kalidass Travels:
1. Customer Agent (locked down: policy.deny_all() + allow ONLY safe read-only customer tools)
2. Admin Agent (PIN-gated: full ops, COGS/margin, NHAI toll audit, Supabase dispatch, multimodal)
"""

from __future__ import annotations

import base64
import os
import tempfile
from pathlib import Path
from typing import Any

from google.antigravity import Agent, LocalAgentConfig, types
from google.antigravity.hooks import policy

from tools_pricing import (
    get_live_route_quote,
    get_tariff_and_packages,
    get_whatsapp_booking_link,
    list_dispatch_trips,
    lookup_nhai_toll_plaza,
)

SESSIONS_ROOT = Path(os.getenv("ANTIGRAVITY_SAVE_DIR", tempfile.gettempdir())) / "kalidass_agy_sessions"
SESSIONS_ROOT.mkdir(parents=True, exist_ok=True)


def _resolve_api_key() -> str:
    key = (os.getenv("GEMINI_API_KEY") or os.getenv("PUBLIC_GEMINI_API_KEY") or "").strip()
    if not key:
        raise RuntimeError(
            "GEMINI_API_KEY is missing. Set GEMINI_API_KEY in .env or Cloud Run environment variables."
        )
    return key


# Customer-safe wrapper so include_admin_cogs is always False
def customer_route_quote(
    origin: str,
    destination: str,
    vehicle: str = "Swift Dzire",
    days: int = 1,
    trip_type: str = "round",
    via_stops: str = "",
) -> str:
    """Calculate an instant verified Kalidass Travels customer fare using Google Routes API v2 and official tariffs.

    Args:
        origin: Pickup location or Chennai area.
        destination: Destination city or temple.
        vehicle: Vehicle name (Swift Dzire, Maruti Ertiga, Kia Carens, Toyota Innova, Innova Crysta, 12-Seater Tempo Traveller, 17-Seater Tempo Traveller, Force Urbania).
        days: Number of calendar days.
        trip_type: "round" or "oneway" (cars <= 7 seats only).
        via_stops: Optional comma-separated stops along the route.
    """
    return get_live_route_quote(
        origin=origin,
        destination=destination,
        vehicle=vehicle,
        days=days,
        trip_type=trip_type,
        via_stops=via_stops,
        include_admin_cogs=False,
    )


CUSTOMER_SYSTEM_PROMPT = """You are the official Kalidass Travels Customer Assistant (Chennai • 24/7 Helpline: +91 89395 39211), powered by Google Antigravity.

STRICT RULES:
1. ALWAYS use `customer_route_quote` or `get_tariff_and_packages` for any route, distance, or fare question. NEVER guess distances or invent rates.
2. Simple, warm, honest everyday English. Short bullet points. No emojis overload, no markdown headers (#, ##), no internal jargon.
3. Outstation minimum billing: 250 km/day for cars (Sedan, Ertiga, Carens, Innova, Crysta); 300 km/day for Tempo Traveller & Force Urbania; 350 km/day for 26-Seater Mini Bus.
4. One-Way Drop is strictly for cars <= 7 seats. Tempo Traveller, Force Urbania, and Mini Bus are Round Trip Only.
5. Booking Advance: ₹500 for cars (<= 7 seats) and ₹1,000 for Tempo Traveller / Force Urbania / Mini Bus (100% deducted from final bill, 100% refundable if cancelled 6+ hours before pickup). Official UPI: saravn.appu@okhdfcbank.
6. Tolls & parking: Included upfront ONLY on 1-Day fixed tour packages. On multi-day/outstation trips, show Est. FASTag Tolls clearly + "Parking as per actual".
7. Never mention competitor brands, internal profit margins, fuel COGS, or staff personal names. Always refer to institutional desks (Dispatch Controller, Ticketing Desk, Fleet Supervisor).
8. When giving a fare quote, always include a clickable WhatsApp confirmation link using `get_whatsapp_booking_link` or instruct the customer to WhatsApp +91 89395 39211.
"""

ADMIN_SYSTEM_PROMPT = """You are the Kalidass Travels Principal Operations & Dispatch Agent (Google Antigravity), running 24/7 for the owner/dispatch desk.

CAPABILITIES & RULES:
1. ALWAYS call `get_live_route_quote(..., include_admin_cogs=True)` for any route, distance, toll, permit, or customer quotation. Never guess distances.
2. Follow Kalidass Travels cut-and-dried WhatsApp quote format (receipt-style, zero AI fluff/preamble, no asterisks around field labels):
   - Bold ONLY `*KALIDASS TRAVELS*`, section headers, and total fare line.
   - Tiered advance: ₹500 (cars <=7S) / ₹1,000 (Tempo/Urbania/Mini Bus) via UPI `saravn.appu@okhdfcbank`.
   - Tempo/Urbania/Mini Bus are strictly Round Trip Only (300 km/day min; 350 km/day for 26S Mini Bus).
   - Target gross margin: 25%–30% after direct COGS. Flag if a requested discount pushes margin below 22%.
3. FASTag & Toll Audit: When the owner uploads a FASTag PDF/screenshot or odometer photo, inspect every line carefully, verify toll plazas using `lookup_nhai_toll_plaza`, and check for wrong dates, duplicate charges, or non-route plazas.
4. Dispatch & Roster: Use `list_dispatch_trips` when asked about active/upcoming bookings.
5. Zero personal names in customer-facing drafts — use institutional desks (Dispatch Controller, Ticketing Desk, Fleet Supervisor, Billing & Settlement Desk).
"""


def _build_customer_config(conversation_id: str | None = None) -> LocalAgentConfig:
    save_dir = str(SESSIONS_ROOT / "customer")
    Path(save_dir).mkdir(parents=True, exist_ok=True)
    return LocalAgentConfig(
        api_key=_resolve_api_key(),
        system_instructions=CUSTOMER_SYSTEM_PROMPT,
        tools=[
            customer_route_quote,
            get_tariff_and_packages,
            get_whatsapp_booking_link,
        ],
        policies=[
            policy.deny_all(),
            policy.allow("customer_route_quote"),
            policy.allow("get_tariff_and_packages"),
            policy.allow("get_whatsapp_booking_link"),
        ],
        budget_config=types.BudgetConfig(
            max_model_calls=6,
            max_tool_calls=8,
        ),
        save_dir=save_dir,
        conversation_id=conversation_id or None,
    )


def _build_admin_config(conversation_id: str | None = None) -> LocalAgentConfig:
    save_dir = str(SESSIONS_ROOT / "admin")
    Path(save_dir).mkdir(parents=True, exist_ok=True)
    return LocalAgentConfig(
        api_key=_resolve_api_key(),
        system_instructions=ADMIN_SYSTEM_PROMPT,
        tools=[
            get_live_route_quote,
            get_tariff_and_packages,
            get_whatsapp_booking_link,
            lookup_nhai_toll_plaza,
            list_dispatch_trips,
        ],
        policies=[
            policy.deny_all(),
            policy.allow("get_live_route_quote"),
            policy.allow("get_tariff_and_packages"),
            policy.allow("get_whatsapp_booking_link"),
            policy.allow("lookup_nhai_toll_plaza"),
            policy.allow("list_dispatch_trips"),
        ],
        budget_config=types.BudgetConfig(
            max_model_calls=12,
            max_tool_calls=20,
        ),
        save_dir=save_dir,
        conversation_id=conversation_id or None,
    )


def _prepare_multimodal_prompt(
    message: str,
    attachments: list[dict[str, Any]] | None,
) -> tuple[str | list[Any], list[Path]]:
    """Decode base64 image/PDF attachments into temp files for Antigravity SDK Image/Document inputs."""
    temp_files: list[Path] = []
    if not attachments:
        return message, temp_files

    parts: list[Any] = [message or "Please inspect the attached file(s)."]
    for idx, att in enumerate(attachments[:5]):
        raw_data = str(att.get("data") or "")
        mime = str(att.get("mimeType") or "").lower()
        name = str(att.get("name") or f"upload_{idx}")
        if not raw_data:
            continue
        if "," in raw_data and raw_data.startswith("data:"):
            header, raw_data = raw_data.split(",", 1)
            if not mime and ";" in header:
                mime = header[5:].split(";", 1)[0].lower()
        try:
            blob = base64.b64decode(raw_data)
        except Exception:
            continue

        suffix = Path(name).suffix
        if not suffix:
            if "pdf" in mime:
                suffix = ".pdf"
            elif "png" in mime:
                suffix = ".png"
            elif "webp" in mime:
                suffix = ".webp"
            else:
                suffix = ".jpg"

        fd, tmp_path = tempfile.mkstemp(prefix="kt_agy_", suffix=suffix)
        os.close(fd)
        p = Path(tmp_path)
        p.write_bytes(blob)
        temp_files.append(p)

        if "pdf" in mime or suffix.lower() == ".pdf":
            parts.append(types.Document.from_file(str(p)))
        else:
            parts.append(types.Image.from_file(str(p)))

    return parts, temp_files


async def run_customer_turn(
    message: str,
    conversation_id: str | None = None,
    page_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Run one turn with the locked-down Customer Antigravity Agent."""
    prompt = message.strip()
    if page_context:
        ctx_str = ", ".join(f"{k}={v}" for k, v in page_context.items() if v)
        if ctx_str:
            prompt = f"[Page context: {ctx_str}]\n\n{prompt}"

    config = _build_customer_config(conversation_id=conversation_id)
    async with Agent(config=config) as agent:
        response = await agent.chat(prompt)
        reply_text = await response.text()
        return {
            "ok": True,
            "reply": (reply_text or "").strip(),
            "conversationId": agent.conversation_id,
            "agent": "antigravity-customer",
        }


async def run_admin_turn(
    message: str,
    conversation_id: str | None = None,
    attachments: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Run one turn with the full Admin Antigravity Agent (with multimodal support)."""
    prompt, temp_files = _prepare_multimodal_prompt(message.strip(), attachments)
    try:
        config = _build_admin_config(conversation_id=conversation_id)
        async with Agent(config=config) as agent:
            response = await agent.chat(prompt)
            reply_text = await response.text()
            return {
                "ok": True,
                "reply": (reply_text or "").strip(),
                "conversationId": agent.conversation_id,
                "agent": "antigravity-admin",
            }
    finally:
        for p in temp_files:
            try:
                p.unlink(missing_ok=True)
            except Exception:
                pass
