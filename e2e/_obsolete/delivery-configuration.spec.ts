import { expect, test } from '@playwright/test';

const store = { id: '42', name: 'Boutique test', slug: 'test', active: true };
const company = { id: 10, code: 'ozon', name: 'Ozon Express', logo_url: null };
const initial = () => ({
  company, supported: true, can_manage: true, connected: false,
  fields: [
    { key: 'clientId', label: 'Identifiant client', secret: false, required: true, type: 'text' },
    { key: 'keyapi', label: 'Clé API', secret: true, required: true, type: 'text' },
    { key: 'whatsapp_link', label: 'Lien du groupe WhatsApp', secret: false, required: false, type: 'url' },
  ],
  options: {}, capabilities: { stock: true, auto_return: true, webhook: true, multi: true },
  connection: { id: null as number | null, name: '', values: { clientId: '', keyapi: '', whatsapp_link: '' }, configured: { keyapi: false }, companyStock: false, auto_return: false },
  auto_return_blocked: false, webhook: { url: 'https://seller.example.test/webhook/delivery/order/store42/statut', configured: false, signature_configured: false },
  multi_enabled: false, accounts: [],
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'delivery-test');
    localStorage.setItem('growmax-seller', JSON.stringify({ state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0 }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/workspace/projects', (route) => route.fulfill({ json: { data: [store] } }));
});

test('configure stays in React and settings survive reload with masked secrets', async ({ page }) => {
  const state = initial();
  let saves = 0;
  await page.route('**/api/v1/workspace/projects/42/delivery-companies', (route) => route.fulfill({ json: {
    data: [{ ...company, connected: state.connected, manage_url: 'http://seller.localhost:8888/legacy' }], manage_url: 'http://seller.localhost:8888/legacy',
  } }));
  await page.route('**/api/v1/workspace/projects/42/delivery-companies/10', async (route) => {
    if (route.request().method() === 'PUT') {
      saves++;
      const body = route.request().postDataJSON();
      expect(body.clientId).toBe('client-42');
      expect(body.keyapi).toBe(saves === 1 ? 'private-key' : '');
      state.connected = true;
      state.connection = { ...state.connection, id: 5, values: { ...state.connection.values, clientId: body.clientId }, configured: { keyapi: true }, companyStock: body.companyStock, auto_return: body.auto_return };
    } else if (route.request().method() === 'DELETE') {
      state.connected = false; state.connection = initial().connection;
    }
    await route.fulfill({ json: state });
  });
  await page.route('**/api/v1/workspace/projects/42/delivery-companies/10/webhook', async (route) => {
    state.webhook.configured = route.request().postDataJSON().configured;
    await route.fulfill({ json: state });
  });
  await page.goto('/app/store/42/delivery-companies');
  const configure = page.getByRole('link', { name: 'Configurer', exact: true });
  await expect(configure).toHaveAttribute('href', '/app/store/42/delivery-companies/10');
  await expect(page.getByText('Gérer dans le backend')).toHaveCount(0);
  await configure.click();
  await expect(page.getByRole('heading', { name: 'Configurer Ozon Express' })).toBeVisible();
  await page.screenshot({ path: '/tmp/seller-delivery-configuration.png', fullPage: true });
  await page.getByLabel('Identifiant client').fill('client-42');
  await page.getByLabel('Clé API', { exact: false }).first().fill('private-key');
  await page.getByLabel('Utiliser le stock du transporteur').check();
  await page.getByLabel('Retour automatique', { exact: true }).check();
  await page.getByRole('button', { name: 'Vérifier et enregistrer' }).click();
  await expect(page.getByRole('status')).toContainText('Configuration enregistrée.');
  await page.reload();
  await expect(page.getByLabel('Utiliser le stock du transporteur')).toBeChecked();
  await expect(page.locator('#delivery-keyapi')).toHaveValue('');
  await page.getByLabel('Retour automatique', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Vérifier et enregistrer' }).click();
  await expect(page.getByRole('status')).toContainText('Configuration enregistrée.');
  await page.getByRole('button', { name: 'J’ai configuré le webhook' }).click();
  await expect(page.getByText('Configuration déclarée')).toBeVisible();
  await page.getByRole('button', { name: 'Déconnecter le transporteur' }).click();
  await page.getByRole('button', { name: 'Confirmer la déconnexion' }).click();
  await expect(page.getByText('Non connectée', { exact: true })).toBeVisible();
  expect(saves).toBe(2);
});

test('failed verification keeps the inputs and does not report a connection', async ({ page }) => {
  await page.route('**/api/v1/workspace/projects/42/delivery-companies/10', (route) => route.fulfill(route.request().method() === 'PUT'
    ? { status: 422, json: { message: 'Connexion refusée par le transporteur.' } } : { json: initial() }));
  await page.goto('/app/store/42/delivery-companies/10');
  await page.locator('#delivery-clientId').fill('client');
  await page.locator('#delivery-keyapi').fill('invalid-key');
  await page.getByRole('button', { name: 'Vérifier et enregistrer' }).click();
  await expect(page.getByRole('alert')).toContainText('Connexion refusée');
  await expect(page.locator('#delivery-keyapi')).toHaveValue('invalid-key');
  await expect(page.getByText('Non connectée', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
