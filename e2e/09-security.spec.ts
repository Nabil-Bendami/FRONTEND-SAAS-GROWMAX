import { expect, test } from '@playwright/test';
import { account, api, login, logout, sqlValue } from './helpers';

test.describe('Authorization and tenant isolation', () => {
  test('application logout revokes the token in MySQL', async ({ page }) => {
    await login(page);
    await logout(page);
  });

  test('settings logout failure stays visible and retry revokes the token', async ({ page }) => {
    await login(page);
    await page.goto('/app/settings/company');
    await page.route('**/api/v1/adminLogout', (route) => route.abort());
    await page.locator('.settings-avatar').click();
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(page.locator('#settings-account-menu [role=alert]')).toBeVisible();
    await expect(page).toHaveURL(/settings\/company$/);
    await page.unroute('**/api/v1/adminLogout');
    // Close the open menu so the shared helper can exercise the normal entry path.
    await page.locator('.settings-avatar').click();
    await logout(page);
  });

  test('another tenant\'s records answer 404/403 and unauthenticated calls 401', async ({ page }) => {
    const { owner_id } = account();
    await login(page);
    const foreignProject = sqlValue(`SELECT id FROM projects WHERE owner_id<>${owner_id} ORDER BY id LIMIT 1`);
    const foreignOrder = sqlValue(`SELECT id FROM orders WHERE owner_id<>${owner_id} AND deleted_at IS NULL ORDER BY id DESC LIMIT 1`);
    if (foreignProject) {
      expect((await api(page, 'POST', `/api/v1/workspace/projects/${foreignProject}/profile`, { name: 'Hijack' })).status()).toBe(404);
      expect((await api(page, 'GET', `/api/v1/dashboard?project_id=${foreignProject}`)).status()).toBe(404);
    }
    if (foreignOrder) {
      expect((await api(page, 'PUT', `/api/v1/orders/${foreignOrder}/status`, { status: 'CANCELLED' })).status()).toBe(404);
      expect((await api(page, 'GET', `/api/v1/showOrder/${foreignOrder}`)).status()).toBe(404);
    }
    const anonymous = await page.request.get('http://seller.localhost:8888/api/v1/settings/company', { headers: { Accept: 'application/json' } });
    expect(anonymous.status()).toBe(401);
  });

  test('expired session is detected and the user is sent to login', async ({ page }) => {
    await login(page);
    await page.evaluate(() => sessionStorage.setItem('growmax.seller.token', 'invalid-token'));
    await page.goto('/app/settings/company');
    await expect(page).toHaveURL(/\/login/);
  });
});
