// Astro Dev/SSR API: /api/admin/copilot
// Shares the exact same Agentic Tool-Calling Co-Pilot Engine as Cloudflare Pages Function
// Powered by copilotAgentEngine.js -> pricingCore.js (Google Routes v2 IN_FASTAG, NHAI Tolls, Parivahan Permits, Margin/COGS, Supabase Dispatch)
// Supports content-negotiated SSE streaming (Accept: text/event-stream or body.stream=true)
// and standard JSON responses.

import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import driversRoster from '../../../data/drivers_roster.json' with { type: 'json' };
import tariffConfig from '../../../data/tariff_config.json' with { type: 'json' };
import { runCopilotAgent } from '../../../lib/copilotAgentEngine.js';

export const prerender = false;

function getEnvKey(name: string): string {
  if (process.env[name]) return String(process.env[name]).trim();
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const match = fs.readFileSync(envPath, 'utf8').match(new RegExp(`^${name}\\s*=\\s*(.+)$`, 'm'));
      if (match) return match[1].replace(/["']/g, '').trim();
    }
  } catch (_) {}
  return '';
}

function formatSseFrame(eventName: string, data: unknown): string {
  return `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
}

export interface CopilotAttachment {
  mimeType: string;
  data: string;
  name?: string;
}

export interface CopilotQueryParams {
  message?: string;
  history?: Array<{ role: string; content: string }>;
  image?: CopilotAttachment;
  images?: CopilotAttachment[];
  files?: CopilotAttachment[];
  lastAudit?: Record<string, any> | null;
  quoteSeq?: number;
  phone?: string;
  onProgress?: (event: Record<string, any>) => void;
}

export async function processCopilotQuery(params: CopilotQueryParams) {
  const promptText = (params.message || '').trim();
  const history = Array.isArray(params.history) ? params.history : [];

  // Consolidate all attached files (images + PDFs)
  const allAttachments: CopilotAttachment[] = [];
  if (Array.isArray(params.files)) allAttachments.push(...params.files);
  if (Array.isArray(params.images)) allAttachments.push(...params.images);
  if (params.image && params.image.data) allAttachments.push(params.image);

  if (!promptText && allAttachments.length === 0) {
    throw new Error('Message or at least one photo/PDF attachment is required');
  }

  const phoneMatch = promptText.match(/(?:\+91[\s-]?)?[6-9]\d{9}/);
  const detectedPhone = phoneMatch ? phoneMatch[0].replace(/[\s-]/g, '') : (params.phone || '');

  const geminiKey = getEnvKey('GEMINI_API_KEY') || getEnvKey('PUBLIC_GEMINI_API_KEY');
  const envObj = {
    GEMINI_API_KEY: geminiKey,
    PUBLIC_GEMINI_API_KEY: getEnvKey('PUBLIC_GEMINI_API_KEY'),
    GOOGLE_ROUTES_API_KEY: getEnvKey('GOOGLE_ROUTES_API_KEY'),
    SUPABASE_URL: getEnvKey('SUPABASE_URL') || getEnvKey('PUBLIC_SUPABASE_URL'),
    SUPABASE_SERVICE_ROLE_KEY: getEnvKey('SUPABASE_SERVICE_ROLE_KEY'),
    SUPABASE_ANON_KEY: getEnvKey('SUPABASE_ANON_KEY'),
  };

  const result = await runCopilotAgent({
    message: promptText,
    history,
    attachments: allAttachments,
    lastAudit: params.lastAudit || null,
    quoteSeq: Number(params.quoteSeq) || 0,
    geminiApiKey: envObj.GEMINI_API_KEY,
    googleRoutesApiKey: envObj.GOOGLE_ROUTES_API_KEY,
    env: envObj,
    tariff: tariffConfig,
    onProgress: params.onProgress || null,
  });

  if (!result.ok) {
    throw new Error(result.error || 'Failed to generate AI response.');
  }

  const finalReply = result.reply || '';
  const isDutySlip = finalReply.includes('DUTY SLIP');
  const isQuote =
    finalReply.includes('QUOTATION') ||
    finalReply.includes('QUOTE_OPTION_1') ||
    finalReply.includes('RATE SUMMARY:') ||
    finalReply.includes('*KALIDASS TRAVELS*');

  let driverPhone = '';
  if (isDutySlip) {
    for (const d of driversRoster) {
      if (finalReply.toLowerCase().includes(d.name.toLowerCase())) {
        driverPhone = d.phone;
        break;
      }
    }
  }

  return {
    success: true,
    reply: finalReply,
    source: result.source,
    model: result.model,
    modelLabel: result.modelLabel,
    toolsUsed: result.toolsUsed || [],
    bookingMeta: result.bookingMeta || null,
    bookingOptions: result.bookingOptions || (result.bookingMeta ? [result.bookingMeta] : []),
    quotes: result.quotes || [],
    validation: result.validation || null,
    audit: result.audit || null,
    isDutySlip,
    isQuote,
    customerPhone: detectedPhone,
    driverPhone,
    grounding: result.grounding || null,
  };
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const acceptHeader = String(request.headers.get('accept') || '').toLowerCase();
    const wantsStream = Boolean(body.stream) || acceptHeader.includes('text/event-stream');

    if (wantsStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const send = (eventName: string, payload: unknown) => {
            try {
              controller.enqueue(encoder.encode(formatSseFrame(eventName, payload)));
            } catch (_) {}
          };
          try {
            const result = await processCopilotQuery({
              message: body.message,
              history: body.history,
              image: body.image,
              images: body.images,
              files: body.files,
              lastAudit: body.lastAudit || null,
              quoteSeq: Number(body.quoteSeq) || 0,
              phone: body.phone,
              onProgress: (evt) => {
                send(evt.type || 'status', evt);
              },
            });
            send('final', result);
          } catch (err: any) {
            send('error', { error: err?.message || 'Server error', status: 500 });
          } finally {
            try {
              controller.close();
            } catch (_) {}
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    }

    const result = await processCopilotQuery({
      message: body.message,
      history: body.history,
      image: body.image,
      images: body.images,
      files: body.files,
      lastAudit: body.lastAudit || null,
      quoteSeq: Number(body.quoteSeq) || 0,
      phone: body.phone,
    });

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err: any) {
    console.error('Error in /api/admin/copilot:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
