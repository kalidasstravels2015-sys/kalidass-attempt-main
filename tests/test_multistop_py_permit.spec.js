import { test, expect } from '@playwright/test';

test.describe('Multi-Stop Pondicherry (PY) Daily Permit Proration', () => {
  test('Chennai -> Rameswaram -> Madurai -> Pondicherry (3 Days, Tempo 12S) estimates 1d PY permit (₹1,030) and lets user adjust PY days', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('#fare-calculator[data-hydrated="true"]');
    await engine.waitFor({ state: 'visible', timeout: 10000 });

    // 3-day trip: 12 Dec 06:00 -> 14 Dec 21:00
    await engine.locator('#pickup-datetime-input').fill('2026-12-12T06:00');
    await engine.locator('#drop-input').fill('Rameswaram');

    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(0).fill('Madurai');

    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(1).fill('pondicherry');

    await engine.locator('#return-datetime-input').fill('2026-12-14T21:00');
    await engine.locator('#view-fare-btn').click();

    const summaryCard = page.locator('#fare-result-summary-card');
    await expect(summaryCard).toBeVisible({ timeout: 15000 });

    // Select 12-Seater Tempo Traveller
    await summaryCard.getByRole('button', { name: /Tempo/i }).first().click();

    // State Entry Tax must show 1-day prorated PY permit (₹1,030), NOT 3 days (₹3,090)
    const permitBtn = summaryCard.getByRole('button', { name: /State Entry Tax \(PY/i });
    await expect(permitBtn).toBeVisible();
    await expect(permitBtn).toContainText('Est. 1d');
    await expect(permitBtn).toContainText('₹1,030');

    // Expand Why? drawer -> displays proration note + interactive Days in Pondicherry selector
    await permitBtn.click();
    await expect(summaryCard.getByText(/Est\. 1d in PY \(extra PY days at actuals\)/i)).toBeVisible();

    const pyDaysGroup = summaryCard.getByRole('group', { name: 'Days in Pondicherry' });
    await expect(pyDaysGroup).toBeVisible();

    // Switching to 2d updates permit to ₹2,060; switching back to 1d restores ₹1,030
    await pyDaysGroup.getByRole('button', { name: '2d' }).click();
    await expect(permitBtn).toContainText('₹2,060');

    await pyDaysGroup.getByRole('button', { name: '1d' }).click();
    await expect(permitBtn).toContainText('₹1,030');

    expect(pageErrors).toEqual([]);
  });
});
