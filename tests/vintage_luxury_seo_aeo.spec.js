import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Wedding, Vintage & Luxury Car Rental Page — Option A Catalog, Booking Sheet, SEO & AEO', () => {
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

  test('Sticky filter bar, live duration pricing, and native booking sheet work with venue validation', async ({ page }) => {
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('interactive-widget')) {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/services/vintage-luxury-wedding-cars/');

    // 1. Zero blind <select> gimmicks anywhere in main content
    await expect(page.locator('main#main-content select')).toHaveCount(0);

    // 2. Default state: 6 cars visible at 6h/60km rates
    await expect(page.locator('.fleet-car-card:not(.hidden)')).toHaveCount(6);
    await expect(page.locator('#card-vintage-convertible .card-live-price')).toHaveText('₹30,000');

    // 3. Filter by Convertibles -> 1 car shown
    await page.locator('[data-fleet-filter="luxury-convertibles"]').click();
    await expect(page.locator('.fleet-car-card:not(.hidden)')).toHaveCount(1);
    await expect(page.locator('#visible-car-count')).toHaveText('1');
    await expect(page.locator('#card-audi-cabriolet .card-live-price')).toHaveText('₹24,000');

    // 4. Switch Duration to 8 Hrs / 80 Km -> live price flips to ₹30,000
    await page.locator('#dur-8h').click();
    await expect(page.locator('#card-audi-cabriolet .card-live-price')).toHaveText('₹30,000');

    // 5. Tap "Book Car" -> opens standardized VintageBookingModal in Form mode (Mode A) synced to Audi A3 Cabriolet @ 8h
    await page.locator('[data-book-car="audi-cabriolet"]').click();
    const modal = page.locator('#vintage-booking-modal');
    await expect(modal).toBeVisible();
    await expect(page.locator('#vintage-modal-title')).toHaveText('Audi A3 Cabriolet (Open-Top Convertible)');
    await expect(page.locator('#sheet-venue')).toHaveAttribute('data-autocomplete-input', 'true');

    // 6. Empty venue blocks transition to Rate Summary and flags aria-invalid + #booking-validation-alert
    await page.locator('#vintage-view-fare-btn').click();
    await expect(page.locator('#booking-validation-alert')).toBeVisible();
    await expect(page.locator('#sheet-venue')).toHaveAttribute('aria-invalid', 'true');

    // 7. Filling venue & clicking View Instant Fare transitions to Mode B Rate Summary & clean WhatsApp dispatch link
    await page.locator('#sheet-venue').fill('ITC Grand Chola, Guindy');
    await expect(page.locator('#booking-validation-alert')).toBeHidden();
    await page.locator('#vintage-view-fare-btn').click();
    await expect(page.locator('#sheet-base-fare')).toHaveText('₹30,000');
    await expect(page.locator('#sheet-total-fare')).toHaveText('₹30,000');
    await expect(page.locator('#sheet-balance-fare')).toHaveText('₹25,000');

    const waHref = await page.locator('#sheet-wa-btn').getAttribute('href');
    expect(waHref).toContain('https://wa.me/918939539211?text=');
    const decoded = decodeURIComponent(waHref);
    expect(decoded).toContain('Audi A3 Cabriolet');
    expect(decoded).toContain('8 Hrs / 80 Km (Shed-to-Shed)');
    expect(decoded).toContain('ITC Grand Chola, Guindy');
    expect(decoded).toContain('*Rate Summary*');
    expect(decoded).toContain('₹30,000');

    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // 8. Zero material-symbols-outlined and zero console errors
    await expect(page.locator('.material-symbols-outlined')).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });

  test('Mobile viewport renders horizontal car track, swipe hints, and photo lightbox', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/services/vintage-luxury-wedding-cars/');

    await expect(page.locator('#fleet-controls')).toBeVisible();
    await expect(page.getByText('Swipe horizontally to compare vehicles')).toBeVisible();

    // Expand photo opens native <dialog> lightbox
    await page.locator('[data-expand-car="vintage-convertible"]').first().click();
    const lightbox = page.locator('#photo-lightbox-dialog');
    await expect(lightbox).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lightbox).toBeHidden();
  });

  test('WCAG 2.1 AA accessibility, heading hierarchy, and images pass', async ({ page }) => {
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

  test('Handles 12h full-day movie shoot, 4h early morning slot, and Pickup -> Venue -> Return wedding loop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/services/vintage-luxury-wedding-cars/');

    // 1. Switch outer catalog to 12 Hrs (Full Day) -> Contessa shows ₹21,000 + 4 * ₹1,800 = ₹28,200
    await page.locator('#dur-12h').click();
    await expect(page.locator('#card-retro-contessa .card-live-price')).toHaveText('₹28,200');

    // Open modal on Contessa at 12h -> verifies 9 AM - 9 PM + GST 5%
    await page.locator('[data-book-car="retro-contessa"]').click();
    await expect(page.locator('#vintage-booking-modal')).toBeVisible();
    await expect(page.locator('#sheet-start-datetime')).toHaveValue(/T09:00$/);
    await expect(page.locator('#sheet-end-datetime')).toHaveValue(/T21:00$/);
    await page.locator('#sheet-venue').fill('AVM Studio, Chennai');
    await page.locator('#vintage-view-fare-btn').click();

    await expect(page.locator('#sheet-base-fare')).toHaveText('₹21,000');
    await expect(page.locator('#sheet-total-fare')).toHaveText('₹28,200');

    await page.getByLabel('Need GST Invoice (+5%)').check();
    await expect(page.locator('#sheet-total-fare')).toHaveText('₹29,610');
    await page.getByLabel('Need GST Invoice (+5%)').uncheck();

    // 2. Edit back to Form & test early morning 4 AM - 8 AM ECR shoot -> auto-matches 6h/60km minimum block (₹16,000)
    await page.locator('#vintage-edit-btn').click();
    await page.locator('#sheet-start-datetime').fill('2026-12-13T04:00');
    await page.locator('#sheet-end-datetime').fill('2026-12-13T08:00');
    await page.locator('#sheet-venue').fill('ECR, Chennai');
    await page.locator('#vintage-view-fare-btn').click();

    await expect(page.locator('#sheet-base-fare')).toHaveText('₹16,000');
    await expect(page.locator('#sheet-total-fare')).toHaveText('₹16,000');

    const ecrWaHref = await page.locator('#sheet-wa-btn').getAttribute('href');
    const ecrDecoded = decodeURIComponent(ecrWaHref);
    expect(ecrDecoded).toContain('ECR, Chennai');
    expect(ecrDecoded).toContain('4 Hrs');

    // 3. Edit back to Form & test Pickup -> Venue -> Return wedding loop (Hyatt 5 PM -> Church -> Hyatt 8:30 PM)
    await page.locator('#vintage-edit-btn').click();
    await page.getByRole('tab', { name: 'Pickup → Venue → Drop' }).click();
    await page.locator('#sheet-pickup').fill('Hyatt Regency, Chennai');
    await page.locator('#vintage-view-fare-btn').click();
    await expect(page.locator('#booking-validation-alert')).toBeVisible();

    await page.locator('#sheet-stop-0').fill('Santhome Church, Chennai');
    await page.locator('#sheet-start-datetime').fill('2026-12-13T17:00');
    await page.locator('#sheet-end-datetime').fill('2026-12-13T20:30');
    await page.locator('#vintage-view-fare-btn').click();

    const wedWaHref = await page.locator('#sheet-wa-btn').getAttribute('href');
    const wedDecoded = decodeURIComponent(wedWaHref);
    expect(wedDecoded).toContain('Hyatt Regency, Chennai -> Santhome Church, Chennai -> Hyatt Regency, Chennai');
    expect(wedDecoded).toContain('3.5 Hrs');

    // 4. WCAG 2.1 AA check with modal open
    const modalA11y = await new AxeBuilder({ page })
      .include('#vintage-booking-modal')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(modalA11y.violations).toEqual([]);
  });
});
