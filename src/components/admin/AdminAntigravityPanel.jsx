import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  Paperclip,
  X,
  Copy,
  Check,
  RotateCcw,
  Loader2,
  FileText,
  AlertCircle,
} from 'lucide-react';

const STORAGE_KEY = 'kt_admin_antigravity_v1';

const QUICK_PROMPTS = [
  'Quote Chennai to Tirupati 1-Day Ertiga',
  'Quote 2-Day Kumbakonam 12-Seater Tempo with COGS & margin',
  'Show my latest dispatch trips',
  'Lookup Paranur toll plaza rates',
];

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        data: String(reader.result || ''),
      });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function AdminAntigravityPanel() {
  const [messages, setMessages] = useState(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
      return Array.isArray(saved?.messages) ? saved.messages : [];
    } catch {
      return [];
    }
  });
  const [conversationId, setConversationId] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
      return saved?.conversationId || null;
    } catch {
      return null;
    }
  });
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(-1);

  const threadEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ conversationId, messages: messages.slice(-30) })
      );
    } catch {}
  }, [conversationId, messages]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    if (!files.length) return;
    try {
      const encoded = await Promise.all(files.map(readFileAsBase64));
      setAttachments((prev) => [...prev, ...encoded].slice(0, 4));
    } catch {
      setError('Could not read the selected file.');
    }
    e.target.value = '';
  };

  const handleSend = async (overrideText) => {
    const text = (typeof overrideText === 'string' ? overrideText : input).trim();
    if (!text && attachments.length === 0) return;
    if (loading) return;

    setError('');
    const currentAttachments = [...attachments];
    const userMsg = {
      role: 'user',
      content: text || `Attached ${currentAttachments.length} file(s)`,
      attachments: currentAttachments.map((a) => ({ name: a.name, mimeType: a.mimeType })),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setAttachments([]);
    setLoading(true);

    try {
      const res = await fetch('/api/antigravity/admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Pin': '2015',
        },
        body: JSON.stringify({
          message: text,
          conversationId,
          adminPin: '2015',
          attachments: currentAttachments,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.detail || data.error || `Request failed (${res.status})`);
      }
      if (data.conversationId) setConversationId(data.conversationId);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.reply || 'Done.' },
      ]);
    } catch (err) {
      setError(err?.message || 'Unable to reach Antigravity agent.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(-1), 1800);
    } catch {}
  };

  const handleReset = () => {
    setMessages([]);
    setConversationId(null);
    setAttachments([]);
    setError('');
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  return (
    <div className="max-w-3xl mx-auto w-full flex flex-col h-[calc(100dvh-140px)] min-h-[480px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--md-sys-color-on-surface)] truncate">
              Antigravity Ops Agent
            </h2>
            <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
              Google Routes v2 • NHAI Tolls • COGS &amp; Margin • FASTag PDF / Screenshot Audit
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] transition cursor-pointer shrink-0"
          title="Start a fresh Antigravity session"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New chat</span>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                Kalidass Travels × Google Antigravity SDK
              </p>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Paste a WhatsApp enquiry, attach a FASTag PDF or odometer photo, or ask for a live Google Routes quote with margin check.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] transition cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-wrap break-words ${
                msg.role === 'user'
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] rounded-br-sm'
                  : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-bl-sm'
              }`}
            >
              {msg.attachments?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  {msg.attachments.map((att, aIdx) => (
                    <span
                      key={aIdx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/15 text-[11px] font-medium"
                    >
                      <FileText className="w-3 h-3" />
                      {att.name}
                    </span>
                  ))}
                </div>
              )}
              <div>{msg.content}</div>
              {msg.role === 'assistant' && (
                <div className="mt-2 pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]/50 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.content, idx)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-sys-color-primary)] hover:underline cursor-pointer"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy reply
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--md-sys-color-primary)]" />
              <span>Antigravity is calculating…</span>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div ref={threadEndRef} />
      </div>

      {/* Attachment preview */}
      {attachments.length > 0 && (
        <div className="px-3 py-2 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] flex flex-wrap gap-2">
          {attachments.map((att, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="max-w-[140px] truncate">{att.name}</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Remove attachment"
                className="hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-3 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-end gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] flex items-center justify-center shrink-0 transition cursor-pointer"
          aria-label="Attach screenshot or FASTag PDF"
          title="Attach WhatsApp screenshot, FASTag PDF, or odometer photo"
        >
          <Paperclip className="w-4 h-4" />
        </button>
        <textarea
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Paste enquiry, ask for quote/margin, or attach FASTag PDF…"
          className="flex-1 min-h-[44px] max-h-28 px-3.5 py-2.5 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-sm text-[var(--md-sys-color-on-surface)] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
        />
        <button
          type="submit"
          disabled={loading || (!input.trim() && attachments.length === 0)}
          className="min-w-[44px] min-h-[44px] px-4 rounded-xl bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition cursor-pointer shrink-0"
          aria-label="Send message to Antigravity"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
