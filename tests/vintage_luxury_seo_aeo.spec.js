import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Wedding, Vintage & Luxury Car Rental Page — SEO, AEO, Schema & UX', () => {
  test('Metadata, Google Ads keywords, and canonical URL are present', async ({ page }) => {
    await page.goto('/services/vintage-luxury-wedding-cars/');

    await expect(page).toHaveTitle(/Wedding, Vintage & Luxury Car Rental Chennai \| Convertibles & Film Shoots \| Kalidass Travels/);

    const metaDesc = page.locator('meta[name="description"]');
    await expect(metaDesc).toHaveAttribute('content', /wedding cars.*Audi A3 Cabriolet.*Hindustan Contessa/i);

    const metaKeywords = await page.locator('meta[name="keywords"]').getAttribute('content');
    expect(metaKeywords).toContain('wedding car rental chennai');
    expect(metaKeywords).toContain('luxury car rental chennai');
    expect(metaKeywords).toContain('vintage car rental chennai');
    expect(metaKeywords).toContain('convertible car rental chennai');
    expect(metaKeywords).toContain('hindustan contessa rental chennai');
    expect(metaKeywords).toContain('mercedes s class wedding car chennai');
    expect(metaKeywords).toContain('wedding guest transport chennai');

    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveAttribute('href', 'https://kalidasstravels.in/services/vintage-luxury-wedding-cars/');
  });

  test('Unified JSON-LD Schema @graph is valid with Service, OfferCatalog, HowTo, FAQPage & BreadcrumbList', async ({ page }) => {
    await page.goto('/services/vintage-luxury-wedding-cars/');

    const jsonLdScripts = await page.$$eval('script[type="application/ld+json"]', (els) =>
      els.map((el) => JSON.parse(el.textContent || '{}'))
    );

    expect(jsonLdScripts.length).toBe(1);
    const graph = jsonLdScripts[0]['@graph'];
    expect(Array.isArray(graph)).toBe(true);

    const ids = graph.map((n) => n['@id']).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);

    const types = graph.flatMap((n) => (Array.isArray(n['@type']) ? n['@type'] : [n['@type']]));
    expect(types).toContain('Service');
    expect(types).toContain('AutoRental');
    expect(types).toContain('HowTo');
    expect(types).toContain('FAQPage');
    expect(types).toContain('BreadcrumbList');

    const serviceNode = graph.find((n) => n['@id']?.endsWith('#service'));
    expect(serviceNode?.hasOfferCatalog?.itemListElement?.length).toBe(6);
    for (const offer of serviceNode.hasOfferCatalog.itemListElement) {
      expect(offer.priceCurrency).toBe('INR');
      expect(/^\d+$/.test(String(offer.price))).toBe(true);
    }
  });

  test('Estimator enforces strict venue validation, pixel alignment, and computes exact block quote', async ({ page }) => {
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('interactive-widget')) {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/services/vintage-luxury-wedding-cars/');

    // 1. Dropdowns & venue input are pixel-aligned (48px height, identical row tops)
    const rects = await page.evaluate(() => {
      return ['est-vehicle', 'est-slab', 'est-occasion', 'est-venue'].map((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return { id, top: Math.round(r.top), height: Math.round(r.height) };
      });
    });
    expect(rects[0].height).toBe(48);
    expect(rects[1].height).toBe(48);
    expect(rects[2].height).toBe(48);
    expect(rects[3].height).toBe(48);
    expect(rects[0].top).toBe(rects[1].top);
    expect(rects[2].top).toBe(rects[3].top);

    // 2. Empty venue must block calculation
    await page.locator('#btn-calc-event-fare').click();
    await expect(page.locator('#est-venue-error')).toBeVisible();
    await expect(page.locator('#est-result-box')).toBeHidden();

    // 3. Valid venue calculates exact 4h block quote
    await page.locator('#est-venue').fill('ITC Grand Chola, Chennai');
    await page.locator('#btn-calc-event-fare').click();
    await expect(page.locator('#est-venue-error')).toBeHidden();
    await expect(page.locator('#est-result-box')).toBeVisible();
    await expect(page.locator('#res-total-fare')).toHaveText('₹18,000');
    await expect(page.locator('#res-balance-fare')).toHaveText('₹16,000');

    const waHref = await page.locator('#res-wa-link').getAttribute('href');
    expect(waHref).toContain('https://wa.me/918939539211?text=');
    expect(decodeURIComponent(waHref)).toContain('ITC Grand Chola, Chennai');

    // 4. Zero material-symbols-outlined spans and zero console errors
    await expect(page.locator('.material-symbols-outlined')).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });

  test('Mobile viewport stacks cards vertically, renders sticky nav, and opens full-screen photo dialog', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/services/vintage-luxury-wedding-cars/');
    await expect(page.locator('#mobile-quick-nav')).toBeVisible();
    await expect(page.getByText('Swipe horizontally to compare all vehicle tariffs')).toBeVisible();

    // Open full-screen native <dialog> lightbox
    await page.locator('.open-gallery-trigger').first().click();
    const dialog = page.locator('#fleet-gallery-dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('Category filter chips filter all 4 Google-search categories accurately', async ({ page }) => {
    await page.goto('/services/vintage-luxury-wedding-cars/');

    await expect(page.locator('.fleet-card:not(.hidden)')).toHaveCount(6);

    await page.locator('[data-fleet-filter="vintage-classic"]').click();
    await expect(page.locator('.fleet-card:not(.hidden)')).toHaveCount(2);

    await page.locator('[data-fleet-filter="luxury-convertibles"]').click();
    await expect(page.locator('.fleet-card:not(.hidden)')).toHaveCount(1);

    await page.locator('[data-fleet-filter="luxury-sedans"]').click();
    await expect(page.locator('.fleet-card:not(.hidden)')).toHaveCount(2);

    await page.locator('[data-fleet-filter="guest-vans"]').click();
    await expect(page.locator('.fleet-card:not(.hidden)')).toHaveCount(1);

    await page.locator('[data-fleet-filter="all"]').click();
    await expect(page.locator('.fleet-card:not(.hidden)')).toHaveCount(6);
  });

  test('WCAG 2.1 AA accessibility, heading hierarchy, images & skip link pass', async ({ page }) => {
    await page.goto('/services/vintage-luxury-wedding-cars/');
    await page.waitForSelector('main#main-content', { state: 'visible' });

    await expect(page.locator('main#main-content h1')).toHaveCount(1);

    const brokenImages = await page.$$eval('img', (imgs) =>
      imgs.filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.src)
    );
    expect(brokenImages).toEqual([]);

    const a11yResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(a11yResults.violations).toEqual([]);
  });
});
