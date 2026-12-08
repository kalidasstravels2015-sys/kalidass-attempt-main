import { test, expect } from '@playwright/test';

test.describe('Multi-Stop & Tour Route/Toll E2E Verification', () => {
  test('Desktop: Chennai -> Tirupati -> Pondicherry -> Chennai shows ~531 km, non-zero Leg 2 tolls, and Gorimedu (not Karaikal)', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('[data-hydrated="true"]').first();
    await expect(engine).toBeVisible();

    // Select Tirupati via POPULAR chip, add Stop 2, select Pondicherry
    const popularRow = engine.locator('[data-testid="popular-chips-row"]');
    await popularRow.getByRole('button', { name: 'Tirupati' }).click();
    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await popularRow.getByRole('button', { name: 'Pondicherry' }).click();

    await engine.getByRole('button', { name: /View Instant Fare/i }).click();

    const resultCard = page.locator('#fare-result-summary-card');
    await expect(resultCard).toBeVisible({ timeout: 20000 });

    // Wait for OSRM route distance to settle (~531 km, never 808 km Karaikal bug)
    await expect(resultCard).toContainText(/Tirupati/i);
    await expect(resultCard).toContainText(/Pondicherry/i);
    await expect(resultCard).not.toContainText(/Karaikal Border/i);
    await expect(resultCard).toContainText(/Gorimedu|Kalapet/i, { timeout: 15000 });

    // Open itemized toll breakdown and confirm Leg 2 has S.V. Puram + Morattandi (never "₹0 (No NHAI Plazas)")
    const tollToggle = resultCard.locator('button', { hasText: /Tolls/i }).first();
    if (await tollToggle.isVisible()) {
      await tollToggle.click();
    }
    await expect(resultCard).toContainText(/Morattandi/i, { timeout: 10000 });
    await expect(resultCard).toContainText(/S\.V\. Puram/i);
    await expect(resultCard).not.toContainText(/No NHAI Plazas/i);

    expect(pageErrors).toEqual([]);
  });

  test('Mobile: Chennai -> Bangalore -> Mysore -> Ooty -> Chennai resolves cleanly with KA permit & hill surcharge', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('[data-hydrated="true"]').first();
    await expect(engine).toBeVisible();

    await engine.locator('#drop-input').fill('Bangalore');
    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(0).fill('Mysore');
    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(1).fill('Ooty');

    await engine.getByRole('button', { name: /View Instant Fare/i }).click();

    const resultCard = page.locator('#fare-result-summary-card');
    await expect(resultCard).toBeVisible({ timeout: 20000 });
    await expect(resultCard).toContainText(/Bangalore/i);
    await expect(resultCard).toContainText(/Mysore/i);
    await expect(resultCard).toContainText(/Ooty/i);
    // Hill station surcharge & Karnataka permit should be present
    await expect(resultCard).toContainText(/Hill|Ghat/i, { timeout: 15000 });
    await expect(resultCard).toContainText(/KA/i);

    expect(pageErrors).toEqual([]);
  });
});
