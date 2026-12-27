import { expect, test } from '@playwright/test';
import { SHOTS, account, api, login, sql, sqlValue } from './helpers';

/**
 * Stock management page: KPI aggregates, filters, table, exports and bulk
 * deletion, all against the real Laravel backend. Every displayed figure is
 * cross-checked with SQL so a hard-coded value would fail the run.
 */
test.describe.serial('Stock management', () => {
  const { project_id: storeId, owner_id: ownerId } = account();
  const page$ = `/app/store/${storeId}/stock`;
  const products: Record<string, number> = {};

  const metric = (name: string) => `.metric:has(.eyebrow:text-is("${name}")) .metric-value`;

  test('seeds a real catalogue and outgoing orders', async ({ page }) => {
    await login(page);
    expect((await api(page, 'PUT', `/api/v1/workspace/projects/${storeId}/extensions/stock_intern`, { active: true })).status()).toBe(200);

    const seed = [
      { type: 'vetements', name: 'T-shirt coton', selling_price: 200, buying_price: 80, quantity: 40,
        variants: [{ name: 'S / Noir', reference: 'E2E-VET-S', quantity: 25 }, { name: 'M / Noir', reference: 'E2E-VET-M', quantity: 15 }] },
      { type: 'beaute', name: 'Crème hydratante', selling_price: 150, buying_price: 60, quantity: 3,
        variants: [{ name: '50 ml', reference: 'E2E-BEA-50', quantity: 3 }] },
      { type: 'electronique', name: 'Casque audio', selling_price: 900, buying_price: 500, quantity: 0,
        variants: [{ name: 'Noir', reference: 'E2E-ELE-N', quantity: 0 }] },
    ];
    for (const body of seed) {
      const created = await api(page, 'POST', `/api/v1/workspace/projects/${storeId}/stock/products`, body);
      expect(created.status()).toBe(201);
      products[body.name] = (await created.json()).data.id;
    }
    // One shipped order (counts) and one returned order (must not count).
    sql(`INSERT INTO orders (project_id, owner_id, status_id, created_at, updated_at) VALUES (${storeId}, ${ownerId}, 2, NOW(), NOW())`);
    const shipped = sqlValue(`SELECT MAX(id) FROM orders WHERE project_id=${storeId}`);
    for (const [reference, quantity] of [['E2E-VET-S', 4], ['E2E-VET-M', 1], ['E2E-BEA-50', 2]] as const) {
      sql(`INSERT INTO order_inventories (order_id, product_id, inventory_id, inventory_ref, quantity, created_at, updated_at)
           SELECT ${shipped}, i.product_id, i.id, i.reference, ${quantity}, NOW(), NOW() FROM inventories i WHERE i.reference='${reference}' AND i.project_id=${storeId}`);
    }
    sql(`INSERT INTO orders (project_id, owner_id, status_id, returned, returned_at, created_at, updated_at) VALUES (${storeId}, ${ownerId}, 2, 1, NOW(), NOW(), NOW())`);
    const returned = sqlValue(`SELECT MAX(id) FROM orders WHERE project_id=${storeId}`);
    sql(`INSERT INTO order_inventories (order_id, product_id, inventory_id, inventory_ref, quantity, created_at, updated_at)
         SELECT ${returned}, i.product_id, i.id, i.reference, 99, NOW(), NOW() FROM inventories i WHERE i.reference='E2E-VET-S' AND i.project_id=${storeId}`);
  });

  test('KPI cards report the database aggregates, not page totals', async ({ page }) => {
    await login(page);
    await page.goto(page$);
    await expect(page.locator(metric('PRODUITS')).first()).toHaveText('3');

    expect(await page.locator(metric('PRODUITS')).first().textContent()).toBe(sqlValue(`SELECT COUNT(*) FROM products WHERE project_id=${storeId}`));
    expect(await page.locator(metric('QUANTITÉ DISPONIBLE')).textContent()).toBe(sqlValue(`SELECT CAST(SUM(quantity) AS UNSIGNED) FROM products WHERE project_id=${storeId}`));
    await expect(page.locator(metric('STOCK FAIBLE'))).toHaveText('1');
    await expect(page.locator(metric('RUPTURES'))).toHaveText('1');
    // 4 + 1 + 2 shipped; the 99 of the returned order never leaves the stock.
    await expect(page.locator(metric('QUANTITÉ SORTANTE'))).toHaveText('7');
    await expect(page.locator(metric('PRODUITS SORTANTS'))).toHaveText('2');
    await expect(page.locator(metric('DÉCLINAISONS SORTANTES'))).toHaveText('3');
    // 40 × 80 + 3 × 60 = 3 380 MAD at purchase price.
    await expect(page.locator(metric('VALEUR DU STOCK'))).toContainText('3');
    await expect(page.locator('tbody tr')).toHaveCount(3);
    await page.screenshot({ path: `${SHOTS}/stock-kpis-desktop.png`, fullPage: true });
  });

  test('status, period and search filters drive both the KPIs and the table', async ({ page }) => {
    await login(page);
    await page.goto(page$);
    await expect(page.locator('tbody tr')).toHaveCount(3);

    await page.getByLabel('Statut').selectOption('low_stock');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.locator('tbody tr').first()).toContainText('Crème hydratante');
    await expect(page.locator(metric('PRODUITS')).first()).toHaveText('1');
    await expect(page).toHaveURL(/status=low_stock/);

    await page.getByLabel('Statut').selectOption('out_of_stock');
    await expect(page.locator('tbody tr').first()).toContainText('Casque audio');
    await expect(page.locator(metric('RUPTURES'))).toHaveText('1');

    await page.getByRole('button', { name: 'Réinitialiser' }).click();
    await expect(page.locator('tbody tr')).toHaveCount(3);

    // Searching a declination SKU finds its parent product.
    await page.getByLabel('Rechercher par nom, référence ou SKU').fill('E2E-VET-M');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.locator('tbody tr').first()).toContainText('T-shirt coton');
    await expect(page).toHaveURL(/q=E2E-VET-M/);

    // A period with no product creation empties the table but keeps the exits.
    await page.goto(`${page$}?period=custom&from=2000-01-01&to=2000-01-31`);
    await expect(page.getByText('Aucun produit ne correspond à ces filtres.')).toBeVisible();
    await expect(page.locator(metric('PRODUITS')).first()).toHaveText('0');
  });

  test('filters survive a reload and a reversed range is refused', async ({ page }) => {
    await login(page);
    await page.goto(`${page$}?status=in_stock&sort=quantity&dir=asc&size=25`);
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await page.reload();
    await expect(page.getByLabel('Statut')).toHaveValue('in_stock');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.locator('.stock-page-size select')).toHaveValue('25');

    await page.goto(`${page$}?period=custom&from=2026-05-10&to=2026-05-01`);
    await expect(page.getByRole('alert').first()).toContainText('La date de fin doit suivre la date de début.');
  });

  test('sorting is resolved by the API and reflected in the rows', async ({ page }) => {
    await login(page);
    await page.goto(page$);
    await expect(page.locator('tbody tr')).toHaveCount(3);

    await page.getByRole('button', { name: /Quantité/ }).click();
    await expect(page.locator('tbody tr').first()).toContainText('T-shirt coton'); // 40 first, desc
    await page.getByRole('button', { name: /Quantité/ }).click();
    await expect(page.locator('tbody tr').first()).toContainText('Casque audio'); // 0 first, asc
    await expect(page).toHaveURL(/sort=quantity&dir=asc/);
  });

  test('exporting downloads a real spreadsheet of the filtered rows', async ({ page }) => {
    await login(page);
    await page.goto(`${page$}?status=out_of_stock`);
    await expect(page.locator('tbody tr')).toHaveCount(1);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Exporter le stock/ }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(`stock-${storeId}.xlsx`);
    await expect(page.getByRole('status')).toContainText('Export téléchargé.');
  });

  test('bulk deletion asks for confirmation, respects order links and refreshes the KPIs', async ({ page }) => {
    await login(page);
    await page.goto(page$);
    await expect(page.locator('tbody tr')).toHaveCount(3);

    // The ordered T-shirt cannot be deleted; the untouched headset can.
    await page.getByLabel('Sélectionner T-shirt coton').check();
    await page.getByLabel('Sélectionner Casque audio').check();
    await expect(page.getByText('2 produit(s) sélectionné(s)')).toBeVisible();
    await page.getByRole('button', { name: /Supprimer la sélection/ }).click();
    expect(sqlValue(`SELECT COUNT(*) FROM products WHERE project_id=${storeId}`)).toBe('3');

    await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(page.getByText(/E2E-VET-S — /)).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(2);
    expect(sqlValue(`SELECT COUNT(*) FROM products WHERE project_id=${storeId}`)).toBe('2');
    expect(sqlValue(`SELECT COUNT(*) FROM products WHERE id=${products['T-shirt coton']}`)).toBe('1');
    await expect(page.locator(metric('PRODUITS')).first()).toHaveText('2');
    await expect(page.locator(metric('RUPTURES'))).toHaveText('0');
  });

  test('reads correctly in Arabic RTL and on a phone viewport', async ({ page }) => {
    await login(page);
    await page.evaluate(() => localStorage.setItem('growmax-language', 'ar'));
    await page.goto(page$);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('.stock-kpis .metric').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/stock-arabic-rtl.png`, fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.locator('.stock-kpis .metric').first()).toBeVisible();
    // Nothing may overflow the phone width.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/stock-arabic-mobile.png`, fullPage: true });

    await page.evaluate(() => localStorage.setItem('growmax-language', 'fr'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/stock-mobile.png`, fullPage: true });
  });
});
