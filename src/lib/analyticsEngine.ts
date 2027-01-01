export function initAnalyticsEngine() {
  if (typeof window === 'undefined' || (window as any).__ktAnalyticsInit) return;
  (window as any).__ktAnalyticsInit = true;

  const ds = document.documentElement.dataset;
  const gaId = ds.gaId || 'G-61YQMR8J7H';
  const googleAdsId = ds.adsId || 'AW-18463679349';
  const adsLabelCall = ds.adsCall || '';
  const adsLabelWhatsApp = ds.adsWa || '';
  const adsLabelQuote = ds.adsQuote || '';
  const adsLabelBooking = ds.adsBooking || '';
  if (ds.ktSheet !== undefined) {
    (window as any).KT_SHEET_WEBHOOK_URL = ds.ktSheet;
  }

  const w = window as any;
  w.dataLayer = w.dataLayer || [];
  const gtag: (...args: any[]) => void =
    typeof w.gtag === 'function'
      ? w.gtag
      : function () {
          w.dataLayer.push(arguments);
        };
  w.gtag = gtag;

  gtag('js', new Date());
  gtag('consent', 'default', {
    ad_storage: 'granted',
    analytics_storage: 'granted',
    ad_user_data: 'granted',
    ad_personalization: 'granted',
  });
  gtag('config', gaId, {
    transport_type: 'beacon',
    allow_google_signals: true,
    allow_ad_personalization_signals: true,
  });
  gtag('config', googleAdsId, {
    transport_type: 'beacon',
    allow_ad_personalization_signals: true,
  });

  w.GOOGLE_ADS_ID = googleAdsId;
  w.GOOGLE_ADS_LABELS = {
    call: adsLabelCall,
    whatsapp: adsLabelWhatsApp,
    quote: adsLabelQuote,
    booking: adsLabelBooking,
    qualified_booking: adsLabelBooking || adsLabelWhatsApp || '',
  };

  w.getKtAttribution = function () {
    const key = 'kt_attribution_v1';
    let stored: Record<string, any> = {};
    try {
      stored = JSON.parse(sessionStorage.getItem(key) || '{}') || {};
    } catch (_) {}
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const fields = ['gclid', 'wbraid', 'gbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
      let changed = false;
      for (const k of fields) {
        const v = sp.get(k);
        if (v && v.trim()) {
          stored[k] = v.trim();
          changed = true;
        }
      }
      if (!stored.landingPage) {
        stored.landingPage = window.location.pathname || '/';
        changed = true;
      }
      if (changed) {
        sessionStorage.setItem(key, JSON.stringify(stored));
      }
    } catch (_) {}
    return stored;
  };
  w.getKtAttribution();

  w.trackSiteActivity = function (payload: any) {
    try {
      const attr = typeof w.getKtAttribution === 'function' ? w.getKtAttribution() : {};
      const rawTitle = document.title || '';
      const cleanPageTitle = rawTitle.split(/\s+[|\u2014\u2013-]\s+/)[0].trim();
      const currentPath = window.location?.pathname || '/';
      const meta = Object.assign({}, (payload && payload.meta) || {}, {
        utm_source: attr.utm_source || '',
        utm_medium: attr.utm_medium || '',
        utm_campaign: attr.utm_campaign || '',
        utm_term: attr.utm_term || '',
        has_gclid: Boolean(attr.gclid || attr.wbraid || attr.gbraid),
        landingPage: attr.landingPage || currentPath,
        pageTitle: (payload && payload.meta && payload.meta.pageTitle) || cleanPageTitle,
      });
      const body = Object.assign(
        {
          sourcePage: currentPath,
          timestamp: new Date().toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
        },
        payload || {},
        { meta }
      );
      if (typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon('/api/record-calculation', new Blob([JSON.stringify(body)], { type: 'application/json' }));
      } else if (typeof fetch === 'function') {
        fetch('/api/record-calculation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          keepalive: true,
        }).catch(() => {});
      }
      if (typeof w.clarity === 'function') {
        if (attr.utm_campaign) w.clarity('set', 'utm_campaign', attr.utm_campaign);
        if (attr.utm_term) w.clarity('set', 'utm_term', attr.utm_term);
        if (body.status) w.clarity('set', 'last_activity', body.status);
      }
    } catch (_) {}
  };

  const ktLastConvByChannel: Record<string, { ts: number; value: number }> = {};
  w.reportGoogleAdsConversion = function (type: string, params: any = {}) {
    if (typeof w.loadThirdParties === 'function') {
      w.loadThirdParties();
    }
    const adsId = w.GOOGLE_ADS_ID || 'AW-18463679349';
    const labels = w.GOOGLE_ADS_LABELS || {};
    const label = labels[type] || (type === 'qualified_booking' ? labels.booking || labels.whatsapp || '' : '');
    let numericValue = Number(params.value || params.fare || 1.0);
    if (!isFinite(numericValue) || numericValue <= 0) numericValue = 1.0;

    const channel = type === 'call' ? 'call' : 'lead';
    const nowTs = Date.now();
    const prev = ktLastConvByChannel[channel];
    if (prev && nowTs - prev.ts < 2500 && !(numericValue > 1 && prev.value <= 1)) {
      if (typeof params.event_callback === 'function') params.event_callback();
      return;
    }
    ktLastConvByChannel[channel] = { ts: nowTs, value: numericValue };

    if (label && typeof gtag === 'function') {
      const convPayload: Record<string, any> = {
        send_to: adsId + '/' + label,
        value: numericValue,
        currency: 'INR',
        transport_type: 'beacon',
      };
      const txId = params.quoteId || params.quote_id || params.transaction_id;
      if (txId) convPayload.transaction_id = String(txId);
      if (typeof params.event_callback === 'function') {
        convPayload.event_callback = params.event_callback;
        convPayload.event_timeout = params.event_timeout || 1500;
      }
      gtag('event', 'conversion', convPayload);
    } else if (typeof params.event_callback === 'function') {
      params.event_callback();
    }

    if (typeof gtag === 'function') {
      gtag('event', 'ads_conversion_Request_quote_1', {
        event_category: type === 'qualified_booking' ? 'Qualified Lead' : 'Lead',
        event_label: params.event_label || (type === 'call' ? 'Phone Call' : type === 'whatsapp' ? 'WhatsApp Lead' : 'Quote Request'),
        lead_type: type,
        value: numericValue,
        currency: 'INR',
        transport_type: 'beacon',
        is_qualified: type === 'qualified_booking',
      });
      gtag('event', 'lead_' + type, Object.assign({ transport_type: 'beacon' }, params));
    }
  };

  w.gtagSendEvent = function (url: string, type = 'quote') {
    let navigated = false;
    const callback = function () {
      if (!navigated && typeof url === 'string') {
        navigated = true;
        window.location.href = url;
      }
    };
    if (typeof w.reportGoogleAdsConversion === 'function') {
      w.reportGoogleAdsConversion(type, { event_callback: callback, event_timeout: 1500 });
    } else if (typeof gtag === 'function') {
      gtag('event', 'ads_conversion_Request_quote_1', { event_callback: callback, event_timeout: 1500 });
    }
    setTimeout(callback, 1500);
    return false;
  };

  let lastLeadClickTime = 0;
  let lastLeadHref = '';
  document.addEventListener(
    'click',
    function (e) {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const link = target && target.closest ? target.closest('a') : null;
      if (!link) return;
      if (link.closest('[data-ads-tracked="true"]') || link.closest('#booking') || link.closest('[data-booking-engine]')) {
        return;
      }
      const href = link.getAttribute('href') || '';
      if (href.startsWith('tel:') || href.includes('wa.me') || href.includes('whatsapp.com')) {
        const isCall = href.startsWith('tel:');
        const leadType = isCall ? 'call' : 'whatsapp';
        const label = isCall ? 'Phone Call' : 'WhatsApp Lead';

        if (typeof w.reportGoogleAdsConversion === 'function') {
          w.reportGoogleAdsConversion(leadType, {
            event_label: label,
            source_page: window.location.pathname || '/',
          });
        }

        setTimeout(function () {
          const now = Date.now();
          if (now - lastLeadClickTime < 4000 && lastLeadHref === href) return;
          lastLeadClickTime = now;
          lastLeadHref = href;
          try {
            const rawTitle = document.title || '';
            const cleanTitle = rawTitle.split(/[-|—]/)[0].trim() || 'Website Visitor';
            const buttonText = (link.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
            const attr = typeof w.getKtAttribution === 'function' ? w.getKtAttribution() : {};
            const leadPayload = {
              leadType,
              status: isCall ? 'Call Clicked' : 'WhatsApp Clicked',
              calculatorEngine: isCall ? 'Direct Phone Dial' : 'Direct WhatsApp Click',
              tripType: 'Direct Inbound',
              sourcePage: window.location.pathname || '/',
              pickup: cleanTitle,
              drop: isCall ? href.replace('tel:', '') || '+91 89395 39211' : 'WhatsApp Chat',
              vehicle: 'General Inquiry',
              estimatedFare: 0,
              distanceKm: 'N/A',
              metadata: 'Button: ' + (buttonText || (isCall ? 'Call Now' : 'WhatsApp')),
              meta: {
                buttonText: buttonText || (isCall ? 'Call Now' : 'WhatsApp'),
                utm_source: attr.utm_source || '',
                utm_medium: attr.utm_medium || '',
                utm_campaign: attr.utm_campaign || '',
                utm_term: attr.utm_term || '',
                has_gclid: Boolean(attr.gclid || attr.wbraid || attr.gbraid),
                landingPage: attr.landingPage || window.location.pathname || '/',
              },
            };
            const payloadStr = JSON.stringify(leadPayload);
            const endpoint = window.location.origin + '/api/record-calculation';
            if (navigator.sendBeacon) {
              navigator.sendBeacon(endpoint, new Blob([payloadStr], { type: 'application/json' }));
            } else if (typeof fetch === 'function') {
              fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: payloadStr,
                keepalive: true,
              }).catch(() => {});
            }
          } catch (_) {}
        }, 0);
      }
    },
    { passive: true }
  );

  // Intelligent defer of GTM & Clarity
  const search = window.location?.search || '';
  const userAgent = navigator?.userAgent || '';
  const savedAttr = typeof w.getKtAttribution === 'function' ? w.getKtAttribution() : {};
  const hasPersistedAdClick = Boolean(savedAttr && (savedAttr.gclid || savedAttr.gbraid || savedAttr.wbraid));
  const isGoogleInspection = /Google-InspectionTool|AdsBot-Google|Mediapartners-Google/i.test(userAgent);
  const isGoogleAuditOrAd =
    hasPersistedAdClick ||
    search.includes('gclid') ||
    search.includes('gbraid') ||
    search.includes('wbraid') ||
    search.includes('gtm_debug') ||
    search.includes('_gl') ||
    (document.referrer && document.referrer.includes('tagassistant.google.com')) ||
    isGoogleInspection;
  const isAutomatedBot =
    navigator.webdriver ||
    /bot|crawler|spider|lighthouse|inspect|headless/i.test(userAgent) ||
    w.__lighthouse ||
    w._isLighthouse;
  if (isAutomatedBot && !isGoogleAuditOrAd) return;

  let scheduled = false;
  let injected = false;
  function isSlowNetwork() {
    try {
      const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
      if (!conn) return false;
      if (conn.saveData) return true;
      const et = String(conn.effectiveType || '').toLowerCase();
      return et === 'slow-2g' || et === '2g' || et === '3g';
    } catch (_) {
      return false;
    }
  }

  function injectThirdPartyScripts() {
    if (injected) return;
    injected = true;
    const gtmScript = document.createElement('script');
    gtmScript.src = 'https://www.googletagmanager.com/gtag/js?id=' + (w.GOOGLE_ADS_ID || gaId);
    gtmScript.async = true;
    document.head.appendChild(gtmScript);

    if (!isSlowNetwork()) {
      (function (c: any, l: Document, a: string, r: string, i: string) {
        c[a] =
          c[a] ||
          function () {
            (c[a].q = c[a].q || []).push(arguments);
          };
        const t = l.createElement(r) as HTMLScriptElement;
        t.async = true;
        t.src = 'https://www.clarity.ms/tag/' + i;
        const y = l.getElementsByTagName(r)[0];
        y?.parentNode?.insertBefore(t, y);
      })(window, document, 'clarity', 'script', 'yqqrmf11qu');
    }
  }

  function loadThirdParties(forceImmediate: boolean) {
    if (injected) return;
    cleanup();
    if (forceImmediate || document.readyState === 'complete') {
      injectThirdPartyScripts();
      return;
    }
    if (scheduled) return;
    scheduled = true;
    window.addEventListener(
      'load',
      function () {
        setTimeout(injectThirdPartyScripts, 250);
      },
      { once: true }
    );
  }
  w.loadThirdParties = function () {
    loadThirdParties(true);
  };

  if (isGoogleAuditOrAd) {
    loadThirdParties(true);
    return;
  }

  const events = ['pointerdown', 'touchstart', 'keydown', 'click', 'scroll'];
  function cleanup() {
    events.forEach((evt) => window.removeEventListener(evt, scheduleOnInteraction));
  }
  function scheduleOnInteraction(e: Event) {
    if (e && !e.isTrusted) return;
    cleanup();
    if ('requestIdleCallback' in window) {
      (window as any).requestIdleCallback(
        function () {
          setTimeout(() => loadThirdParties(false), 500);
        },
        { timeout: 2500 }
      );
    } else {
      setTimeout(() => loadThirdParties(false), 500);
    }
  }
  events.forEach((evt) => window.addEventListener(evt, scheduleOnInteraction, { once: true, passive: true }));
}
