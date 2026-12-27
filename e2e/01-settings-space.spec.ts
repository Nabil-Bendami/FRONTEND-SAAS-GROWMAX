import { expect, test } from '@playwright/test';
import { SHOTS, account, login } from './helpers';

test.describe('Settings space (dedicated layout)', () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test('header gear and sidebar entry open a separate full-page layout', async ({ page }) => {
    await page.goto('/app/dashboard');
    await page.locator('a.topbar-settings').first().click();
    await expect(page).toHaveURL(/\/app\/settings\/company$/);
    await expect(page.getByTestId('settings-layout')).toBeVisible();
    await expect(page.locator('aside.sidebar, #main-navigation, nav.mobile-nav, header.topbar')).toHaveCount(0);
    await expect(page.locator('.settings-nav-link')).toHaveCount(5);
    await expect(page.locator('aside')).toHaveCount(1);
    await expect(page.locator('.settings-shell .shell, .settings-shell .app')).toHaveCount(0);
    await expect(page.locator('.st-logo')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/settings-company-desktop.png`, fullPage: true });

    await page.goto('/app/dashboard');
    await page.locator('.sidebar nav a[href="/app/settings/company"]').click();
    await expect(page.getByTestId('settings-layout')).toBeVisible();

    const storeRoute = `/app/store/${account().project_id}/statistics`;
    await page.goto(storeRoute);
    await page.locator('.sidebar nav a[href="/app/settings/company"]').click();
    await expect(page.getByTestId('settings-layout')).toBeVisible();
    await expect(page.locator('aside.sidebar')).toHaveCount(0);
    await page.locator('a.settings-back').click();
    await expect(page).toHaveURL(new RegExp(`${storeRoute}$`));
  });

  test('every section has its own route, survives refresh, back/forward and returns to the app', async ({ page }) => {
    await page.goto('/app/settings/company');
    for (const [label, path, marker] of [
      ['Paiement et abonnements', '/app/settings/billing', '#packs'],
      ['Options', '/app/settings/options', 'text=Options coins'],
      ['WhatsApp', '/app/settings/whatsapp', '.st-balance'],
      ['Profil de l’entreprise', '/app/settings/company', '.st-logo'],
    ] as const) {
      await page.locator('.settings-nav-link', { hasText: label }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.locator(marker).first()).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/settings-${path.split('/').pop()}-desktop.png`, fullPage: true });
    }
    for (const path of ['/app/settings/company', '/app/settings/billing', '/app/settings/options', '/app/settings/whatsapp', '/app/settings/profile']) {
      await page.goto(path);
      await page.reload();
      await expect(page.getByTestId('settings-layout')).toBeVisible();
      await expect(page.locator('aside.sidebar')).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    }
    await page.goto('/app/settings');
    await expect(page).toHaveURL(/\/app\/settings\/company$/);
    await page.goto('/app/settings/options');
    await page.locator('.settings-nav-link', { hasText: 'WhatsApp' }).click();
    await expect(page).toHaveURL(/whatsapp$/);
    await page.goBack();
    await expect(page).toHaveURL(/options$/);
    await page.goForward();
    await expect(page).toHaveURL(/whatsapp$/);

    await page.goto('/app/orders');
    await page.locator('a.topbar-settings').first().click();
    await expect(page).toHaveURL(/settings\/company$/);
    await page.locator('a.settings-back').click();
    await expect(page).toHaveURL(/\/app\/orders$/);
    await expect(page.locator('aside.sidebar')).toHaveCount(1);
  });

  test('mobile and RTL', async ({ browser }) => {
    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await mobile.newPage();
    await login(page);
    await page.goto('/app/settings/company');
    await expect(page.getByTestId('settings-layout')).toBeVisible();
    await expect(page.locator('aside.sidebar')).toHaveCount(0);
    await expect(page.locator('.st-logo')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/settings-company-mobile.png`, fullPage: true });
    await page.selectOption('select.settings-language', 'ar');
    await expect.poll(() => page.evaluate(() => document.documentElement.dir)).toBe('rtl');
    await expect(page.locator('.st-logo')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/settings-company-mobile-rtl.png`, fullPage: false });
    await page.selectOption('select.settings-language', 'fr');
    await mobile.close();
  });
});
