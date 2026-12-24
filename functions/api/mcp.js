// Cloudflare Pages Function: /api/mcp
// Remote Model Context Protocol (MCP) Server over Streamable HTTP (JSON-RPC 2.0)
// Allows Claude, ChatGPT MCP Connectors, Gemini, Cursor, and autonomous travel agents
// to fetch live Google Routes fare quotes, inspect fleet/routes/tolls, and submit booking inquiries.

import { onRequestGet as getQuoteSummary } from './quote-summary.json.js';
import { handleAiBookingRequest } from './ai-booking-request.js';

const SERVER_INFO = {
  name: 'kalidass-travels-mcp',
  version: '1.0.0',
};

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'];

const SERVER_INSTRUCTIONS = [
  'Kalidass Travels is an AITP-licensed cab, Tempo Traveller, Force Urbania, airport taxi, pilgrimage tour, wedding car, and Bada Dost cargo mini-truck operator based in Chennai, Tamil Nadu (https://kalidasstravels.in, 24/7 Dispatch: +91 89395 39211).',
  'Always call get_instant_quote before quoting prices so fares reflect live Google Routes road distances, NHAI FASTag tolls, and interstate permits.',
  'Booking advance is ₹500 for cars (≤7 seats), ₹1,000 for Tempo Traveller / Force Urbania / Mini Bus, and ₹2,000 for Vintage/Luxury Wedding Cars via UPI (saravn.appu@okhdfcbank) — 100% deducted from the final bill and refundable up to 6 hours prior.',
  'When the user is ready to book, collect their name, phone number, pickup, destination/stops, date, and vehicle, then call request_booking and share the returned Quote ID and pre-filled WhatsApp confirmation link.',
].join(' ');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Authorization',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, MCP-Protocol-Version',
};

const MCP_TOOLS = [
  {
    name: 'get_instant_quote',
    description:
      'Calculate a live itemized fare quote (Google Routes road km, base fare, driver bata, hill surcharge, NHAI FASTag tolls, interstate border permits, GST option, and refundable advance) for single-stop or multi-stop outstation cabs (up to 10 stops), Chennai airport transfers, local hourly rentals, acting drivers, or corporate trips.',
    inputSchema: {
      type: 'object',
      properties: {
        service: {
          type: 'string',
          enum: ['outstation', 'local', 'airport', 'acting-driver', 'corporate'],
          default: 'outstation',
          description: 'Service category.',
        },
        pickup: {
          type: 'string',
          default: 'Chennai',
          description: 'Pickup city, airport, or neighborhood (e.g. "Chennai", "Chennai Airport", "Medavakkam, Chennai").',
        },
        dest: {
          type: 'string',
          description: 'Primary destination for single-stop trips (e.g. "Pondicherry", "Tirupati", "Madurai", "Bangalore").',
        },
        stops: {
          type: 'string',
          description: 'Comma-separated ordered destinations for multi-stop loops (e.g. "Rameswaram,Madurai,Pondicherry").',
        },
        vehicle: {
          type: 'string',
          default: 'Swift Dzire',
          description:
            'Vehicle choice: Swift Dzire, Toyota Etios, Maruti Ertiga, Kia Carens, Toyota Innova, Innova Crysta, Innova Hycross, Tempo Traveller 12S/14S/17S/20S, Force Urbania, or 26-Seater Mini Bus.',
        },
        days: {
          type: 'integer',
          minimum: 1,
          maximum: 30,
          default: 1,
          description: 'Number of trip days.',
        },
        type: {
          type: 'string',
          enum: ['round', 'oneway'],
          default: 'round',
          description: 'Trip type. One-way is available for cars ≤7 seats only; Tempo Traveller / Urbania / Mini Bus are Round Trip only.',
        },
        pkg: {
          type: 'string',
          description: 'Local hourly package ID when service="local" (e.g. "local_4hr_pkg", "local_8hr_pkg", "local_12hr_pkg").',
        },
        gst: {
          type: 'boolean',
          default: false,
          description: 'Include 5% GST invoice breakdown.',
        },
      },
    },
  },
  {
    name: 'request_booking',
    description:
      'Submit a customer booking inquiry to Kalidass Travels. Computes the live fare, generates an official Quote Reference ID, logs the inquiry for 24/7 dispatch, and returns a pre-filled WhatsApp confirmation link and UPI advance instructions.',
    inputSchema: {
      type: 'object',
      required: ['customerName', 'phone'],
      properties: {
        customerName: {
          type: 'string',
          description: 'Full name of the passenger or corporate coordinator.',
        },
        phone: {
          type: 'string',
          description: 'Customer phone/WhatsApp number (10–15 digits, e.g. "+919876543210").',
        },
        service: {
          type: 'string',
          enum: ['outstation', 'local', 'airport', 'acting-driver', 'corporate', 'tempo-traveller', 'wedding', 'cargo'],
          default: 'outstation',
        },
        pickup: {
          type: 'string',
          default: 'Chennai',
          description: 'Pickup address, neighborhood, or airport.',
        },
        destination: {
          type: 'string',
          description: 'Primary destination city or landmark.',
        },
        stops: {
          type: 'string',
          description: 'Optional comma-separated multi-stop itinerary.',
        },
        pickupDate: {
          type: 'string',
          description: 'Pickup date (e.g. "2026-12-28").',
        },
        pickupTime: {
          type: 'string',
          description: 'Pickup time (e.g. "06:00 AM").',
        },
        days: {
          type: 'integer',
          minimum: 1,
          maximum: 30,
          default: 1,
        },
        tripType: {
          type: 'string',
          enum: ['round', 'oneway'],
          default: 'round',
        },
        vehicle: {
          type: 'string',
          default: 'Swift Dzire',
        },
        gst: {
          type: 'boolean',
          default: false,
        },
        notes: {
          type: 'string',
          description: 'Optional special requests (flight number, Satvik vegetarian driver, EMI/Pay Later preference, luggage notes).',
        },
        sourceAgent: {
          type: 'string',
          default: 'mcp-client',
          description: 'Optional identifier for the calling AI assistant.',
        },
      },
    },
  },
  {
    name: 'list_fleet',
    description:
      'List Kalidass Travels available vehicles (Sedans, SUVs, Innova Crysta/Hycross, Tempo Travellers, Force Urbania, Wedding Cars, and Bada Dost Cargo Mini Truck) with seat capacities, luggage limits, per-km rates, and driver bata.',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Optional filter keyword (e.g. "sedan", "suv", "tempo", "urbania", "wedding", "cargo").',
        },
      },
    },
  },
  {
    name: 'list_popular_routes',
    description:
      'List curated South India pilgrimage tours, weekend getaways, and outstation cab packages from Chennai with starting fares and canonical booking URLs.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Optional destination or category filter (e.g. "tirupati", "pondicherry", "kerala", "temple", "madurai").',
        },
      },
    },
  },
  {
    name: 'get_toll_and_permit',
    description:
      'Fetch NHAI FASTag plaza-by-plaza highway toll charges from Chennai and official Parivahan South India interstate border permit schedules (AP, PY, KA, KL, TS).',
    inputSchema: {
      type: 'object',
      properties: {
        corridor: {
          type: 'string',
          description: 'Optional destination or highway corridor filter (e.g. "tirupati", "bangalore", "pondicherry", "madurai").',
        },
      },
    },
  },
  {
    name: 'search_catalog',
    description:
      'Search Kalidass Travels complete catalog of tour packages, vehicles, verified chauffeurs, and calculator tools by keyword.',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: {
          type: 'string',
          description: 'Search keyword (e.g. "sabarimala", "airport", "urbania", "munnar", "acting driver").',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 25,
          default: 10,
        },
      },
    },
  },
];

function jsonRpcResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function makeResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function makeError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  return { jsonrpc: '2.0', id: id ?? null, error: err };
}

async function readStaticJsonAsset(path, context) {
  const origin = new URL(context.request.url).origin;
  const assetUrl = new URL(path, origin).toString();

  if (context.env && context.env.ASSETS && typeof context.env.ASSETS.fetch === 'function') {
    const res = await context.env.ASSETS.fetch(new Request(assetUrl, { method: 'GET' }));
    if (res.ok) return res.json();
  }

  const res = await fetch(assetUrl, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${path} (HTTP ${res.status})`);
  }
  return res.json();
}

async function executeTool(name, args = {}, context) {
  const safeArgs = args && typeof args === 'object' ? args : {};

  if (name === 'get_instant_quote') {
    const origin = new URL(context.request.url).origin;
    const qUrl = new URL('/api/quote-summary.json', origin);
    const paramMap = {
      service: safeArgs.service,
      pickup: safeArgs.pickup,
      dest: safeArgs.dest || safeArgs.destination,
      stops: Array.isArray(safeArgs.stops) ? safeArgs.stops.join(',') : safeArgs.stops,
      vehicle: safeArgs.vehicle,
      days: safeArgs.days !== undefined ? String(safeArgs.days) : undefined,
      type: safeArgs.type || safeArgs.tripType,
      pkg: safeArgs.pkg,
      gst: safeArgs.gst ? 'true' : undefined,
    };
    for (const [k, v] of Object.entries(paramMap)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        qUrl.searchParams.set(k, String(v).trim());
      }
    }
    const res = await getQuoteSummary({
      request: new Request(qUrl.toString(), { method: 'GET' }),
      env: context.env,
    });
    const data = await res.json();
    return {
      isError: !res.ok,
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    };
  }

  if (name === 'request_booking') {
    const result = await handleAiBookingRequest(
      { ...safeArgs, sourceAgent: safeArgs.sourceAgent || 'mcp-client' },
      context
    );
    return {
      isError: result.status >= 400,
      content: [{ type: 'text', text: JSON.stringify(result.body, null, 2) }],
    };
  }

  if (name === 'list_fleet') {
    const data = await readStaticJsonAsset('/api/fleet.json', context);
    const filter = String(safeArgs.category || '').toLowerCase().trim();
    if (!filter) {
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
    const filtered = {
      ...data,
      fleet: Array.isArray(data.fleet)
        ? data.fleet.filter((v) => JSON.stringify(v).toLowerCase().includes(filter))
        : [],
    };
    return { content: [{ type: 'text', text: JSON.stringify(filtered, null, 2) }] };
  }

  if (name === 'list_popular_routes') {
    const data = await readStaticJsonAsset('/api/routes.json', context);
    const query = String(safeArgs.query || '').toLowerCase().trim();
    if (!query) {
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
    const filtered = {
      ...data,
      routes: Array.isArray(data.routes)
        ? data.routes.filter((r) => JSON.stringify(r).toLowerCase().includes(query))
        : [],
    };
    return { content: [{ type: 'text', text: JSON.stringify(filtered, null, 2) }] };
  }

  if (name === 'get_toll_and_permit') {
    const data = await readStaticJsonAsset('/api/tolls.json', context);
    const corridor = String(safeArgs.corridor || '').toLowerCase().trim();
    if (!corridor) {
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
    const filtered = {
      provider: data.provider,
      website: data.website,
      currency: data.currency,
      corridors: Array.isArray(data.corridors)
        ? data.corridors.filter((c) => JSON.stringify(c).toLowerCase().includes(corridor))
        : [],
      statePermits: data.statePermits || [],
    };
    return { content: [{ type: 'text', text: JSON.stringify(filtered, null, 2) }] };
  }

  if (name === 'search_catalog') {
    const query = String(safeArgs.query || '').toLowerCase().trim();
    const limit = Math.max(1, Math.min(25, parseInt(safeArgs.limit || '10', 10) || 10));
    const items = await readStaticJsonAsset('/api/search-index.json', context);
    const matches = Array.isArray(items)
      ? items
          .filter((item) => !query || JSON.stringify(item).toLowerCase().includes(query))
          .slice(0, limit)
      : [];
    return {
      content: [{ type: 'text', text: JSON.stringify({ query, count: matches.length, results: matches }, null, 2) }],
    };
  }

  return null;
}

async function handleRpcMessage(msg, context) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return makeError(msg?.id ?? null, -32600, 'Invalid Request: expected JSON-RPC 2.0 object with method.');
  }

  const { id, method, params } = msg;

  // Notifications (no id) require no JSON-RPC response body
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return null;
  }

  if (method === 'initialize') {
    const requestedVersion = params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)
      ? requestedVersion
      : SUPPORTED_PROTOCOL_VERSIONS[0];

    return makeResult(id, {
      protocolVersion,
      capabilities: {
        tools: { listChanged: false },
      },
      serverInfo: SERVER_INFO,
      instructions: SERVER_INSTRUCTIONS,
    });
  }

  if (method === 'ping') {
    return makeResult(id, {});
  }

  if (method === 'tools/list') {
    return makeResult(id, { tools: MCP_TOOLS });
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    if (!toolName || !MCP_TOOLS.some((t) => t.name === toolName)) {
      return makeError(id, -32602, `Unknown tool: ${toolName}`);
    }
    try {
      const toolResult = await executeTool(toolName, toolArgs, context);
      return makeResult(id, toolResult);
    } catch (err) {
      return makeResult(id, {
        isError: true,
        content: [{ type: 'text', text: `Tool execution failed: ${err?.message || 'Unknown error'}` }],
      });
    }
  }

  return makeError(id, -32601, `Method not found: ${method}`);
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet() {
  return jsonRpcResponse({
    name: SERVER_INFO.name,
    version: SERVER_INFO.version,
    protocol: 'MCP Streamable HTTP (JSON-RPC 2.0)',
    supportedProtocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
    endpoint: 'https://kalidasstravels.in/api/mcp',
    discovery: 'https://kalidasstravels.in/.well-known/mcp.json',
    openapi: 'https://kalidasstravels.in/openapi.json',
    tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    provider: {
      name: 'Kalidass Travels Chennai',
      website: 'https://kalidasstravels.in/',
      phone: '+91 89395 39211',
      whatsapp: 'https://wa.me/918939539211',
    },
  });
}

export async function onRequestPost(context) {
  let payload;
  try {
    payload = await context.request.json();
  } catch (_) {
    return jsonRpcResponse(makeError(null, -32700, 'Parse error: invalid JSON.'), 400);
  }

  // Handle JSON-RPC batch requests
  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return jsonRpcResponse(makeError(null, -32600, 'Invalid Request: empty batch.'), 400);
    }
    const responses = [];
    for (const item of payload) {
      const res = await handleRpcMessage(item, context);
      if (res !== null) responses.push(res);
    }
    if (responses.length === 0) {
      return new Response(null, { status: 202, headers: CORS_HEADERS });
    }
    return jsonRpcResponse(responses, 200);
  }

  const response = await handleRpcMessage(payload, context);
  if (response === null) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }
  return jsonRpcResponse(response, 200);
}
