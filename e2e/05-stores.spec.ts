import { expect, test } from '@playwright/test';
import { SHOTS, account, login, sqlValue } from './helpers';

test.describe('Stores', () => {
  test.beforeEach(async ({ page }) => { await login(page); });

  test('list shows projects rows, activation toggle and store settings persist', async ({ page }) => {
    const { project_id, owner_id } = account();
    await page.goto('/app/stores');
    await expect(page.locator('.glass-store-card')).toHaveCount(Number(sqlValue(`SELECT COUNT(*) FROM projects WHERE owner_id=${owner_id}`)));
    await expect(page.locator('.glass-store-body .subtle').first()).toContainText(sqlValue(`SELECT DATE_FORMAT(created_at,'%Y') FROM projects WHERE id=${project_id}`));
    await page.locator('.glass-toggle').first().click();
    await expect.poll(() => sqlValue(`SELECT active FROM projects WHERE id=${project_id}`)).toBe('0');
    await page.locator('.glass-toggle').first().click();
    await expect.poll(() => sqlValue(`SELECT active FROM projects WHERE id=${project_id}`)).toBe('1');

    await page.goto(`/app/stores/${project_id}/edit`);
    await expect(page).toHaveURL(new RegExp(`/app/store/${project_id}/settings/company$`));
    const name = `Boutique E2E renommée ${Date.now() % 1000}`;
    await page.getByLabel('Nom de la boutique').fill(name);
    await page.getByLabel('Téléphone').fill('+212 677 000 000');
    await page.getByRole('button', { name: 'Enregistrer la boutique' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    await expect.poll(() => sqlValue(`SELECT CONCAT(name,'|',phone) FROM projects WHERE id=${project_id}`)).toBe(`${name}|+212 677 000 000`);
    await page.reload();
    await expect(page.getByLabel('Nom de la boutique')).toHaveValue(name);
    // server-side validation (phone format) is surfaced, nothing is written
    await page.getByLabel('Téléphone').fill('abc');
    await page.getByRole('button', { name: 'Enregistrer la boutique' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    expect(sqlValue(`SELECT phone FROM projects WHERE id=${project_id}`)).toBe('+212 677 000 000');
    await page.screenshot({ path: `${SHOTS}/store-settings.png`, fullPage: true });

    await page.goto(`/app/stores/${project_id}`);
    await expect(page.locator('.glass-info-box').first()).toContainText('Commandes ce mois');
    await expect(page.locator('.dashboard-grid')).not.toContainText(/1 284|284 920|72,4/);
    await page.goto('/app/stores/new');
    await expect(page).toHaveURL(/\/app\/workspaces\/new$/);
  });
});
