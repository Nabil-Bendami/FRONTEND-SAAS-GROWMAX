import { expect, test } from '@playwright/test';
import { SHOTS, account, api, login, sqlValue } from './helpers';

/**
 * The opt-in "this product has variants" choice, end to end against Laravel.
 *
 * Every assertion about what was written is made with SQL: a simple product must
 * leave `inventories` untouched, a variable one must fill it.
 */
test.describe.serial('Product variants choice', () => {
  const { project_id: storeId } = account();
  const wizard = `/app/store/${storeId}/stock/new`;
  const variantsBox = /Ce produit possède des variantes/;
  let simpleId = 0;
  let variableId = 0;

  test.beforeAll(async () => { /* the tenant is created by global-setup */ });

  test('activates the stock extension for the run', async ({ page }) => {
    await login(page);
    expect((await api(page, 'PUT', `/api/v1/workspace/projects/${storeId}/extensions/stock_intern`, { active: true })).status()).toBe(200);
    expect(sqlValue(`SELECT stock_intern FROM projects WHERE id=${storeId}`)).toBe('1');
  });

  test('creates a simple product with no declination row at all', async ({ page }) => {
    await login(page);
    await page.goto(wizard);
    await page.getByRole('button', { name: /Produit générique/ }).click();

    // The option sits right under the active one and starts unchecked.
    const cards = page.locator('.stock-check');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText('Produit actif dès sa création');
    await expect(cards.nth(1)).toContainText('Ce produit possède des variantes');
    await expect(page.getByRole('checkbox', { name: variantsBox })).not.toBeChecked();
    await expect(page.locator('.stock-steps .stock-step')).toHaveCount(2);

    await page.getByLabel('Titre du produit').fill('Bougie e2e');
    await page.getByLabel('Prix de base').fill('90');
    await page.getByLabel(/Prix d’achat/).fill('40');
    await page.getByLabel(/Quantité totale/).fill('12');
    await page.getByLabel(/Référence \/ SKU/).fill('E2E-BOUGIE');
    await page.screenshot({ path: `${SHOTS}/variants-choice-simple.png`, fullPage: true });

    const [created] = await Promise.all([
      page.waitForRequest((r) => r.url().includes('/stock/products') && r.method() === 'POST'),
      page.waitForResponse((r) => r.url().includes('/stock/products') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Créer le produit' }).click(),
    ]);
    // Not one `variants[...]` field travels on the wire.
    const body = created.postData() ?? '';
    expect(body).toContain('name="is_variant"');
    expect(body).not.toContain('name="variants');

    simpleId = Number(sqlValue(`SELECT id FROM products WHERE project_id=${storeId} AND code='E2E-BOUGIE'`));
    expect(simpleId).toBeGreaterThan(0);
    expect(sqlValue(`SELECT CONCAT(is_variant,':',CAST(quantity AS UNSIGNED)) FROM products WHERE id=${simpleId}`)).toBe('0:12');
    expect(sqlValue(`SELECT COUNT(*) FROM inventories WHERE product_id=${simpleId}`)).toBe('0');

    // Success lands on the stock list with the existing toast.
    await expect(page).toHaveURL(new RegExp(`/app/store/${storeId}/stock$`));
    await expect(page.getByRole('status')).toContainText('Produit créé.');
    await expect(page.locator('tbody')).toContainText('Bougie e2e');
    await expect(page.locator('tbody tr', { hasText: 'Bougie e2e' })).toContainText('Produit simple');
  });

  test('generates a reference when none is given', async ({ page }) => {
    await login(page);
    await page.goto(wizard);
    await page.getByRole('button', { name: /Produit générique/ }).click();
    await page.getByLabel('Titre du produit').fill('Savon e2e');
    await page.getByLabel('Prix de base').fill('30');
    await page.getByLabel(/Quantité totale/).fill('4');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/stock/products') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Créer le produit' }).click(),
    ]);
    expect(sqlValue(`SELECT code FROM products WHERE project_id=${storeId} AND name='Savon e2e'`)).toBe('GEN-SAVO');
  });

  test('keeps the three-step flow and writes declinations when the option is on', async ({ page }) => {
    await login(page);
    await page.goto(wizard);
    await page.getByRole('button', { name: /Vêtements/ }).click();
    await page.getByLabel('Titre du produit').fill('T-shirt e2e variantes');
    await page.getByLabel('Prix de base').fill('200');

    await page.getByRole('checkbox', { name: variantsBox }).check();
    await expect(page.locator('.stock-steps .stock-step')).toHaveCount(3);
    await expect(page.getByLabel(/Référence \/ SKU/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(page.getByRole('heading', { name: 'Construisez vos variantes' })).toBeVisible();

    // Keep two combinations only, then fill their quantities.
    for (const value of ['L', 'XL']) await page.getByRole('button', { name: value, exact: true }).click();
    for (const value of ['Blanc']) await page.getByRole('button', { name: value, exact: true }).click();
    await page.getByLabel('Quantité Taille: S / Couleur: Noir').fill('6');
    await page.getByLabel('Quantité Taille: M / Couleur: Noir').fill('4');
    await page.screenshot({ path: `${SHOTS}/variants-choice-matrix.png`, fullPage: true });

    const [created] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/stock/products') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Créer le produit' }).click(),
    ]);
    expect(created.status()).toBe(201);
    variableId = (await created.json()).data.id as number;
    expect(sqlValue(`SELECT is_variant FROM products WHERE id=${variableId}`)).toBe('1');
    expect(sqlValue(`SELECT COUNT(*) FROM inventories WHERE product_id=${variableId}`)).toBe('2');
    expect(sqlValue(`SELECT CAST(SUM(quantity) AS UNSIGNED) FROM inventories WHERE product_id=${variableId}`)).toBe('10');
  });

  test('preserves the form across the variants step and clears it on an abandon', async ({ page }) => {
    await login(page);
    await page.goto(wizard);
    await page.getByRole('button', { name: /Vêtements/ }).click();
    await page.getByLabel('Titre du produit').fill('Aller-retour e2e');
    await page.getByLabel('Prix de base').fill('120');
    await page.getByRole('checkbox', { name: variantsBox }).check();
    await page.getByRole('button', { name: 'Suivant' }).click();
    await page.getByLabel('Quantité Taille: S / Couleur: Noir').fill('7');

    await page.getByRole('button', { name: /Étape précédente/ }).click();
    await expect(page.getByLabel('Titre du produit')).toHaveValue('Aller-retour e2e');
    await expect(page.getByLabel('Prix de base')).toHaveValue('120');
    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(page.getByLabel('Quantité Taille: S / Couleur: Noir')).toHaveValue('7');

    // Unchecking a configured matrix must be confirmed, and then really clear it.
    await page.getByRole('button', { name: /Étape précédente/ }).click();
    await page.getByRole('checkbox', { name: variantsBox }).click();
    await expect(page.getByRole('dialog')).toContainText('Abandonner la configuration des variantes ?');
    await page.getByRole('button', { name: 'Abandonner les variantes' }).click();
    await expect(page.getByRole('checkbox', { name: variantsBox })).not.toBeChecked();
    await expect(page.locator('.stock-steps .stock-step')).toHaveCount(2);

    await page.getByRole('checkbox', { name: variantsBox }).check();
    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(page.getByLabel('Quantité Taille: S / Couleur: Noir')).toHaveValue('0');
  });

  test('refuses a duplicate SKU and never leaves a half-created product behind', async ({ page }) => {
    await login(page);
    const before = sqlValue(`SELECT COUNT(*) FROM products WHERE project_id=${storeId}`);
    await page.goto(wizard);
    await page.getByRole('button', { name: /Produit générique/ }).click();
    await page.getByLabel('Titre du produit').fill('Doublon e2e');
    await page.getByLabel('Prix de base').fill('10');
    await page.getByLabel(/Quantité totale/).fill('1');
    await page.getByLabel(/Référence \/ SKU/).fill('E2E-BOUGIE');

    // Three fast clicks must produce exactly one request.
    const posts: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/stock/products') && r.method() === 'POST') posts.push(r.url()); });
    const button = page.getByRole('button', { name: 'Créer le produit' });
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/stock/products') && r.request().method() === 'POST'),
      button.click({ clickCount: 3, delay: 10 }),
    ]);
    await expect(page.getByRole('alert')).toContainText('SKU');
    expect(posts).toHaveLength(1);
    expect(sqlValue(`SELECT COUNT(*) FROM products WHERE project_id=${storeId}`)).toBe(before);
  });

  test('edits a simple product without the matrix and a variable one with it', async ({ page }) => {
    await login(page);
    await page.goto(`/app/store/${storeId}/stock/${simpleId}/edit`);
    await expect(page.getByRole('checkbox', { name: variantsBox })).not.toBeChecked();
    await expect(page.locator('.stock-matrix')).toHaveCount(0);
    await page.getByLabel(/Quantité totale/).fill('25');
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith(`/stock/products/${simpleId}`) && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Enregistrer les modifications' }).click(),
    ]);
    expect(sqlValue(`SELECT CAST(quantity AS UNSIGNED) FROM products WHERE id=${simpleId}`)).toBe('25');
    expect(sqlValue(`SELECT COUNT(*) FROM inventories WHERE product_id=${simpleId}`)).toBe('0');

    await page.goto(`/app/store/${storeId}/stock/${variableId}/edit`);
    await expect(page.getByRole('checkbox', { name: variantsBox })).toBeChecked();
    await expect(page.locator('.stock-matrix tbody tr')).toHaveCount(2);
  });

  test('converts a variable product to a simple one after confirmation', async ({ page }) => {
    await login(page);
    await page.goto(`/app/store/${storeId}/stock/${variableId}/edit`);
    await page.getByRole('checkbox', { name: variantsBox }).click();
    await expect(page.getByRole('dialog')).toContainText('Convertir en produit simple ?');
    await page.getByRole('button', { name: 'Convertir en produit simple' }).click();
    await expect(page.locator('.stock-matrix')).toHaveCount(0);
    await page.getByLabel(/Quantité totale/).fill('10');
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith(`/stock/products/${variableId}`) && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Enregistrer les modifications' }).click(),
    ]);
    expect(sqlValue(`SELECT is_variant FROM products WHERE id=${variableId}`)).toBe('0');
    expect(sqlValue(`SELECT COUNT(*) FROM inventories WHERE product_id=${variableId}`)).toBe('0');
    expect(sqlValue(`SELECT CAST(quantity AS UNSIGNED) FROM products WHERE id=${variableId}`)).toBe('10');
  });

  test('reads correctly in English, in Arabic RTL and on a phone', async ({ page }) => {
    await login(page);
    await page.evaluate(() => localStorage.setItem('growmax-language', 'en'));
    await page.goto(wizard);
    await page.getByRole('button', { name: /Generic product|Produit générique/ }).click();
    await expect(page.getByText('This product has variants')).toBeVisible();
    await expect(page.getByText('Enable this option to add variants such as size, color, or model.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create the product' })).toBeVisible();
    await page.getByRole('checkbox', { name: /This product has variants/ }).check();
    await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();

    await page.evaluate(() => localStorage.setItem('growmax-language', 'ar'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByRole('button', { name: /.+/ }).first().waitFor();
    await page.locator('.stock-type').first().click();
    await expect(page.getByText('هذا المنتج يحتوي على متغيرات')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/variants-choice-arabic.png`, fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.stock-check')).toHaveCount(2);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/variants-choice-mobile.png`, fullPage: true });
    await page.evaluate(() => localStorage.setItem('growmax-language', 'fr'));
  });
});
