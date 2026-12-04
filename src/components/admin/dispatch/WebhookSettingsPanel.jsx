import React, { useState } from 'react';
import {
  Webhook,
  CheckCircle2,
  Send,
  Copy,
  Trash2,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import {
  loadWebhookConfig,
  saveWebhookConfig,
  loadWebhookLogs,
  clearWebhookLogs,
  fireCustomWebhook
} from './whatsappOpsStore.js';

const EVENT_OPTIONS = [
  { key: 'trip_created', label: 'New Trip Created' },
  { key: 'driver_assigned', label: 'Driver Assigned (Duty Slip)' },
  { key: 'trip_completed', label: 'Trip Completed (Review Trigger)' },
  { key: 'trip_cancelled', label: 'Trip Cancelled' }
];

export default function WebhookSettingsPanel({ showToast }) {
  const [config, setConfig] = useState(() => loadWebhookConfig());
  const [logs, setLogs] = useState(() => loadWebhookLogs());
  const [isTesting, setIsTesting] = useState(false);

  const inboundWebhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/whatsapp-webhook`
      : 'https://kalidasstravels.in/api/whatsapp-webhook';

  const handleSave = (e) => {
    e.preventDefault();
    saveWebhookConfig(config);
    showToast?.('Custom webhook settings saved!');
  };

  const handleTest = async () => {
    if (!config.url.trim()) {
      showToast?.('Enter a Custom Webhook URL first.');
      return;
    }
    setIsTesting(true);
    saveWebhookConfig(config);
    const result = await fireCustomWebhook(
      'webhook_test',
      {
        id: 'KT-TEST-001',
        manifestStatus: 'Confirmed',
        customerName: 'Test Passenger',
        phone: '8939539211',
        pickupAddress: 'Chennai Airport (MAA)',
        dropAddress: 'Pondicherry',
        pickupDate: '2026-12-05',
        pickupTime: '08:00 AM',
        vehicleName: 'Sedan AC',
        estimatedFare: 4500,
        advancePaid: 500
      },
      { configOverride: { ...config, enabled: true } }
    );
    setLogs(loadWebhookLogs());
    setIsTesting(false);

    if (result.ok) {
      showToast?.(`Webhook test succeeded (HTTP ${result.status})`);
    } else {
      showToast?.(`Webhook test failed: ${result.error || 'Unknown error'}`);
    }
  };

  const toggleEvent = (key) => {
    setConfig((prev) => ({
      ...prev,
      events: {
        ...prev.events,
        [key]: !prev.events?.[key]
      }
    }));
  };

  const handleCopyInbound = async () => {
    try {
      await navigator.clipboard.writeText(inboundWebhookUrl);
      showToast?.('Inbound WhatsApp Webhook URL copied!');
    } catch (_) {}
  };

  return (
    <div className="space-y-4">
      {/* Custom Outbound Webhook */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Webhook className="w-4 h-4 text-blue-600" />
            <h2 className="font-bold text-sm text-slate-900">
              Custom Operations Webhook
            </h2>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(config.enabled)}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, enabled: e.target.checked }))
              }
              className="w-4 h-4 accent-blue-600 rounded"
            />
            <span>{config.enabled ? 'Active' : 'Paused'}</span>
          </label>
        </div>

        <p className="text-[11px] text-slate-500">
          Automatically POST booking &amp; dispatch JSON events to Make, n8n, Zapier, or your WhatsApp BSP (AiSensy / WATI / Interakt).
        </p>

        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Webhook Endpoint URL
            </label>
            <input
              type="url"
              value={config.url}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, url: e.target.value }))
              }
              placeholder="https://hook.eu2.make.com/... or https://your-api.com/webhook"
              className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Secret Header (Optional: sent as X-Kalidass-Secret)
            </label>
            <input
              type="password"
              value={config.secretHeader}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, secretHeader: e.target.value }))
              }
              placeholder="Optional shared secret token"
              className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
            />
          </div>

          <div>
            <span className="block text-[11px] font-bold text-slate-700 mb-1.5">
              Trigger Events
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {EVENT_OPTIONS.map((ev) => (
                <label
                  key={ev.key}
                  className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={config.events?.[ev.key] !== false}
                    onChange={() => toggleEvent(ev.key)}
                    className="w-4 h-4 accent-blue-600 rounded"
                  />
                  <span>{ev.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            className="min-h-[42px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Save Webhook</span>
          </button>
          <button
            type="button"
            disabled={isTesting}
            onClick={handleTest}
            className="min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isTesting ? 'Sending...' : 'Send Test Event'}</span>
          </button>
        </div>

        {/* Recent Delivery Logs */}
        {logs.length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-700 uppercase">
                Recent Webhook Deliveries
              </span>
              <button
                type="button"
                onClick={() => {
                  clearWebhookLogs();
                  setLogs([]);
                }}
                className="text-[11px] font-bold text-slate-500 hover:text-rose-600 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {logs.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {log.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    )}
                    <span className="font-mono font-bold text-slate-800 truncate">
                      {log.event}
                    </span>
                    {log.tripId && (
                      <span className="text-slate-500 font-mono">#{log.tripId}</span>
                    )}
                  </div>
                  <span
                    className={`font-mono font-bold shrink-0 ${
                      log.ok ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {log.ok ? `HTTP ${log.status}` : log.error || 'Failed'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Inbound Meta Cloud API Webhook Info */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h3 className="font-bold text-sm text-slate-900">
            Inbound Meta WhatsApp Cloud API Endpoint
          </h3>
        </div>
        <p className="text-[11px] text-slate-500">
          Already active in your backend (<code>/api/whatsapp-webhook</code>). Paste this Callback URL into Meta Developer Console or your Coexistence BSP.
        </p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={inboundWebhookUrl}
            className="flex-1 min-h-[38px] px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-800"
          />
          <button
            type="button"
            onClick={handleCopyInbound}
            className="min-h-[38px] px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>
        </div>
      </div>
    </div>
  );
}
