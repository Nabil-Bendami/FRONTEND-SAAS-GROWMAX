import { expect, test, type Page } from '@playwright/test';

async function addMember(page: Page, name = 'Mon Opérateur', email = 'operateur@example.test') {
  await page.goto('/app/members/new');
  await page.getByLabel('Nom complet *', { exact: true }).fill(name);
  await page.getByLabel('Email *', { exact: true }).fill(email);
  await page.getByRole('checkbox', { name: /Atlas Beauty/ }).check();
  await page.getByRole('button', { name: 'Ajouter le membre', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/members$/);
}
test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL(/workspaces$/);
});

test('new member workspace replaces legacy page and supports persistent CRUD', async ({ page }) => {
  await page.getByRole('link', { name: 'Ouvrir Membres & Opérateurs' }).click();
  await expect(page.getByRole('heading', { name: 'Votre équipe commence ici' })).toBeVisible();
  await expect(page.locator('.sidebar .nav a')).toHaveCount(1);
  await addMember(page);
  await page.reload();
  await expect(page.locator('.member-card')).toHaveCount(1);
  await page.getByRole('link', { name: 'Modifier', exact: true }).click();
  await page.getByLabel('Nom complet *', { exact: true }).fill('Opérateur Modifié');
  await page.getByRole('checkbox', { name: /Maison Noura/ }).check();
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(page.locator('.member-card')).toHaveCount(1);
  await expect(page.locator('.member-card')).toContainText('Opérateur Modifié');
  await page.getByRole('button', { name: 'Suspendre', exact: true }).click();
  await page.reload();
  await expect(page.locator('.member-card')).toContainText('Suspendu');
  await page.getByRole('button', { name: 'Réactiver', exact: true }).click();
  await expect(page.locator('.member-card .badge.success')).toHaveText('Actif');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Supprimer Opérateur Modifié' }).click();
  await expect(page.locator('.member-card')).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Supprimer Opérateur Modifié' }).click();
  await expect(page.locator('.member-card')).toHaveCount(0);
  await page.goto('/app/users');
  await expect(page).toHaveURL(/\/app\/members$/);
  await expect(page.getByRole('heading', { name: 'Votre équipe commence ici' })).toBeVisible();
});

test('validates duplicates and assignments and filters real member records', async ({ page }) => {
  await addMember(page);
  await page.goto('/app/members/new');
  await page.getByLabel('Nom complet *').fill('Autre Membre');
  await page.getByLabel('Email *').fill('autre@example.test');
  await page.getByRole('button', { name: 'Ajouter le membre', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('boutique');
  await page.getByRole('checkbox', { name: /Maison Noura/ }).check();
  await page.getByLabel('Email *').fill('OPERATEUR@example.test');
  await page.getByRole('button', { name: 'Ajouter le membre', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('déjà');
  await page.getByLabel('Email *').fill('autre@example.test');
  await page.getByLabel('Rôle', { exact: true }).selectOption('tracking');
  await page.getByRole('button', { name: 'Ajouter le membre', exact: true }).click();
  await page.getByLabel('Filtrer par boutique').selectOption('s2');
  await expect(page.locator('.member-card')).toHaveCount(1);
  await expect(page.locator('.member-card')).toContainText('Autre Membre');
  await page.getByLabel('Rechercher un membre').fill('absent');
  await expect(page.getByRole('heading', { name: 'Aucun membre trouvé' })).toBeVisible();
});

test('store teams and order operator choices respect assignments and suspension', async ({
  page,
}) => {
  await addMember(page);
  await page.goto('/app/store/s1/members');
  await expect(page.locator('.member-card')).toHaveCount(1);
  await page.goto('/app/store/s2/members');
  await expect(page.locator('.member-card')).toHaveCount(0);
  await page.goto('/app/store/s1/orders/new');
  await expect(page.getByLabel('Opérateur', { exact: true }).locator('option')).toHaveCount(2);
  await page.goto('/app/store/s2/orders/new');
  await expect(page.getByLabel('Opérateur', { exact: true }).locator('option')).toHaveCount(1);
  await page.goto('/app/members');
  await page.getByRole('button', { name: 'Suspendre', exact: true }).click();
  await page.goto('/app/store/s1/orders/new');
  await expect(page.getByLabel('Opérateur', { exact: true }).locator('option')).toHaveCount(1);
});

test('owner-only actions, separate local owners and mobile layout', async ({ page }) => {
  await addMember(page);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.evaluate(() => {
    const persisted = JSON.parse(localStorage.getItem('growmax-demo') || '{}');
    persisted.state.role = 'admin';
    localStorage.setItem('growmax-demo', JSON.stringify(persisted));
  });
  await page.reload();
  await expect(page.getByRole('link', { name: 'Ajouter un membre', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Suspendre', exact: true })).toHaveCount(0);
  await page.goto('/app/members/new');
  await expect(page).toHaveURL(/forbidden$/);
  await page.goto('/login');
  await page.locator('#email').fill('second-owner@example.test');
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL(/workspaces$/);
  await page.goto('/app/members');
  await expect(page.getByRole('heading', { name: 'Votre équipe commence ici' })).toBeVisible();
});
