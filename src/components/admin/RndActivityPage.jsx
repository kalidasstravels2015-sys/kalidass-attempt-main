import React, { useState, useEffect } from 'react';
import { ArrowLeft, Lock, Activity } from 'lucide-react';
import SiteActivityView from './SiteActivityView.jsx';
import {
  PIN_KEY,
  PIN_REMEMBER_UNTIL_KEY,
  PIN_REMEMBER_DAYS,
  GOOGLE_SHEET_URL_KEY,
  DEFAULT_GOOGLE_SHEET_URL,
  sanitizeSheetUrl
} from './dispatch/dispatchStore.js';

export default function RndActivityPage() {
  const [isUnlocked, setIsUnlocked] = useState(() => {
    try {
      const until = Number(window.localStorage?.getItem(PIN_REMEMBER_UNTIL_KEY) || 0);
      if (until > Date.now()) return true;
      if (window.sessionStorage?.getItem(PIN_KEY) === 'true') return true;
    } catch (_) {}
    return false;
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [googleSheetUrl, setGoogleSheetUrl] = useState(() => {
    try {
      const saved = window.localStorage?.getItem(GOOGLE_SHEET_URL_KEY);
      return sanitizeSheetUrl(saved || DEFAULT_GOOGLE_SHEET_URL);
    } catch (_) {
      return DEFAULT_GOOGLE_SHEET_URL;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const syncTheme = () => {
      try {
        const pref = window.localStorage?.getItem('kt_admin_theme') || 'system';
        const resolved = pref === 'dark' || (pref === 'system' && mq.matches) ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', resolved);
        document.documentElement.style.colorScheme = resolved;
      } catch (_) {}
    };
    const onStorage = (e) => {
      if (e.key === 'kt_admin_theme') syncTheme();
    };
    mq.addEventListener?.('change', syncTheme);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener?.('change', syncTheme);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    if (!isUnlocked) return;
    fetch('/api/admin/sheet-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const resolvedUrl = data?.webhookUrl || data?.googleSheetUrl;
        if (resolvedUrl) {
          setGoogleSheetUrl(sanitizeSheetUrl(resolvedUrl));
        }
      })
      .catch(() => {});
  }, [isUnlocked]);

  const unlockWithPin = (val) => {
    if (String(val).trim() === '2015') {
      setIsUnlocked(true);
      setPinError(false);
      setPinInput('');
      try {
        window.sessionStorage?.setItem(PIN_KEY, 'true');
        const expiry = Date.now() + PIN_REMEMBER_DAYS * 24 * 60 * 60 * 1000;
        window.localStorage?.setItem(PIN_REMEMBER_UNTIL_KEY, String(expiry));
      } catch (_) {}
      return true;
    }
    return false;
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (!unlockWithPin(pinInput)) {
      setPinError(true);
      setTimeout(() => setPinInput(''), 350);
    }
  };

  const handleLock = () => {
    setIsUnlocked(false);
    try {
      window.sessionStorage?.removeItem(PIN_KEY);
      window.localStorage?.removeItem(PIN_REMEMBER_UNTIL_KEY);
    } catch (_) {}
  };

  if (!isUnlocked) {
    return (
      <div className="min-h-[100dvh] bg-slate-900 flex items-center justify-center p-4">
        <form
          onSubmit={handlePinSubmit}
          className="w-full max-w-xs bg-white dark:bg-[#1E1F20] rounded-2xl p-6 shadow-2xl space-y-4 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-[#0842A0]/35 text-blue-600 dark:text-[#A8C7FA] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-[#E3E3E3]">R&amp;D &amp; Site Activity</h1>
            <p className="text-xs text-slate-500 dark:text-[#9AA0A6] mt-1">Enter 4-digit Console PIN</p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            value={pinInput}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPinInput(v);
              if (v.length === 4) unlockWithPin(v);
            }}
            placeholder="••••"
            className={`w-full text-center text-2xl tracking-[0.5em] font-mono font-bold py-3 rounded-xl border ${
              pinError ? 'border-red-500 bg-red-50 dark:bg-red-950/45' : 'border-slate-300 dark:border-[#4A4E52] bg-slate-50 dark:bg-[#242628]'
            }`}
          />
          <button
            type="submit"
            className="w-full min-h-[48px] bg-blue-600 text-white font-bold text-sm rounded-xl"
          >
            Unlock R&amp;D Console
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-slate-100 dark:bg-[#131314] text-slate-900 dark:text-[#E3E3E3] pb-10">
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-4 py-3 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                R&amp;D — Website Clicks &amp; Calculations
              </h1>
              <p className="text-[11px] text-slate-400 dark:text-[#9AA0A6] truncate">
                Read-only telemetry log (isolated from Dispatch)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/admin/"
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Dispatch</span>
            </a>
            <button
              type="button"
              onClick={handleLock}
              title="Lock Console"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-3 sm:p-5">
        <SiteActivityView googleSheetUrl={googleSheetUrl} />
      </main>
    </div>
  );
}
