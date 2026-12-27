import { expect, test } from '@playwright/test';
import { SHOTS, account, api, login, logout, sqlValue } from './helpers';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.describe('Company profile settings ↔ settings/owners tables', () => {
  test('initial values, save, cancel, validation, single submit, logout/login persistence', async ({ page }) => {
    const { owner_id } = account();
    await login(page);
    await page.goto('/app/settings/company');
    await expect(page.getByLabel("Nom de l'entreprise")).toHaveValue(sqlValue(`SELECT name FROM settings WHERE owner_id=${owner_id}`) || sqlValue(`SELECT name FROM owners WHERE id=${owner_id}`));

    const address = `Rue e2e ${Date.now()}`;
    await page.getByLabel('Adresse').fill(address);
    await page.getByLabel('Société nom court').fill('E2E court');
    let posts = 0;
    page.on('request', (r) => { if (r.url().endsWith('/api/v1/settings/company') && r.method() === 'POST') posts += 1; });
    await page.getByRole('button', { name: 'Enregistrer' }).evaluate((btn) => { btn.click(); btn.click(); btn.click(); });
    await expect(page.getByRole('status')).toBeVisible();
    expect(posts).toBe(1);
    await expect.poll(() => sqlValue(`SELECT address FROM settings WHERE owner_id=${owner_id}`)).toBe(address);
    const read = await api(page, 'GET', '/api/v1/settings/company');
    expect((await read.json()).company.address).toBe(address);

    await page.reload();
    await expect(page.getByLabel('Adresse')).toHaveValue(address);
    await page.getByLabel('Adresse').fill('brouillon');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByLabel('Adresse')).toHaveValue(address);

    await page.getByLabel('Société email').fill('pas-un-email');
    await page.getByLabel('Société numéro de téléphone').fill('abc');
    // Exercise Laravel validation without React restoring the input's email type.
    await page.locator('form').evaluate((form) => { form.noValidate = true; });
    const [invalid] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/settings/company') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Enregistrer' }).click(),
    ]);
    expect(invalid.status()).toBe(422);
    await expect(page.locator('.st-field .error').first()).toBeVisible();
    await expect(page.getByLabel('Société email')).toHaveValue('pas-un-email');
    expect(sqlValue(`SELECT email FROM settings WHERE owner_id=${owner_id}`)).not.toBe('pas-un-email');
    await page.getByRole('button', { name: 'Annuler' }).click();

    await logout(page);
    await login(page);
    await page.goto('/app/settings/company');
    await expect(page.getByLabel('Adresse')).toHaveValue(address);
  });

  test('logo upload and removal persist through the CDN URL stored in settings.logo', async ({ page }) => {
    const { owner_id } = account();
    await login(page);
    await page.goto('/app/settings/company');
    await page.locator('input[type=file][accept*="png"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('status')).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => sqlValue(`SELECT IFNULL(logo,'') FROM settings WHERE owner_id=${owner_id}`)).toMatch(/^https?:\/\//);
    const stored = sqlValue(`SELECT logo FROM settings WHERE owner_id=${owner_id}`);
    await page.reload();
    await expect(page.locator('.st-logo-preview img')).toHaveAttribute('src', stored);
    const probe = await page.request.get(stored);
    expect(probe.ok()).toBe(true);
    await page.screenshot({ path: `${SHOTS}/settings-company-logo.png` });
    await page.getByRole('button', { name: 'Supprimer' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    await expect.poll(() => sqlValue(`SELECT IFNULL(logo,'NULL') FROM settings WHERE owner_id=${owner_id}`)).toBe('NULL');
  });

  test('read-only international delivery, dispatch toggle persisted on owners', async ({ page }) => {
    const { owner_id } = account();
    await login(page);
    await page.goto('/app/settings/company');
    await expect(page.locator('.st-readonly')).toHaveCount(1);
    await page.getByRole('radio', { name: 'Non' }).click();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    await expect.poll(() => sqlValue(`SELECT is_active_no_answer FROM owners WHERE id=${owner_id}`)).toBe('0');
    await page.getByRole('radio', { name: 'Oui' }).click();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    await expect.poll(() => sqlValue(`SELECT is_active_no_answer FROM owners WHERE id=${owner_id}`)).toBe('1');
  });

  test('API failure shows an error state, never fake data', async ({ page }) => {
    await login(page);
    await page.route('**/api/v1/settings/billing', (route) => route.abort());
    await page.goto('/app/settings/billing');
    await expect(page.locator('.st-alert')).toBeVisible();
    await expect(page.locator('.st-plan')).toHaveCount(0);
  });
});
