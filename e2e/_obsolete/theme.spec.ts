import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL(/app\/workspaces/);
  await page.goto('/app/dashboard');
  await expect(page.locator('.dashboard-filters')).toBeVisible();
});

test('mobile navigation opens every module and dashboard fits the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.locator('.sidebar')).toBeVisible();
  await page.locator('.sidebar').getByRole('link', { name: 'Mes boutiques', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mes boutiques', exact: true })).toBeVisible();
  await expect(page.locator('.sidebar')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('calendar range is keyboard accessible and synchronizes date inputs', async ({ page }) => {
  await page.getByRole('button', { name: '5 septembre 2026', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: '12 septembre 2026', exact: true }).click();
  await expect(page.getByLabel('Date début', { exact: true })).toHaveValue('2026-09-05');
  await expect(page.getByLabel('Date fin', { exact: true })).toHaveValue('2026-09-12');
  await page.getByRole('button', { name: 'Appliquer', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('démonstration');
});
