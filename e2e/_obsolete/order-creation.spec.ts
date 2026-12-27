import { expect, test } from '@playwright/test';

test('new order uses the catalogue, awaits saving and shows API failures', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'order-test');
    localStorage.setItem('growmax-seller', JSON.stringify({ state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0 }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/workspace/projects', (route) => route.fulfill({ json: { data: [{ id: '42', name: 'Real Store', slug: 'real', active: true }] } }));
  await page.route('**/api/v1/products?*', (route) => route.fulfill({ json: { data: { data: [{ id: 21, project_id: 42, name: 'Catalogue product', selling_price: 42.5 }], last_page: 1 } } }));
  let calls = 0;
  await page.route('**/api/v1/orders', async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: {} });
    calls++;
    expect(route.request().postDataJSON()).toMatchObject({ storeId: '42', operatorId: '', items: [{ productId: '21', name: 'Catalogue product', quantity: 2, unitPrice: 42.5 }] });
    await route.fulfill(calls === 1 ? { status: 422, json: { message: 'Cette boutique est inactive.' } } : { status: 201, json: { id: '123' } });
  });
  await page.goto('/app/store/42/orders/new');
  await expect(page.getByRole('button', { name: 'Continuer vers les produits' })).toBeVisible();
  await page.getByLabel('Nom du client *').fill('Test Customer');
  await page.getByLabel('Téléphone *').fill('+212612345678');
  await page.getByLabel('Ville *').fill('Taroudant');
  await page.getByLabel('Adresse *').fill('Test address');
  await page.getByRole('button', { name: 'Continuer vers les produits' }).click();
  await expect(page.getByRole('heading', { name: 'Panier (0)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Catalogue product' })).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter au panier' }).click();
  await page.getByLabel('Quantité 1').fill('2');
  await expect(page.getByRole('heading', { name: 'Panier (2)' })).toBeVisible();
  await page.screenshot({ path: 'test-results/order-create-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await expect(page.getByRole('alert')).toContainText('Cette boutique est inactive.');
  await expect(page).toHaveURL(/orders\/new$/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.getByRole('button', { name: 'Enregistrer la commande' }).click();
  await expect(page).toHaveURL(/store\/42\/orders$/);
  expect(calls).toBe(2);
});
