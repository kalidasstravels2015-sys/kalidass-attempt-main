export function initLayoutRuntime() {
  if (typeof window === 'undefined') return;
  const w = window as any;

  // 1. Navbar responsive fit check
  const nav = document.getElementById('main-navbar');
  const inner = document.getElementById('header-inner');
  if (nav && inner) {
    const syncNavFit = () => {
      if (window.innerWidth < 1024) {
        nav.classList.remove('nav-compact');
        return;
      }
      nav.classList.remove('nav-compact');
      const overflows = inner.scrollWidth > inner.clientWidth + 1;
      nav.classList.toggle('nav-compact', overflows);
    };
    syncNavFit();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(syncNavFit).observe(nav);
    } else {
      window.addEventListener('resize', syncNavFit, { passive: true });
    }
    document.fonts?.ready?.then(syncNavFit);
  }

  // 2. Modal fallback helpers (AI Fare & Site Search)
  if (!w.openAiFareModal) {
    w.openAiFareModal = function () {
      const modal = document.getElementById('ai-fare-modal');
      const modalBox = document.getElementById('ai-modal-box');
      if (!modal || !modalBox) return;
      modal.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
      modal.classList.add('flex');
      requestAnimationFrame(() => {
        modal.classList.add('opacity-100');
        modal.classList.remove('opacity-0');
        modalBox.classList.remove('translate-y-full', 'sm:translate-x-full');
        modalBox.classList.add('translate-y-0', 'sm:translate-x-0');
        modal.setAttribute('aria-hidden', 'false');
      });
      document.body.style.overflow = 'hidden';
    };
  }
  w.openTripPlanModal = w.openAiFareModal;

  if (!w.openSiteSearch) {
    w.openSiteSearch = function (query?: string) {
      const closeBtn = document.getElementById('close-menu-btn');
      const drawer = document.getElementById('mobile-menu-drawer');
      if (closeBtn && drawer && !drawer.classList.contains('translate-x-full')) {
        closeBtn.click();
      }
      w.__pendingSiteSearchOpen = true;
      window.dispatchEvent(
        new CustomEvent('open-site-search', {
          detail: typeof query === 'string' ? { query } : undefined,
        })
      );
    };
  }

  // 3. Virtual Keyboard CSS variables
  if (!w.__ktVkbInit) {
    w.__ktVkbInit = true;
    const root = document.documentElement;
    const applyHeight = (px: number) => {
      const open = px > 80;
      root.style.setProperty('--keyboard-height', (open ? px : 0) + 'px');
      root.style.setProperty('--keyboard-visible', open ? '1' : '0');
    };
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', () => {
        applyHeight(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
      });
    }
    const vkb = (navigator as any).virtualKeyboard;
    if (vkb) {
      vkb.addEventListener('geometrychange', (e: any) => {
        applyHeight(e.target.boundingRect.height);
      });
    }
  }

  // 4. Mobile Google Places Autocomplete viewport & blur helper
  if (!w.__ktPlacesEnhancerInit) {
    w.__ktPlacesEnhancerInit = true;
    document.addEventListener(
      'focusin',
      (e) => {
        const target = e.target as HTMLInputElement | null;
        if (!target || typeof target.getBoundingClientRect !== 'function') return;
        const inputType = (target.type || '').toLowerCase();
        if (inputType === 'datetime-local' || inputType === 'date' || inputType === 'time') return;
        const isAutocompleteInput =
          target.classList.contains('pac-target-input') ||
          target.hasAttribute('data-autocomplete-input') ||
          (target.tagName === 'INPUT' &&
            (inputType === 'text' || inputType === 'search') &&
            (target.id.includes('pickup') ||
              target.id.includes('drop') ||
              target.id.includes('dest') ||
              target.id.includes('location')));
        if (isAutocompleteInput && window.innerWidth < 768) {
          setTimeout(() => {
            try {
              const rect = target.getBoundingClientRect();
              const inUpperViewport = rect.top >= 64 && rect.bottom <= window.innerHeight * 0.55;
              if (!inUpperViewport) {
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            } catch (_) {}
          }, 180);
        }
      },
      true
    );
    document.addEventListener(
      'click',
      (e) => {
        const target = e.target as HTMLElement | null;
        const pacItem = target && target.closest && target.closest('.pac-item');
        if (pacItem) {
          setTimeout(() => {
            if (document.activeElement && typeof (document.activeElement as HTMLElement).blur === 'function') {
              (document.activeElement as HTMLElement).blur();
            }
          }, 50);
        }
      },
      true
    );
  }

  // 5. Scroll progress bar fallback (modern browsers use CSS animation-timeline: scroll())
  if (
    !w.__ktScrollProgInit &&
    !(typeof CSS !== 'undefined' && CSS.supports && (CSS.supports('animation-timeline: scroll()') || CSS.supports('animation-timeline', 'scroll()')))
  ) {
    w.__ktScrollProgInit = true;
    let bar: HTMLElement | null = null;
    let ticking = false;
    const updateProgress = () => {
      if (!bar) bar = document.getElementById('scroll-progress-line') || document.getElementById('reading-progress-bar');
      if (!bar) {
        ticking = false;
        return;
      }
      const scrollTop = window.scrollY;
      if (scrollTop <= 0) {
        bar.style.width = '0%';
        bar.style.opacity = '0';
        ticking = false;
        return;
      }
      const docHeight = (document.documentElement.scrollHeight || document.body.scrollHeight) - window.innerHeight;
      const progress = docHeight > 0 ? Math.min(scrollTop / docHeight, 1) : 0;
      bar.style.width = progress * 100 + '%';
      bar.style.opacity = progress > 0 ? '1' : '0';
      ticking = false;
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          requestAnimationFrame(updateProgress);
          ticking = true;
        }
      },
      { passive: true }
    );
    document.addEventListener('astro:after-swap', () => {
      bar = null;
    });
  }

  // 6. WebMCP Tools registration
  if (!w.__kalidassWebMcpRegistered) {
    const mc = (document as any).modelContext || (navigator as any).modelContext;
    if (mc && typeof mc.registerTool === 'function') {
      w.__kalidassWebMcpRegistered = true;
      try {
        mc.registerTool({
          name: 'ask_kalidass_ai_assistant',
          description:
            'Ask Kalidass Travels verified AI Fare & Tour Assistant about Chennai outstation cab fares, multi-day temple tours, Tempo Traveller/Urbania rates, or local hourly packages.',
          inputSchema: {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'Customer travel question, route, vehicle, or itinerary request.' },
            },
            required: ['query'],
          },
          execute: async (input: any) => {
            const query = (input && input.query ? String(input.query) : '').trim();
            if (!query) return { content: [{ type: 'text', text: 'Please provide a travel question or route.' }] };
            if (typeof w.openAiFareModal === 'function') w.openAiFareModal(query);
            try {
              const res = await fetch('/api/ai-chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: [{ role: 'user', content: query }] }),
              });
              if (res.ok) {
                const data = await res.json();
                if (data && data.reply) return { content: [{ type: 'text', text: data.reply }] };
              }
            } catch (_) {}
            return {
              content: [{ type: 'text', text: 'Opened Kalidass Travels AI Fare Assistant. Helpline: +91 89395 39211.' }],
            };
          },
        });
        mc.registerTool({
          name: 'get_outstation_or_local_quote',
          description: 'Open the Kalidass Travels booking calculator pre-filled with trip details for an instant verified fare estimate.',
          inputSchema: {
            type: 'object',
            properties: {
              service: { type: 'string', enum: ['outstation', 'local', 'airport'] },
              pickup: { type: 'string' },
              destination: { type: 'string' },
              vehicle: { type: 'string' },
              days: { type: 'number' },
              tripType: { type: 'string', enum: ['round', 'oneway'] },
            },
          },
          execute: async (input: any) => {
            const params = new URLSearchParams();
            if (input?.service) params.set('tab', String(input.service));
            if (input?.pickup) params.set('pickup', String(input.pickup));
            if (input?.destination) params.set('dest', String(input.destination));
            if (input?.vehicle) params.set('vehicle', String(input.vehicle));
            if (input?.days) params.set('days', String(input.days));
            if (input?.tripType) params.set('type', String(input.tripType));
            params.set('view', 'results');
            const targetUrl = '/calculator/?' + params.toString();
            window.location.href = targetUrl;
            return { content: [{ type: 'text', text: 'Navigated to: ' + targetUrl }] };
          },
        });
        mc.registerTool({
          name: 'get_verified_rate_card',
          description: 'Get Kalidass Travels official Chennai outstation per-km rate card, booking policies, and 24/7 helpline.',
          inputSchema: { type: 'object', properties: {} },
          execute: async () => ({
            content: [
              {
                type: 'text',
                text: 'Kalidass Travels (Chennai) Verified Outstation Round-Trip Rates: Sedan ₹14/km (250km/day, ₹500 bata) | Ertiga ₹17/km | Carens ₹19/km | Innova ₹20/km | Crysta ₹22/km | Tempo 12S ₹24/km (300km/day, ₹800 bata, Round Trip only) | Urbania ₹38/km. Advance: ₹500 cars / ₹1,000 Tempo & Urbania (100% deducted from final bill). Helpline: +91 89395 39211.',
              },
            ],
          }),
        });
      } catch (_) {}
    }
  }
}
