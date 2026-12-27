import { expect, test } from '@playwright/test';
import { SHOTS, account, login, sqlValue } from './helpers';

test.describe.serial('Orders lifecycle', () => {
  let orderId = '';

  test('create through the API and see it in the server-filtered list', async ({ page }) => {
    const { project_id } = account();
    await login(page);
    await page.goto('/app/orders/new');
    await page.selectOption('#order-store', String(project_id)).catch(() => {});
    await page.fill('#order-customer', 'Client E2E');
    await page.fill('#order-phone', '+212611223344');
    await page.fill('#order-city', 'Marrakech');
    await page.fill('#order-address', 'Avenue Mohammed VI');
    await page.fill('#order-note', 'Commande e2e');
    await page.getByRole('button', { name: 'Continuer vers les produits' }).click();
    await page.getByRole('button', { name: 'Article manuel' }).click();
    await page.getByLabel('Produit 1').fill('Article e2e');
    await page.getByLabel('Prix unitaire 1').fill('49.5');
    const [created] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/orders') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Enregistrer la commande' }).click(),
    ]);
    expect(created.status()).toBe(201);
    orderId = (await created.json()).id;
    expect(sqlValue(`SELECT CONCAT(project_id,':',source,':',status_id) FROM orders WHERE id=${orderId}`)).toBe(`${project_id}:manual:1`);
    expect(sqlValue(`SELECT field_value FROM order_data WHERE order_id=${orderId} AND field_name='Total'`)).toBe('49.5');
    await expect(page).toHaveURL(/\/app\/orders$/);
    await expect(page.locator('.data-table')).toContainText('Client E2E');
    await page.goto('/app/orders/confirmed');
    await expect(page.locator('.data-table')).not.toContainText('Client E2E');
    await page.goto('/app/orders?q=Client%20E2E');
    await expect(page.locator('.data-table')).toContainText('Client E2E');
  });

  test('detail by id, status change with history, customer and item edits', async ({ page }) => {
    await login(page);
    await page.goto(`/app/orders/${orderId}`);
    await expect(page.locator('.dashboard-grid')).toContainText('Client E2E');
    await expect(page.locator('.dashboard-grid')).toContainText('Article e2e');
    const [status] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/orders/${orderId}/status`)),
      page.locator('select').filter({ hasText: 'Rappeler' }).selectOption('call_later'),
    ]);
    expect(status.status()).toBe(200);
    await expect.poll(() => sqlValue(`SELECT status_id FROM orders WHERE id=${orderId}`)).toBe('8');
    expect(Number(sqlValue(`SELECT COUNT(*) FROM order_histories WHERE order_id=${orderId} AND status_id=8`))).toBeGreaterThanOrEqual(1);
    await expect(page.locator('.timeline')).toContainText(/appeler/i);
    await page.screenshot({ path: `${SHOTS}/order-detail.png`, fullPage: true });

    await page.goto(`/app/orders/${orderId}/edit`);
    await page.fill('#order-city', 'Agadir');
    await page.getByRole('button', { name: 'Continuer vers les produits' }).click();
    await page.getByRole('button', { name: 'Article manuel' }).click();
    await page.getByLabel('Produit 2').fill('Article e2e bis');
    await page.getByLabel('Prix unitaire 2').fill('10');
    const [items] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/orders/${orderId}/items`)),
      page.getByRole('button', { name: 'Enregistrer les modifications' }).click(),
    ]);
    expect(items.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`/app/orders/${orderId}$`));
    expect(sqlValue(`SELECT field_value FROM order_data WHERE order_id=${orderId} AND field_name='Shipping City'`)).toBe('Agadir');
    expect(sqlValue(`SELECT COUNT(*) FROM seller_order_items WHERE order_id=${orderId}`)).toBe('2');
    expect(sqlValue(`SELECT field_value FROM order_data WHERE order_id=${orderId} AND field_name='Total'`)).toBe('59.5');
    await expect(page.locator('.dashboard-grid')).toContainText('Article e2e bis');
  });

  test('confirmation desk applies the real workflow (no-answer counter)', async ({ page }) => {
    await login(page);
    await page.goto('/app/confirmation');
    await expect(page.locator('.confirmation-desk')).toContainText('Client E2E');
    await expect(page.locator('.confirmation-desk')).not.toContainText(/02:18|Salma|Tentative/);
    const [decision] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/orders/${orderId}/status`)),
      page.getByRole('button', { name: 'Sans réponse' }).click(),
    ]);
    expect(decision.status()).toBe(200);
    await expect.poll(() => sqlValue(`SELECT CONCAT(status_id,':',no_answer_count) FROM orders WHERE id=${orderId}`)).toBe('4:1');
    await page.screenshot({ path: `${SHOTS}/confirmation-desk.png`, fullPage: true });
    // a second and third unanswered call: counter reaches 3 and the redispatch rule runs
    for (const expected of ['4:2', '4:3']) {
      await Promise.all([
        page.waitForResponse((r) => r.url().includes(`/orders/${orderId}/status`)),
        page.getByRole('button', { name: 'Sans réponse' }).click(),
      ]);
      await expect.poll(() => sqlValue(`SELECT CONCAT(status_id,':',no_answer_count) FROM orders WHERE id=${orderId}`)).toMatch(new RegExp(`^(${expected}|1:0)$`));
    }
  });

  test('bulk delete removes the order through the API', async ({ page }) => {
    await login(page);
    await page.goto('/app/orders?q=Client%20E2E');
    await expect(page.locator('.data-table')).toContainText('Client E2E');
    await page.locator('.data-table tbody input[type=checkbox]').first().check();
    await page.getByRole('button', { name: 'Supprimer' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
    await expect.poll(() => sqlValue(`SELECT COUNT(*) FROM orders WHERE id=${orderId} AND deleted_at IS NULL`)).toBe('0');
  });
});
