import React, { useState, useEffect } from 'react';
import { Calendar, Clock, ChevronDown } from 'lucide-react';

export const TIME_12H_OPTIONS = (() => {
  const opts = [];
  for (let h24 = 0; h24 < 24; h24++) {
    const ap = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    for (const m of [0, 15, 30, 45]) {
      const value = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const label = `${h12}:${String(m).padStart(2, '0')} ${ap}`;
      opts.push({ value, label });
    }
  }
  return opts;
})();

export function formatHHmmTo12h(hhmm) {
  const m = String(hhmm || '').match(/^(\d{2}):(\d{2})/);
  if (!m) return '';
  const h24 = parseInt(m[1], 10);
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m[2]} ${ap}`;
}

function formatCompactDateOnly(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [, mm, dd] = isoDate.split('-');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parseInt(dd, 10)} ${monthNames[parseInt(mm, 10) - 1] || ''}`.trim();
}

function isValidIso(str) {
  return Boolean(str && typeof str === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str.trim()));
}

function getDefaultDateIso() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Standalone 12-hour AM/PM time <select> (stores "HH:mm" 24h value for full compatibility,
 * always displays "6:00 AM", "9:00 PM" to users).
 */
export function Time12hSelect({
  id,
  name,
  value = '',
  onChange,
  ariaLabel = 'Time (AM/PM)',
  className = ''
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const norm = /^\d{2}:\d{2}/.test(String(value || '')) ? String(value).slice(0, 5) : '';
  const options = !mounted
    ? norm
      ? [{ value: norm, label: formatHHmmTo12h(norm) }]
      : []
    : norm && !TIME_12H_OPTIONS.some((o) => o.value === norm)
      ? [...TIME_12H_OPTIONS, { value: norm, label: formatHHmmTo12h(norm) }].sort((a, b) =>
          a.value.localeCompare(b.value)
        )
      : TIME_12H_OPTIONS;

  return (
    <div className={`relative flex items-center w-full h-full ${className}`}>
      <span
        aria-hidden="true"
        className="pointer-events-none w-full inline-flex items-center justify-between gap-1 select-none"
      >
        <span className={norm ? 'font-semibold text-m3-on-surface dark:text-white' : 'font-medium text-slate-400'}>
          {norm ? formatHHmmTo12h(norm) : 'Select time'}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </span>
      <select
        id={id}
        name={name}
        aria-label={ariaLabel}
        value={norm}
        onChange={(e) => onChange?.(e.target.value)}
        className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer text-slate-900 bg-white dark:text-white dark:bg-slate-900"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Combined Native Date + Always-12-Hour AM/PM Time Picker.
 * Accepts & emits standard "YYYY-MM-DDTHH:mm" strings.
 */
export function DateTime12hField({
  id,
  inputRef,
  value,
  min,
  onChange,
  ariaDescribedBy,
  borderClass = 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60',
  bgClass = 'bg-m3-surface-container-low dark:bg-m3-surface-container-low',
  minHeightClass = 'min-h-[46px] sm:min-h-[48px]',
  defaultTime = '06:00',
  compact = false
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const valid = isValidIso(value);
  const datePart = valid ? value.slice(0, 10) : '';
  const timePart = valid ? value.slice(11, 16) : '';
  const minDate = min && typeof min === 'string' && /^\d{4}-\d{2}-\d{2}/.test(min) ? min.slice(0, 10) : undefined;
  const fallbackDate = datePart || minDate || getDefaultDateIso();

  const timeOptions = !mounted
    ? timePart
      ? [{ value: timePart, label: formatHHmmTo12h(timePart) }]
      : []
    : timePart && !TIME_12H_OPTIONS.some((o) => o.value === timePart)
      ? [...TIME_12H_OPTIONS, { value: timePart, label: formatHHmmTo12h(timePart) }].sort((a, b) =>
          a.value.localeCompare(b.value)
        )
      : TIME_12H_OPTIONS;

  const formattedTime = timePart ? formatHHmmTo12h(timePart) : '';

  return (
    <div
      className={`flex items-stretch ${minHeightClass} ${bgClass} border rounded-m3-sm overflow-hidden focus-within:border-2 focus-within:border-blue-600 focus-within:bg-white dark:focus-within:bg-m3-surface transition-all ${borderClass}`}
    >
      {/* Date Picker */}
      <div
        className={`relative flex items-center justify-center hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors ${
          compact ? 'w-[44%] min-w-[60px] px-1.5' : 'flex-1 min-w-0 px-3'
        }`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none inline-flex items-center justify-center gap-1 max-w-full overflow-hidden select-none"
        >
          {!compact && <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
          <span
            className={`whitespace-nowrap truncate text-xs sm:text-sm ${
              datePart
                ? 'font-semibold text-m3-on-surface dark:text-white'
                : 'font-medium text-slate-400 dark:text-slate-400'
            }`}
          >
            {formatCompactDateOnly(datePart) || 'Date'}
          </span>
          <ChevronDown className="w-3 h-3 text-slate-400 dark:text-slate-400 shrink-0" />
        </span>
        <input
          id={id}
          ref={inputRef}
          type="date"
          value={datePart}
          min={minDate}
          aria-describedby={ariaDescribedBy}
          onClick={(e) => {
            try { e.currentTarget.showPicker?.(); } catch (_) {}
          }}
          onChange={(e) => {
            const nextDate = e.target.value;
            if (nextDate) {
              onChange?.(`${nextDate}T${timePart || defaultTime}`);
            } else {
              onChange?.('');
            }
            try { e.currentTarget.blur(); } catch (_) {}
          }}
          className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer"
        />
      </div>

      {/* 12-Hour AM/PM Time Picker */}
      <div
        className={`relative flex items-center justify-center border-l border-m3-outline-variant/60 dark:border-m3-outline-variant/50 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors ${
          compact ? 'w-[56%] min-w-[82px] px-1' : 'flex-1 min-w-0 px-3'
        }`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none inline-flex items-center justify-center gap-1 max-w-full overflow-hidden select-none"
        >
          {!compact && <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
          <span
            className={`whitespace-nowrap truncate ${
              compact ? 'text-[11.5px] sm:text-sm' : 'text-xs sm:text-sm'
            } ${
              formattedTime
                ? 'font-semibold text-m3-on-surface dark:text-white'
                : 'font-medium text-slate-400 dark:text-slate-400'
            }`}
          >
            {formattedTime || 'Time'}
          </span>
          <ChevronDown className="w-3 h-3 text-slate-400 dark:text-slate-400 shrink-0" />
        </span>
        <select
          id={`${id}-time`}
          aria-label="Time (AM/PM)"
          value={timePart}
          onChange={(e) => {
            const nextTime = e.target.value;
            if (nextTime) {
              onChange?.(`${fallbackDate}T${nextTime}`);
            }
          }}
          className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer text-slate-900 bg-white dark:text-white dark:bg-slate-900"
        >
          <option value="">Time</option>
          {timeOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
