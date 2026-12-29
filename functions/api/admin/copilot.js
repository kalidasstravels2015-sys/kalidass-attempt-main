// Cloudflare Pages Function: /api/admin/copilot
// 24/7 Agentic Tool-Calling Operations Co-Pilot & Dispatch Partner for Kalidass Travels
// Powered by copilotAgentEngine.js -> pricingCore.js (Google Routes v2 IN_FASTAG, 4-state NHAI Tolls, Parivahan Permits, Margin/COGS, Supabase Dispatch & Live Search)
// Supports content-negotiated SSE streaming (Accept: text/event-stream or body.stream=true)
// and standard JSON responses (100% backward compatible).

import { runCopilotAgent } from '../../../src/lib/copilotAgentEngine.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
};

function formatSseFrame(eventName, data) {
  return `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
}

function buildPublicPayload(result) {
  return {
    success: true,
    reply: result.reply,
    source: result.source,
    model: result.model,
    modelLabel: result.modelLabel,
    toolsUsed: result.toolsUsed || [],
    bookingMeta: result.bookingMeta || null,
    bookingOptions: result.bookingOptions || (result.bookingMeta ? [result.bookingMeta] : []),
    quotes: result.quotes || [],
    validation: result.validation || null,
    audit: result.audit || null,
    grounding: result.grounding || null,
  };
}

export async function onRequestPost({ request, env, waitUntil }) {
  try {
    let body = {};
    try {
      body = await request.json();
    } catch (_) {
      try {
        const text = await request.text();
        body = JSON.parse(text);
      } catch (_e) {}
    }

    const promptText = String(body.message || '').trim();
    const history = Array.isArray(body.history) ? body.history : [];
    const lastAudit = body.lastAudit && typeof body.lastAudit === 'object' ? body.lastAudit : null;
    const quoteSeq = Number(body.quoteSeq) || 0;

    // Consolidate attachments: files, images, or legacy single image
    const allAttachments = [];
    if (Array.isArray(body.files)) allAttachments.push(...body.files);
    if (Array.isArray(body.images)) allAttachments.push(...body.images);
    if (body.image && body.image.data) allAttachments.push(body.image);

    if (!promptText && allAttachments.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Message or at least one photo/PDF is required' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
        }
      );
    }

    const acceptHeader = String(request.headers.get('accept') || '').toLowerCase();
    const wantsStream = Boolean(body.stream) || acceptHeader.includes('text/event-stream');

    if (wantsStream) {
      const encoder = new TextEncoder();
      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();

      const streamTask = (async () => {
        let writeChain = Promise.resolve();
        const send = (eventName, payload) => {
          const chunk = encoder.encode(formatSseFrame(eventName, payload));
          writeChain = writeChain
            .then(() => writer.write(chunk))
            .catch(() => {});
        };
        try {
          const result = await runCopilotAgent({
            message: promptText,
            history,
            attachments: allAttachments,
            lastAudit,
            quoteSeq,
            env,
            onProgress: (evt) => {
              send(evt.type || 'status', evt);
            },
          });
          if (!result.ok) {
            send('error', { error: result.error || 'Copilot error', status: result.status || 500 });
          } else {
            send('final', buildPublicPayload(result));
          }
        } catch (err) {
          send('error', { error: err?.message || 'Server error', status: 500 });
        } finally {
          try {
            await writeChain;
            await writer.close();
          } catch (_) {}
        }
      })();

      if (typeof waitUntil === 'function') {
        waitUntil(streamTask);
      }

      return new Response(readable, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          ...CORS_HEADERS,
        },
      });
    }

    const result = await runCopilotAgent({
      message: promptText,
      history,
      attachments: allAttachments,
      lastAudit,
      quoteSeq,
      env,
    });

    if (!result.ok) {
      return new Response(JSON.stringify({ error: result.error || 'Copilot error' }), {
        status: result.status || 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    return new Response(JSON.stringify(buildPublicPayload(result)), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...CORS_HEADERS,
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || 'Server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}
