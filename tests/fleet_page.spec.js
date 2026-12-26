import { test, expect } from '@playwright/test';

test.describe('Fleet Page (/fleet/) Comprehensive Audit', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/fleet/');
  });

  test('Page metadata, breadcrumbs, and clean header render without pill clutter', async ({ page }) => {
    await expect(page).toHaveTitle(/Chennai Cab & Van Fleet \| Kalidass Travels/);

    // Breadcrumbs
    const breadcrumbs = page.locator('nav[aria-label="Breadcrumb"]');
    await expect(breadcrumbs).toBeVisible();
    await expect(breadcrumbs).toContainText('Fleet');

    // Clean header with single yellow-plate mention in subtitle (no card top pills)
    const h1 = page.locator('#fleet-page-header h1');
    await expect(h1).toContainText('Our Commercial Fleet');
    await expect(page.locator('#fleet-page-header p')).toContainText('100% commercial yellow-plate');
    await expect(page.locator('.fleet-card', { hasText: 'Yellow Plate' })).toHaveCount(0);
    await expect(page.locator('text=Instant Capacity & Tariff Comparison')).toHaveCount(0);
    await expect(page.locator('text=Common Fleet Questions')).toHaveCount(0);
  });

  test('All 18 vehicles are rendered including Tempo Travellers, Force Urbania, and Wedding cars', async ({ page }) => {
    const cards = page.locator('.fleet-card');
    await expect(cards).toHaveCount(18);

    // Verify key models
    await expect(page.locator('#tempo-12')).toContainText('12-Seater Luxury Force Tempo');
    await expect(page.locator('#tempo-12')).toContainText('₹24');
    await expect(page.locator('#tempo-12')).toContainText('3–4 Medium Trolleys');

    await expect(page.locator('#tempo-14')).toContainText('14-Seater Executive Force Tempo');
    await expect(page.locator('#tempo-14')).toContainText('₹25');
    await expect(page.locator('#tempo-14')).toContainText('5–6 Medium Trolleys');

    await expect(page.locator('#tempo-17')).toContainText('17-Seater Executive Force Tempo');
    await expect(page.locator('#tempo-17')).toContainText('₹26');
    await expect(page.locator('#tempo-17')).toContainText('6–7 Medium Trolleys');

    await expect(page.locator('#tempo-20')).toContainText('20-Seater Grand Force Tempo');
    await expect(page.locator('#tempo-20')).toContainText('₹30');

    await expect(page.locator('#tempo-26')).toContainText('26-Seater Force Mini Bus Coach');
    await expect(page.locator('#tempo-26')).toContainText('₹36');

    await expect(page.locator('#urbania')).toContainText('Force Urbania VIP Luxury Chauffeur Van');
    await expect(page.locator('#urbania')).toContainText('₹38');
    await expect(page.locator('#urbania')).toContainText('6–8 Executive Hard Trolleys');

    // Verify card WhatsApp CTA spans full width
    await expect(page.locator('#dzire a[data-inline-whatsapp-cta="true"]')).toHaveClass(/\bw-full\b/);

    // Verify obsolete vehicles are NOT present
    await expect(page.locator('text=Mahindra Bolero')).toHaveCount(0);
    await expect(page.locator('text=Tata Sumo')).toHaveCount(0);
  });

  test('Category filter tabs (5 clean underline tabs) filter vehicle cards correctly', async ({ page }) => {
    const filterButtons = page.locator('[data-fleet-filter]');
    await expect(filterButtons).toHaveCount(5);

    // 1. Filter by Sedans (2)
    const sedanTab = page.locator('button[data-fleet-filter="sedan"]');
    await sedanTab.click();
    await expect(sedanTab).toHaveAttribute('aria-pressed', 'true');

    await expect(page.locator('#dzire')).toBeVisible();
    await expect(page.locator('#etios')).toBeVisible();
    await expect(page.locator('#tempo-12')).not.toBeVisible();
    await expect(page.locator('#urbania')).not.toBeVisible();

    // 2. Filter by Tempo & Urbania (6 — includes merged Force Urbania VIP)
    const tempoTab = page.locator('button[data-fleet-filter="tempo"]');
    await tempoTab.click();
    await expect(tempoTab).toHaveAttribute('aria-pressed', 'true');

    await expect(page.locator('#dzire')).not.toBeVisible();
    await expect(page.locator('#tempo-12')).toBeVisible();
    await expect(page.locator('#tempo-14')).toBeVisible();
    await expect(page.locator('#tempo-17')).toBeVisible();
    await expect(page.locator('#tempo-20')).toBeVisible();
    await expect(page.locator('#tempo-26')).toBeVisible();
    await expect(page.locator('#urbania')).toBeVisible();

    // 3. Filter by Wedding & Vintage (5)
    const vintageTab = page.locator('button[data-fleet-filter="vintage"]');
    await vintageTab.click();
    await expect(page.locator('#vintage-convertible')).toBeVisible();
    await expect(page.locator('#urbania')).not.toBeVisible();

    // 4. Reset to All Vehicles (18)
    const allTab = page.locator('button[data-fleet-filter="all"]');
    await allTab.click();

    const visibleCards = page.locator('.fleet-card:visible');
    await expect(visibleCards).toHaveCount(18);
  });

  test('Comparison matrix table displays all 18 vehicles with correct rates', async ({ page }) => {
    const table = page.locator('table');
    await expect(table).toBeVisible();

    const rows = table.locator('tbody tr');
    await expect(rows).toHaveCount(18);

    await expect(table).toContainText('12-Seater Luxury Force Tempo');
    await expect(table).toContainText('17-Seater Executive Force Tempo (4020 WB)');
    await expect(table).toContainText('Force Urbania VIP Luxury Chauffeur Van');
    await expect(table).toContainText('₹24/km');
    await expect(table).toContainText('₹26/km');
    await expect(table).toContainText('₹38/km');
  });

  test('Structured Data (ItemList and FAQPage) is present and valid', async ({ page }) => {
    const jsonLdScripts = page.locator('script[type="application/ld+json"]');
    const count = await jsonLdScripts.count();
    expect(count).toBeGreaterThan(0);

    let hasFleetItemList = false;
    let hasFAQ = false;

    for (let i = 0; i < count; i++) {
      const text = await jsonLdScripts.nth(i).textContent();
      if (!text) continue;
      try {
        const parsed = JSON.parse(text);
        const graph = parsed['@graph'] || [parsed];
        for (const item of graph) {
          if (item['@type'] === 'ItemList' && item['@id'] && item['@id'].includes('fleet')) {
            hasFleetItemList = true;
            expect(item.itemListElement.length).toBe(18);
          }
          if (item['@type'] === 'FAQPage') {
            hasFAQ = true;
            expect(item.mainEntity.length).toBeGreaterThanOrEqual(5);
          }
        }
      } catch (e) {
        // pass
      }
    }

    expect(hasFleetItemList).toBe(true);
    expect(hasFAQ).toBe(true);
  });
});
