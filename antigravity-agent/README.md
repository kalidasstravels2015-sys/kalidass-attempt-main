# Kalidass Travels — Google Antigravity SDK Agent Service

Dual Python agent service powered by the official **Google Antigravity SDK** (`google-antigravity`):
- **`POST /api/antigravity/customer`** — Locked-down public customer agent (`policy.deny_all()` + allowlist of 3 safe read-only tools: Google Routes live fare, `tariff_config.json`, WhatsApp link). Zero shell, file, margin/COGS, or dispatch access.
- **`POST /api/antigravity/admin`** — PIN-protected (`X-Admin-Pin`) operations agent with Google Routes live quotes + COGS/margin, `nhaiTollPlazas.json` FASTag audit lookup, Supabase dispatch trips, and multimodal image/PDF analysis.

## Run Locally (Windows PowerShell)

```powershell
# 1. Install Python 3.12+ (or uv) and create a venv
python -m venv antigravity-agent\.venv
.\antigravity-agent\.venv\Scripts\Activate.ps1
pip install -r antigravity-agent\requirements.txt

# 2. Start the agent server (reads .env from repo root automatically)
python antigravity-agent\server.py
```

The Astro dev server (`npm run dev` on port `4321`) automatically proxies `/api/antigravity/customer` and `/api/antigravity/admin` to `http://127.0.0.1:8080` (or `ANTIGRAVITY_AGENT_URL` in `.env`).

## Deploy 24/7 to Google Cloud Run

```powershell
.\antigravity-agent\deploy-cloud-run.ps1 -ProjectId "YOUR_GCP_PROJECT_ID" -Region "asia-south1"
```

Then add `ANTIGRAVITY_AGENT_URL=<your-cloud-run-url>` to **Cloudflare Pages → Settings → Environment Variables** so `kalidasstravels.in` routes both Admin and Customer Antigravity chat to your 24/7 Cloud Run service.
