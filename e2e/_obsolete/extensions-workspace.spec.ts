import { test, expect } from '@playwright/test';
const store = { id: '42', name: 'Boutique test', slug: 'test', active: true, members: 0, orders: 0 };
const baseItem = { key: 'source_ads', name: 'Gestion des sources', description: 'Analysez vos sources.', category: 'Marketing', logo_url: null, active: false, state: 'disabled', can_manage: true, blocked_reason: null, price: 0, currency: 'MAD', manage_url: 'http://seller.localhost:8888/admin/sourceProducts/42' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'extension-test');
    localStorage.setItem('growmax-seller', JSON.stringify({ state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0 }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/workspace/projects', (route) => route.fulfill({ json: { data: [store] } }));
});

test('activation and upload are persisted through requests and survive refresh, including mobile layout', async ({ page }) => {
  let active = false;
  let records: { id: number; name: string; color: string }[] = [];
  const item = () => ({ ...baseItem, active, state: active ? records.length ? 'installed' : 'setup' : 'disabled' });
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [item()] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/source_ads', async (route) => {
    if (route.request().method() === 'PUT') { expect(route.request().postDataJSON()).toEqual({ active: true }); active = true; }
    await route.fulfill({ json: route.request().method() === 'PUT' ? item() : { extension: item(), settings: {}, choices: {}, records } });
  });
  await page.route('**/api/v1/workspace/projects/42/extensions/source_ads/records', async (route) => {
    expect(route.request().headers().authorization).toBe('Bearer extension-test');
    expect(route.request().headers()['content-type']).toContain('multipart/form-data');
    expect(route.request().postData()).toContain('Instagram test');
    records = [{ id: 15, name: 'Instagram test', color: '#ff5e00' }];
    await route.fulfill({ status: 201, json: { extension: item(), settings: {}, choices: {}, records } });
  });
  await page.goto('/app/store/42/extensions');
  await expect(page.getByRole('link', { name: 'Découvrir et activer' })).toBeVisible();
  await page.getByRole('link', { name: 'Découvrir et activer' }).click();
  await page.getByRole('button', { name: 'Activer cette extension' }).click();
  await page.getByLabel('Nom de la source').fill('Instagram test');
  await page.getByLabel('Image JPG').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from('test-image') });
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByText('Enregistrement effectué.')).toBeVisible();
  await expect(page.getByText('Instagram test', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Instagram test', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/extensions-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel('Nom de la source')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: 'test-results/extensions-mobile.png', fullPage: true });
});

test('failed save preserves seller input and does not announce success', async ({ page }) => {
  const item = { ...baseItem, active: true, state: 'setup' };
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [item] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/source_ads', (route) => route.fulfill({ json: { extension: item, settings: {}, choices: {}, records: [] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/source_ads/records', (route) => route.fulfill({ status: 422, json: { message: 'La source existe déjà.' } }));
  await page.goto('/app/store/42/extensions/source_ads');
  await page.getByLabel('Nom de la source').fill('Conserver ce nom');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('La source existe déjà.');
  await expect(page.getByLabel('Nom de la source')).toHaveValue('Conserver ce nom');
  await expect(page.getByText('Enregistrement effectué.')).toHaveCount(0);
});

test('a plan restriction prevents activation and offers the subscription path', async ({ page }) => {
  const item = { ...baseItem, blocked_reason: 'Cette extension nécessite un changement de forfait.', billing_url: 'http://seller.localhost:8888/admin/settings/company/billing' };
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [item] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/source_ads', (route) => route.fulfill({ json: { extension: item, settings: {}, choices: {}, records: [] } }));
  await page.goto('/app/store/42/extensions/source_ads');
  await expect(page.getByRole('button', { name: 'Activer cette extension' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Voir mon abonnement' })).toHaveAttribute('href', '/app/settings/billing');
});

test('new boutique submits to the server and navigates using its database id', async ({ page }) => {
  let created = false;
  await page.route('**/api/v1/workspace/project-options', (route) => route.fulfill({ json: { countries: [{ id: 5, name: 'Maroc', code_num: '212' }], categories: [], category_required: false } }));
  await page.route('**/api/v1/workspace/projects', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postData() || '';
      expect(body).toContain('Nouvelle boutique');
      expect(body).toContain('name="country"\r\n\r\n5');
      expect(body).not.toContain('s-');
      created = true;
      await route.fulfill({ status: 201, json: { data: { id: '42' } } });
    } else await route.fulfill({ json: { data: created ? [store] : [] } });
  });
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [baseItem] } }));
  await page.goto('/app/workspaces/new');
  await page.getByLabel('Nom de la boutique *', { exact: true }).fill('Nouvelle boutique');
  await page.getByLabel('Email *', { exact: true }).fill('new@example.test');
  await page.getByLabel('Mot de passe *', { exact: true }).fill('test-password');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('button', { name: 'Créer la boutique', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/store\/42\/extensions$/);
  expect(created).toBeTruthy();
  await expect(page.getByRole('link', { name: 'Découvrir et activer' })).toBeVisible();
});

test('credit schedule saves payment dates and refreshes the balance', async ({ page }) => {
  const item = { ...baseItem, key: 'credit', name: 'Traites', active: true, state: 'installed' };
  let rows: { id: number; date: string; price: number; is_paid: boolean }[] = [];
  await page.route('**/api/v1/workspace/projects/42/extensions', (r) => r.fulfill({ json: { data: [item] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/credit', (r) => r.fulfill({ json: { extension: item, settings: { tranch_number: 3 }, choices: {}, records: [] } }));
  await page.route('**/api/v1/workspace/projects/42/credits?*', (r) => r.fulfill({ json: { data: [{ id: 123, total: '100', remaining: rows.length ? 60 : 100, completed: false, rows }], current_page: 1, last_page: 1 } }));
  await page.route('**/api/v1/workspace/projects/42/credits/123', (r) => {
    expect(r.request().postDataJSON().rows).toEqual([{ date: '2026-10-01', price: '40', is_paid: true }]);
    rows = [{ id: 1, date: '2026-10-01', price: 40, is_paid: true }];
    return r.fulfill({ json: { rows } });
  });
  await page.goto('/app/store/42/extensions/credit');
  await page.getByText('Commande #123', { exact: false }).click();
  await page.getByRole('button', { name: 'Ajouter une tranche' }).click();
  await page.getByLabel('Échéance 1', { exact: true }).fill('2026-10-01');
  await page.getByLabel('Montant 1', { exact: true }).fill('40');
  await page.getByLabel('Payée', { exact: true }).check();
  await page.getByRole('button', { name: 'Enregistrer les échéances' }).click();
  await expect(page.getByText('Échéances enregistrées.', { exact: true })).toBeVisible();
  await expect(page.getByText('Reste à payer enregistré : 60')).toBeVisible();
});

test('expenses lets the seller add a category then enter and save its fees', async ({ page }) => {
  const item = { ...baseItem, key: 'expenses', name: 'Dépenses', description: 'Suivez les dépenses et frais de la boutique.', category: 'Finance', active: true, state: 'setup' };
  let categoryAdded = false;
  let savedFees = 0;
  const workspace = () => ({
    extension: { ...item, state: categoryAdded ? 'installed' : 'setup' },
    settings: {},
    choices: { categories: categoryAdded ? [] : [{ id: 1, name: 'Logistique' }] },
    records: categoryAdded ? [{ id: 11, name: 'Livraison', fees: savedFees }] : [],
  });

  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [item] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/expenses', (route) => route.fulfill({ json: workspace() }));
  await page.route('**/api/v1/workspace/projects/42/extensions/expenses/records', (route) => {
    expect(route.request().postDataJSON()).toEqual({ categories: [1] });
    categoryAdded = true;
    return route.fulfill({ status: 201, json: workspace() });
  });
  await page.route('**/api/v1/workspace/projects/42/extensions/expenses/configuration', (route) => {
    expect(route.request().postDataJSON()).toEqual({ fees: [{ id: 11, fees: '125.5' }] });
    savedFees = 125.5;
    return route.fulfill({ json: workspace() });
  });

  await page.goto('/app/store/42/extensions/expenses');
  const add = page.getByRole('button', { name: 'Ajouter les catégories' });
  await expect(page.getByRole('checkbox', { name: 'Logistique' })).toBeVisible();
  await expect(add).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Logistique' }).check();
  await expect(add).toBeEnabled();
  await add.click();
  await page.getByLabel('Livraison', { exact: true }).fill('125.5');
  await page.getByRole('button', { name: 'Enregistrer les frais' }).click();
  await expect(page.getByText('Enregistrement effectué.')).toBeVisible();
  await expect(page.getByLabel('Livraison', { exact: true })).toHaveValue('125.5');
});

test('invoice allows order selection then explicit finalization', async ({ page }) => {
  const item = { ...baseItem, key: 'is_invoice', name: 'Facturation', active: true, state: 'installed' };
  const invoice = { id: 9, invoice_ref: 'FCT-9', name: 'Client test', phone: '0612345678', total: '0', total_orders: 0, statut: 0 };
  let orders: { id: number; total: string }[] = [];
  await page.route('**/api/v1/workspace/projects/42/extensions', (r) => r.fulfill({ json: { data: [item] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/is_invoice', (r) => r.fulfill({ json: { extension: item, settings: { invoice_tva: 20 }, choices: {}, records: [] } }));
  await page.route('**/api/v1/workspace/projects/42/invoices?*', (r) => r.fulfill({ json: { data: [invoice], current_page: 1, last_page: 1 } }));
  await page.route('**/api/v1/workspace/projects/42/invoices/9', (r) => {
    if (r.request().method() === 'PUT') {
      const body = r.request().postDataJSON();
      if (body.action === 'add') { expect(body.order_ids).toEqual([123]); orders = [{ id: 123, total: '100' }]; invoice.total = '100'; invoice.total_orders = 1; }
      if (body.action === 'finalize') invoice.statut = 1;
    }
    return r.fulfill({ json: { invoice, orders, available: orders.length ? [] : [{ id: 123, total: '100' }] } });
  });
  await page.goto('/app/store/42/extensions/is_invoice');
  await page.getByRole('button', { name: 'Ouvrir la facture' }).click();
  await page.getByRole('checkbox', { name: '#123' }).check();
  await page.getByRole('button', { name: 'Ajouter les commandes sélectionnées' }).click();
  await page.getByRole('button', { name: 'Valider la facture', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmer la validation' }).click();
  await expect(page.getByText('Total : 100 · Facture validée')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retirer', exact: true })).toHaveCount(0);
});

test('denied project options blocks the wizard and offers an administrator login', async ({ page }) => {
  await page.route('**/api/v1/workspace/project-options', (r) => r.fulfill({ status: 403, json: { message: 'Forbidden' } }));
  await page.goto('/app/workspaces/new');
  await expect(page.getByRole('alert')).toContainText('compte administrateur');
  await expect(page.getByRole('button', { name: 'Continuer', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Se connecter avec un autre compte' })).toBeVisible();
});

test('registration sends the form and waits for activation instead of silently returning to login', async ({ page }) => {
  await page.route('**/api/v1/registration-options', (r) => r.fulfill({ json: { plans: [{ code: 'free-test', title: 'Free', is_free: 1 }] } }));
  await page.route('**/api/v1/register', (r) => {
    expect(r.request().postDataJSON()).toMatchObject({ company: 'My company', email: 'signup@example.test', plan: 'free-test' });
    return r.fulfill({ status: 201, json: { created: true, message: 'Compte enregistré. Consultez votre e-mail pour activer votre compte.' } });
  });
  await page.goto('/register/scale');
  await page.getByLabel('FORFAIT', { exact: true }).selectOption('free-test');
  await page.getByLabel('SOCIÉTÉ', { exact: true }).fill('My company');
  await page.getByLabel('NOM COMPLET', { exact: true }).fill('Seller Test');
  await page.locator('#phone').fill('0612345678');
  await page.locator('#register-email').fill('signup@example.test');
  await page.locator('#register-password').fill('test-password-123');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByRole('status')).toContainText('Compte enregistré');
  await expect(page).toHaveURL(/register/);
  await expect(page.getByRole('button', { name: 'Créer mon compte' })).toBeDisabled();
});

test('payment page shows the server plan and embeds the existing checkout', async ({ page }) => {
  await page.route('**/api/v1/checkout/test-code', (r) => r.fulfill({ json: { plan: 'Professionnel', period: 'monthly', checkout_url: 'http://seller.localhost:8888/auth/payment/test-code?embedded=1' } }));
  await page.route('**/auth/payment/test-code?embedded=1', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<h1>Méthodes de paiement</h1>' }));
  await page.goto('/payment/test-code');
  await expect(page.getByRole('heading', { name: 'Professionnel' })).toBeVisible();
  await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Méthodes de paiement' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('store products are handled by the stock extension and leave the store navigation', async ({ page }) => {
  const item = { ...baseItem, key: 'stock_intern', name: 'Gestion de stock', description: 'Gérez le stock interne de cette boutique.', category: 'Stock', active: true, state: 'installed' };
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [item] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/stock_intern', (route) => route.fulfill({ json: { extension: item, settings: {}, choices: {}, records: [] } }));

  await page.goto('/app/store/42/products');
  await expect(page).toHaveURL(/store\/42\/extensions\/stock_intern$/);
  await expect(page.getByRole('heading', { name: 'Gestion de stock' })).toBeVisible();
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Produits', exact: true })).toHaveCount(0);
});

test('catalogue filters by state and category, active extensions open their detail page', async ({ page }) => {
  const stock = { ...baseItem, key: 'stock_intern', name: 'Gestion de stock', description: 'Gérez le stock interne.', category: 'Stock', active: true, state: 'installed' };
  const loyalty = { ...baseItem, key: 'loyalty', name: 'Clients fidèles', description: 'Identifiez vos clients fidèles.', category: 'Clients', active: false, state: 'disabled' };
  const alert = { ...baseItem, key: 'alert', name: 'Annonces opérateurs', description: 'Diffusez des annonces.', category: 'Communication', active: true, state: 'installed' };
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [stock, loyalty, alert] } }));
  await page.goto('/app/store/42/extensions');
  await expect(page.getByRole('heading', { name: 'Extensions' })).toBeVisible();
  await expect(page.locator('.ext-card')).toHaveCount(3);
  await expect(page.locator('#stock_intern').getByRole('link', { name: 'Ouvrir l’extension' })).toHaveAttribute('href', '/app/store/42/extensions/stock_intern');
  await expect(page.locator('#stock_intern').getByRole('link', { name: 'Paramètres de Gestion de stock' })).toHaveCount(0);
  await expect(page.locator('#alert').getByRole('link', { name: 'Ouvrir l’extension' })).toHaveAttribute('href', '/app/store/42/extensions/alert');
  await expect(page.locator('#loyalty').getByRole('link', { name: 'Découvrir et activer' })).toBeVisible();
  await page.getByRole('button', { name: 'Disponibles' }).click();
  await expect(page.locator('.ext-card')).toHaveCount(1);
  await expect(page.locator('#loyalty')).toBeVisible();
  await page.getByRole('button', { name: 'Toutes', exact: true }).click();
  await page.getByRole('button', { name: 'Communication' }).click();
  await expect(page.locator('.ext-card')).toHaveCount(1);
  await expect(page.locator('#alert')).toBeVisible();
  await page.getByRole('button', { name: 'Communication' }).click();
  await page.getByLabel('Rechercher une extension').fill('fidèles');
  await expect(page.locator('.ext-card')).toHaveCount(1);
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Extensions' })).toHaveClass(/active/);
});

test('deactivation asks for confirmation in a dialog and reports the change', async ({ page }) => {
  let active = true;
  const item = () => ({ ...baseItem, active, state: active ? 'installed' : 'disabled' });
  let toggles = 0;
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [item()] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/source_ads', async (route) => {
    if (route.request().method() === 'PUT') { toggles++; expect(route.request().postDataJSON()).toEqual({ active: false }); active = false; }
    await route.fulfill({ json: route.request().method() === 'PUT' ? item() : { extension: item(), settings: {}, choices: {}, records: [{ id: 1, name: 'Facebook', color: '#1877f2' }] } });
  });
  await page.goto('/app/store/42/extensions/source_ads');
  await expect(page.getByRole('link', { name: 'Voir les commandes par source' })).toHaveAttribute('href', '/app/store/42/sources');
  await page.getByRole('button', { name: 'Désactiver' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(toggles).toBe(0);
  await page.getByRole('button', { name: 'Désactiver' }).click();
  await page.getByRole('button', { name: 'Confirmer la désactivation' }).click();
  await expect(page.getByRole('status')).toContainText('Extension désactivée.');
  await expect(page.getByRole('button', { name: 'Activer cette extension' })).toBeVisible();
  expect(toggles).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});
