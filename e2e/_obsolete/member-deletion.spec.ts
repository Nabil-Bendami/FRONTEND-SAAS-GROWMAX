import { expect, test } from '@playwright/test';

const member = {
  id: 1234, first_name: 'Test', last_name: 'Operator', email: 'operator@example.test',
  is_admin: 'Operator', status: 'enabled', email_verified: true,
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'test-session');
    localStorage.setItem('growmax-seller', JSON.stringify({
      state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0,
    }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
});

test('deletes through the API and remains deleted after refresh', async ({ page }) => {
  let deleted = false;
  let deletes = 0;
  await page.route('**/api/v1/users', (route) => route.fulfill({ json: { data: deleted ? [] : [member] } }));
  await page.route('**/api/v1/users/1234', async (route) => {
    expect(route.request().method()).toBe('DELETE');
    expect(route.request().headers().authorization).toBe('Bearer test-session');
    deletes++;
    deleted = true;
    await route.fulfill({ json: { success: true, message: 'Opérateur supprimé avec succès.' } });
  });
  await page.goto('/app/members');
  await expect(page.locator('.member-card')).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Supprimer Test Operator' }).click();
  await expect(page.getByText('Opérateur supprimé avec succès.', { exact: true })).toBeVisible();
  await expect(page.locator('.member-card')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.member-card')).toHaveCount(0);
  expect(deletes).toBe(1);
});

test('canceling confirmation does not send a delete request', async ({ page }) => {
  let deletes = 0;
  await page.route('**/api/v1/users', (route) => route.fulfill({ json: { data: [member] } }));
  await page.route('**/api/v1/users/1234', (route) => {
    deletes++;
    return route.fulfill({ json: { success: true } });
  });
  await page.goto('/app/members');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Supprimer Test Operator' }).click();
  await expect(page.locator('.member-card')).toHaveCount(1);
  expect(deletes).toBe(0);
});

test('server rejection keeps the member and displays the actual reason', async ({ page }) => {
  await page.route('**/api/v1/users', (route) => route.fulfill({ json: { data: [member] } }));
  await page.route('**/api/v1/users/1234', (route) => route.fulfill({
    status: 403, json: { message: 'Vous n’avez pas l’autorisation de supprimer cet opérateur.' },
  }));
  await page.goto('/app/members');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Supprimer Test Operator' }).click();
  await expect(page.getByRole('alert')).toContainText('pas l’autorisation');
  await expect(page.locator('.member-card')).toHaveCount(1);
  await expect(page.getByText('Opérateur supprimé avec succès.', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Supprimer Test Operator' })).toBeEnabled();
});
