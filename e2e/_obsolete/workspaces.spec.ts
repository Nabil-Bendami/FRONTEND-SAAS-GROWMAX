import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL(/app\/workspaces$/);
  await expect(page.getByRole('heading', { name: 'Espaces & Boutiques' })).toBeVisible();
});

test('landing matches the workspace flow: cards, search, list and general pages', async ({
  page,
}) => {
  await expect(page.locator('.sidebar')).toBeHidden();
  await expect(page.locator('.workspace-store-card')).toHaveCount(3);
  await page.getByLabel('Rechercher une boutique').fill('noura');
  await expect(page.locator('.workspace-store-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Vue liste' }).click();
  await expect(page.locator('.workspace-store-grid')).toHaveClass(/list-view/);
  await expect(page.locator('.workspace-general .workspace-module-card')).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Ouvrir Espace de confirmation' })).toBeVisible();
  await page.getByRole('link', { name: 'Ouvrir Espace de confirmation' }).click();
  await expect(page).toHaveURL(/app\/confirmation$/);
  await expect(page.locator('.sidebar nav a')).toHaveCount(1);
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Confirmation' })).toBeVisible();
  await page.goto('/app/workspaces');
  await page.getByRole('link', { name: 'Ouvrir Espace général', exact: true }).click();
  await expect(page).toHaveURL(/general\/statistics/);
  await expect(page.locator('.workspace-metrics .metric-value').first()).toHaveText('36');
  await page.locator('.workspace-tabs').getByRole('link', { name: 'Analyse', exact: true }).click();
  await expect(page.locator('.workspace-analysis-grid article')).toHaveCount(3);
  await page.locator('.workspace-tabs').getByRole('link', { name: 'Plan comptable' }).click();
  await page.getByLabel('Code', { exact: true }).fill('TEST');
  await page.getByLabel('Libellé', { exact: true }).fill('Compte test');
  await page.getByRole('button', { name: 'Ajouter le compte' }).click();
  await page.reload();
  await expect(page.getByRole('cell', { name: 'Compte test', exact: true })).toBeVisible();
  await page
    .locator('.sidebar')
    .getByRole('link', { name: 'Espaces & Boutiques', exact: true })
    .click();
  await expect(page.locator('.workspace-store-card')).toHaveCount(3);
  await page.getByRole('link', { name: 'Ouvrir Membres & Opérateurs', exact: true }).click();
  await expect(page).toHaveURL(/app\/members$/);
  await expect(page.getByRole('heading', { name: 'Membres & Opérateurs' })).toBeVisible();
  await page.goto('/app/workspaces');
  await page.getByRole('link', { name: 'Support', exact: true }).click();
  await expect(page).toHaveURL(/app\/support$/);
});

test('store navigation, refresh and deep links keep orders isolated', async ({ page }) => {
  await page.getByRole('link', { name: 'Ouvrir Maison Noura' }).click();
  await expect(page).toHaveURL(/app\/store\/s2$/);
  await expect(page.locator('.workspace-metrics .metric-value').first()).toHaveText('12');
  await page.getByRole('link', { name: /Commandes Maison Noura/ }).click();
  await expect(page).toHaveURL(/store\/s2\/orders$/);
  await expect(page.locator('tbody tr').first()).toContainText('Maison Noura');
  await expect(page.locator('tbody')).not.toContainText('Atlas Beauty');
  await page.getByRole('link', { name: '#GM-10241', exact: true }).click();
  await expect(page).toHaveURL(/store\/s2\/orders\/o2$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Commande #GM-10241' })).toBeVisible();
  await page.goto('/app/store/s2/orders/o1');
  await expect(page.getByRole('heading', { name: 'Commande introuvable' })).toBeVisible();
  await page.goto('/app/store/s2/orders/o1/edit');
  await expect(page.getByRole('heading', { name: 'Commande introuvable' })).toBeVisible();
  await page.getByRole('link', { name: 'Espaces & Boutiques', exact: true }).first().hover();
  await page.getByRole('menuitem', { name: /Atlas Beauty/ }).click();
  await expect(page).toHaveURL(/app\/store\/s1$/);
  await page.goBack();
  await expect(page).toHaveURL(/app\/store\/s2\/orders\/o1\/edit$/);
});

test('store products live in the stock extension while confirmation is centralized', async ({ page }) => {
  await page.goto('/app/store/s2/products');
  await expect(page).toHaveURL(/store\/s2\/extensions\/stock_intern$/);
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Produits', exact: true })).toHaveCount(0);
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Confirmation' })).toHaveCount(0);
  await page.goto('/app/confirmation');
  await expect(page.getByRole('heading', { name: 'Poste de confirmation' })).toBeVisible();
  await page.goto('/app/store/s2/users');
  await expect(page.getByRole('heading', { name: 'Votre équipe commence ici' })).toBeVisible();
  await page.goto('/app/store/s2/users/u3/edit');
  await expect(page.getByRole('heading', { name: 'Membre introuvable' })).toBeVisible();
  await page.goto('/app/store/missing');
  await expect(page.getByRole('heading', { name: 'Boutique introuvable' })).toBeVisible();
});

test('new orders stay in their store and editing does not duplicate them', async ({ page }) => {
  await page.goto('/app/store/s2/orders/new');
  await expect(page.getByLabel('Boutique', { exact: true })).toHaveValue('s2');
  await expect(page.getByLabel('Boutique', { exact: true }).locator('option')).toHaveCount(1);
  await page.getByLabel('Client *').fill('Client Boutique Deux');
  await page.getByLabel('Téléphone *').fill('+212611223344');
  await page.getByLabel('Ville *').fill('Rabat');
  await page.getByLabel('Adresse *').fill('12 avenue Atlas');
  await page.getByRole('button', { name: /Enregistrer/ }).click();
  await expect(page).toHaveURL(/store\/s2\/orders$/);
  await expect(page.locator('tbody')).toContainText('Client Boutique Deux');
  await page.goto('/app/store/s1/orders');
  await expect(page.locator('tbody')).not.toContainText('Client Boutique Deux');
  await page.goto('/app/store/s2/orders/o2/edit');
  await expect(page.getByLabel('Client *')).toHaveValue('Hamza Bennis');
  await page.getByLabel('Client *').fill('Client Modifié');
  await page.getByRole('button', { name: /Enregistrer/ }).click();
  await expect(page).toHaveURL(/store\/s2\/orders\/o2$/);
  await page.goto('/app/general/statistics');
  await expect(page.locator('.workspace-metrics .metric-value').first()).toHaveText('37');
});

test('store profiles persist separately and new stores start empty', async ({ page }) => {
  await page.goto('/app/store/s2/settings/company');
  await page.getByLabel('Nom de la boutique', { exact: true }).fill('Noura Studio');
  await page.getByRole('button', { name: 'Enregistrer la boutique' }).click();
  await page.goto('/app/workspaces');
  await expect(page.getByRole('link', { name: 'Ouvrir Noura Studio' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ouvrir Atlas Beauty' })).toBeVisible();
  await page.getByRole('link', { name: 'Nouveau Store', exact: true }).click();
  await page.getByLabel('Nom de la boutique').fill('Ma nouvelle boutique');
  await page.getByRole('button', { name: 'Créer la boutique' }).click();
  await expect(
    page.getByRole('heading', { name: 'Ma nouvelle boutique', exact: true }).first(),
  ).toBeVisible();
  await expect(page.locator('.workspace-metrics .metric-value').first()).toHaveText('0');
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Ma nouvelle boutique', exact: true }).first(),
  ).toBeVisible();
});

test('mobile landing has no sidebar; store menu and return home work', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.sidebar')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('link', { name: 'Ouvrir Atlas Beauty' }).click();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.locator('.sidebar')).toBeVisible();
  await page.locator('.sidebar').getByRole('link', { name: 'Commandes', exact: true }).click();
  await expect(page).toHaveURL(/store\/s1\/orders$/);
  await expect(page.locator('.sidebar')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page
    .locator('.topbar')
    .getByRole('link', { name: 'Espaces & Boutiques', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Espaces & Boutiques' })).toBeVisible();
  await page.getByRole('button', { name: 'Mon compte', exact: true }).click();
  await page.getByRole('button', { name: 'Se déconnecter', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});
