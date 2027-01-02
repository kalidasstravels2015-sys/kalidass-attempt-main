import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  X,
  Send,
  Loader2,
  Phone,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';

const QUICK_CHIPS = [
  'Chennai to Tirupati 1-day fare (Ertiga)',
  'Chennai to Pondicherry 1-day Sedan',
  '12-Seater Tempo Traveller 2-day Kumbakonam',
  'What is the booking advance & refund policy?',
];

export default function AntigravityCustomerModal({
  phone = '918939539211',
  displayPhone = '+91 89395 39211',
}) {
  const dialogRef = useRef(null);
  const threadEndRef = useRef(null);
  const inputRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const sendMessage = async (text) => {
    const clean = String(text || '').trim();
    if (!clean || loading) return;

    setError('');
    setMessages((prev) => [...prev, { role: 'user', content: clean }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/antigravity/customer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          conversationId,
          pageContext:
            typeof window !== 'undefined'
              ? { path: window.location.pathname }
              : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.detail || data.error || 'Assistant temporarily unavailable.');
      }
      if (data.conversationId) setConversationId(data.conversationId);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.reply || 'How else can I help you?' },
      ]);
    } catch (err) {
      setError(
        err?.message ||
          `Unable to connect right now. Call or WhatsApp ${displayPhone} for instant fares.`
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const openModal = (initialQuery) => {
      setIsOpen(true);
      const dlg = dialogRef.current;
      if (dlg && !dlg.open) {
        dlg.showModal();
      }
      if (typeof initialQuery === 'string' && initialQuery.trim()) {
        sendMessage(initialQuery.trim());
      } else {
        setTimeout(() => inputRef.current?.focus(), 100);
      }
    };
    const closeModal = () => {
      setIsOpen(false);
      const dlg = dialogRef.current;
      if (dlg && dlg.open) dlg.close();
    };
    window.openAntigravityChat = openModal;
    window.closeAntigravityChat = closeModal;
    return () => {
      delete window.openAntigravityChat;
      delete window.closeAntigravityChat;
    };
  });

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleClose = () => {
    setIsOpen(false);
    const dlg = dialogRef.current;
    if (dlg && dlg.open) dlg.close();
  };

  return (
    <dialog
      ref={dialogRef}
      data-hide-contact-dock="true"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) handleClose();
      }}
      className="fixed inset-0 m-auto w-[min(96vw,480px)] h-[min(86dvh,640px)] p-0 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-xs overflow-hidden"
      aria-label="Kalidass Travels Antigravity Fare Assistant"
    >
      {isOpen && (
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-950 text-[#0B57D0] dark:text-blue-300 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold truncate">Kalidass Fare Assistant</h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Powered by Google Antigravity • Live Google Routes Fares
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setConversationId(null);
                    setError('');
                  }}
                  className="p-2 rounded-full text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
                  aria-label="Reset chat"
                  title="New conversation"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="p-2 rounded-full text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
                aria-label="Close assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Thread */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="py-4 space-y-3">
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Ask for any Chennai outstation cab, temple tour, or Tempo Traveller fare estimate:
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendMessage(chip)}
                      className="text-left px-3 py-2 rounded-xl text-xs font-medium bg-blue-50/70 dark:bg-slate-800 text-blue-900 dark:text-blue-200 border border-blue-200/70 dark:border-slate-700 hover:bg-blue-100/80 dark:hover:bg-slate-700 transition cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-wrap break-words ${
                    m.role === 'user'
                      ? 'bg-[#0B57D0] text-white rounded-br-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B57D0]" />
                  <span>Checking live route &amp; fare…</span>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p>{error}</p>
                  <a
                    href={`tel:+${phone}`}
                    className="inline-flex items-center gap-1 mt-1.5 font-bold text-[#0B57D0] dark:text-blue-300 underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call {displayPhone}
                  </a>
                </div>
              </div>
            )}

            <div ref={threadEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask route, vehicle, or fare…"
              className="flex-1 min-h-[44px] px-3.5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#0B57D0] hover:bg-[#0842A0] text-white inline-flex items-center justify-center disabled:opacity-40 transition cursor-pointer shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </dialog>
  );
}
