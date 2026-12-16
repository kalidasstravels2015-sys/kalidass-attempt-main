import { test, expect } from '@playwright/test';

/**
 * Verifies that when inline WhatsApp / booking CTAs are visible in the viewport
 * (e.g., vehicle tariff cards with "Book Package" buttons), the floating WhatsApp FAB
 * is automatically hidden to avoid CTA clutter, while the floating Call FAB stays accessible.
 */
test.describe('Floating WhatsApp FAB hides when inline WhatsApp CTAs are visible', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 924 });
  });

  test('/tariff/ hides floating WhatsApp FAB while cards are in view, restores in FAQ section', async ({ page }) => {
    await page.goto('/tariff/');

    const callFab = page.locator('#floating-call-btn');
    const waFab = page.locator('#floating-whatsapp-btn');

    // Scroll to the local vehicle cards with green "Book Package" CTAs
    const localCards = page.locator('#local-cards-view');
    await localCards.scrollIntoViewIfNeeded();

    // Floating Call FAB remains visible, Floating WhatsApp FAB is hidden
    await expect(callFab).toBeVisible();
    await expect(waFab).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-inline-whatsapp-visible', 'true');

    // Scroll to FAQ section where no inline WhatsApp CTAs are visible
    const faqSection = page.locator('#faq');
    await faqSection.scrollIntoViewIfNeeded();

    await expect(callFab).toBeVisible();
    await expect(waFab).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-inline-whatsapp-visible', 'true');

    // Scroll back to outstation cards with "Book Outstation" CTAs
    const outstationCards = page.locator('#outstation-cards-view');
    await outstationCards.scrollIntoViewIfNeeded();

    await expect(callFab).toBeVisible();
    await expect(waFab).toBeHidden();
  });
});
