import { expect, test } from '@playwright/test';
import { SHOTS, account, api, login, sqlValue } from './helpers';

/**
 * Store-scoped modules: creation wizard, stock, extensions, carriers,
 * applications, channels, accounting, community. Reads are compared with the
 * database; writes are asserted on their rows. External carrier/Meta calls
 * are never triggered (their configuration screens are only opened).
 */
test.describe.serial('Store modules', () => {
  let storeId = '';

  test('new store wizard creates a projects row with its member', async ({ page }) => {
    const { owner_id, user_id } = account();
    await login(page);
    await page.goto('/app/workspaces/new');
    const tag = Date.now().toString(36);
    await page.getByLabel(/^Nom de la boutique/).fill(`Wizard ${tag}`);
    await page.getByLabel(/^Email/).fill(`wizard-${tag}@example.test`);
    await page.getByLabel(/^Mot de passe/).first().fill('store-password-1');
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continuer', exact: true }).click();
    const [created] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/workspace/projects') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Créer la boutique', exact: true }).click(),
    ]);
    expect(created.status()).toBe(201);
    storeId = (await created.json()).data.id;
    expect(sqlValue(`SELECT CONCAT(owner_id,':',active,':',created_by) FROM projects WHERE id=${storeId}`)).toBe(`${owner_id}:1:${user_id}`);
    expect(sqlValue(`SELECT name FROM projects WHERE id=${storeId}`)).toBe(`Wizard ${tag}`);
    await expect(page).toHaveURL(new RegExp(`/app/store/${storeId}`));
  });

  test('stock extension: activation is persisted, product wizard writes products and inventories', async ({ page }) => {
    await login(page);
    // stock_intern is a project flag toggled through PUT …/extensions/{key}
    const toggled = await api(page, 'PUT', `/api/v1/workspace/projects/${storeId}/extensions/stock_intern`, { active: true });
    expect(toggled.status()).toBe(200);
    expect(sqlValue(`SELECT stock_intern FROM projects WHERE id=${storeId}`)).toBe('1');
    await page.goto(`/app/store/${storeId}/stock/new`);
    await expect(page.getByRole('heading', { name: 'Nouveau produit' })).toBeVisible();
    await page.getByRole('button', { name: /Vêtements/ }).click();
    await page.getByLabel('Titre du produit').fill('T-shirt e2e');
    await page.getByLabel('Prix de base').fill('200');
    // Declinations are opt-in since the "product has variants" choice was added.
    await page.getByRole('checkbox', { name: /Ce produit possède des variantes/ }).check();
    await page.getByLabel('Quantité totale (facultatif)').fill('5');
    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(page.getByRole('heading', { name: 'Construisez vos variantes' })).toBeVisible();
    await page.getByLabel('Quantité Taille: S / Couleur: Noir').fill('5');
    const [created] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/stock/products') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Créer le produit' }).click(),
    ]);
    expect(created.status()).toBe(201);
    const productId = (await created.json()).data.id as number;
    expect(sqlValue(`SELECT CONCAT(project_id,':',name) FROM products WHERE id=${productId}`)).toBe(`${storeId}:T-shirt e2e`);
    expect(Number(sqlValue(`SELECT COUNT(*) FROM inventories WHERE product_id=${productId}`))).toBeGreaterThanOrEqual(1);
    await page.goto(`/app/store/${storeId}/stock`);
    await expect(page.locator('.content')).toContainText('T-shirt e2e');
    await page.screenshot({ path: `${SHOTS}/stock-list.png`, fullPage: true });

    await page.goto(`/app/store/${storeId}/stock/${productId}/edit`);
    await page.getByLabel('Titre du produit *', { exact: true }).fill('T-shirt e2e modifié');
    const [updated] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith(`/stock/products/${productId}`) && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Enregistrer les modifications' }).click(),
    ]);
    expect(updated.status()).toBe(200);
    expect(sqlValue(`SELECT name FROM products WHERE id=${productId}`)).toBe('T-shirt e2e modifié');
    await page.reload();
    await expect(page.locator('.content')).toContainText('T-shirt e2e modifié');
    await page.goto(`/app/store/${storeId}/stock/${productId}/edit`);
    await page.getByRole('button', { name: 'Supprimer le produit' }).click();
    const [deleted] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith(`/stock/products/${productId}`) && r.request().method() === 'DELETE'),
      page.getByRole('button', { name: 'Confirmer la suppression' }).click(),
    ]);
    expect(deleted.status()).toBe(200);
    expect(sqlValue(`SELECT COUNT(*) FROM products WHERE id=${productId}`)).toBe('0');
    expect(sqlValue(`SELECT COUNT(*) FROM inventories WHERE product_id=${productId}`)).toBe('0');
    await page.reload();
    await expect(page.locator('.content')).not.toContainText('T-shirt e2e modifié');
  });

  test('extensions, carriers, applications and channels pages reflect project flags', async ({ page }) => {
    await login(page);
    await page.goto(`/app/store/${storeId}/extensions`);
    await expect(page.locator('.content')).toContainText(/Stock/i);
    await page.screenshot({ path: `${SHOTS}/extensions.png`, fullPage: true });
    const carriers = await api(page, 'GET', `/api/v1/workspace/projects/${storeId}/delivery-companies`);
    expect(carriers.status()).toBe(200);
    const carrierRows = (await carriers.json()).data as Array<{ connected: boolean }>;
    expect(carrierRows.filter((c) => c.connected).length).toBe(Number(sqlValue(`SELECT COUNT(DISTINCT company_id) FROM company_projects WHERE project_id=${storeId}`)));
    await page.goto(`/app/store/${storeId}/delivery-companies`);
    await expect(page.locator('.content')).toContainText(/livraison/i);
    await page.goto(`/app/store/${storeId}/applications`);
    await expect(page.locator('.content')).toContainText(/application|intégration/i);
    await page.goto(`/app/store/${storeId}/channels`);
    await expect(page.locator('.content')).toContainText(/canal|canaux|WhatsApp/i);
    await page.screenshot({ path: `${SHOTS}/channels.png`, fullPage: true });
  });

  test('accounting chart is created from a template and community pages read general resources', async ({ page }) => {
    const { owner_id } = account();
    await login(page);
    const templates = await api(page, 'GET', '/api/v1/accounting/templates');
    expect(templates.status()).toBe(200);
    await page.goto('/app/general/accounting');
    await expect(page.locator('.content')).toContainText(/comptable/i);
    const before = Number(sqlValue(`SELECT COUNT(*) FROM accounting_accounts WHERE owner_id=${owner_id}`));
    const [chart] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/accounting/chart') && r.request().method() === 'POST'),
      page.locator('button.accounting-create-button').click(),
    ]);
    expect([200, 201]).toContain(chart.status());
    const afterChart = Number(sqlValue(`SELECT COUNT(*) FROM accounting_accounts WHERE owner_id=${owner_id}`));
    expect(afterChart).toBeGreaterThan(before);
    expect(sqlValue(`SELECT COUNT(*) FROM accounting_chart_settings WHERE owner_id=${owner_id}`)).toBe('1');
    // add one account through the form
    await page.locator('input[name=code]').fill('E2E01');
    await page.locator('input[name=name]').fill('Compte e2e');
    const [added] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/accounting/accounts') && r.request().method() === 'POST'),
      page.locator('input[name=name]').press('Enter'),
    ]);
    expect([200, 201]).toContain(added.status());
    expect(sqlValue(`SELECT COUNT(*) FROM accounting_accounts WHERE owner_id=${owner_id} AND code='E2E01'`)).toBe('1');
    await page.screenshot({ path: `${SHOTS}/accounting.png`, fullPage: true });
    await page.goto('/app/community/feed');
    await expect(page.locator('.content')).toBeVisible();
    await page.goto('/app/community/formations');
    await expect(page.locator('.content')).toContainText(/formation/i);
    await page.screenshot({ path: `${SHOTS}/community.png`, fullPage: true });
  });
});
