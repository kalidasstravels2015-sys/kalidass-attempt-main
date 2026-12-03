import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowLeft,
  X,
  ArrowRight,
  ChevronRight,
  Mountain,
  Landmark,
  Compass,
  Calculator,
  Loader2,
} from 'lucide-react';

const TYPE_TABS = [
  { id: 'all', label: 'All' },
  { id: 'hill', label: 'Hill Stations' },
  { id: 'temple', label: 'Temple Tours' },
  { id: 'outstation', label: 'Outstation' },
];

const FEATURED_WEEKEND = [
  { name: 'Kodaikanal', meta: '3 Days • From ₹16,284', url: '/services/chennai-to-kodaikanal-taxi/' },
  { name: 'Ooty', meta: '3 Days • From ₹17,040', url: '/services/chennai-to-ooty-taxi/' },
  { name: 'Pondicherry', meta: '1–2 Days • From ₹4,500', url: '/services/pondicherry-one-day-trip/' },
  { name: 'Yelagiri Hills', meta: '2 Days • From ₹7,500', url: '/services/chennai-to-yelagiri-hills/' },
  { name: 'Munnar', meta: '3 Days • From ₹18,020', url: '/services/chennai-to-munnar/' },
  { name: 'Coorg', meta: '3 Days • From ₹18,020', url: '/services/chennai-to-coorg/' },
  { name: 'Yercaud', meta: '2–3 Days • From ₹11,500', url: '/services/yercaud-hills-weekend/' },
  { name: 'Mahabalipuram', meta: '1 Day • From ₹2,200', url: '/services/mahabalipuram-ecr-temple-route/' },
];

const FEATURED_TEMPLES = [
  { name: 'Tirupati Balaji', meta: '1 Day • From ₹6,000', url: '/services/tirupati-package/' },
  { name: 'Kanchipuram', meta: '1 Day • From ₹3,500', url: '/services/kanchipuram-temple-trip/' },
  { name: 'Thiruvannamalai', meta: '1 Day • From ₹6,500', url: '/services/thiruvannamalai-girivalam-trip/' },
  { name: '9 Navagraha', meta: '2 Days • From ₹12,000', url: '/services/navagraha-tour/' },
  { name: 'Rameswaram', meta: '2 Days • From ₹18,500', url: '/services/rameswaram-2-days/' },
  { name: 'Sabarimala', meta: '3 Days • Pilgrimage', url: '/services/sabarimala-trip/' },
];

const FEATURED_OUTSTATION = [
  { name: 'Bangalore', meta: 'Expressway • From ₹14/km', url: '/services/chennai-to-bangalore-taxi/' },
  { name: 'Mysore', meta: '3 Days • Heritage Tour', url: '/services/chennai-to-mysore-taxi/' },
  { name: 'Madurai', meta: '2–3 Days • Temple City', url: '/services/chennai-to-madurai-taxi/' },
  { name: 'Trichy', meta: '2 Days • Rockfort & Srirangam', url: '/services/chennai-to-trichy-taxi/' },
  { name: 'Coimbatore', meta: '2–3 Days • Western Corridor', url: '/services/chennai-to-coimbatore/' },
  { name: 'Kanyakumari', meta: '3 Days • Coastal Tip', url: '/services/chennai-to-kanyakumari/' },
  { name: 'Vellore', meta: '1 Day • Golden Temple & CMC', url: '/services/vellore-golden-temple/' },
  { name: 'Velankanni', meta: '1–2 Days • Basilica Shrine', url: '/services/chennai-to-velankanni/' },
];

const SYNONYMS = {
  tirupathi: 'tirupati',
  balaji: 'tirupati',
  pondy: 'pondicherry',
  puducherry: 'pondicherry',
  mahabs: 'mahabalipuram',
  mamallapuram: 'mahabalipuram',
  sabarimalai: 'sabarimala',
  ayyappa: 'sabarimala',
  'tv malai': 'thiruvannamalai',
  girivalam: 'thiruvannamalai',
  velankanni: 'velankanni',
  kodai: 'kodaikanal',
  'kodai lake': 'kodaikanal',
  bengaluru: 'bangalore',
  mysuru: 'mysore',
  tiruchirappalli: 'trichy',
};

const HILL_KEYWORDS = /kodaikanal|ooty|munnar|coorg|yelagiri|yercaud|wayanad|valparai|kolli|hogenakkal|courtallam|pondicherry|mahabalipuram|city-tour|weekend/i;

function classifyDestination(item) {
  const cat = (item.category || '').toLowerCase();
  const url = (item.url || '').toLowerCase();
  if (
    cat.includes('temple') ||
    url.includes('temple') ||
    url.includes('tirupati') ||
    url.includes('navagraha') ||
    url.includes('sabarimala') ||
    url.includes('rameswaram') ||
    url.includes('thiruvannamalai') ||
    url.includes('velankanni') ||
    url.includes('palani') ||
    url.includes('srikalahasti') ||
    url.includes('kanipakam') ||
    url.includes('thirukadaiyur')
  ) {
    return 'temple';
  }
  if (HILL_KEYWORDS.test(url) || HILL_KEYWORDS.test(item.title || '')) {
    return 'hill';
  }
  return 'outstation';
}

function expandQuery(raw) {
  let q = raw.trim().toLowerCase();
  if (!q) return '';
  for (const [alias, canonical] of Object.entries(SYNONYMS)) {
    if (q === alias || q.includes(alias)) {
      q = `${q} ${canonical}`;
    }
  }
  return q;
}

function scoreItem(item, tokens) {
  const title = item.title.toLowerCase();
  const category = item.category.toLowerCase();
  const subtitle = item.subtitle.toLowerCase();
  const keywords = item.keywords.toLowerCase();

  let score = 0;
  for (const token of tokens) {
    if (title.includes(token)) {
      score += title.startsWith(token) ? 12 : 8;
    } else if (category.includes(token)) {
      score += 5;
    } else if (subtitle.includes(token)) {
      score += 4;
    } else if (keywords.includes(token)) {
      score += 2;
    } else {
      return 0;
    }
  }
  return score;
}

let lastLoggedSearchTerm = '';
function trackSearch(term) {
  const clean = (term || '').trim();
  if (typeof window !== 'undefined' && clean.length >= 3) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'search', { search_term: clean });
    }
    if (clean.toLowerCase() !== lastLoggedSearchTerm && typeof window.trackSiteActivity === 'function') {
      lastLoggedSearchTerm = clean.toLowerCase();
      window.trackSiteActivity({
        calculatorEngine: 'Site Search',
        tripType: 'Search',
        pickup: 'Website',
        drop: clean,
        vehicle: '-',
        distanceKm: '-',
        estimatedFare: 0,
        status: 'Site Search',
      });
    }
  }
}

export default function SiteSearchModal() {
  const dialogRef = useRef(null);
  const inputRef = useRef(null);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [activeIndex, setActiveIndex] = useState(0);

  const loadIndex = async () => {
    if (items.length > 0 || loading) return;
    setLoading(true);
    setFetchError(false);
    try {
      let res = await fetch('/api/search-index.json/');
      if (!res.ok) {
        res = await fetch('/api/search-index.json');
      }
      if (!res.ok) throw new Error('Failed to load search index');
      const data = await res.json();
      const destinationOnly = Array.isArray(data.items)
        ? data.items.filter((item) => item.type === 'package')
        : [];
      setItems(destinationOnly);
    } catch {
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  };

  const openModal = (prefillQuery) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof prefillQuery === 'string') {
      setQuery(prefillQuery);
      setActiveIndex(0);
    }
    loadIndex();
    if (!dialog.open) {
      dialog.showModal();
    }
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const closeModal = () => {
    const dialog = dialogRef.current;
    if (dialog && dialog.open) {
      dialog.close();
    }
  };

  useEffect(() => {
    const handleOpenEvent = (e) => {
      const detailQuery = e?.detail && typeof e.detail.query === 'string' ? e.detail.query : undefined;
      openModal(detailQuery);
    };
    window.addEventListener('open-site-search', handleOpenEvent);

    const urlParams = new URLSearchParams(window.location.search);
    const urlQuery = urlParams.get('q');
    if (urlQuery && urlQuery.trim()) {
      openModal(urlQuery.trim());
    } else if (window.__pendingSiteSearchOpen) {
      window.__pendingSiteSearchOpen = false;
      openModal();
    }

    const handleGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dialogRef.current?.open) {
          closeModal();
        } else {
          openModal();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);

    const dialog = dialogRef.current;
    let cleanupBackdrop = null;
    if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onDown = (e) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e) => {
        if (pressedOutside && isOutside(e)) dialog.close();
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupBackdrop = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      window.removeEventListener('open-site-search', handleOpenEvent);
      window.removeEventListener('keydown', handleGlobalKeyDown);
      if (cleanupBackdrop) cleanupBackdrop();
    };
  }, []);

  useEffect(() => {
    if (query.trim().length < 3) return;
    const timer = setTimeout(() => trackSearch(query), 900);
    return () => clearTimeout(timer);
  }, [query]);

  const filteredResults = useMemo(() => {
    const pool =
      activeTab === 'all'
        ? items
        : items.filter((item) => classifyDestination(item) === activeTab);

    const expanded = expandQuery(query);
    if (!expanded) {
      return pool;
    }
    const tokens = expanded.split(/\s+/).filter(Boolean);
    return pool
      .map((item) => ({ item, score: scoreItem(item, tokens) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 25)
      .map((entry) => entry.item);
  }, [items, query, activeTab]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, activeTab]);

  const handleInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filteredResults.length ? (prev + 1) % filteredResults.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredResults.length ? (prev - 1 + filteredResults.length) % filteredResults.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.isComposing || e.keyCode === 229) return;
      const selected = filteredResults[activeIndex];
      if (selected) {
        trackSearch(query || selected.title);
        closeModal();
        window.location.href = selected.url;
      }
    }
  };

  const renderDestinationIcon = (item) => {
    const bucket = classifyDestination(item);
    if (bucket === 'temple') return <Landmark className="w-4 h-4 text-amber-600" aria-hidden="true" />;
    if (bucket === 'hill') return <Mountain className="w-4 h-4 text-emerald-600" aria-hidden="true" />;
    return <Compass className="w-4 h-4 text-m3-primary" aria-hidden="true" />;
  };

  const isExploreMode = !query.trim() && activeTab === 'all';

  return (
    <dialog
      ref={dialogRef}
      id="site-search-dialog"
      closedby="any"
      aria-labelledby="site-search-title"
      className="w-full h-full max-w-none max-h-none m-0 rounded-none sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:h-auto sm:max-h-[85vh] sm:m-auto sm:rounded-[28px] bg-m3-surface text-m3-on-surface sm:shadow-m3-4 sm:border sm:border-m3-outline-variant/60 p-0 backdrop:bg-m3-scrim/60 backdrop:backdrop-blur-sm overflow-hidden"
    >
      <div className="flex flex-col h-full sm:max-h-[85vh]">
        <h1 id="site-search-title" className="sr-only">
          Search and browse destinations and tour packages
        </h1>

        {/* Google Material 3 Search App Bar */}
        <div className="flex items-center gap-1.5 px-2 sm:px-3 min-h-[56px] border-b border-m3-outline-variant/50 bg-m3-surface shrink-0">
          <button
            type="button"
            onClick={closeModal}
            aria-label="Back"
            className="w-11 h-11 rounded-full flex items-center justify-center text-m3-on-surface hover:bg-m3-surface-container transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <label htmlFor="site-search-input" className="sr-only">
            Where do you want to go?
          </label>
          <input
            ref={inputRef}
            id="site-search-input"
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Where do you want to go?"
            autoComplete="off"
            className="w-full bg-transparent text-base text-m3-on-surface placeholder:text-m3-on-surface-variant/75 focus:outline-none py-2"
          />

          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="w-11 h-11 rounded-full flex items-center justify-center text-m3-on-surface-variant hover:bg-m3-surface-container transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <span className="hidden sm:inline-flex px-2.5 py-1 mr-1 rounded-lg text-[11px] font-semibold text-m3-on-surface-variant bg-m3-surface-container shrink-0">
              Esc
            </span>
          )}
        </div>

        {/* 4 Clean Category Tabs (fit cleanly on mobile without clipping) */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-m3-outline-variant/40 bg-m3-surface overflow-x-auto no-scrollbar shrink-0">
          {TYPE_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-m3-primary text-m3-on-primary shadow-xs'
                    : 'bg-m3-surface-container text-m3-on-surface-variant hover:bg-m3-surface-container-high'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Destination Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-6 bg-m3-surface-container-lowest/40">
          {isExploreMode ? (
            <>
              {/* Section 1: Hill Stations & Weekend Getaways */}
              <section aria-labelledby="browse-weekend-heading">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 id="browse-weekend-heading" className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant">
                    Hill Stations &amp; Weekend Getaways
                  </h2>
                  <a
                    href="/services/tours/weekend-packages/"
                    onClick={closeModal}
                    className="text-xs font-semibold text-m3-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    <span>See all</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {FEATURED_WEEKEND.map((dest) => (
                    <a
                      key={dest.url}
                      href={dest.url}
                      onClick={() => {
                        trackSearch(dest.name);
                        closeModal();
                      }}
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-m3-surface border border-m3-outline-variant/60 hover:border-m3-primary/50 hover:bg-m3-surface-container-low transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-m3-on-surface truncate">{dest.name}</div>
                        <div className="text-[11px] text-m3-on-surface-variant truncate mt-0.5">{dest.meta}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-m3-on-surface-variant shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </section>

              {/* Section 2: Popular Temple Tours */}
              <section aria-labelledby="browse-temples-heading">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 id="browse-temples-heading" className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant">
                    Popular Temple Tours
                  </h2>
                  <a
                    href="/services/tours/temple-tours/"
                    onClick={closeModal}
                    className="text-xs font-semibold text-m3-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    <span>See all</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {FEATURED_TEMPLES.map((dest) => (
                    <a
                      key={dest.url}
                      href={dest.url}
                      onClick={() => {
                        trackSearch(dest.name);
                        closeModal();
                      }}
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-m3-surface border border-m3-outline-variant/60 hover:border-m3-primary/50 hover:bg-m3-surface-container-low transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-m3-on-surface truncate">{dest.name}</div>
                        <div className="text-[11px] text-m3-on-surface-variant truncate mt-0.5">{dest.meta}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-m3-on-surface-variant shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </section>

              {/* Section 3: Outstation Cities */}
              <section aria-labelledby="browse-outstation-heading">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 id="browse-outstation-heading" className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant">
                    Outstation Cities
                  </h2>
                  <a
                    href="/services/#all-destinations"
                    onClick={closeModal}
                    className="text-xs font-semibold text-m3-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    <span>See all</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {FEATURED_OUTSTATION.map((dest) => (
                    <a
                      key={dest.url}
                      href={dest.url}
                      onClick={() => {
                        trackSearch(dest.name);
                        closeModal();
                      }}
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-m3-surface border border-m3-outline-variant/60 hover:border-m3-primary/50 hover:bg-m3-surface-container-low transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-m3-on-surface truncate">{dest.name}</div>
                        <div className="text-[11px] text-m3-on-surface-variant truncate mt-0.5">{dest.meta}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-m3-on-surface-variant shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </section>
            </>
          ) : (
            /* Filtered Search / Category Results List */
            <div className="space-y-1">
              {loading && (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-m3-on-surface-variant">
                  <Loader2 className="w-4 h-4 animate-spin text-m3-primary" />
                  <span>Loading destinations...</span>
                </div>
              )}

              {fetchError && !loading && (
                <div className="py-10 text-center text-sm text-m3-on-surface-variant">
                  Unable to load destinations right now.{' '}
                  <a href="/services/#all-destinations" onClick={closeModal} className="text-m3-primary font-semibold underline">
                    Browse all destinations
                  </a>
                </div>
              )}

              {!loading && !fetchError && filteredResults.length === 0 && (
                <div className="py-10 px-4 text-center space-y-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-m3-on-surface">
                      No dedicated package page for &ldquo;{query.trim()}&rdquo;
                    </p>
                    <p className="text-xs text-m3-on-surface-variant">
                      We cover all South India routes at flat per-km rates.
                    </p>
                  </div>
                  <a
                    href="/calculator/"
                    onClick={() => {
                      trackSearch(query);
                      closeModal();
                    }}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-m3-primary hover:bg-m3-primary/90 text-m3-on-primary text-xs sm:text-sm font-bold shadow-xs transition-colors"
                  >
                    <Calculator className="w-4 h-4" aria-hidden="true" />
                    <span>Calculate fare to {query.trim()}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>
              )}

              {!loading &&
                !fetchError &&
                filteredResults.map((item, idx) => {
                  const isHighlighted = idx === activeIndex;
                  return (
                    <a
                      key={item.id}
                      href={item.url}
                      onClick={() => {
                        trackSearch(query || item.title);
                        closeModal();
                      }}
                      className={`flex items-center justify-between gap-3 px-3 py-3 rounded-2xl transition-colors ${
                        isHighlighted
                          ? 'bg-m3-primary-container/40 text-m3-on-surface'
                          : 'hover:bg-m3-surface-container/70 text-m3-on-surface'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-m3-surface-container flex items-center justify-center shrink-0">
                          {renderDestinationIcon(item)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-m3-on-surface truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-m3-on-surface-variant truncate">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.badge && (
                          <span className="text-xs font-bold text-m3-primary whitespace-nowrap">
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 text-m3-on-surface-variant" aria-hidden="true" />
                      </div>
                    </a>
                  );
                })}
            </div>
          )}
        </div>

        {/* Clean Footer */}
        <div className="flex items-center justify-between px-4 py-3 text-xs text-m3-on-surface-variant bg-m3-surface border-t border-m3-outline-variant/40 shrink-0">
          <span className="hidden sm:inline">↑ ↓ to navigate • Enter to open</span>
          <span className="sm:hidden">All South India destinations</span>
          <a
            href="/services/#all-destinations"
            onClick={closeModal}
            className="font-bold text-m3-primary hover:underline inline-flex items-center gap-1"
          >
            <span>Browse all destinations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </dialog>
  );
}
