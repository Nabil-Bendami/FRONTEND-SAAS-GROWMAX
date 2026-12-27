import { expect, test } from '@playwright/test';
import { SHOTS, account, login, sqlValue } from './helpers';

test.describe('Options / WhatsApp / Billing sections', () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test('options write the settings row (coins, delivery, delivering status)', async ({ page }) => {
    const { owner_id } = account();
    await page.goto('/app/settings/options');
    await page.getByRole('radio', { name: 'Oui' }).first().click();
    await page.getByLabel('Prix pour confirmé').fill('2');
    await page.getByLabel('Prix pour livré').fill('5.5');
    await page.getByLabel('Calcul des coins par').selectOption('week');
    await page.getByRole('button', { name: 'Enregistrer' }).nth(0).click();
    await expect(page.getByRole('status')).toBeVisible();
    await expect.poll(() => sqlValue(`SELECT CONCAT(coins,':',coins_by,':',confirmation_price,':',delivred_price) FROM settings WHERE owner_id=${owner_id}`)).toBe('1:1:2:5.5');

    await page.getByLabel('Temps de confirmation (minutes)').fill('17');
    await page.getByRole('button', { name: 'Enregistrer' }).nth(1).click();
    await expect(page.getByRole('status').last()).toBeVisible();
    await expect.poll(() => sqlValue(`SELECT confirmation_time FROM settings WHERE owner_id=${owner_id}`)).toBe('17');

    await page.getByRole('radio', { name: 'Oui' }).last().click();
    await page.getByRole('button', { name: 'Enregistrer' }).nth(2).click();
    await expect(page.getByRole('status').last()).toBeVisible();
    await expect.poll(() => sqlValue(`SELECT deliverying_status FROM settings WHERE owner_id=${owner_id}`)).toBe('1');
    await page.screenshot({ path: `${SHOTS}/settings-options-saved.png`, fullPage: true });
  });

  test('whatsapp shows owners.current_balance and records a bank-transfer top-up', async ({ page }) => {
    const { owner_id } = account();
    await page.goto('/app/settings/whatsapp');
    const balance = Number(sqlValue(`SELECT current_balance FROM owners WHERE id=${owner_id}`));
    await expect(page.locator('.st-balance strong')).toContainText(balance.toFixed(2).replace('.', ','));
    await page.getByLabel(/Montant à ajouter/).fill('10');
    await page.locator('.st-file input[type=file]').setInputFiles({ name: 'preuve.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
    await page.getByRole('button', { name: 'Passer votre paiement' }).click();
    await expect(page.getByRole('status')).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => sqlValue(`SELECT CONCAT(mode,':',statut,':',paid_amount) FROM whatsapp_payments WHERE owner_id=${owner_id} ORDER BY id DESC LIMIT 1`)).toMatch(/^rib:0:/);
    await page.reload();
    await expect(page.locator('.st-table tbody tr')).toHaveCount(1);
    await expect(page.locator('.st-method.disabled')).toHaveCount(2);
    await page.screenshot({ path: `${SHOTS}/settings-whatsapp-topup.png`, fullPage: true });
  });

  test('billing reflects owners/packs/payments and opens the existing checkout', async ({ page }) => {
    const { owner_id } = account();
    await page.goto('/app/settings/billing');
    const originalPackId = sqlValue(`SELECT pack_id FROM owners WHERE id=${owner_id}`);
    const packTitle = sqlValue(`SELECT p.title FROM owners o JOIN packs p ON p.id=o.pack_id WHERE o.id=${owner_id}`);
    await expect(page.locator('.st-plan-name h3')).toHaveText(packTitle);
    await expect(page.locator('.st-plan')).toHaveCount(Number(sqlValue('SELECT COUNT(*) FROM packs WHERE is_free=0 AND is_personalized=0')));
    await expect(page.locator('.st-plan.current')).toHaveCount(1);
    await page.getByRole('radio', { name: /Annuel/ }).click();
    const [checkout] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/subscription/checkout')),
      page.locator('.st-plan').first().getByRole('button').click(),
    ]);
    expect(checkout.status()).toBe(201);
    const code = (await checkout.json()).code as string;
    await expect(page.locator('iframe[title="Finaliser le paiement"]')).toBeVisible({ timeout: 20_000 });
    expect(sqlValue(`SELECT period FROM transactions WHERE hashed_code='${code}'`)).toBe('annually');
    expect(sqlValue(`SELECT pack_id FROM owners WHERE id=${owner_id}`)).toBe(originalPackId);
    await page.screenshot({ path: `${SHOTS}/settings-billing-checkout.png`, fullPage: true });
  });
});
