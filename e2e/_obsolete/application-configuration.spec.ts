import { expect, test } from '@playwright/test';

const store = { id: '42', name: 'Boutique test', slug: 'test', active: true };
const application = { key: 'storeino', name: 'Storeino', description: 'Connectez votre boutique Storeino.', logo_url: null };
const initial = () => ({
  application, active: true, supported: true, can_manage: true, connected: false,
  fields: [
    { key: 'client_id_storeino', label: 'Identifiant client', secret: false, required: true, type: 'text' },
    { key: 'client_secret_storeino', label: 'Clé secrète', secret: true, required: true, type: 'text' },
  ],
  connection: { values: { client_id_storeino: '', client_secret_storeino: '' }, configured: { client_id_storeino: false, client_secret_storeino: false } },
  verification: 'storeino', redirect_url: 'https://seller.example.test/storeino/store42/callback',
  webhooks: [], api_key: null as null | { label: string; value: string; configured: boolean },
  manage_url: 'http://seller.localhost:8888/legacy',
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'application-test');
    localStorage.setItem('growmax-seller', JSON.stringify({ state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0 }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/workspace/projects', (route) => route.fulfill({ json: { data: [store] } }));
});

test('configure stays in React and verified credentials survive reload masked', async ({ page }) => {
  const state = initial();
  let saves = 0;
  await page.route('**/api/v1/workspace/projects/42/applications', (route) => route.fulfill({ json: {
    data: [{ ...application, active: state.connected, manage_url: 'http://seller.localhost:8888/legacy' }],
    manage_url: 'http://seller.localhost:8888/legacy',
  } }));
  await page.route('**/api/v1/workspace/projects/42/applications/storeino', async (route) => {
    if (route.request().method() === 'PUT') {
      saves++;
      const body = route.request().postDataJSON();
      expect(body.client_id_storeino).toBe('store-42');
      expect(body.client_secret_storeino).toBe(saves === 1 ? 'private-secret' : '');
      state.connected = true;
      state.connection = { values: { client_id_storeino: body.client_id_storeino, client_secret_storeino: '' }, configured: { client_id_storeino: true, client_secret_storeino: true } };
      return route.fulfill({ json: state });
    }
    if (route.request().method() === 'DELETE') {
      state.connected = false;
      state.connection = initial().connection;
      return route.fulfill({ json: state });
    }
    return route.fulfill({ json: state });
  });

  await page.goto('/app/store/42/applications');
  const configure = page.getByRole('link', { name: 'Configurer', exact: true });
  await expect(configure).toHaveAttribute('href', '/app/store/42/applications/storeino');
  await expect(page.getByText('Gérer dans le backend')).toHaveCount(0);
  await configure.click();
  await expect(page.getByRole('heading', { name: 'Configurer Storeino' })).toBeVisible();
  await page.screenshot({ path: '/tmp/seller-application-configuration.png', fullPage: true });
  await page.getByLabel('Identifiant client').fill('store-42');
  await page.locator('#app-client_secret_storeino').fill('private-secret');
  await page.getByRole('button', { name: 'Vérifier et enregistrer' }).click();
  await expect(page.getByRole('status')).toContainText('Connexion vérifiée et enregistrée.');
  await expect(page.getByText('Connectée', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.locator('#app-client_id_storeino')).toHaveValue('store-42');
  await expect(page.locator('#app-client_secret_storeino')).toHaveValue('');
  await page.getByRole('button', { name: 'Vérifier et enregistrer' }).click();
  await expect(page.getByRole('status')).toContainText('Connexion vérifiée');
  await page.getByRole('button', { name: 'Déconnecter l’application' }).click();
  await page.getByRole('button', { name: 'Confirmer la déconnexion' }).click();
  await expect(page.getByText('Non connectée', { exact: true })).toBeVisible();
  expect(saves).toBe(2);
});

test('rejected credentials keep the inputs and report the backend message', async ({ page }) => {
  await page.route('**/api/v1/workspace/projects/42/applications/storeino', (route) => route.fulfill(route.request().method() === 'PUT'
    ? { status: 422, json: { message: 'Échec de l’authentification Storeino. Vérifiez vos identifiants.' } } : { json: initial() }));
  await page.goto('/app/store/42/applications/storeino');
  await page.locator('#app-client_id_storeino').fill('store');
  await page.locator('#app-client_secret_storeino').fill('invalid-secret');
  await page.getByRole('button', { name: 'Vérifier et enregistrer' }).click();
  await expect(page.getByRole('alert')).toContainText('Échec de l’authentification Storeino');
  await expect(page.locator('#app-client_secret_storeino')).toHaveValue('invalid-secret');
  await expect(page.getByText('Non connectée', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('oauth applications hand over the provider authorization link and keys are generated', async ({ page }) => {
  const youcan = {
    ...initial(),
    application: { key: 'youcan', name: 'YouCan', description: 'Recevez les commandes YouCan.', logo_url: null },
    fields: [{ key: 'client_id_youcan', label: 'Identifiant client', secret: false, required: true, type: 'text' }],
    connection: { values: { client_id_youcan: '' }, configured: { client_id_youcan: false } },
    verification: 'oauth',
    api_key: { label: 'Clé API MagikPage', value: '', configured: false },
    webhooks: [{ label: 'Création de commande', url: 'https://seller.example.test/webhook/custom/store42/order' }],
  };
  await page.route('**/api/v1/workspace/projects/42/applications/youcan/api-key', (route) => route.fulfill({
    json: { ...youcan, api_key: { label: 'Clé API MagikPage', value: 'generated-key-value', configured: true } },
  }));
  await page.route('**/api/v1/workspace/projects/42/applications/youcan', (route) => route.fulfill(route.request().method() === 'PUT'
    ? { json: { ...youcan, authorization_url: 'https://seller-area.youcan.shop/admin/oauth/authorize?client_id=abc' } } : { json: youcan }));

  await page.goto('/app/store/42/applications/youcan');
  await expect(page.getByLabel('URL de redirection')).toHaveValue(youcan.redirect_url);
  await expect(page.getByLabel('Création de commande')).toHaveValue(youcan.webhooks[0].url);
  await page.locator('#app-client_id_youcan').fill('youcan-client');
  await page.getByRole('button', { name: 'Vérifier et enregistrer' }).click();
  await expect(page.getByRole('status')).toContainText('Autorisez GrowMax');
  await expect(page.getByRole('link', { name: /Autoriser GrowMax sur YouCan/ })).toHaveAttribute('href', 'https://seller-area.youcan.shop/admin/oauth/authorize?client_id=abc');
  await page.getByRole('button', { name: 'Générer la clé' }).click();
  await expect(page.getByLabel('Clé API MagikPage')).toHaveValue('generated-key-value');
});

test('Google Sheet uses the two-step column mapping workspace and saves through the API', async ({ page }) => {
  const fields = [
    ['code', 'Code commande'], ['name', 'Nom'], ['phone', 'Téléphone'], ['city', 'Ville'], ['price', 'Prix'], ['adresse', 'Adresse'],
    ['product', 'Produit'], ['variante', 'Variante'], ['quantity', 'Quantité'], ['total', 'Total'], ['confirmed_status', 'Statut confirmation'],
    ['delivery_status', 'Statut livraison'], ['other', 'Autre'],
  ].map(([key, label]) => ({ key, label }));
  const sheet = {
    ...initial(), application: { key: 'sheet', name: 'Google Sheet', description: 'Synchronisez les commandes avec une feuille Google.', logo_url: null },
    connected: false, fields: [], verification: null, redirect_url: null, sheet_configuration: {
      service_account_email: 'sheets@growmax.example.test', fields, sheets: [],
    },
  };
  let savedBody: Record<string, unknown> | null = null;
  await page.route('**/api/v1/workspace/projects/42/applications/sheet', (route) => route.fulfill({ json: sheet }));
  await page.route('**/api/v1/workspace/projects/42/applications/sheet/sheets', (route) => {
    savedBody = route.request().postDataJSON();
    return route.fulfill({ json: { ...sheet, connected: true, sheet_configuration: { ...sheet.sheet_configuration, sheets: [{ id: 1, name: savedBody!.name, url: savedBody!.url, fields: savedBody!.fields, last_row: 0 }] } } });
  });

  await page.goto('/app/store/42/applications/sheet');
  await expect(page.getByRole('heading', { name: 'Google Sheet' })).toBeVisible();
  await expect(page.getByText('Mapping des colonnes')).toBeVisible();
  await expect(page.locator('.sheet-selected-fields > div')).toHaveCount(11);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByText('sheets@growmax.example.test')).toBeVisible();
  await page.getByLabel('Nom du Sheet *').fill('Commandes Maroc');
  await page.getByLabel('URL Google Sheets *').fill('https://docs.google.com/spreadsheets/d/sheet-42/edit');
  await page.getByRole('button', { name: 'Créer le Sheet' }).click();
  await expect(page.getByRole('status')).toContainText('Google Sheet configurée');
  await expect(page.getByText('1 / 3')).toBeVisible();
  expect(savedBody).toMatchObject({ name: 'Commandes Maroc', url: 'https://docs.google.com/spreadsheets/d/sheet-42/edit' });
  expect(savedBody?.fields).toEqual(['code', 'name', 'phone', 'city', 'price', 'adresse', 'product', 'variante', 'quantity', 'total', 'other']);
  await page.screenshot({ path: '/tmp/seller-google-sheet-configuration.png', fullPage: true });
});
