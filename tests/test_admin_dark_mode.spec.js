import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:4321';

function parseRgb(str) {
  if (!str) return null;
  const m = str.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : parseFloat(m[4]);
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a };
}

function relLuminance({ r, g, b }) {
  const s = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
}

async function auditDarkModeDom(page, screenName) {
  const issues = await page.evaluate(() => {
    const parse = (str) => {
      if (!str) return null;
      const m = str.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
      if (!m) return null;
      return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : parseFloat(m[4]) };
    };
    const lum = ({ r, g, b }) => {
      const s = [r, g, b].map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
    };
    const isVisible = (el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 4 && rect.height > 4;
    };
    const getEffectiveBg = (el) => {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const bg = parse(getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0.1) return bg;
        cur = cur.parentElement;
      }
      return { r: 19, g: 19, b: 20, a: 1 };
    };

    const findings = [];
    const els = document.querySelectorAll('*');
    for (const el of els) {
      if (!isVisible(el)) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === 'img' || tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'rect' || tag === 'line') continue;

      const style = getComputedStyle(el);
      const bg = parse(style.backgroundColor);
      const rect = el.getBoundingClientRect();

      // 1) Check for bright white / near-white surfaces on elements >= 24px wide (cards, pills, buttons, modals, inputs)
      if (bg && bg.a >= 0.5 && rect.width >= 24 && rect.height >= 16) {
        const bgLum = lum(bg);
        // Allow M3 dark primary button (#A8C7FA has lum ~0.56) and amber badges (~0.45), flag bright white/off-white > 0.80
        if (bgLum > 0.80) {
          findings.push({
            type: 'WHITE_SURFACE',
            tag,
            text: (el.innerText || '').trim().slice(0, 50),
            bg: style.backgroundColor,
            cls: String(el.className || '').slice(0, 120),
          });
        }
      }

      // 2) Check for unreadable dark text on dark background (direct text nodes)
      const hasDirectText = Array.from(el.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0
      );
      if (hasDirectText) {
        const fg = parse(style.color);
        const effBg = getEffectiveBg(el);
        if (fg && effBg) {
          const fgLum = lum(fg);
          const bgLum = lum(effBg);
          const ratio = (Math.max(fgLum, bgLum) + 0.05) / (Math.min(fgLum, bgLum) + 0.05);
          if (ratio < 2.8) {
            findings.push({
              type: 'LOW_CONTRAST_TEXT',
              tag,
              text: (el.innerText || '').trim().slice(0, 50),
              fg: style.color,
              bg: `rgb(${effBg.r},${effBg.g},${effBg.b})`,
              ratio: Number(ratio.toFixed(2)),
              cls: String(el.className || '').slice(0, 120),
            });
          }
        }
      }
    }
    return findings.slice(0, 25);
  });

  if (issues.length > 0) {
    console.log(`[DARK MODE AUDIT FAILED: ${screenName}]`, JSON.stringify(issues, null, 2));
  }
  expect(issues, `Dark mode issues found on ${screenName}`).toEqual([]);
}

test.describe('Admin / KT Ops 100% Dark Mode Verification', () => {
  test('Mobile 390x844 — All screens, drawer, fleet, calendar, modals have zero white surfaces or unreadable text', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // Mock backend API calls so tests run fast & deterministically offline
    await page.route('**/api/admin/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ trips: [], drivers: [], rows: [] }) })
    );

    // Pre-seed dark theme, unlocked PIN, and realistic drivers & trips
    await page.addInitScript(() => {
      localStorage.setItem('kt_admin_theme', 'dark');
      localStorage.setItem('kt_admin_pin_verified_until', String(Date.now() + 86400000));
      localStorage.setItem('kt_admin_drivers_roster_v2', JSON.stringify([
        { id: 'drv-1', name: 'Hari Ko', phone: '9597705482', vehicle: 'Swift Dzire', plate: 'TN 14 AM 6796', isOwnVehicle: true, priorityRank: 1 },
        { id: 'drv-2', name: 'Manikumar Kaalidass Travels', phone: '9092303060', vehicle: '12-Seater Luxury Force Tempo', plate: 'TN 14 AV 9837', isOwnVehicle: true, priorityRank: 2 },
        { id: 'drv-3', name: 'Ajith Kumar Innova', phone: '9363948061', vehicle: 'Innova', plate: 'TN 09 CD 0243', isOwnVehicle: false },
        { id: 'drv-4', name: 'Dinesh', phone: '9952079079', vehicle: 'Force Urbania', plate: 'TN 11 BZ 0255', isOwnVehicle: false },
      ]));
      const today = new Date().toISOString().slice(0, 10);
      localStorage.setItem('kt_admin_offline_trips_backup_v2', JSON.stringify([
        {
          id: 'KT-1001',
          customerName: 'Ramesh Nair',
          phone: '9840012345',
          vehicle: 'Swift Dzire',
          route: 'Chennai Airport → Pondicherry',
          pickupDate: today,
          pickupTime: '09:00',
          agreedRate: 3800,
          advance: 500,
          manifestStatus: 'Confirmed',
          driverName: 'Hari Ko',
          driverPhone: '9597705482',
          vehicleNumber: 'TN 14 AM 6796',
        },
        {
          id: 'KT-1002',
          customerName: 'Priya Subramanian',
          phone: '9840098765',
          vehicle: 'Innova Crysta',
          route: 'Medavakkam → Tirupati 1-Day',
          pickupDate: today,
          pickupTime: '06:00',
          agreedRate: 7500,
          advance: 0,
          manifestStatus: 'Quotation',
        },
      ]));
    });

    await page.goto(`${BASE_URL}/admin/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // Verify html[data-theme="dark"] is set
    expect(await page.locator('html').getAttribute('data-theme')).toBe('dark');

    // 1) Trips view
    await auditDarkModeDom(page, 'Trips');
    await page.screenshot({ path: 'test-results/dark-1-trips.png' });

    // 2) Mobile Drawer (Screenshot 1 from user!)
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.waitForTimeout(300);
    await auditDarkModeDom(page, 'Mobile Drawer');
    await page.screenshot({ path: 'test-results/dark-2-drawer.png' });
    await page.getByRole('button', { name: 'Close menu' }).click();
    await page.waitForTimeout(200);

    // 3) Calendar view (Screenshot 3 from user!)
    await page.getByRole('navigation').getByRole('button', { name: /Calendar/i }).click();
    await page.waitForTimeout(600);
    await auditDarkModeDom(page, 'Vehicle Calendar');
    await page.screenshot({ path: 'test-results/dark-3-calendar.png' });

    // 4) Fleet & Drivers Roster (Screenshot 2 from user!)
    await page.getByRole('navigation').getByRole('button', { name: /Fleet/i }).click();
    await page.waitForTimeout(500);
    await auditDarkModeDom(page, 'Fleet Roster');
    await page.screenshot({ path: 'test-results/dark-4-fleet-roster.png' });

    // 5) Fleet Attachments sub-tab
    await page.getByRole('button', { name: 'Attachments' }).click();
    await page.waitForTimeout(700);
    await auditDarkModeDom(page, 'Fleet Attachments');
    await page.screenshot({ path: 'test-results/dark-5-fleet-attachments.png' });

    // 6) FAB Bottom Sheet
    await page.getByRole('button', { name: 'Add Booking or Paste Quote' }).click();
    await page.waitForTimeout(300);
    await auditDarkModeDom(page, 'FAB Bottom Sheet');
    await page.screenshot({ path: 'test-results/dark-6-fab-sheet.png' });

    // 7) Paste Quote Modal
    await page.getByRole('button', { name: /Paste WhatsApp Quote/i }).click();
    await page.waitForTimeout(600);
    await auditDarkModeDom(page, 'Paste Quote Modal');
    await page.screenshot({ path: 'test-results/dark-7-paste-modal.png' });
    // Close modal via Escape or close button
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const closeBtn = page.locator('button[aria-label="Close"], button:has-text("Cancel")').first();
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click();
      await page.waitForTimeout(200);
    }

    // 8) Settings & Webhooks via Drawer
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /Settings & Webhooks/i }).click();
    await page.waitForTimeout(400);
    await auditDarkModeDom(page, 'Settings & Tools');
    await page.screenshot({ path: 'test-results/dark-8-settings.png' });

    // 9) Rate & Quote Calculator
    await page.getByRole('button', { name: /Rate & Quote Calculator/i }).click();
    await page.waitForTimeout(700);
    await auditDarkModeDom(page, 'Rate & Quote Calculator');
    await page.screenshot({ path: 'test-results/dark-9-fast-quote.png' });

    // 10) New Manual Booking Form
    await page.getByRole('button', { name: 'Back to More' }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /Manual New Booking Form/i }).click();
    await page.waitForTimeout(700);
    await auditDarkModeDom(page, 'Manual New Booking Form');
    await page.screenshot({ path: 'test-results/dark-10-new-booking.png' });

    // 11) AI Dispatch Co-Pilot
    await page.getByRole('button', { name: 'Back to More' }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /AI Dispatch Co-Pilot/i }).click();
    await page.waitForTimeout(700);
    await auditDarkModeDom(page, 'AI Dispatch Co-Pilot');
    await page.screenshot({ path: 'test-results/dark-11-copilot.png' });

    // 12) R&D Activity page
    await page.goto(`${BASE_URL}/admin/rnd/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    expect(await page.locator('html').getAttribute('data-theme')).toBe('dark');
    await auditDarkModeDom(page, 'R&D Activity Page');
    await page.screenshot({ path: 'test-results/dark-12-rnd.png' });

    // 13) Verify theme toggle works smoothly back to Light and Dark
    await page.goto(`${BASE_URL}/admin/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    expect(await page.locator('html').getAttribute('data-theme')).toBe('dark');
    // Click theme toggle (dark -> system -> light)
    const themeBtn = page.locator('button[aria-label^="Switch theme"]');
    await themeBtn.click();
    await page.waitForTimeout(150);
    await themeBtn.click();
    await page.waitForTimeout(200);
    expect(await page.locator('html').getAttribute('data-theme')).toBe('light');
    // Click back to dark
    await themeBtn.click();
    await page.waitForTimeout(200);
    expect(await page.locator('html').getAttribute('data-theme')).toBe('dark');

    expect(errors, 'Zero runtime page errors').toEqual([]);
  });
});
