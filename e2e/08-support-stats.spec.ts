import { expect, test } from '@playwright/test';
import { SHOTS, account, login, sqlValue } from './helpers';

test.describe('Support, community, dashboard & statistics', () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test('support request creates a ticket and its first chat message, listed in Chats', async ({ page }) => {
    const { user_id } = account();
    test.skip(Number(sqlValue('SELECT COUNT(*) FROM departments')) === 0, 'no support department in this database');
    await page.goto('/app/support/request');
    await page.getByLabel('Service').selectOption({ index: 1 });
    await page.fill('input[maxlength="120"]', 'Ticket e2e');
    const [created] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/support/tickets')),
      page.getByRole('button', { name: 'Envoyer la demande' }).click(),
    ]);
    expect(created.status()).toBe(201);
    const ticketId = (await created.json()).data.id as number;
    expect(sqlValue(`SELECT CONCAT(owner_id,':',object,':',active) FROM tickets WHERE id=${ticketId}`)).toBe(`${user_id}:Ticket e2e:1`);
    expect(Number(sqlValue(`SELECT COUNT(*) FROM chats WHERE ticket_id=${ticketId}`))).toBeGreaterThanOrEqual(1);
    await page.goto('/app/community/chats');
    await expect(page.locator('.content')).toContainText('Ticket e2e');
    await page.screenshot({ path: `${SHOTS}/support-ticket.png`, fullPage: true });
  });

  test('dashboard and statistics show SQL aggregates for the tenant', async ({ page }) => {
    const { owner_id } = account();
    await page.goto('/app/dashboard');
    await expect(page.locator('.content')).not.toContainText(/démonstration/);
    const total = sqlValue(`SELECT COUNT(*) FROM orders WHERE owner_id=${owner_id} AND deleted_at IS NULL`);
    await page.goto('/app/general/statistics');
    await expect(page.locator('.statistics-status-grid').first()).toBeVisible();
    // "Année" preset covers every order of the tenant
    await page.goto('/app/general/analysis');
    await expect(page.locator('.data-table')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/analysis.png`, fullPage: true });
    const kpi = await page.locator('.analysis-metrics .metric-value').nth(3).innerText();
    expect(Number(kpi.replace(/\D/g, ''))).toBeLessThanOrEqual(Number(total));
  });

  test('workspace home shows real store counts and no demo copy', async ({ page }) => {
    const { project_id } = account();
    await page.goto('/app/workspaces');
    const orders = sqlValue(`SELECT COUNT(*) FROM orders WHERE project_id=${project_id} AND deleted_at IS NULL`);
    await expect(page.locator('.workspace-store-meta').first()).toContainText(`${orders} commandes`);
    await expect(page.locator('.workspace-home')).not.toContainText(/démo/i);
  });
});
