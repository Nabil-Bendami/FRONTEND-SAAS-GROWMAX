import { expect, test } from '@playwright/test';

async function login(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/app\/workspaces/);
  await expect(page.getByRole('heading', { name: 'Espaces & Boutiques' })).toBeVisible();
}

test('login, dashboard and store filters', async ({ page }) => {
  await login(page);
  await page.getByRole('link', { name: 'Ouvrir Atlas Beauty', exact: true }).click();
  await page.getByRole('link', { name: 'Espaces & Boutiques', exact: true }).first().hover();
  await page.getByRole('menuitem', { name: /Maison Noura/ }).click();
  await expect(page).toHaveURL(/app\/store\/s2$/);
});

test('orders filter and detail status update', async ({ page }) => {
  await login(page);
  await page.goto('/app/orders');
  await page.getByPlaceholder(/N° commande/).fill('GM-10240');
  await page.getByRole('link', { name: '#GM-10240', exact: true }).click();
  await page.getByLabel('Statut de confirmation').selectOption('confirmed');
  await expect(page.getByText('Confirmé').first()).toBeVisible();
});

test('add order with multiple items and computed total', async ({ page }) => {
  await login(page);
  await page.goto('/app/orders/new');
  await page.getByLabel('Client *').fill('Client Test');
  await page.getByLabel('Ville *').fill('Rabat');
  await page.getByLabel('Adresse *').fill('12 avenue Atlas');
  await page.getByRole('button', { name: /Ajouter un article/ }).click();
  await page.getByLabel('Produit 2').fill('Produit Test');
  await page.getByLabel('Quantité').nth(1).fill('2');
  await page.getByLabel('Prix unitaire').nth(1).fill('100');
  await expect(page.getByText(/449/)).toBeVisible();
});

test('confirmation decision advances to the next assigned order', async ({ page }) => {
  await login(page);
  await page.goto('/app/confirmation');
  await expect(page.getByRole('heading', { name: 'Aya Amrani' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmé', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hamza Bennis' })).toBeVisible();
  await expect(page.getByText(/mise à jour/)).toBeVisible();
});

test('Arabic switches the shell to RTL', async ({ page }) => {
  await login(page);
  await page.goto('/app/dashboard');
  await page.getByLabel('Langue').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: 'Développer le menu' }).click();
  await expect(page.getByText('لوحة القيادة').first()).toBeVisible();
});
