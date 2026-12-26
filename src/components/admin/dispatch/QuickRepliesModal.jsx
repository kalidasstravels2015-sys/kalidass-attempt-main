import React, { useState, useMemo } from 'react';
import {
  X,
  Search,
  Copy,
  Send,
  Plus,
  Trash2,
  RotateCcw,
  MessageSquareText
} from 'lucide-react';
import {
  DEFAULT_QUICK_REPLIES,
  loadQuickReplies,
  saveQuickReplies
} from './whatsappOpsStore.js';
import { buildWhatsAppUrl } from '../../../utils/adminBookingHelper.js';

export default function QuickRepliesModal({ isOpen, onClose, showToast }) {
  const [replies, setReplies] = useState(() => loadQuickReplies());
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [targetPhone, setTargetPhone] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newShortcut, setNewShortcut] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Custom');
  const [newBody, setNewBody] = useState('');

  const categories = useMemo(() => {
    const set = new Set(replies.map((r) => r.category || 'Custom'));
    return ['ALL', ...Array.from(set)];
  }, [replies]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return replies.filter((r) => {
      const catOk = category === 'ALL' || r.category === category;
      if (!catOk) return false;
      if (!q) return true;
      return (
        String(r.shortcut || '').toLowerCase().includes(q) ||
        String(r.title || '').toLowerCase().includes(q) ||
        String(r.body || '').toLowerCase().includes(q)
      );
    });
  }, [replies, search, category]);

  if (!isOpen) return null;

  const handleCopy = async (item) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(item.body);
      } else {
        const ta = document.createElement('textarea');
        ta.value = item.body;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast?.(`Copied ${item.shortcut} to clipboard!`);
    } catch (_) {
      showToast?.('Could not copy automatically. Please copy manually.');
    }
  };

  const handleSendWhatsApp = (item) => {
    const cleanPhone = String(targetPhone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showToast?.('Enter a 10-digit customer phone above to open WhatsApp directly.');
      return;
    }
    window.open(buildWhatsAppUrl(cleanPhone, item.body), '_blank', 'noopener,noreferrer');
  };

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) {
      showToast?.('Title and message text are required.');
      return;
    }
    const rawSc = newShortcut.trim() || newTitle.trim().toLowerCase().replace(/\s+/g, '');
    const shortcut = rawSc.startsWith('/') ? rawSc : `/${rawSc}`;
    const item = {
      id: `qr_custom_${Date.now()}`,
      shortcut,
      title: newTitle.trim(),
      category: newCategory.trim() || 'Custom',
      body: newBody.trim()
    };
    const next = [item, ...replies];
    setReplies(next);
    saveQuickReplies(next);
    setNewShortcut('');
    setNewTitle('');
    setNewBody('');
    setShowAddForm(false);
    showToast?.(`Saved Quick Reply ${shortcut}`);
  };

  const handleDelete = (id) => {
    const next = replies.filter((r) => r.id !== id);
    setReplies(next);
    saveQuickReplies(next);
    showToast?.('Quick Reply removed.');
  };

  const handleResetDefaults = () => {
    if (!window.confirm('Restore all default Kalidass Travels Quick Replies?')) return;
    setReplies(DEFAULT_QUICK_REPLIES);
    saveQuickReplies(DEFAULT_QUICK_REPLIES);
    showToast?.('Default Quick Replies restored.');
  };

  return (
    <div
      data-hide-contact-dock="true"
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] w-full sm:max-w-2xl max-h-[88dvh] rounded-[28px] shadow-2xl flex flex-col overflow-hidden text-[var(--md-sys-color-on-surface)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[var(--md-sys-color-surface-container)] border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MessageSquareText className="w-5 h-5 text-[var(--md-sys-color-on-surface-variant)]" />
            <div>
              <h2 className="font-semibold text-base text-[var(--md-sys-color-on-surface)]">WhatsApp quick replies</h2>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Tap to copy or send directly to a phone
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[44px] px-4 rounded-full bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              title="Reset to Defaults"
              className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Target Phone */}
        <div className="p-3 border-b border-slate-200 dark:border-[#3C4043] bg-slate-50 dark:bg-[#242628] space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#9AA0A6] absolute left-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search /advance, /pondy, tirupati..."
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-[#4A4E52] bg-white dark:bg-[#1E1F20]"
              />
            </div>
            <input
              type="tel"
              value={targetPhone}
              onChange={(e) => setTargetPhone(e.target.value)}
              placeholder="Optional customer phone (e.g. 9840012345)"
              className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-[#4A4E52] bg-white dark:bg-[#1E1F20] font-mono"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition ${
                  category === cat
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-300 dark:border-[#4A4E52] hover:bg-slate-100 dark:hover:bg-[#303235]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Add Form */}
        {showAddForm && (
          <form onSubmit={handleAdd} className="p-3 bg-amber-50 dark:bg-amber-950/45 border-b border-amber-200 dark:border-amber-800/60 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newShortcut}
                onChange={(e) => setNewShortcut(e.target.value)}
                placeholder="Shortcut (e.g. /airport)"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-700/60 bg-white dark:bg-[#1E1F20] font-mono"
              />
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Title (e.g. Airport Pickup Note)"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-700/60 bg-white dark:bg-[#1E1F20]"
                required
              />
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-700/60 bg-white dark:bg-[#1E1F20]"
              />
            </div>
            <textarea
              rows={3}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Paste exact WhatsApp message template..."
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-700/60 bg-white dark:bg-[#1E1F20]"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-[#C4C7C5] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-bold bg-slate-900 text-white rounded-lg"
              >
                Save Quick Reply
              </button>
            </div>
          </form>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500 dark:text-[#9AA0A6]">
              No quick replies match "{search}".
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="border border-slate-200 dark:border-[#3C4043] rounded-2xl p-3 bg-white dark:bg-[#1E1F20] hover:border-slate-300 dark:hover:border-[#5F6368] transition space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 text-[11px] font-mono font-bold">
                        {item.shortcut}
                      </span>
                      <span className="font-bold text-xs text-slate-900 dark:text-[#E3E3E3]">{item.title}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5]">
                        {item.category}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    title="Delete Quick Reply"
                    className="p-1 text-slate-400 dark:text-[#9AA0A6] hover:text-rose-600 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <pre className="text-[11px] text-slate-700 dark:text-[#C4C7C5] whitespace-pre-wrap font-sans bg-slate-50 dark:bg-[#242628] p-2.5 rounded-xl border border-slate-100 dark:border-[#2E3134] leading-relaxed">
                  {item.body}
                </pre>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendWhatsApp(item)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send WA</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
