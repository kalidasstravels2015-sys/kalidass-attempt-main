import React, { useState, useEffect } from 'react';
import { Send, Copy, Check, ExternalLink } from 'lucide-react';
import { buildWhatsAppShareUrl, stripWhatsAppIcons } from '../utils/whatsapp';
import { isAdminSessionActive } from '../utils/fastDispatchHelpers.js';

/**
 * Admin-only quick-dispatch strip rendered below website calculator WhatsApp CTAs.
 * Strictly invisible (renders null) to public website visitors and during SSR (0.000 CLS).
 * Eliminates "send quote to myself -> copy -> paste to customer -> paste back into /admin".
 */
export default function AdminQuoteDispatchBar({
  quoteRef = '',
  messageText = '',
  onDispatchQuote
}) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sentNotice, setSentNotice] = useState(false);

  useEffect(() => {
    const syncAdmin = () => setIsAdmin(isAdminSessionActive());
    syncAdmin();
    window.addEventListener('storage', syncAdmin);
    window.addEventListener('focus', syncAdmin);
    document.addEventListener('visibilitychange', syncAdmin);
    return () => {
      window.removeEventListener('storage', syncAdmin);
      window.removeEventListener('focus', syncAdmin);
      document.removeEventListener('visibilitychange', syncAdmin);
    };
  }, []);

  if (!isAdmin || !messageText) return null;

  const cleanRef = String(quoteRef || '').trim().replace(/^#/, '');
  const shareHref = buildWhatsAppShareUrl(messageText);

  const handleSendToCustomer = () => {
    onDispatchQuote?.('whatsapp_picker');
    setSentNotice(true);
    setTimeout(() => setSentNotice(false), 2400);
  };

  const handleCopyAndSave = async () => {
    const cleanText = stripWhatsAppIcons(messageText);
    try {
      await navigator.clipboard.writeText(cleanText);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = cleanText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch (e) {}
      document.body.removeChild(ta);
    }
    onDispatchQuote?.('clipboard');
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className="mt-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/80 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 px-0.5">
        <span className="truncate">
          Dispatch Mode{cleanRef ? ` · #${cleanRef}` : ''}
        </span>
        <a
          href="/admin/#dispatch"
          className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-300 hover:underline shrink-0"
        >
          <span>Admin</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <a
          href={shareHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleSendToCustomer}
          className="min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
        >
          <Send className="w-3.5 h-3.5 shrink-0" />
          <span>{sentNotice ? 'Saved to Vault' : 'Send to Customer'}</span>
        </a>

        <button
          type="button"
          onClick={handleCopyAndSave}
          className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <Copy className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{copied ? 'Copied & Saved' : 'Copy & Save'}</span>
        </button>
      </div>
    </div>
  );
}
