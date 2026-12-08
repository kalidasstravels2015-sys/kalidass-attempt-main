import { test, expect } from '@playwright/test';

const ARTIFACT_DIR = 'C:/Users/spoll/.gemini/antigravity/brain/124240e6-ec76-416c-9dcf-f1c92ea85f94';

test.describe('Google Maps Hybrid Progressive Multi-Stop UX', () => {
  test('Empty state, progressive ghost row reveal, smart popular chips, and multi-stop rail on mobile', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('[data-hydrated="true"]').first();
    await expect(engine).toBeVisible();

    const dropInput = engine.locator('#drop-input');
    const headerTrigger = engine.locator('[data-testid="add-stop-header-trigger"]');
    const ghostRow = engine.locator('[data-testid="add-stop-ghost-row"]');
    const popularRow = engine.locator('[data-testid="popular-chips-row"]');

    // 1. Empty State: Header trigger visible on Destination label row, NO ghost row yet, POPULAR sits directly under Destination
    await expect(dropInput).toHaveValue('');
    await expect(headerTrigger).toBeVisible();
    await expect(ghostRow).toHaveCount(0);
    await expect(popularRow).toBeVisible();

    const dropBox = await dropInput.boundingBox();
    const popularBox = await popularRow.boundingBox();
    expect(dropBox).not.toBeNull();
    expect(popularBox).not.toBeNull();
    // Tight Gestalt proximity: POPULAR row should sit directly below Destination (<= 24px gap)
    expect(popularBox.y - (dropBox.y + dropBox.height)).toBeLessThanOrEqual(24);

    await engine.screenshot({ path: `${ARTIFACT_DIR}/ux_state1_empty_mobile.png` });

    // 2. Filled State: Selecting "Tirupati" hides header trigger and reveals Google Maps ghost row below Destination
    await popularRow.getByRole('button', { name: 'Tirupati' }).click();
    await expect(dropInput).toHaveValue('Tirupati');
    await expect(headerTrigger).toHaveCount(0);
    await expect(ghostRow).toBeVisible();
    await expect(ghostRow).toContainText('Add stop (Multi-City)');

    await engine.screenshot({ path: `${ARTIFACT_DIR}/ux_state2_filled_ghost_mobile.png` });

    // 3. Multi-Stop Active: Clicking ghost row opens Stop 2, focuses it, and tapping POPULAR chip populates Stop 2 without overwriting Stop 1
    await ghostRow.click();
    const stop2Input = engine.locator('input[id^="extra-stop-"]').first();
    await expect(stop2Input).toBeVisible();
    await expect(stop2Input).toBeFocused();
    await expect(ghostRow).toContainText('Add another stop (2/5)');
    await expect(engine.getByText(/Returns to Chennai/i)).toBeVisible();

    // Tapping "Kanchipuram" fills empty Stop 2, leaving Stop 1 as "Tirupati"
    await popularRow.getByRole('button', { name: 'Kanchipuram' }).click();
    await expect(dropInput).toHaveValue('Tirupati');
    await expect(stop2Input).toHaveValue('Kanchipuram');
    await page.waitForTimeout(200);

    await engine.screenshot({ path: `${ARTIFACT_DIR}/ux_state3_multistop_rail_mobile.png` });

    // 4. Clear Stop 2 button works and dismisses Google Places overlay cleanly
    const clearStop2Btn = engine.getByRole('button', { name: 'Clear Stop 2' });
    await expect(clearStop2Btn).toBeVisible();
    await clearStop2Btn.click();
    await expect(stop2Input).toHaveValue('');

    // Re-fill Stop 2 via POPULAR chip (verifying no .pac-container blocks clicks), then reorder Stop 2 up -> swaps Stop 1 & Stop 2
    await popularRow.getByRole('button', { name: 'Pondicherry' }).click();
    await expect(stop2Input).toHaveValue('Pondicherry');
    await engine.getByRole('button', { name: 'Move Stop 2 up' }).click();
    await expect(dropInput).toHaveValue('Pondicherry');
    await expect(stop2Input).toHaveValue('Tirupati');

    // 5. End-to-end multi-stop fare calculation works
    await engine.getByRole('button', { name: /View Instant Fare/i }).click();
    const resultCard = page.locator('#fare-result-summary-card');
    await expect(resultCard).toBeVisible({ timeout: 15000 });
    await expect(resultCard).toContainText(/Pondicherry/i);
    await expect(resultCard).toContainText(/Tirupati/i);
    await engine.getByRole('button', { name: /^Edit$/i }).click();
    await expect(dropInput).toBeVisible();

    // 6. Remove Stop 2 returns cleanly to single-destination state with ghost row
    await engine.getByRole('button', { name: 'Remove Stop 2' }).click();
    await expect(engine.locator('input[id^="extra-stop-"]')).toHaveCount(0);
    await expect(ghostRow).toBeVisible();
    await expect(ghostRow).toContainText('Add stop (Multi-City)');

    // 7. Empty-state header trigger click opens Stop 2 and focuses empty Stop 1
    await engine.getByRole('button', { name: 'Clear drop location' }).click();
    await expect(headerTrigger).toBeVisible();
    await headerTrigger.click();
    await expect(engine.locator('input[id^="extra-stop-"]')).toHaveCount(1);
    await expect(dropInput).toBeFocused();

    // 8. Max 5 stops guardrail
    await ghostRow.click(); // 3
    await ghostRow.click(); // 4
    await ghostRow.click(); // 5
    await expect(ghostRow).toHaveCount(0);
    await expect(engine.getByText('Maximum 5 stops reached')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
