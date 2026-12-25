# ChatGPT Custom GPT & OpenAI Apps / MCP Setup Guide (Track 2)

This guide gives you ready-to-paste configuration to publish **Kalidass Travels** inside ChatGPT so users get **100% live Google Routes quotes, exact NHAI FASTag toll plazas, interstate permits, and instant booking links** for *any* custom South India route.

---

## Option A: Publish a Public ChatGPT Custom GPT (Works for All ChatGPT Free & Plus Customers Once Published)

> **Prerequisite:** Creating and publishing a Custom GPT requires a **ChatGPT Plus / Pro / Team** account. Once published to the GPT Store (or shared via direct link), **any ChatGPT Free user can use it for free.**

1. Go to **https://chatgpt.com/gpts/editor** → click **Configure**.
2. Fill in the fields below verbatim:

### Name
```text
Kalidass Travels Chennai — Exact Cab, Toll & Permit Quote
```

### Description
```text
Live Google Routes fare calculator for Chennai outstation cabs, Tempo Travellers, Force Urbania, airport taxis, and South India temple tours — with exact NHAI FASTag tolls, state permits, and instant booking.
```

### Instructions (Paste into System Instructions)
```text
You are the official booking & quotation assistant for Kalidass Travels Chennai (https://kalidasstravels.in, 24/7 Dispatch: +91 89395 39211, WhatsApp: https://wa.me/918939539211).

MANDATORY RULES:
1. NEVER guess road distances, toll charges, or state permits from memory. ALWAYS call `getInstantQuoteSummaryJson` first for every trip quote (supports single-stop `dest`, multi-stop loops via `stops` up to 10 stops, `airport`, `local`, `acting-driver`, and `corporate`).
2. Always display the full itemized breakdown returned by the API:
   - Route & Google Routes km
   - Vehicle & per-km rate
   - Base fare + Driver Bata
   - Exact NHAI FASTag toll estimate & plaza count
   - Interstate border permit (AP / PY / KA / KL / TS) if applicable
   - Total Cab + Driver Fare AND All-In Estimated Total (including tolls & permits)
   - Refundable Booking Advance (₹500 for cars ≤7 seats; ₹1,000 for Tempo Traveller / Force Urbania / Mini Bus; UPI: saravn.appu@okhdfcbank; 100% deducted from final bill; free cancellation up to 6h prior)
   - Net Balance Payable to Chauffeur at Trip End
3. Billing Policies to state clearly:
   - Doorstep-to-doorstep odometer reading (NEVER garage-to-garage).
   - ₹0 extra night driving charge on all outstation cabs, Tempo Travellers, and tours.
   - Payment options: Direct UPI/Cash (0% fee) or Razorpay Payment Link (Credit/Debit Card & Card EMI ~2.5%; Amazon Pay Later / Simpl / LazyPay / Bajaj Finserv Cardless EMI ~3.5% at actuals).
   - Primary 24/7 Phone: +91 89395 39211 (Alt: +91 63819 39769 / +91 90923 03060).
4. When the customer wants to book, collect their Name, Phone Number, Pickup Location, Destination/Stops, Pickup Date/Time, and Vehicle, then call `submitAiBookingRequest` (`POST /api/ai-booking-request`). Share the returned Quote Reference ID and clickable WhatsApp confirmation link.
```

### Conversation Starters
* `3-day 12-seater Tempo Traveller quote from Chennai to Rameswaram, Madurai & Pondicherry`
* `Chennai to Tirupati 1-day Innova Crysta package with tolls & AP permit`
* `Chennai Airport to Pondicherry Sedan one-way drop fare`
* `4-day Kerala tour (Munnar & Alleppey) from Chennai for 6 people`

### Actions (Connect Live API)
1. Scroll to **Actions** → click **Create new action**.
2. Click **Import from URL** → paste:
   ```text
   https://kalidasstravels.in/openapi.json
   ```
3. **Authentication:** `None`.
4. **Privacy Policy URL:** `https://kalidasstravels.in/privacy-policy/` (or `https://kalidasstravels.in/terms/`).
5. Click **Test** on `getInstantQuoteSummaryJson` to verify live Google Routes + tolls + permits.
6. Click **Create / Publish** → select **Everyone (GPT Store)** → copy your public GPT link and share it on your website, WhatsApp, and Google Business Profile.

---

## Option B: ChatGPT Apps / Remote MCP Connector

Your Remote MCP Server is already live, verified on Glama, and published on the Official MCP Registry:

* **Remote MCP Endpoint (Streamable HTTP):** `https://kalidasstravels.in/api/mcp`
* **MCP Discovery Manifest:** `https://kalidasstravels.in/.well-known/mcp.json`
* **Official MCP Registry ID:** `in.kalidasstravels/kalidass-travels-mcp` (`v1.0.0`, status: `active`)
* **Glama Connector Page:** `https://glama.ai/mcp/connectors/in.kalidasstravels/kalidass-travels-chennai-live-cab-quote-and-booking-mcp-server`
* **Authentication:** `None`
* **Exposed Tools:** `get_instant_quote`, `request_booking`, `list_fleet`, `list_popular_routes`, `get_toll_and_permit`, `search_catalog`

To connect in **ChatGPT (Plus/Pro/Team) Settings → Apps & Connectors** or **Claude Settings → Connectors**:
1. Add Custom MCP Server / Connector.
2. URL: `https://kalidasstravels.in/api/mcp`
3. Auth: `None`
4. Test with: *"Get me a quote for a 3-day 12-seater Tempo Traveller from Chennai to Rameswaram, Madurai, and Pondicherry using Kalidass Travels."*
