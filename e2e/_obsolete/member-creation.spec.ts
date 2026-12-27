import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'test-session');
    localStorage.setItem('growmax-language', 'fr');
    localStorage.setItem('growmax-seller', JSON.stringify({ state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0 }));
    // A previous local draft must not block creation on the server.
    localStorage.setItem('growmax-members-v1', JSON.stringify({ state: { byOwner: {
      'owner@example.test': [{ id: 'old-draft', username: 'test-operator', email: 'test@example.test' }],
    } }, version: 0 }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
});

async function completeWizard(page: Page) {
  await page.goto('/app/members/new');
  await page.getByLabel('Prénom *', { exact: true }).fill('Test');
  await page.getByLabel('Nom de famille *', { exact: true }).fill('Test');
  await page.getByLabel('Email *', { exact: true }).fill('test@example.test');
  await page.getByLabel('Nom d’utilisateur *', { exact: true }).fill('test-operator');
  await page.getByLabel('Mot de passe', { exact: true }).fill('test-password');
  for (let step = 0; step < 4; step++) {
    await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  }
}

test('creates through the API despite an old local duplicate and survives refresh', async ({ page }) => {
  let created = false;
  let posts = 0;
  await page.route('**/api/v1/users', async (route) => {
    if (route.request().method() === 'POST') {
      posts++;
      const body = route.request().postDataJSON();
      expect(body.username).toBe('test-operator');
      expect(body.password).toBe('test-password');
      expect(body.roles).toEqual(['confirmation']);
      expect(body.visibleStatuses).toHaveLength(13);
      expect(route.request().headers().authorization).toBe('Bearer test-session');
      created = true;
      await route.fulfill({ status: 201, json: { success: true, id: 3456 } });
    } else {
      await route.fulfill({ json: { data: created ? [{
        id: 3456, first_name: 'Test', last_name: 'Test', email: 'test@example.test', username: 'test-operator',
        is_admin: 'Operator', status: 'enabled', access_roles: ['confirmation'], store_ids: [],
        created_at: '2026-09-16T12:00:00Z',
      }] : [] } });
    }
  });
  await completeWizard(page);
  await page.getByRole('button', { name: 'Créer l’opérateur', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/members$/);
  await expect(page.locator('.member-card')).toContainText('Test Test');
  await page.reload();
  await expect(page.locator('.member-card')).toHaveCount(1);
  await expect(page.locator('.member-card')).toContainText('Test Test');
  expect(posts).toBe(1);
});

test('displays a real server validation error and allows retry', async ({ page }) => {
  await page.route('**/api/v1/users', (route) => route.fulfill(route.request().method() === 'POST' ? {
    status: 422, json: { message: 'Validation failed', errors: { username: ['Ce nom d’utilisateur est déjà utilisé sur le serveur.'] } },
  } : { json: { data: [] } }));
  await completeWizard(page);
  await page.getByRole('button', { name: 'Créer l’opérateur', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('déjà utilisé sur le serveur');
  await expect(page).toHaveURL(/\/app\/members\/new$/);
  await expect(page.getByRole('button', { name: 'Créer l’opérateur', exact: true })).toBeEnabled();
});
