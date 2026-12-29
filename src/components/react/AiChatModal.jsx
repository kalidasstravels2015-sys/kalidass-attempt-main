import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Plus,
  Send,
  Square,
  RotateCcw,
  Mic,
  MicOff,
  Paperclip,
  Phone,
  Sparkles,
  ArrowUpRight,
  Users,
  Briefcase,
  Copy,
  Check,
  Upload,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import GeminiIcon from './GeminiIcon.jsx';
import WhatsAppIcon from './WhatsAppIcon.jsx';
import { buildWhatsAppUrl, WHATSAPP_CONFIG } from '../../utils/whatsapp';

const STORAGE_KEY = 'kt_gemini_chat_v2';

function getPageAwareStarterChips(pathname = '') {
  const p = String(pathname || '').toLowerCase();
  if (p.includes('airport')) {
    return [
      { label: 'Airport to Velachery / OMR fare', query: 'What is the Chennai Airport (MAA) taxi fare to Velachery and OMR in Sedan and Ertiga?' },
      { label: 'Airport to Vellore / Pondicherry', query: 'What are the direct Chennai Airport to Vellore CMC and Pondicherry taxi fares?' },
      { label: 'How does MLCP airport pickup work?', query: 'How does Chennai Airport T1/T2/T4 pickup and AAI MLCP parking work?' },
      { label: 'Sedan vs Ertiga for 4 pax + bags', query: 'We are 4 passengers with 4 large suitcases at Chennai Airport. Sedan or Ertiga?' },
    ];
  }
  if (p.includes('tirupati')) {
    return [
      { label: '1-Day vs 2-Day Tirupati rates', query: 'Compare Chennai to Tirupati 1-day and 2-day package fares for Sedan, Ertiga, and Innova.' },
      { label: 'What is included in 1-day package?', query: 'What is included in the 1-day Chennai to Tirupati package (tolls, AP permit, hill climb)?' },
      { label: 'Ertiga vs Innova Crysta for 6 pax', query: 'Compare Maruti Ertiga vs Innova Crysta for 6 passengers going to Tirupati.' },
      { label: 'Advance & 6-hour refund rule', query: 'Explain the ₹500 booking advance and 6-hour cancellation refund policy.' },
    ];
  }
  if (p.includes('tempo') || p.includes('urbania') || p.includes('bus')) {
    return [
      { label: '12S vs 14S vs 17S Tempo rates', query: 'Compare per-km rates, min km/day, and driver bata for 12, 14, and 17-seater Tempo Traveller.' },
      { label: '2-day outstation trip for 14 pax', query: 'Quote a 2-day outstation trip from Chennai for 14 passengers in a Tempo Traveller.' },
      { label: 'Force Urbania VIP rates', query: 'What are the Force Urbania 16+1 VIP outstation and local Chennai rental rates?' },
      { label: 'Hill station & state permit rules', query: 'How are hill station ghat charges and interstate permits billed for Tempo Traveller?' },
    ];
  }
  if (p.includes('acting-driver')) {
    return [
      { label: '4hr & 8hr Chennai acting driver', query: 'What are the 4-hour and 8-hour Chennai city acting driver rates?' },
      { label: 'Outstation acting driver per day', query: 'What is the daily rate for an outstation acting driver for my personal car?' },
      { label: 'One-way car drop charges', query: 'What are the one-way car relocation acting driver charges from Chennai to Bangalore or Pondicherry?' },
      { label: 'Night driving & driver stay rules', query: 'Explain night driving charges and driver stay rules for outstation acting drivers.' },
    ];
  }
  return [
    {
      label: 'Tirupati 1-day or 2-day package',
      query: 'How much for Chennai to Tirupati 1-day and 2-day package in Sedan and Ertiga?',
    },
    {
      label: 'Navagraha 9 temples 2-day route',
      query: 'Plan a 2-day Kumbakonam 9 Navagraha temples cab itinerary from Chennai with fares',
    },
    {
      label: 'Multi-stop outstation trip fare',
      query: 'We are planning a 3-day outstation trip to multiple places. Show Sedan, Ertiga, and Innova Crysta fares.',
    },
    {
      label: 'Chennai Airport (MAA) pickup / drop',
      query: 'What are the Chennai Airport (MAA) taxi fares to city hubs and outstation?',
    },
  ];
}

function parseItineraryBlock(rawText) {
  if (!rawText) return { cleanText: '', itinerary: null };
  let itinerary = null;
  const cleanText = rawText
    .replace(/:::ITINERARY_PLAN:::([\s\S]*?)(?::::END_ITINERARY_PLAN:::|$)/g, (_, jsonStr) => {
      try {
        const trimmed = jsonStr.trim();
        const start = trimmed.indexOf('{');
        const end = trimmed.lastIndexOf('}');
        if (start !== -1 && end > start) {
          itinerary = JSON.parse(trimmed.slice(start, end + 1));
        }
      } catch (_) {}
      return '';
    })
    .trim();

  return { cleanText, itinerary };
}

function isStandaloneCanonicalQuote(text = '') {
  const s = String(text || '').trim();
  return (
    !s.includes('```') &&
    (s.startsWith('*KALIDASS TRAVELS — QUOTATION*') ||
      s.startsWith('*KALIDASS TRAVELS*') ||
      s.includes('*KALIDASS TRAVELS — QUOTATION*'))
  );
}

function renderInlineMarkdown(text) {
  if (!text) return null;
  const parts = [];
  // Match **bold**, single-asterisk *bold* (WhatsApp style), or [label](url)
  const tokenRegex = /(\*\*[^*]+\*\*|\*(?!\s)[^*\n]+?(?<!\s)\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(
        <strong key={key++} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(1, -1)}
        </strong>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        const isSafe = href.startsWith('/') || href.startsWith('https://') || href.startsWith('tel:');
        if (isSafe) {
          parts.push(
            <a
              key={key++}
              href={href}
              className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400 hover:underline font-semibold"
            >
              <span>{label}</span>
              <ArrowUpRight className="w-3 h-3 shrink-0" />
            </a>
          );
        } else {
          parts.push(label);
        }
      }
    }
    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

function CopyableQuoteBlock({ code }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard
        .writeText(code)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
        .catch(() => {});
    }
  };

  return (
    <div className="my-1.5 rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1A1C1E] overflow-hidden shadow-2xs">
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-100/90 dark:bg-white/5 border-b border-slate-200/80 dark:border-white/10">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          Verified Quote
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/20 transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy Quote'}</span>
        </button>
      </div>
      <pre className="p-3.5 text-[12.5px] leading-relaxed font-mono whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200 overflow-x-auto select-all">
        {code}
      </pre>
      <div className="px-3.5 pb-3.5 pt-1">
        <a
          href={buildWhatsAppUrl(code)}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#006D3B] hover:bg-[#00532B] text-white text-xs font-bold transition-colors"
        >
          <WhatsAppIcon variant="white" className="w-4 h-4 shrink-0" />
          <span>Book This Quote on WhatsApp</span>
        </a>
      </div>
    </div>
  );
}

function FormattedLines({ text }) {
  if (!text) return null;
  const lines = text.split('\n');

  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-200 break-words [overflow-wrap:anywhere]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith('•') || line.startsWith('- ') || line.startsWith('* ')) {
          const content = line.replace(/^[•\-\*]\s*/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1 min-w-0">
              <span className="text-blue-600 dark:text-blue-400 font-bold mt-0.5 shrink-0">•</span>
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{renderInlineMarkdown(content)}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="break-words [overflow-wrap:anywhere]">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}

function FormattedReply({ text }) {
  if (!text) return null;

  // Auto-render canonical Google Routes Pricing Core quotations in the rich CopyableQuoteBlock
  if (isStandaloneCanonicalQuote(text)) {
    return <CopyableQuoteBlock code={text.trim()} />;
  }

  const segments = text.split(/```(?:text)?\n?([\s\S]*?)```/g);
  if (segments.length === 1) {
    return <FormattedLines text={text} />;
  }

  return (
    <div className="space-y-2">
      {segments.map((segment, idx) => {
        const trimmed = segment.trim();
        if (!trimmed) return null;
        if (idx % 2 === 1) {
          return <CopyableQuoteBlock key={idx} code={trimmed} />;
        }
        return <FormattedLines key={idx} text={trimmed} />;
      })}
    </div>
  );
}

function InteractiveItineraryCard({ data }) {
  const vehicles = Array.isArray(data?.vehicles) ? data.vehicles : [];
  const schedule = Array.isArray(data?.schedule) ? data.schedule : [];
  const [selectedVehicleIdx, setSelectedVehicleIdx] = useState(0);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);

  if (vehicles.length === 0 && schedule.length === 0) return null;

  const activeVehicle = vehicles[selectedVehicleIdx] || vehicles[0];
  const activeDay = schedule[selectedDayIdx] || schedule[0];

  const waMessage = activeVehicle
    ? `Hi Kalidass Travels, I want to book: ${data.title || 'Custom Trip'} (${data.days || schedule.length || 1} Days, ~${data.totalKm || ''} km) in ${activeVehicle.name} (Est. ₹${Number(activeVehicle.fare || 0).toLocaleString('en-IN')}).`
    : `Hi Kalidass Travels, I want to book: ${data.title || 'Custom Trip'}.`;

  return (
    <div className="mt-3 rounded-2xl bg-white dark:bg-[#1E1F20] border border-slate-200/90 dark:border-white/10 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-slate-50/80 dark:bg-white/5 border-b border-slate-200/70 dark:border-white/10">
        <div className="text-xs font-bold text-slate-900 dark:text-white">
          {data.title || 'Custom Trip Plan'}
        </div>
        {data.circuit && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {data.circuit} {data.totalKm ? `• ~${Number(data.totalKm).toLocaleString('en-IN')} km` : ''}
          </div>
        )}
      </div>

      {/* Vehicle Switcher */}
      {vehicles.length > 0 && (
        <div className="p-3 border-b border-slate-200/70 dark:border-white/10 space-y-2.5">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {vehicles.map((v, idx) => (
              <button
                key={v.id || idx}
                type="button"
                onClick={() => setSelectedVehicleIdx(idx)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                  idx === selectedVehicleIdx
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-blue-300'
                }`}
              >
                {v.name}
              </button>
            ))}
          </div>

          {activeVehicle && (
            <div className="flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-white/5 rounded-xl px-3 py-2">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" /> {activeVehicle.pax || '4+1'}
                  </span>
                  {activeVehicle.luggage && (
                    <span className="inline-flex items-center gap-1 truncate">
                      <Briefcase className="w-3 h-3" /> {activeVehicle.luggage}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeVehicle.perKm || ''}{' '}
                  {activeVehicle.bata ? `• Bata ₹${Number(activeVehicle.bata).toLocaleString('en-IN')}` : ''}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  ₹{Number(activeVehicle.fare || 0).toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Est. Total</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Day Tabs */}
      {schedule.length > 0 && (
        <div className="p-3 space-y-2">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {schedule.map((d, idx) => (
              <button
                key={d.day || idx}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  idx === selectedDayIdx
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15'
                }`}
              >
                Day {d.day || idx + 1}
              </button>
            ))}
          </div>

          {activeDay && (
            <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
              {activeDay.title && <div className="font-bold text-slate-900 dark:text-white">{activeDay.title}</div>}
              {activeDay.route && <div className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">{activeDay.route}</div>}
              {activeDay.morning && (
                <div>
                  <span className="font-semibold">Morning:</span> {activeDay.morning}
                </div>
              )}
              {activeDay.afternoon && (
                <div>
                  <span className="font-semibold">Afternoon:</span> {activeDay.afternoon}
                </div>
              )}
              {activeDay.evening && (
                <div>
                  <span className="font-semibold">Evening:</span> {activeDay.evening}
                </div>
              )}
              {(activeDay.stay || activeDay.nightHalt) && (
                <div>
                  <span className="font-semibold">Stay:</span> {activeDay.stay || activeDay.nightHalt}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Book CTA */}
      <div className="px-3 pb-3">
        <a
          href={buildWhatsAppUrl(waMessage)}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#006D3B] hover:bg-[#00532B] text-white text-xs font-bold transition-colors"
        >
          <WhatsAppIcon variant="white" className="w-4 h-4 shrink-0" />
          <span>Book This Plan on WhatsApp</span>
        </a>
      </div>
    </div>
  );
}

export default function AiChatModal({
  phone = `+${WHATSAPP_CONFIG.phone}`,
  displayPhone = String(WHATSAPP_CONFIG.formattedPhone),
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('Checking live route & verified fares…');
  const [attachments, setAttachments] = useState([]);
  const [isListening, setIsListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [starterChips, setStarterChips] = useState(() => getPageAwareStarterChips(''));

  const threadEndRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const abortControllerRef = useRef(null);
  const dragCounterRef = useRef(0);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Restore session history, page-aware chips, & check voice support on mount
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setMessages(parsed);
      }
    } catch (_) {}

    setStarterChips(getPageAwareStarterChips(window.location.pathname));
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    setVoiceSupported(Boolean(SR));

    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Persist history (omit base64 blobs from sessionStorage to avoid quota overflow)
  useEffect(() => {
    try {
      const compact = messages.map((m) => ({
        role: m.role,
        content: m.content,
        followups: m.followups,
        isError: m.isError,
        retryPrompt: m.retryPrompt,
        attachmentNames: Array.isArray(m.attachments)
          ? m.attachments.map((a) => a.name).filter(Boolean)
          : m.attachmentNames,
      }));
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(compact.slice(-24)));
    } catch (_) {}
  }, [messages]);

  // Auto-scroll on new messages
  useEffect(() => {
    if (isOpen) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  // Lock body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      if (window.innerWidth >= 640) {
        setTimeout(() => inputRef.current?.focus(), 60);
      }
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const sendMessage = useCallback(
    async (overrideText, retryOptions = null) => {
      const text = (typeof overrideText === 'string' ? overrideText : input).trim();
      const filesToSend = retryOptions?.attachments ? [...retryOptions.attachments] : [...attachments];
      if (!text && filesToSend.length === 0) return;
      if (isLoading) return;

      const userMsg = {
        role: 'user',
        content:
          text ||
          'Read this screenshot/attachment and give me a verified Kalidass Travels fare quote.',
        attachments: filesToSend.length > 0 ? filesToSend : undefined,
      };

      const baseHistory = retryOptions?.baseHistory ? retryOptions.baseHistory : messagesRef.current;
      const nextHistory = retryOptions ? baseHistory : [...baseHistory, userMsg];
      setMessages(nextHistory);
      if (typeof overrideText !== 'string' && !retryOptions) {
        setInput('');
        if (inputRef.current) inputRef.current.style.height = 'auto';
      }
      if (!retryOptions) setAttachments([]);

      setLoadingStatus(
        filesToSend.length > 0
          ? `Reading ${filesToSend.length} attachment${filesToSend.length > 1 ? 's' : ''} & checking rates…`
          : 'Checking live route & verified fares…'
      );
      setIsLoading(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const apiMessages = nextHistory.map((m) => ({
          role: m.role,
          content: m.content,
          attachments: m.attachments,
        }));

        const activeEngineContext =
          typeof window !== 'undefined' && window.__KT_ACTIVE_QUOTE_CONTEXT__
            ? window.__KT_ACTIVE_QUOTE_CONTEXT__
            : null;

        const res = await fetch('/api/ai-chat', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: apiMessages,
            sourcePage: window.location.pathname,
            pageContext: {
              pathname: window.location.pathname,
              title: document.title,
              ...(activeEngineContext || {}),
            },
          }),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();
        const replyText =
          data?.reply ||
          'Please call our 24/7 Helpline at +91 89395 39211 for instant assistance.';
        const rawFollowups = Array.isArray(data?.followups) ? data.followups : [];
        const followups =
          rawFollowups.length > 0
            ? rawFollowups
            : isStandaloneCanonicalQuote(replyText)
              ? ['Compare Innova Crysta', 'Make it 2 days', 'What is included & excluded?']
              : [];

        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: replyText,
            followups,
          },
        ]);
      } catch (err) {
        if (err?.name === 'AbortError') {
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              isError: true,
              retryPrompt: text,
              retryAttachments: filesToSend,
              content: 'Stopped generating response.',
            },
          ]);
        } else {
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              isError: true,
              retryPrompt: text,
              retryAttachments: filesToSend,
              content: 'Connection issue — please try again or call our 24/7 Helpline at **+91 89395 39211**.',
              followups: ['Tirupati 1-day package', 'Chennai Airport taxi fares'],
            },
          ]);
        }
      } finally {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    },
    [input, attachments, isLoading]
  );

  const handleRetry = (errIdx, errMsg) => {
    const trimmed = messages.slice(0, errIdx);
    sendMessage(errMsg.retryPrompt || '', {
      baseHistory: trimmed,
      attachments: errMsg.retryAttachments || [],
    });
  };

  const openModal = useCallback(
    (initialQuery) => {
      setIsOpen(true);
      if (initialQuery && typeof initialQuery === 'string' && initialQuery.trim()) {
        const q =
          initialQuery === 'multiple places'
            ? 'We are going to multiple places. How do you calculate the outstation car cost for 2 or 3 days?'
            : initialQuery.trim();
        setTimeout(() => {
          sendMessage(q);
        }, 80);
      }
    },
    [sendMessage]
  );

  const closeModal = useCallback(() => {
    if (recognitionRef.current && isListening) {
      try {
        recognitionRef.current.stop();
      } catch (_) {}
      setIsListening(false);
    }
    setIsOpen(false);
  }, [isListening]);

  // Register global triggers & keyboard shortcuts
  useEffect(() => {
    window.openAiFareModal = openModal;
    window.openTripPlanModal = openModal;
    window.closeAiFareModal = closeModal;
    window.toggleAiFareModal = () => setIsOpen((prev) => !prev);

    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isOpen) {
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    // Handle ?ask= query parameter once
    const params = new URLSearchParams(window.location.search);
    const askParam = params.get('ask');
    if (askParam && askParam.trim()) {
      openModal(askParam.trim());
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openModal, closeModal, isOpen]);

  const handleNewChat = () => {
    stopGeneration();
    setMessages([]);
    setAttachments([]);
    setInput('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    inputRef.current?.focus();
  };

  const compressImageToDataUrl = (file) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        if (!file.type?.startsWith('image/')) {
          resolve({ data: rawUrl, mimeType: file.type || 'application/octet-stream' });
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 1600;
          let { width, height } = img;
          if (width <= maxDim && height <= maxDim && file.size <= 1.5 * 1024 * 1024) {
            resolve({ data: rawUrl, mimeType: file.type || 'image/jpeg' });
            return;
          }
          const scale = Math.min(1, maxDim / Math.max(width, height));
          width = Math.round(width * scale);
          height = Math.round(height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ data: rawUrl, mimeType: file.type || 'image/jpeg' });
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.85);
          resolve({ data: compressed, mimeType: 'image/jpeg' });
        };
        img.onerror = () => resolve({ data: rawUrl, mimeType: file.type || 'image/jpeg' });
        img.src = rawUrl;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

  const processFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList || []).slice(0, 3);
    for (const file of files) {
      if (!file) continue;
      const isImg = file.type?.startsWith('image/');
      const isPdf = file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
      if (!isImg && !isPdf) continue;
      if (isPdf && file.size > 8 * 1024 * 1024) continue;
      const processed = await compressImageToDataUrl(file);
      if (!processed || !processed.data) continue;
      setAttachments((prev) => [
        ...prev.slice(-2),
        {
          name: file.name || `screenshot-${Date.now()}.jpg`,
          mimeType: processed.mimeType,
          data: processed.data,
          size: file.size,
        },
      ]);
    }
  }, []);

  const handleFileChange = (e) => {
    processFiles(e.target.files);
    e.target.value = '';
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.startsWith('image/')) {
        const f = items[i].getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      processFiles(imageFiles);
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    if (e.dataTransfer?.types?.includes('Files')) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      processFiles(e.dataTransfer.files);
    }
  };

  const toggleVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SR();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        sendMessage(transcript.trim());
      }
    };
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  if (!isOpen) return null;

  return (
    <div
      id="ai-fare-modal"
      data-hide-contact-dock="true"
      className="fixed inset-0 z-[100] flex flex-col justify-end sm:justify-start items-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div
        id="ai-modal-box"
        className="relative w-full sm:w-[440px] md:w-[470px] h-[90dvh] sm:h-full flex flex-col bg-white dark:bg-[#131314] text-slate-900 dark:text-[#E3E3E3] rounded-t-3xl sm:rounded-none sm:rounded-l-3xl shadow-2xl overflow-hidden border-t sm:border-t-0 sm:border-l border-slate-200/80 dark:border-white/10"
        onPaste={handlePaste}
        onDragEnter={handleDragEnter}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {/* Drag-and-Drop Visual Overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-50 bg-blue-600/15 backdrop-blur-xs border-2 border-dashed border-blue-500 flex flex-col items-center justify-center p-6 pointer-events-none">
            <div className="bg-white dark:bg-[#1E1F20] px-5 py-4 rounded-2xl shadow-xl border border-blue-500/40 text-center max-w-xs">
              <Upload className="w-6 h-6 mx-auto mb-1.5 text-blue-600 dark:text-blue-400" />
              <div className="font-bold text-sm text-slate-900 dark:text-white">
                Drop Ticket or Screenshot
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Attach flight/train PDFs or trip screenshots for an instant fare quote
              </div>
            </div>
          </div>
        )}

        {/* Minimal Gemini Top Bar */}
        <header className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#131314]/95 shrink-0">
          <div className="flex items-center gap-2.5">
            <GeminiIcon className="w-5 h-5 shrink-0" ariaHidden={true} />
            <h2 id="ai-modal-title" className="font-bold text-sm sm:text-base tracking-tight">
              Ask Gemini AI
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                title="Start new chat"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
            )}

            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#006D3B] hover:bg-[#00532B] text-white text-xs font-semibold transition-colors"
              title={`Call ${displayPhone}`}
            >
              <Phone className="w-3 h-3" />
              <span className="hidden sm:inline">{displayPhone}</span>
              <span className="sm:hidden">Call</span>
            </a>

            <button
              type="button"
              onClick={closeModal}
              className="p-1.5 rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close AI Assistant"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Chat Thread */}
        <main
          id="ai-chat-thread"
          className="flex-1 overflow-y-auto px-4 py-5 space-y-4 bg-slate-50/40 dark:bg-[#131314]"
        >
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-2 py-6">
              <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#1E1F20] border border-slate-200/80 dark:border-white/10 shadow-sm flex items-center justify-center mb-4">
                <GeminiIcon className="w-7 h-7" ariaHidden={true} />
              </div>
              <h3 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white mb-1">
                Where are we travelling?
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xs mb-6">
                Plan routes, compare cabs, and get verified Kalidass Travels fares.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 max-w-sm">
                {starterChips.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendMessage(chip.query)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium bg-white dark:bg-[#1E1F20] hover:bg-blue-50/60 dark:hover:bg-white/10 border border-slate-200/90 dark:border-white/10 hover:border-blue-300 text-slate-700 dark:text-slate-200 shadow-2xs transition-all cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>{chip.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLastAssistant = !isUser && idx === messages.length - 1;
                const { cleanText, itinerary } = isUser
                  ? { cleanText: msg.content, itinerary: null }
                  : parseItineraryBlock(msg.content);

                const hasQuoteCard =
                  !isUser &&
                  !msg.isError &&
                  (cleanText.includes('```') || isStandaloneCanonicalQuote(cleanText) || Boolean(itinerary));
                const showQuickWhatsApp =
                  isLastAssistant &&
                  !isLoading &&
                  !msg.isError &&
                  !hasQuoteCard &&
                  cleanText.includes('₹');

                const lastUserBeforeThis =
                  idx > 0 && messages[idx - 1]?.role === 'user' ? messages[idx - 1].content : '';

                return (
                  <div key={idx} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    {isUser ? (
                      <div className="max-w-[85%] flex flex-col items-end gap-1.5">
                        {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {msg.attachments.map((att, aIdx) =>
                              att.mimeType?.startsWith('image/') && att.data ? (
                                <img
                                  key={aIdx}
                                  src={att.data}
                                  alt={att.name || 'Screenshot'}
                                  className="max-h-36 max-w-[220px] rounded-xl border border-slate-200 dark:border-white/15 object-cover shadow-xs"
                                />
                              ) : (
                                <span
                                  key={aIdx}
                                  className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-white/15 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                                >
                                  {att.name || 'Attachment'}
                                </span>
                              )
                            )}
                          </div>
                        )}
                        {!msg.attachments && Array.isArray(msg.attachmentNames) && msg.attachmentNames.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1">
                            {msg.attachmentNames.map((name, aIdx) => (
                              <span
                                key={aIdx}
                                className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-white/15 text-[10.5px] font-medium text-slate-600 dark:text-slate-300"
                              >
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="px-3.5 py-2.5 rounded-2xl rounded-br-sm bg-[#0B57D0] text-white text-[13.5px] leading-relaxed shadow-xs whitespace-pre-wrap">
                          {msg.content}
                        </div>
                      </div>
                    ) : msg.isError ? (
                      <div className="w-full flex items-start gap-2.5">
                        <div className="w-6 h-6 rounded-full bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 flex items-center justify-center shrink-0 mt-0.5">
                          <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                        </div>
                        <div className="flex-1 min-w-0 p-3 rounded-2xl bg-white dark:bg-[#1E1F20] border border-red-200/80 dark:border-red-900/60 space-y-2">
                          <FormattedLines text={cleanText} />
                          <button
                            type="button"
                            onClick={() => handleRetry(idx, msg)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Try Again</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full flex items-start gap-2.5">
                        <div className="w-6 h-6 rounded-full bg-white dark:bg-[#1E1F20] border border-slate-200/80 dark:border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                          <GeminiIcon className="w-3.5 h-3.5" ariaHidden={true} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <FormattedReply text={cleanText} />
                          {itinerary && <InteractiveItineraryCard data={itinerary} />}

                          {isLastAssistant && !isLoading && (showQuickWhatsApp || (Array.isArray(msg.followups) && msg.followups.length > 0)) && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {showQuickWhatsApp && (
                                <a
                                  href={buildWhatsAppUrl(
                                    `Hi Kalidass Travels, I want to book / confirm this trip: ${lastUserBeforeThis || 'Cab enquiry from website AI'}`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-bold bg-[#006D3B] hover:bg-[#00532B] text-white transition-colors"
                                >
                                  <WhatsAppIcon variant="white" className="w-3.5 h-3.5 shrink-0" />
                                  <span>Book on WhatsApp</span>
                                </a>
                              )}
                              {Array.isArray(msg.followups) &&
                                msg.followups.map((f, fIdx) => (
                                  <button
                                    key={fIdx}
                                    type="button"
                                    onClick={() => sendMessage(f)}
                                    className="px-3 py-1.5 rounded-full text-[11.5px] font-medium bg-white dark:bg-[#1E1F20] hover:bg-blue-50/70 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 hover:border-blue-300 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                  >
                                    {f}
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {isLoading && (
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-white dark:bg-[#1E1F20] border border-slate-200/80 dark:border-white/10 flex items-center justify-center shrink-0">
                    <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin" />
                  </div>
                  <div className="px-3.5 py-2 rounded-2xl bg-white dark:bg-[#1E1F20] border border-slate-200/70 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {loadingStatus}
                  </div>
                </div>
              )}
              <div ref={threadEndRef} />
            </>
          )}
        </main>

        {/* Clean Gemini Bottom Composer */}
        <footer className="p-3 bg-white dark:bg-[#131314] border-t border-slate-200/80 dark:border-white/10 shrink-0">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">
              {attachments.map((att, idx) => (
                <div
                  key={idx}
                  className="relative inline-flex items-center gap-1.5 px-2 py-1 rounded-xl text-[11px] font-medium bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10"
                >
                  {att.mimeType?.startsWith('image/') && att.data && (
                    <img
                      src={att.data}
                      alt={att.name}
                      className="w-8 h-8 rounded-lg object-cover shrink-0"
                    />
                  )}
                  <span className="truncate max-w-[130px]">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    className="ml-0.5 px-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer font-bold"
                    aria-label="Remove attachment"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-1.5 bg-slate-100/90 dark:bg-[#1E1F20] border border-slate-200/80 dark:border-white/10 rounded-3xl px-2.5 py-1.5 focus-within:border-blue-500/70 focus-within:bg-white dark:focus-within:bg-[#1E1F20] transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 rounded-full text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              title="Attach flight ticket, itinerary, or image"
              aria-label="Attach file"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <textarea
              id="ai-user-input"
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 110)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Ask fares, paste screenshot, or attach ticket…"
              className="flex-1 bg-transparent border-0 resize-none py-2 text-[13.5px] text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none max-h-[110px]"
            />

            {voiceSupported && (
              <button
                type="button"
                onClick={toggleVoice}
                className={`p-2 rounded-full transition-colors cursor-pointer shrink-0 ${
                  isListening
                    ? 'bg-blue-600 text-white animate-pulse'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10'
                }`}
                title={isListening ? 'Stop listening' : 'Speak your trip query'}
                aria-label="Voice input"
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}

            {isLoading ? (
              <button
                id="ai-stop-btn"
                type="button"
                onClick={stopGeneration}
                className="p-2 rounded-full bg-slate-200 hover:bg-slate-300 dark:bg-white/15 dark:hover:bg-white/25 text-slate-800 dark:text-white transition-all cursor-pointer shrink-0"
                aria-label="Stop generating"
                title="Stop generating"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                id="ai-send-btn"
                type="button"
                onClick={() => sendMessage()}
                disabled={!input.trim() && attachments.length === 0}
                className="p-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] disabled:opacity-40 text-white transition-all cursor-pointer shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
