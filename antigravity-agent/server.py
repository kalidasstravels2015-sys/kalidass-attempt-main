"""
FastAPI HTTP Server for Kalidass Travels Dual Google Antigravity SDK Agents.
Ready for both local development (port 8080) and Google Cloud Run (24/7).
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Load parent repo .env for local dev if present
_root_env = Path(__file__).resolve().parent.parent / ".env"
if _root_env.exists():
    load_dotenv(_root_env)
load_dotenv()

from agents import run_admin_turn, run_customer_turn  # noqa: E402

ADMIN_PIN = os.getenv("ADMIN_PIN", "2015").strip()
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "ALLOWED_ORIGINS",
        "https://kalidasstravels.in,https://www.kalidasstravels.in,http://localhost:4321,http://127.0.0.1:4321",
    ).split(",")
    if o.strip()
]

app = FastAPI(
    title="Kalidass Travels — Google Antigravity SDK Agent Service",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class CustomerChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    conversationId: str | None = None
    pageContext: dict[str, Any] | None = None


class AttachmentItem(BaseModel):
    name: str | None = None
    mimeType: str | None = None
    data: str


class AdminChatRequest(BaseModel):
    message: str = Field("", max_length=8000)
    conversationId: str | None = None
    adminPin: str | None = None
    attachments: list[AttachmentItem] | None = None


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "ok": True,
        "service": "kalidass-antigravity-sdk",
        "geminiKeyConfigured": bool(os.getenv("GEMINI_API_KEY") or os.getenv("PUBLIC_GEMINI_API_KEY")),
        "routesKeyConfigured": bool(os.getenv("GOOGLE_ROUTES_API_KEY")),
        "supabaseConfigured": bool(os.getenv("SUPABASE_URL") and os.getenv("SUPABASE_SERVICE_ROLE_KEY")),
    }


@app.post("/api/antigravity/customer")
async def customer_chat(req: CustomerChatRequest) -> dict[str, Any]:
    try:
        return await run_customer_turn(
            message=req.message,
            conversation_id=req.conversationId,
            page_context=req.pageContext,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Customer agent error: {exc}")


@app.post("/api/antigravity/admin")
async def admin_chat(
    req: AdminChatRequest,
    x_admin_pin: str | None = Header(default=None),
) -> dict[str, Any]:
    provided_pin = (x_admin_pin or req.adminPin or "").strip()
    if provided_pin != ADMIN_PIN:
        raise HTTPException(status_code=401, detail="Unauthorized: invalid Admin PIN")

    if not req.message.strip() and not req.attachments:
        raise HTTPException(status_code=400, detail="Provide a message or attach a file.")

    try:
        attachments_payload = [a.model_dump() for a in (req.attachments or [])]
        return await run_admin_turn(
            message=req.message,
            conversation_id=req.conversationId,
            attachments=attachments_payload,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Admin agent error: {exc}")


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8080"))
    uvicorn.run("server:app", host="0.0.0.0", port=port, reload=False)
