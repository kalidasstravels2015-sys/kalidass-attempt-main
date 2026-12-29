// src/components/admin/MobileDispatchCopilot.jsx
// Streamlined M3 Operations & Vision Co-Pilot for Kalidass Travels
// Features: SSE live tool-step streaming, Margin & COGS audit panel, multi-thread history,
// client-side photo compression, Abort/Retry, and canonical WhatsApp Quote cards.

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Paperclip,
  ClipboardPaste,
  Mic,
  Send,
  Square,
  RotateCcw,
  Copy,
  Check,
  MessageCircle,
  ArrowUpRight,
  ShieldCheck,
  ChevronDown,
  AlertTriangle,
  ExternalLink,
  History,
  Plus,
  Trash2,
  X,
  FileText,
  TrendingUp,
  Upload,
  MapPin,
  Calculator,
  Loader2,
} from 'lucide-react';
import { cleanWhatsAppText } from '../../utils/cleanWhatsAppText';

const LEGACY_STORAGE_KEY = 'kt_admin_copilot_thread_v2';
const THREADS_STORAGE_KEY = 'kt_admin_copilot_threads_v3';
const QUOTE_SEQ_STORAGE_KEY = 'kt_admin_copilot_quote_seq_v1';
const MAX_SAVED_THREADS = 10;
const MAX_MESSAGES_PER_THREAD = 30;
const MAX_ATTACHMENTS = 8;
const MAX_PDF_BYTES = 8 * 1024 * 1024;
const IMAGE_COMPRESS_THRESHOLD_BYTES = 350 * 1024;
const IMAGE_MAX_DIMENSION = 1600;

const TOOL_LABELS = {
  compute_route_and_tolls: 'Google Routes + NHAI Tolls',
  calculate_verified_quote: 'Verified Quote Core',
  check_state_permit: 'Parivahan Permits',
  calculate_trip_margin: 'Margin & COGS Audit',
  lookup_tariff_and_packages: 'Master Tariff SSOT',
  lookup_dispatch_data: 'Live Dispatch DB',
  web_search: 'Live Web Search',
};

const MODEL_LABELS = {
  'gemini-4-neon': 'Gemini 4 Neon',
  'gemini-3.8-flash': 'Gemini 3.8 Flash',
  'gemini-3.5-flash': 'Gemini 3.5 Flash',
  'gemini-2.5-pro': 'Gemini 2.5 Pro',
  'gemini-2.5-flash': 'Gemini 2.5 Flash',
  google_routes_pricing_core: 'Google Routes Core',
  local_fallback: 'Offline Rate Card',
};

function createEmptyThread() {
  return {
    id: `th-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Dispatch Chat',
    updatedAt: Date.now(),
    messages: [],
  };
}

function deriveThreadTitle(messages = []) {
  const firstUser = messages.find((m) => m.role === 'user' && m.content);
  if (!firstUser) return 'New Dispatch Chat';
  const cleaned = String(firstUser.content).replace(/\s+/g, ' ').trim();
  return cleaned.length > 42 ? `${cleaned.slice(0, 42)}…` : cleaned;
}

function getNextClientQuoteSeq() {
  if (typeof window === 'undefined') return 1;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const raw = window.localStorage?.getItem(QUOTE_SEQ_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const nextSeq = parsed?.date === today ? (Number(parsed.seq) || 0) + 1 : 1;
    window.localStorage?.setItem(QUOTE_SEQ_STORAGE_KEY, JSON.stringify({ date: today, seq: nextSeq }));
    return nextSeq;
  } catch (_) {
    return 1;
  }
}

function isCanonicalWhatsAppBlock(text = '') {
  const s = String(text || '');
  return (
    s.includes('*KALIDASS TRAVELS — QUOTATION*') ||
    s.includes('*KALIDASS TRAVELS — DUTY SLIP*') ||
    s.includes('*KALIDASS TRAVELS — BOOKING CONFIRMED*') ||
    s.includes('*KALIDASS TRAVELS — RATE SUMMARY*')
  );
}

function getCanonicalBlockTitle(text = '') {
  if (text.includes('DUTY SLIP')) return 'Chauffeur Duty Slip';
  if (text.includes('BOOKING CONFIRMED')) return 'Booking Confirmation';
  if (text.includes('RATE SUMMARY')) return 'Rate Summary';
  return 'WhatsApp Quotation';
}

function compressImageDataUrl(dataUrl, originalName, originalSize) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || originalSize <= IMAGE_COMPRESS_THRESHOLD_BYTES) {
      resolve({
        dataUrl,
        base64: dataUrl.split(',')[1] || '',
        mimeType: dataUrl.match(/^data:([^;]+);/)?.[1] || 'image/jpeg',
        size: originalSize,
        compressed: false,
      });
      return;
    }

    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > IMAGE_MAX_DIMENSION || height > IMAGE_MAX_DIMENSION) {
          const scale = IMAGE_MAX_DIMENSION / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl,
            base64: dataUrl.split(',')[1] || '',
            mimeType: 'image/jpeg',
            size: originalSize,
            compressed: false,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = compressedUrl.split(',')[1] || '';
        const approxBytes = Math.round((base64.length * 3) / 4);
        if (approxBytes < originalSize) {
          resolve({
            dataUrl: compressedUrl,
            base64,
            mimeType: 'image/jpeg',
            size: approxBytes,
            compressed: true,
          });
        } else {
          resolve({
            dataUrl,
            base64: dataUrl.split(',')[1] || '',
            mimeType: dataUrl.match(/^data:([^;]+);/)?.[1] || 'image/jpeg',
            size: originalSize,
            compressed: false,
          });
        }
      } catch (_) {
        resolve({
          dataUrl,
          base64: dataUrl.split(',')[1] || '',
          mimeType: 'image/jpeg',
          size: originalSize,
          compressed: false,
        });
      }
    };
    img.onerror = () => {
      resolve({
        dataUrl,
        base64: dataUrl.split(',')[1] || '',
        mimeType: 'image/jpeg',
        size: originalSize,
        compressed: false,
      });
    };
    img.src = dataUrl;
  });
}

function formatRelativeTime(ts) {
  if (!ts) return '';
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function MobileDispatchCopilot({ onPushToDispatch = null } = {}) {
  const [threads, setThreads] = useState(() => [createEmptyThread()]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [progressSteps, setProgressSteps] = useState([]);
  const [pendingAttachmentCount, setPendingAttachmentCount] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [notice, setNotice] = useState('');

  // Multiple attachments: array of { id, name, size, mimeType, isPdf, dataUrl, base64, compressed }
  const [attachments, setAttachments] = useState([]);
  const [isDragging, setIsDragging] = useState(false);

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragCounterRef = useRef(0);
  const hydratedRef = useRef(false);
  const abortControllerRef = useRef(null);
  const historyMenuRef = useRef(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0];
  const messages = activeThread?.messages || [];

  const showNotice = useCallback((msg) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((curr) => (curr === msg ? '' : curr));
    }, 3500);
  }, []);

  // Hydrate saved multi-thread history (with automatic v2 migration)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedV3 = window.localStorage?.getItem(THREADS_STORAGE_KEY);
      if (savedV3) {
        const parsed = JSON.parse(savedV3);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed.slice(0, MAX_SAVED_THREADS));
          setActiveThreadId(parsed[0].id);
          hydratedRef.current = true;
          return;
        }
      }
      // Migrate legacy v2 single thread
      const savedV2 = window.localStorage?.getItem(LEGACY_STORAGE_KEY);
      if (savedV2) {
        const legacyMsgs = JSON.parse(savedV2);
        if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
          const migrated = {
            id: `th-migrated-${Date.now()}`,
            title: deriveThreadTitle(legacyMsgs),
            updatedAt: Date.now(),
            messages: legacyMsgs.slice(-MAX_MESSAGES_PER_THREAD),
          };
          setThreads([migrated]);
          setActiveThreadId(migrated.id);
          hydratedRef.current = true;
          return;
        }
      }
    } catch (_) {}
    const fresh = createEmptyThread();
    setThreads([fresh]);
    setActiveThreadId(fresh.id);
    hydratedRef.current = true;
  }, []);

  // Persist compact multi-thread history to localStorage
  useEffect(() => {
    if (!hydratedRef.current || typeof window === 'undefined') return;
    try {
      const compactThreads = threads.slice(0, MAX_SAVED_THREADS).map((t) => ({
        ...t,
        messages: (t.messages || []).slice(-MAX_MESSAGES_PER_THREAD).map((m) => ({
          ...m,
          attachments: Array.isArray(m.attachments)
            ? m.attachments.map(({ id, name, size, mimeType, isPdf }) => ({ id, name, size, mimeType, isPdf }))
            : undefined,
        })),
      }));
      window.localStorage?.setItem(THREADS_STORAGE_KEY, JSON.stringify(compactThreads));
    } catch (_) {}
  }, [threads]);

  // Close history dropdown on outside click or Escape
  useEffect(() => {
    if (!historyOpen) return;
    const handleOutside = (e) => {
      if (historyMenuRef.current && !historyMenuRef.current.contains(e.target)) {
        setHistoryOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setHistoryOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [historyOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading, progressSteps.length]);

  // Cleanup active stream on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Voice dictation setup
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-IN';
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setIsRecording(false);
    };
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);
    recognitionRef.current = recognition;
  }, []);

  const updateActiveThreadMessages = useCallback((updater) => {
    setThreads((prev) => {
      const targetId = activeThreadId || prev[0]?.id;
      return prev.map((t) => {
        if (t.id !== targetId) return t;
        const nextMsgs = typeof updater === 'function' ? updater(t.messages || []) : updater;
        return {
          ...t,
          title: deriveThreadTitle(nextMsgs),
          updatedAt: Date.now(),
          messages: nextMsgs,
        };
      });
    });
  }, [activeThreadId]);

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      showNotice('Voice dictation requires Chrome, Edge, or Safari.');
      return;
    }
    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch (_) {
        setIsRecording(false);
      }
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText && clipText.trim()) {
        setInput((prev) => (prev ? `${prev}\n${clipText.trim()}` : clipText.trim()));
        if (inputRef.current) {
          inputRef.current.focus();
          setTimeout(() => {
            if (inputRef.current) {
              inputRef.current.style.height = 'auto';
              inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 128)}px`;
            }
          }, 0);
        }
      } else {
        showNotice('Clipboard is empty. Copy a WhatsApp enquiry first.');
        inputRef.current?.focus();
      }
    } catch (_) {
      showNotice('Tap the input box and paste directly (Ctrl+V / Long-press).');
      inputRef.current?.focus();
    }
  };

  const readFileAsAttachment = (file) => {
    return new Promise((resolve) => {
      const lowerName = (file.name || '').toLowerCase();
      const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
      const isImage =
        (file.type && file.type.startsWith('image/')) ||
        /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/.test(lowerName);

      if (!isPdf && !isImage) {
        showNotice(`Skipped unsupported file: ${file.name}`);
        resolve(null);
        return;
      }

      if (isPdf && file.size > MAX_PDF_BYTES) {
        showNotice(`PDF "${file.name}" exceeds 8 MB limit.`);
        resolve(null);
        return;
      }

      const reader = new FileReader();
      reader.onload = async (e) => {
        const dataUrl = e.target?.result;
        if (typeof dataUrl !== 'string' || !dataUrl.includes(',')) {
          resolve(null);
          return;
        }
        if (isPdf) {
          resolve({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name || `document-${Date.now()}.pdf`,
            size: file.size || 0,
            mimeType: 'application/pdf',
            isPdf: true,
            dataUrl: null,
            base64: dataUrl.split(',')[1],
            compressed: false,
          });
          return;
        }

        const processed = await compressImageDataUrl(dataUrl, file.name, file.size || 0);
        resolve({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name || `image-${Date.now()}.jpg`,
          size: processed.size,
          mimeType: processed.mimeType,
          isPdf: false,
          dataUrl: processed.dataUrl,
          base64: processed.base64,
          compressed: processed.compressed,
        });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  };

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const newAttachments = [];
    for (const f of files) {
      const att = await readFileAsAttachment(f);
      if (att) newAttachments.push(att);
    }
    if (newAttachments.length === 0) return;

    setAttachments((prev) => {
      const combined = [...prev, ...newAttachments];
      if (combined.length > MAX_ATTACHMENTS) {
        showNotice(`Max ${MAX_ATTACHMENTS} files allowed at once.`);
        return combined.slice(0, MAX_ATTACHMENTS);
      }
      return combined;
    });
  };

  const handleFilesChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (fileInputRef.current) fileInputRef.current.value = '';
    await addFiles(files);
  };

  const handleRemoveAttachment = (id) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer?.types?.includes('Files')) setIsDragging(true);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) await addFiles(files);
  };

  const handlePaste = async (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].kind === 'file') {
        const file = items[i].getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      await addFiles(pastedFiles);
    }
  };

  const handleStopRequest = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  const handleSend = async (userText, retryOptions = null) => {
    const query = String(userText !== undefined ? userText : input).trim();
    const filesToSend = retryOptions?.attachments ? [...retryOptions.attachments] : [...attachments];

    if ((!query && filesToSend.length === 0) || loading) return;

    if (!retryOptions) {
      setInput('');
      if (inputRef.current) inputRef.current.style.height = 'auto';
      setAttachments([]);
    }

    const baseMessages = retryOptions?.baseMessages ? retryOptions.baseMessages : messages;
    const priorHistory = baseMessages.map((m) => ({ role: m.role, content: m.content }));
    const lastAudit =
      [...baseMessages].reverse().find((m) => m.role === 'assistant' && m.audit)?.audit || null;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content:
        query ||
        (filesToSend.length > 0
          ? `Analyze ${filesToSend.length} attached file${filesToSend.length > 1 ? 's' : ''}`
          : ''),
      attachments: filesToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    if (!retryOptions) {
      updateActiveThreadMessages([...baseMessages, userMsg]);
    } else {
      updateActiveThreadMessages(baseMessages);
    }

    setPendingAttachmentCount(filesToSend.length);
    setProgressSteps([
      {
        id: 'init',
        label:
          filesToSend.length > 0
            ? `Analyzing ${filesToSend.length} attachment${filesToSend.length > 1 ? 's' : ''} with Gemini...`
            : 'Connecting to Gemini Operations Agent...',
        status: 'running',
      },
    ]);
    setLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const payloadFiles = filesToSend
        .filter((f) => f.base64)
        .map((f) => ({
          name: f.name,
          mimeType: f.mimeType,
          data: f.base64,
        }));

      const res = await fetch('/api/admin/copilot', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          message: query,
          history: priorHistory,
          lastAudit,
          quoteSeq: getNextClientQuoteSeq(),
          stream: true,
          files: payloadFiles,
          image: payloadFiles.length === 1 ? payloadFiles[0] : undefined,
        }),
      });

      if (!res.ok) {
        let errMsg = `Server returned HTTP ${res.status}`;
        try {
          const errData = await res.json();
          if (errData?.error) errMsg = errData.error;
        } catch (_) {}
        throw new Error(errMsg);
      }

      const contentType = String(res.headers.get('content-type') || '').toLowerCase();
      let finalPayload = null;

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const processFrame = (frameText) => {
          const lines = frameText.split('\n');
          let eventName = 'message';
          const dataLines = [];
          for (const line of lines) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length === 0) return;
          let parsed = null;
          try {
            parsed = JSON.parse(dataLines.join('\n'));
          } catch (_) {
            return;
          }

          if (eventName === 'status') {
            setProgressSteps((prev) => {
              const filtered = prev.filter((s) => s.id !== 'init' && s.id !== 'status');
              return [
                ...filtered,
                {
                  id: 'status',
                  label: parsed.detail || 'Reasoning...',
                  status: 'running',
                },
              ];
            });
          } else if (eventName === 'tool_start') {
            setProgressSteps((prev) => {
              const cleaned = prev.filter((s) => s.id !== 'init' && s.id !== 'status');
              const stepId = `tool-${parsed.tool}-${Date.now()}`;
              return [
                ...cleaned,
                {
                  id: stepId,
                  tool: parsed.tool,
                  label: parsed.label || TOOL_LABELS[parsed.tool] || parsed.tool,
                  status: 'running',
                },
              ];
            });
          } else if (eventName === 'tool_done') {
            setProgressSteps((prev) => {
              let matched = false;
              const next = prev.map((s) => {
                if (!matched && s.tool === parsed.tool && s.status === 'running') {
                  matched = true;
                  return {
                    ...s,
                    status: parsed.ok === false ? 'warn' : 'done',
                    summary: parsed.summary || '',
                  };
                }
                return s;
              });
              return next;
            });
          } else if (eventName === 'final') {
            finalPayload = parsed;
          } else if (eventName === 'error') {
            throw new Error(parsed.error || 'Co-Pilot stream error');
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            if (frame.trim()) processFrame(frame);
          }
        }
        if (buffer.trim()) processFrame(buffer);
      } else {
        finalPayload = await res.json();
      }

      if (!finalPayload?.reply) {
        throw new Error('Empty response received from Co-Pilot.');
      }

      let cleanReply = finalPayload.reply;
      try {
        cleanReply = cleanWhatsAppText(
          String(finalPayload.reply)
            .replace(/[ \t]*\[\d+(?:[.,]\s*\d+)*\]/g, '')
            .replace(/[ \t]*\[\d+(?:[.,]\s*\d*)*$/gm, '')
        );
      } catch (_) {}

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: cleanReply,
        bookingMeta: finalPayload.bookingMeta || null,
        bookingOptions: Array.isArray(finalPayload.bookingOptions)
          ? finalPayload.bookingOptions
          : finalPayload.bookingMeta
            ? [finalPayload.bookingMeta]
            : [],
        grounding: finalPayload.grounding || null,
        model: finalPayload.model || '',
        modelLabel: finalPayload.modelLabel || MODEL_LABELS[finalPayload.model] || finalPayload.model || '',
        toolsUsed: Array.isArray(finalPayload.toolsUsed) ? finalPayload.toolsUsed : [],
        audit: finalPayload.audit || null,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      updateActiveThreadMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      if (err?.name === 'AbortError') {
        updateActiveThreadMessages((prev) => [
          ...prev,
          {
            id: `a-abort-${Date.now()}`,
            role: 'assistant',
            isError: true,
            retryPrompt: query,
            retryAttachments: filesToSend,
            content: 'Request cancelled by operator.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } else {
        console.error('Co-Pilot error:', err);
        updateActiveThreadMessages((prev) => [
          ...prev,
          {
            id: `a-err-${Date.now()}`,
            role: 'assistant',
            isError: true,
            retryPrompt: query,
            retryAttachments: filesToSend,
            content: `Co-Pilot error: ${err?.message || 'Connection failed'}.`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      }
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
      setProgressSteps([]);
      setPendingAttachmentCount(0);
    }
  };

  const handleRetryMessage = (errorMsg) => {
    const idx = messages.findIndex((m) => m.id === errorMsg.id);
    const trimmed = idx >= 0 ? messages.slice(0, idx) : messages;
    handleSend(errorMsg.retryPrompt || '', {
      baseMessages: trimmed,
      attachments: errorMsg.retryAttachments || [],
    });
  };

  const stripInternalTags = (raw) => {
    if (!raw) return '';
    return String(raw)
      .replace(/:::BOOKING_META:::[\s\S]*?(?::::END_BOOKING_META:::|$)/gi, '')
      .replace(/:::(?:END_)?QUOTE_OPTION_[12]:::/gi, '')
      .replace(/:::END_QUOTE_[12]:::/gi, '')
      .trim();
  };

  const handleCopy = (id, text) => {
    const clean = cleanWhatsAppText(stripInternalTags(text));
    navigator.clipboard.writeText(clean);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2200);
  };

  const handleOpenWhatsApp = (text) => {
    const clean = cleanWhatsAppText(stripInternalTags(text));
    window.open(`https://wa.me/?text=${encodeURIComponent(clean)}`, '_blank', 'noopener,noreferrer');
  };

  const handlePushOptionToDispatch = (quoteText, metaObj = null) => {
    let fare = metaObj?.option1Fare;
    if (!fare) {
      const m = String(quoteText).match(/Total Fare\s*:\s*₹\s*([0-9,]+)/i);
      if (m) fare = parseInt(m[1].replace(/,/g, ''), 10);
    }
    const payload = {
      vehicle: metaObj?.vehicle || 'Maruti Ertiga',
      tripCategory: metaObj?.tripCategory || 'Outstation Round Trip',
      pickupLocation: metaObj?.pickupLocation || '',
      dropLocation: metaObj?.dropLocation || '',
      route: metaObj?.route || '',
      pickupTime: metaObj?.pickupTime || '06:00 AM',
      agreedRate: Number(fare) || 0,
      notes: metaObj?.notes || 'Pushed from AI Co-Pilot',
    };
    if (onPushToDispatch) {
      onPushToDispatch(payload);
    } else if (typeof window !== 'undefined') {
      try {
        window.sessionStorage?.setItem('kt_copilot_pushed_booking', JSON.stringify(payload));
      } catch (_) {}
      window.location.href = '/admin/#new-booking';
    }
  };

  const handleNewChat = () => {
    if (loading) handleStopRequest();
    const fresh = createEmptyThread();
    setThreads((prev) => {
      const nonEmpty = prev.filter((t) => (t.messages || []).length > 0);
      return [fresh, ...nonEmpty].slice(0, MAX_SAVED_THREADS);
    });
    setActiveThreadId(fresh.id);
    setInput('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    setAttachments([]);
    setHistoryOpen(false);
  };

  const handleSwitchThread = (threadId) => {
    if (loading) handleStopRequest();
    setActiveThreadId(threadId);
    setHistoryOpen(false);
  };

  const handleDeleteThread = (e, threadId) => {
    e.stopPropagation();
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== threadId);
      if (remaining.length === 0) {
        const fresh = createEmptyThread();
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (threadId === activeThreadId) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const latestAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant' && !m.isError);
  const activeModelBadge =
    latestAssistantMsg?.modelLabel ||
    MODEL_LABELS[latestAssistantMsg?.model] ||
    'Gemini 4 Neon • Tools';

  const hasActiveRouteContext = Boolean(latestAssistantMsg?.audit?.route || latestAssistantMsg?.bookingMeta);

  // Smart Contextual Quick Chips
  const contextualChips =
    attachments.length > 0
      ? [
          { label: 'Quote Attached Itinerary', prompt: 'Read all attached photos/PDFs carefully and calculate the verified Kalidass Travels quote.' },
          { label: 'Draft Pickup Duty Slip', prompt: 'Extract passenger name, train/flight number, arrival time, terminal/station, and draft a Chauffeur Duty Slip.' },
          { label: 'Extract PNR & Arrival', prompt: 'Extract PNR, arrival time, terminal/platform, and passenger count from the attached ticket.' },
        ]
      : hasActiveRouteContext
        ? [
            { label: 'Recheck Tolls & Permits', prompt: 'Recheck toll plazas and Parivahan state permits leg by leg for this active itinerary.' },
            { label: 'Audit Margin & Floor Price', prompt: 'Check Direct COGS, gross margin %, 25% floor price, and safe discount room for this active quote.' },
            { label: 'Compare Innova Crysta', prompt: 'Compare Innova Crysta for this exact same itinerary and dates.' },
            { label: 'Add 5% GST', prompt: 'Recalculate this active quote with 5% GST invoice included.' },
            { label: 'Draft Duty Slip', prompt: 'Draft a clean Chauffeur Duty Slip for this active trip.' },
          ]
        : [
            { label: 'Ertiga 6+1 Rate', prompt: 'What is the outstation per-km rate, min km/day, bata, and local 8h/80km package for Maruti Ertiga?' },
            { label: 'Tirupati 1-Day Package', prompt: 'Show verified Chennai to Tirupati 1-day package rates for Sedan, Ertiga, Innova, and Crysta.' },
            { label: 'Pondicherry 1-Day Package', prompt: 'Show verified Chennai to Pondicherry 1-day package rates for Sedan, Ertiga, and Innova.' },
            { label: 'Airport MAA Pickup Rates', prompt: 'Show Chennai Airport (MAA) base transfer rates and official AAI MLCP commercial parking slabs.' },
          ];

  const renderPlainLines = (text, keyPrefix = 'ln') => {
    if (!text) return null;
    return text.split('\n').map((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) return <div key={`${keyPrefix}-sp-${idx}`} className="h-1.5" />;

      const isSectionBold = /^\*[^*]+\*$/.test(trimmed);
      if (isSectionBold) {
        return (
          <div
            key={`${keyPrefix}-hd-${idx}`}
            className="font-bold text-xs uppercase tracking-wide text-[var(--md-sys-color-on-surface)] pt-2 pb-0.5"
          >
            {trimmed.replace(/^\*+|\*+$/g, '')}
          </div>
        );
      }

      if (trimmed.startsWith('•') || trimmed.startsWith('- ')) {
        const bulletText = trimmed.replace(/^[•\-]\s*/, '');
        return (
          <div key={`${keyPrefix}-bl-${idx}`} className="flex items-start gap-2 py-0.5 text-xs text-[var(--md-sys-color-on-surface)]">
            <span className="text-[var(--md-sys-color-primary)] font-bold shrink-0">•</span>
            <span className="leading-relaxed">{bulletText}</span>
          </div>
        );
      }

      return (
        <p key={`${keyPrefix}-p-${idx}`} className="text-xs text-[var(--md-sys-color-on-surface)] leading-relaxed">
          {trimmed}
        </p>
      );
    });
  };

  const renderAssistantBody = (m) => {
    const cleanText = stripInternalTags(m.content);
    if (isCanonicalWhatsAppBlock(cleanText)) {
      const cardTitle = getCanonicalBlockTitle(cleanText);
      const primaryFare = m.bookingMeta?.option1Fare || m.audit?.quotes?.[0]?.totalFare || null;
      return (
        <div className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] overflow-hidden">
          <div className="px-3.5 py-2 bg-[var(--md-sys-color-surface-container)] border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              {cardTitle}
            </span>
            {primaryFare ? (
              <span className="font-mono text-xs font-extrabold text-[var(--md-sys-color-on-surface)]">
                ₹{Number(primaryFare).toLocaleString('en-IN')}
              </span>
            ) : null}
          </div>
          <pre className="p-3.5 text-xs font-mono text-[var(--md-sys-color-on-surface)] whitespace-pre-wrap leading-relaxed overflow-x-auto select-all">
            {cleanText}
          </pre>
        </div>
      );
    }
    return <div className="space-y-0.5">{renderPlainLines(cleanText, m.id)}</div>;
  };

  const savedSessionCount = threads.filter((t) => (t.messages || []).length > 0).length;

  return (
    <div
      onPaste={handlePaste}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative w-full flex-1 min-h-0 h-full flex flex-col bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] rounded-none md:rounded-2xl overflow-hidden border-0 md:border md:border-[var(--md-sys-color-outline-variant)]"
    >
      {/* Drag-and-Drop Overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-50 bg-[var(--md-sys-color-primary)]/10 backdrop-blur-xs border-2 border-dashed border-[var(--md-sys-color-primary)] rounded-2xl flex flex-col items-center justify-center p-6 pointer-events-none">
          <div className="bg-[var(--md-sys-color-surface)] px-6 py-5 rounded-2xl shadow-lg border border-[var(--md-sys-color-outline-variant)] text-center max-w-sm">
            <Upload className="w-7 h-7 mx-auto mb-2 text-[var(--md-sys-color-primary)]" />
            <div className="font-bold text-sm text-[var(--md-sys-color-on-surface)]">
              Drop Photos or PDF Tickets
            </div>
            <div className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1">
              Up to {MAX_ATTACHMENTS} files (photos auto-compressed for fast upload)
            </div>
          </div>
        </div>
      )}

      {/* Visually-Hidden File Input */}
      <input
        type="file"
        id="copilot-file-upload"
        name="attachments"
        aria-label="Upload photos or PDF documents"
        ref={fileInputRef}
        accept="image/*,.pdf,application/pdf"
        multiple
        className="sr-only"
        onChange={handleFilesChange}
      />

      {/* Slim Native Session Bar */}
      <header className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2 bg-[var(--md-sys-color-surface)] border-b border-[var(--md-sys-color-outline-variant)]/60 shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          {/* Multi-Thread History Switcher */}
          <div className="relative" ref={historyMenuRef}>
            <button
              type="button"
              onClick={() => setHistoryOpen((o) => !o)}
              aria-expanded={historyOpen}
              className="min-h-[36px] px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)] text-xs font-semibold text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1.5 transition cursor-pointer max-w-[220px] sm:max-w-[300px]"
              title="Switch recent Co-Pilot sessions"
            >
              <History className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" />
              <span className="truncate">{activeThread?.title || 'New Chat'}</span>
              {savedSessionCount > 1 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[10px] font-bold shrink-0">
                  {savedSessionCount}
                </span>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
            </button>

            {historyOpen && (
              <div className="absolute left-0 mt-1.5 w-72 sm:w-80 rounded-2xl bg-[var(--md-sys-color-surface)] border border-[var(--md-sys-color-outline-variant)] shadow-xl p-2 z-50">
                <div className="flex items-center justify-between px-2 py-1.5 mb-1 border-b border-[var(--md-sys-color-outline-variant)]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    Recent Sessions ({threads.length}/{MAX_SAVED_THREADS})
                  </span>
                  <button
                    type="button"
                    onClick={handleNewChat}
                    className="text-[11px] font-bold text-[var(--md-sys-color-primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto space-y-1">
                  {threads.map((t) => {
                    const isCurrent = t.id === activeThread?.id;
                    return (
                      <div
                        key={t.id}
                        onClick={() => handleSwitchThread(t.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') handleSwitchThread(t.id);
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                          isCurrent
                            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                            : 'hover:bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{t.title}</div>
                          <div className="text-[10px] opacity-75">
                            {(t.messages || []).length} msg • {formatRelativeTime(t.updatedAt)}
                          </div>
                        </div>
                        {threads.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteThread(e, t.id)}
                            aria-label="Delete session"
                            className="p-1 rounded-lg opacity-60 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Live Model Chip */}
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--md-sys-color-success)]" />
            <span>{activeModelBadge}</span>
          </span>
        </div>

        {/* Right: New Chat Button */}
        <button
          type="button"
          onClick={handleNewChat}
          className="min-h-[36px] px-3.5 py-1 rounded-full bg-[var(--md-sys-color-primary-container)]/75 hover:bg-[var(--md-sys-color-primary-container)] text-xs font-semibold text-[var(--md-sys-color-on-primary-container)] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
          title="Start a new customer enquiry thread"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New</span>
        </button>
      </header>

      {/* Inline Toast / Notice */}
      {notice && (
        <div className="px-4 py-1.5 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-xs font-semibold flex items-center justify-between gap-2 shrink-0">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="p-0.5 cursor-pointer" aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Scrollable Thread */}
      <main className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-4 space-y-5 scroll-smooth">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-4 sm:py-8 flex flex-col items-center text-center">
            <div className="w-11 h-11 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mb-3">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[var(--md-sys-color-on-surface)]">
              Dispatch Co-Pilot
            </h2>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] max-w-md mt-1 mb-5 leading-relaxed">
              Verified Google Routes (IN_FASTAG), 4-state NHAI tolls, Parivahan permits, internal COGS &amp; margin audit, and photo/PDF vision.
            </p>

            {/* 4 Real Action Cards (Zero dummy itinerary sends) */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="p-3.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] transition cursor-pointer flex items-start gap-3 text-left"
              >
                <span className="w-9 h-9 rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                  <ClipboardPaste className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                    Paste WhatsApp Enquiry
                  </div>
                  <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                    Reads clipboard into composer for instant verified quoting
                  </div>
                </div>
              </button>

              <label
                htmlFor="copilot-file-upload"
                className="p-3.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] transition cursor-pointer flex items-start gap-3 text-left"
              >
                <span className="w-9 h-9 rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                    Upload Ticket or Screenshot
                  </div>
                  <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                    Attach IRCTC/flight PDFs or WhatsApp screenshots (up to {MAX_ATTACHMENTS})
                  </div>
                </div>
              </label>

              <button
                type="button"
                onClick={() =>
                  handleSend('Show verified 1-day package rates for Tirupati and Pondicherry across Sedan, Ertiga, and Innova.')
                }
                className="p-3.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] transition cursor-pointer flex items-start gap-3 text-left"
              >
                <span className="w-9 h-9 rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                    1-Day Tirupati &amp; Pondy Rates
                  </div>
                  <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                    Verified fixed packages with tolls &amp; permits
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInput('Chennai to , 2 days round trip in Ertiga');
                  inputRef.current?.focus();
                }}
                className="p-3.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] transition cursor-pointer flex items-start gap-3 text-left"
              >
                <span className="w-9 h-9 rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center shrink-0">
                  <Calculator className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                    Custom Outstation Quote
                  </div>
                  <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                    Compute verified fare, Google Routes km, tolls &amp; permits
                  </div>
                </div>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 max-w-3xl mx-auto">
            {messages.map((m) => {
              const isUser = m.role === 'user';
              const bookingOpts =
                Array.isArray(m.bookingOptions) && m.bookingOptions.length > 0
                  ? m.bookingOptions
                  : m.bookingMeta
                    ? [m.bookingMeta]
                    : [];
              const primaryMargin = m.audit?.margin?.[0] || null;

              return (
                <div
                  key={m.id}
                  className={`flex flex-col w-full ${isUser ? 'items-end' : 'items-start'}`}
                >
                  {!isUser && (
                    <div className="flex items-center gap-1.5 mb-1.5 px-0.5">
                      <span className="w-5 h-5 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                        <Sparkles className="w-3 h-3" />
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                        Co-Pilot
                      </span>
                      {m.timestamp && (
                        <span className="text-[10px] text-[var(--md-sys-color-on-surface-variant)]/70">
                          • {m.timestamp}
                        </span>
                      )}
                    </div>
                  )}

                  <div className={isUser ? 'max-w-[86%] sm:max-w-[75%]' : 'w-full min-w-0'}>
                    <div
                      className={`leading-relaxed ${
                        isUser
                          ? 'px-4 py-2.5 rounded-3xl rounded-br-md bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] font-medium text-[14px] whitespace-pre-wrap'
                          : m.isError
                            ? 'p-3.5 rounded-2xl bg-[var(--md-sys-color-error-container)]/35 text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-error)]/30'
                            : 'p-3.5 sm:p-4 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]/60'
                      }`}
                    >
                      {isUser ? (
                        <div>
                          {m.attachments && m.attachments.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-2">
                              {m.attachments.map((att, i) => (
                                <div key={att.id || i}>
                                  {att.isPdf ? (
                                    <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/15 border border-white/25 text-xs">
                                      <FileText className="w-4 h-4 shrink-0" />
                                      <span className="font-semibold truncate max-w-[160px]">{att.name}</span>
                                    </div>
                                  ) : att.dataUrl ? (
                                    <img
                                      src={att.dataUrl}
                                      alt={att.name || 'Attachment'}
                                      className="w-20 h-20 object-cover rounded-xl border border-white/30"
                                    />
                                  ) : (
                                    <div className="px-2.5 py-1.5 rounded-xl bg-white/15 text-xs font-semibold">
                                      {att.name || 'Photo'}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          {m.content && <div>{m.content}</div>}
                        </div>
                      ) : m.isError ? (
                        <div className="flex items-center justify-between gap-3 flex-wrap min-w-0 max-w-full">
                          <div className="flex items-start gap-2 text-xs font-medium min-w-0 flex-1">
                            <AlertTriangle className="w-4 h-4 text-[var(--md-sys-color-error)] shrink-0 mt-0.5" />
                            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{m.content}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRetryMessage(m)}
                            className="px-3 py-1.5 rounded-full bg-[var(--md-sys-color-surface)] hover:bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retry</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2.5 min-w-0 break-words [overflow-wrap:anywhere]">
                          {renderAssistantBody(m)}

                          {/* Operator-Only Collapsible Verified Audit & Margin Panel (Excluded from WhatsApp Copy) */}
                          {m.audit &&
                            (m.audit.route ||
                              m.audit.tolls ||
                              m.audit.permits ||
                              (m.audit.margin && m.audit.margin.length > 0) ||
                              (m.audit.warnings && m.audit.warnings.length > 0)) && (
                              <details className="rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] text-[11px] group">
                                <summary className="list-none cursor-pointer px-3 py-2 flex items-center justify-between gap-2 font-semibold text-[var(--md-sys-color-on-surface)] select-none">
                                  <span className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--md-sys-color-success)] shrink-0" />
                                    <span>Operator Audit</span>
                                    {m.audit.route?.actualKm ? (
                                      <span className="text-[var(--md-sys-color-on-surface-variant)]">
                                        • {m.audit.route.actualKm} km
                                      </span>
                                    ) : null}
                                    {m.audit.tolls?.plazaCount ? (
                                      <span className="text-[var(--md-sys-color-on-surface-variant)]">
                                        • {m.audit.tolls.plazaCount} plazas (₹{m.audit.tolls.exactToll})
                                      </span>
                                    ) : null}
                                    {primaryMargin ? (
                                      <span
                                        className={`px-1.5 py-0.5 rounded-md font-bold ${
                                          primaryMargin.status === 'HEALTHY'
                                            ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
                                            : primaryMargin.status === 'TIGHT'
                                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                              : 'bg-red-500/15 text-red-700 dark:text-red-300'
                                        }`}
                                      >
                                        {primaryMargin.grossMarginPct}% Margin
                                      </span>
                                    ) : null}
                                  </span>
                                  <ChevronDown className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] shrink-0 transition-transform group-open:rotate-180" />
                                </summary>

                                <div className="px-3 pb-3 pt-2 border-t border-[var(--md-sys-color-outline-variant)] space-y-3 text-[var(--md-sys-color-on-surface-variant)]">
                                  {/* Internal Margin & COGS Profit Audit */}
                                  {Array.isArray(m.audit.margin) && m.audit.margin.length > 0 && (
                                    <div className="space-y-2">
                                      <div className="flex items-center gap-1.5 font-bold text-[var(--md-sys-color-on-surface)]">
                                        <TrendingUp className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                                        <span>Internal Margin &amp; Direct COGS (Never Sent to Customer)</span>
                                      </div>
                                      <div className="grid grid-cols-1 gap-2">
                                        {m.audit.margin.map((mg, idx) => (
                                          <div
                                            key={`${mg.vehicleKey}-${idx}`}
                                            className="p-2.5 rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] space-y-1.5"
                                          >
                                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                              <span className="font-bold text-[var(--md-sys-color-on-surface)]">
                                                {mg.displayName}
                                              </span>
                                              <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                  mg.status === 'HEALTHY'
                                                    ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
                                                    : mg.status === 'TIGHT'
                                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                      : 'bg-red-500/15 text-red-700 dark:text-red-300'
                                                }`}
                                              >
                                                Profit ₹{Number(mg.grossProfit).toLocaleString('en-IN')} ({mg.grossMarginPct}%) • {mg.status}
                                              </span>
                                            </div>
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                                              <div>
                                                <span className="opacity-70">Fuel ({mg.kmForFuel}km/{mg.kmpl}):</span>{' '}
                                                <strong className="text-[var(--md-sys-color-on-surface)]">₹{Number(mg.fuelCost).toLocaleString('en-IN')}</strong>
                                              </div>
                                              <div>
                                                <span className="opacity-70">Bata:</span>{' '}
                                                <strong className="text-[var(--md-sys-color-on-surface)]">₹{Number(mg.driverBata).toLocaleString('en-IN')}</strong>
                                              </div>
                                              <div>
                                                <span className="opacity-70">Tolls+Permit:</span>{' '}
                                                <strong className="text-[var(--md-sys-color-on-surface)]">
                                                  ₹{Number((mg.tollsCost || 0) + (mg.permitsCost || 0)).toLocaleString('en-IN')}
                                                </strong>
                                              </div>
                                              <div>
                                                <span className="opacity-70">Direct COGS:</span>{' '}
                                                <strong className="text-[var(--md-sys-color-on-surface)]">₹{Number(mg.directCogs).toLocaleString('en-IN')}</strong>
                                              </div>
                                            </div>
                                            <div className="pt-1 border-t border-[var(--md-sys-color-outline-variant)]/60 flex items-center justify-between gap-2 flex-wrap text-[10px]">
                                              <span>
                                                25% Floor: <strong>₹{Number(mg.floorPrice25Pct).toLocaleString('en-IN')}</strong>
                                              </span>
                                              <span>
                                                Safe Discount Room: <strong>₹{Number(mg.maxSafeDiscount).toLocaleString('en-IN')}</strong>
                                              </span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Route & Leg-by-Leg NHAI Tolls */}
                                  {m.audit.route && (
                                    <div className="space-y-1">
                                      <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <span className="font-bold text-[var(--md-sys-color-on-surface)]">
                                          Google Routes: {m.audit.route.actualKm} km actual
                                          {m.audit.route.billedKm
                                            ? ` / ${Number(m.audit.route.billedKm).toLocaleString('en-IN')} km billed`
                                            : ''}
                                        </span>
                                        {m.audit.route.googleMapsUrl && (
                                          <a
                                            href={m.audit.route.googleMapsUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-[var(--md-sys-color-primary)] hover:underline font-semibold"
                                          >
                                            <span>Open Maps</span>
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        )}
                                      </div>
                                      {Array.isArray(m.audit.route.legs) && m.audit.route.legs.length > 0 && (
                                        <div className="space-y-1 pl-1">
                                          {m.audit.route.legs.map((leg) => (
                                            <div key={leg.legNumber} className="leading-snug">
                                              <span className="font-semibold text-[var(--md-sys-color-on-surface)]">
                                                Leg {leg.legNumber}: {leg.from} → {leg.to} ({leg.km} km)
                                              </span>
                                              {leg.plazas?.length > 0 ? (
                                                <span>
                                                  {' — '}
                                                  {leg.plazas.map((p) => `${p.name} ₹${p.applied}`).join(' + ')}
                                                  {` = ₹${leg.legToll}`}
                                                </span>
                                              ) : (
                                                <span> — No toll plaza</span>
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Parivahan State Permits */}
                                  {m.audit.permits?.items?.length > 0 && (
                                    <div className="space-y-0.5">
                                      <div className="font-bold text-[var(--md-sys-color-on-surface)]">
                                        Parivahan State Permits (₹{Number(m.audit.permits.totalPermit || 0).toLocaleString('en-IN')})
                                      </div>
                                      {m.audit.permits.items.map((p, idx) => (
                                        <div key={`${p.stateCode}-${idx}`} className="pl-1">
                                          {p.stateName || p.stateCode} ({p.taxMode}): {p.billedDaysOrSlabs} × ₹{p.unitRate} = ₹
                                          {Number(p.totalPermit || 0).toLocaleString('en-IN')}
                                          {p.verified === true ? ' (Parivahan verified)' : ''}
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {/* Operator Warnings */}
                                  {Array.isArray(m.audit.warnings) && m.audit.warnings.length > 0 && (
                                    <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 space-y-1">
                                      {m.audit.warnings.map((w, idx) => (
                                        <div key={idx} className="flex items-start gap-1.5">
                                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                          <span>{w}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </details>
                            )}

                          {/* Compact Tool & Model Metadata Strip */}
                          {(m.modelLabel || m.model || (m.toolsUsed?.length > 0)) && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {(m.modelLabel || m.model) && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container)] text-[10px] font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                                  {m.modelLabel || MODEL_LABELS[m.model] || m.model}
                                </span>
                              )}
                              {Array.isArray(m.toolsUsed) &&
                                m.toolsUsed.map((t) => (
                                  <span
                                    key={t}
                                    className="px-2 py-0.5 rounded-full bg-[var(--md-sys-color-success-container)] text-[10px] font-semibold text-[var(--md-sys-color-on-success-container)]"
                                  >
                                    {TOOL_LABELS[t] || t}
                                  </span>
                                ))}
                            </div>
                          )}

                          {/* Action Bar (M3 Tonal/Filled — zero raw #25D366 blocks) */}
                          <div className="pt-2.5 border-t border-[var(--md-sys-color-outline-variant)] flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopy(m.id, m.content)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--md-sys-color-primary-container)] hover:opacity-90 text-[var(--md-sys-color-on-primary-container)] text-xs font-bold transition cursor-pointer"
                              >
                                {copiedId === m.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy Quote</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenWhatsApp(m.content)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--md-sys-color-success-container)] hover:opacity-90 text-[var(--md-sys-color-on-success-container)] text-xs font-bold transition cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp</span>
                              </button>

                              {bookingOpts.length === 1 && (
                                <button
                                  type="button"
                                  onClick={() => handlePushOptionToDispatch(m.content, bookingOpts[0])}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-xs font-semibold transition cursor-pointer"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                  <span>Push to Dispatch</span>
                                </button>
                              )}

                              {bookingOpts.length > 1 &&
                                bookingOpts.slice(0, 3).map((opt, idx) => (
                                  <button
                                    key={`${opt.vehicle}-${idx}`}
                                    type="button"
                                    onClick={() => handlePushOptionToDispatch(m.content, opt)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-[11px] font-semibold transition cursor-pointer"
                                  >
                                    <ArrowUpRight className="w-3 h-3" />
                                    <span>Push {opt.vehicle}</span>
                                  </button>
                                ))}
                            </div>

                            <span className="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                              {m.timestamp}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Live SSE Tool-Step Progress Bubble */}
            {loading && (
              <div className="flex flex-col items-start w-full">
                <div className="flex items-center gap-1.5 mb-1.5 px-0.5">
                  <span className="w-5 h-5 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                    <Loader2 className="w-3 h-3 animate-spin" />
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                    Co-Pilot is working…
                  </span>
                </div>
                <div className="w-full sm:w-auto sm:min-w-[260px] sm:max-w-md bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)]/60 px-3.5 py-3 rounded-2xl text-xs space-y-1.5">
                  {progressSteps.map((step) => (
                    <div key={step.id} className="flex items-center gap-2">
                      {step.status === 'done' ? (
                        <Check className="w-3.5 h-3.5 text-[var(--md-sys-color-success)] shrink-0" />
                      ) : step.status === 'warn' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      ) : (
                        <Loader2 className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] animate-spin shrink-0" />
                      )}
                      <span className="font-medium text-[var(--md-sys-color-on-surface)]">{step.label}</span>
                      {step.summary && (
                        <span className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                          ({step.summary})
                        </span>
                      )}
                    </div>
                  ))}
                  {pendingAttachmentCount > 0 && progressSteps.length <= 1 && (
                    <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                      Processing {pendingAttachmentCount} attached file{pendingAttachmentCount > 1 ? 's' : ''}
                    </div>
                  )}
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </main>

      {/* Pinned Gemini-Style 2-Row Bottom Composer */}
      <footer className="px-3 sm:px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[var(--md-sys-color-surface)] shrink-0">
        <div className="max-w-3xl mx-auto">
        {/* Voice Listening Banner */}
        {isRecording && (
          <div className="mb-2 px-3.5 py-2 rounded-2xl bg-[var(--md-sys-color-error-container)]/50 border border-[var(--md-sys-color-error)]/30 flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--md-sys-color-on-surface)]">
              Listening… speak trip route or enquiry
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  recognitionRef.current?.stop();
                  setIsRecording(false);
                  if (input.trim()) handleSend(input.trim());
                }}
                className="min-h-[32px] px-3 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-xs font-bold cursor-pointer"
              >
                Send
              </button>
              <button
                type="button"
                onClick={() => {
                  recognitionRef.current?.stop();
                  setIsRecording(false);
                }}
                className="min-h-[32px] px-3 rounded-full bg-[var(--md-sys-color-surface-container)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Multi-Attachment Preview Strip */}
        {attachments.length > 0 && (
          <div className="mb-2 p-2.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)]/70">
            <div className="flex items-center justify-between px-1 mb-1.5">
              <span className="text-[11px] font-bold text-[var(--md-sys-color-on-surface)]">
                {attachments.length} file{attachments.length > 1 ? 's' : ''} attached
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-bold text-[var(--md-sys-color-primary)] hover:underline cursor-pointer"
                >
                  + Add
                </button>
                <button
                  type="button"
                  onClick={() => setAttachments([])}
                  className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="relative shrink-0 flex items-center gap-2 p-1.5 pr-6 rounded-xl bg-[var(--md-sys-color-surface)] border border-[var(--md-sys-color-outline-variant)]/70 max-w-[180px]"
                >
                  {att.isPdf ? (
                    <div className="w-9 h-9 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                  ) : (
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="w-9 h-9 object-cover rounded-lg shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold truncate text-[var(--md-sys-color-on-surface)]">
                      {att.name}
                    </div>
                    <div className="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                      {Math.max(1, Math.round(att.size / 1024))} KB{att.compressed ? ' • opt' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(att.id)}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-error)] hover:text-white flex items-center justify-center transition cursor-pointer"
                    aria-label="Remove file"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Contextual Quick Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 select-none">
          {contextualChips.map((chip, idx) => (
            <button
              key={`${chip.label}-${idx}`}
              type="button"
              disabled={loading}
              onClick={() => handleSend(chip.prompt)}
              className="min-h-[34px] px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)] text-[var(--md-sys-color-on-surface-variant)] text-xs font-medium whitespace-nowrap transition shrink-0 cursor-pointer disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Modern 2-Row Composer Card (Full-width textarea on top, clean action bar below) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex flex-col bg-[var(--md-sys-color-surface-container-high)] rounded-[24px] border border-[var(--md-sys-color-outline-variant)]/70 focus-within:border-[var(--md-sys-color-primary)] focus-within:ring-2 focus-within:ring-[var(--md-sys-color-primary)]/15 transition"
        >
          <textarea
            ref={inputRef}
            rows={1}
            id="copilot-chat-input"
            name="prompt"
            aria-label="Ask Co-Pilot, paste WhatsApp enquiry, or attach photos and PDFs"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 144)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                handleSend();
              }
            }}
            placeholder={
              attachments.length > 0
                ? `Ask about ${attachments.length} file(s) or tap Send…`
                : 'Ask Co-Pilot or paste WhatsApp enquiry…'
            }
            className="w-full bg-transparent px-4 pt-3 pb-1.5 text-[15px] sm:text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/80 focus:outline-none min-w-0 resize-none max-h-36 leading-snug [field-sizing:content]"
            disabled={loading}
          />

          <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-0.5">
            <div className="flex items-center gap-1">
              <label
                htmlFor="copilot-file-upload"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer relative shrink-0 ${
                  attachments.length > 0
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                }`}
                title="Attach photos or PDF tickets"
              >
                <Paperclip className="w-[18px] h-[18px]" />
                {attachments.length > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[10px] font-bold flex items-center justify-center">
                    {attachments.length}
                  </span>
                )}
              </label>

              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] transition cursor-pointer shrink-0"
                title="Paste WhatsApp enquiry from clipboard"
                aria-label="Paste from clipboard"
              >
                <ClipboardPaste className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={toggleRecording}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isRecording
                    ? 'bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error)] animate-pulse'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                }`}
                title="Voice dictation"
                aria-label="Voice dictation"
              >
                <Mic className="w-[18px] h-[18px]" />
              </button>
            </div>

            {loading ? (
              <button
                type="button"
                onClick={handleStopRequest}
                className="w-10 h-10 rounded-full bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] hover:opacity-90 flex items-center justify-center transition cursor-pointer shrink-0"
                title="Stop generation"
                aria-label="Stop generation"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() && attachments.length === 0}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition shrink-0 ${
                  input.trim() || attachments.length > 0
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 cursor-pointer shadow-xs'
                    : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]/40 cursor-not-allowed'
                }`}
                title="Send"
                aria-label="Send"
              >
                <Send className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>
        </form>
        </div>
      </footer>
    </div>
  );
}
