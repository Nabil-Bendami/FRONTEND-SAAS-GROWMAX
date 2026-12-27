import { expect, test } from '@playwright/test';

// Exercise the existing local creation flows with an empty seller workspace.
// API reads are mocked; these tests do not claim server-side persistence.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'test-session');
    localStorage.setItem('growmax-seller', JSON.stringify({
      state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0,
    }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
});

for (const hasStore of [false, true]) {
  test(`operator can be saved without assignments ${hasStore ? 'with an existing boutique' : 'with no boutiques'}`, async ({ page }) => {
    if (hasStore) {
      await page.route('**/api/v1/workspace/projects', (route) => route.fulfill({ json: {
        data: [{ id: 's1', name: 'Boutique test', slug: 'boutique-test', active: true }],
      } }));
    }
    await page.goto('/app/members/new');
    await page.getByLabel('Prénom *', { exact: true }).fill('Test');
    await page.getByLabel('Nom de famille *', { exact: true }).fill('Opérateur');
    await page.getByLabel('Email *', { exact: true }).fill('operator@example.test');
    await page.getByLabel('Nom d’utilisateur *', { exact: true }).fill('test-operator');
    await page.getByLabel('Mot de passe', { exact: true }).fill('test-password');
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.getByRole('group', { name: 'Boutiques affectées (facultatif)' })).toBeVisible();
    if (hasStore) {
      await expect(page.getByRole('checkbox', { name: /Boutique test/ })).not.toBeChecked();
    } else {
      await expect(page.getByText('Aucune boutique pour le moment.', { exact: false })).toBeVisible();
    }
    for (let step = 0; step < 3; step++) {
      await page.getByRole('button', { name: 'Continuer' }).click();
    }
    await expect(page.locator('.member-review')).toContainText('Aucune boutique affectée');
    await page.getByRole('button', { name: 'Créer l’opérateur', exact: true }).click();
    await expect(page).toHaveURL(/\/app\/members$/);
    await page.reload();
    await expect(page.locator('.member-card')).toContainText('Test Opérateur');
    const members = await page.evaluate(() => JSON.parse(
      localStorage.getItem('growmax-members-v1') || '{}',
    ).state.byOwner['owner@example.test']);
    expect(members).toHaveLength(1);
    expect(members[0].storeIds).toEqual([]);
  });
}

test('boutique can be created before any operators', async ({ page }) => {
  await page.goto('/app/workspaces/new');
  await page.getByLabel('Nom de la boutique *', { exact: true }).fill('Boutique indépendante');
  await page.getByLabel('Email *', { exact: true }).fill('boutique@example.test');
  await page.getByLabel('Mot de passe *', { exact: true }).fill('test-password');
  for (let step = 0; step < 3; step++) {
    await page.getByRole('button', { name: 'Continuer' }).click();
  }
  await expect(page.locator('.new-store-no-members')).toContainText('Aucun opérateur créé');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.locator('.new-store-review')).toContainText('Aucun pour le moment');
  await page.getByRole('button', { name: 'Créer la boutique', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/store\/s-/);
});
