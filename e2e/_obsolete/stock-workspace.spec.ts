import { expect, test } from '@playwright/test';

const store = { id: '42', name: 'Boutique test', slug: 'test', active: true };
const types = [
  { key: 'vetements', label: 'Vêtements', hint: 'Tailles et couleurs', prefix: 'VET', attributes: [{ name: 'Taille', values: ['S', 'M'] }, { name: 'Couleur', values: ['Noir', 'Blanc'] }] },
  { key: 'generique', label: 'Produit générique', hint: 'Attributs libres', prefix: 'GEN', attributes: [] },
];
const product = {
  id: 7, code: 'VET-S-NOIR', name: 'T-shirt essentiel', description: '<p>Coton <strong>bio</strong></p>', image: null,
  quantity: 43, buying_price: 120, selling_price: 200, active: true, is_variant: true, variants_count: 4, created_at: null,
};
const catalog = (data: unknown[] = [product]) => ({ project: { id: '42', name: 'Boutique test' }, can_manage: true, total: data.length, types, data });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'stock-test');
    localStorage.setItem('growmax-seller', JSON.stringify({ state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0 }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/workspace/projects', (route) => route.fulfill({ json: { data: [store] } }));
});

test('the stock extension opens its own workspace and lists the project products', async ({ page }) => {
  const item = { key: 'stock_intern', name: 'Gestion de stock', description: 'Gérez le stock interne de cette boutique.', category: 'Stock', logo_url: null, active: true, state: 'installed', can_manage: true, blocked_reason: null, price: 0, currency: 'MAD', manage_url: 'http://seller.localhost:8888/legacy' };
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [item] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/stock_intern', (route) => route.fulfill({ json: { extension: item, settings: {}, choices: {}, records: [] } }));
  await page.route('**/api/v1/workspace/projects/42/stock/products', (route) => route.fulfill({ json: catalog() }));

  await page.goto('/app/store/42/extensions/stock_intern');
  const open = page.getByRole('link', { name: 'Gérer les produits' });
  await expect(open).toHaveAttribute('href', '/app/store/42/stock');
  await open.click();

  await expect(page.getByRole('heading', { name: 'Gestion de stock' })).toBeVisible();
  await expect(page.getByText('1 produit(s) dans ce projet')).toBeVisible();
  const card = page.locator('.stock-card');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('VET-S-NOIR');
  await expect(card).toContainText('Coton bio');
  await expect(card).toContainText('200,00 MAD');
  await expect(card.getByText('En stock')).toBeVisible();
  await expect(card.getByText('Produit avec variantes')).toBeVisible();
  await page.screenshot({ path: '/tmp/seller-stock-list.png', fullPage: true });
  await page.getByRole('link', { name: 'Voir' }).click();
  await expect(page).toHaveURL(/store\/42\/stock\/7$/);
});

test('the wizard builds the variant matrix and posts every declination', async ({ page }) => {
  let body = '';
  await page.route('**/api/v1/workspace/projects/42/stock/products', async (route) => {
    if (route.request().method() === 'POST') {
      body = route.request().postData() || '';
      return route.fulfill({ status: 201, json: { data: { ...product, id: 7 } } });
    }
    return route.fulfill({ json: catalog([]) });
  });
  await page.route('**/api/v1/workspace/projects/42/stock/products/7', (route) => route.fulfill({
    json: { data: { ...product, variants: [{ id: 1, name: 'Taille: S / Couleur: Noir', reference: 'VET-S-NOIR', quantity: 43, price: null, image: null }] } },
  }));

  await page.goto('/app/store/42/stock/new');
  await expect(page.getByRole('heading', { name: 'Nouveau produit' })).toBeVisible();
  await page.screenshot({ path: '/tmp/seller-stock-wizard-1.png', fullPage: true });
  await page.getByRole('button', { name: /Vêtements/ }).click();

  await expect(page.getByRole('heading', { name: 'Finalisez les informations globales' })).toBeVisible();
  await page.getByLabel('Titre du produit').fill('T-shirt essentiel');
  await page.getByLabel('Description enrichie').fill('Coton bio');
  await page.getByLabel('Prix de base').fill('200');
  await page.getByLabel('Prix d’achat (facultatif)').fill('120');
  await page.getByLabel('Quantité totale (facultatif)').fill('43');
  await page.screenshot({ path: '/tmp/seller-stock-wizard-2.png', fullPage: true });
  await page.getByRole('button', { name: 'Continuer' }).click();

  await expect(page.getByRole('heading', { name: 'Construisez vos variantes' })).toBeVisible();
  await expect(page.locator('.stock-matrix tbody tr')).toHaveCount(4);
  await expect(page.getByText('4 variantes')).toBeVisible();
  await expect(page.getByLabel('SKU Taille: S / Couleur: Noir')).toHaveValue('VET-S-NOIR');
  await expect(page.getByRole('status')).toContainText('La quantité distribuée (0) doit être égale à la quantité totale renseignée (43).');
  await expect(page.getByRole('button', { name: 'Créer le produit' })).toBeDisabled();

  // Removing a colour recomputes the matrix without losing the saved quantities.
  await page.getByLabel('Quantité Taille: S / Couleur: Noir').fill('20');
  await page.getByRole('button', { name: 'Blanc', exact: true }).click();
  await expect(page.locator('.stock-matrix tbody tr')).toHaveCount(2);
  await expect(page.getByLabel('Quantité Taille: S / Couleur: Noir')).toHaveValue('20');
  await page.getByLabel('Quantité Taille: M / Couleur: Noir').fill('23');
  await page.getByLabel('Prix spécifique Taille: M / Couleur: Noir').fill('210');
  await expect(page.getByText('Distribué : 43 / 43')).toBeVisible();
  await page.screenshot({ path: '/tmp/seller-stock-wizard-3.png', fullPage: true });

  await page.getByRole('button', { name: 'Créer le produit' }).click();
  await expect(page).toHaveURL(/store\/42\/stock\/7$/);
  expect(body).toContain('name="type"');
  expect(body).toContain('vetements');
  expect(body).toContain('name="variants[0][reference]"');
  expect(body).toContain('VET-S-NOIR');
  expect(body).toContain('name="variants[1][reference]"');
  expect(body).toContain('VET-M-NOIR');
  expect(body).toContain('name="variants[1][price]"');
  expect(body).toContain('name="active"');
});

test('server validation is shown on the faulty SKU and mobile keeps one column', async ({ page }) => {
  await page.route('**/api/v1/workspace/projects/42/stock/products', (route) => route.fulfill(route.request().method() === 'POST'
    ? { status: 422, json: { message: 'Les données envoyées sont invalides.', errors: { 'variants.0.reference': ['Cette référence existe déjà dans ce projet.'] } } }
    : { json: catalog([]) }));

  await page.goto('/app/store/42/stock/new');
  await page.getByRole('button', { name: /Produit générique/ }).click();
  await page.getByLabel('Titre du produit').fill('Produit simple');
  await page.getByLabel('Prix de base').fill('90');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.locator('.stock-matrix tbody tr')).toHaveCount(1);
  await page.getByLabel('Quantité du produit').fill('5');
  await page.getByRole('button', { name: 'Créer le produit' }).click();
  await expect(page.getByRole('alert').first()).toContainText('Cette référence existe déjà');
  await expect(page.getByLabel('SKU du produit')).toHaveValue('GEN');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

const withVariants = {
  ...product,
  variants: [
    { id: 11, name: 'Taille: S / Couleur: Noir', reference: 'VET-S-NOIR', quantity: 20, price: null, image: null },
    { id: 12, name: 'Taille: M / Couleur: Noir', reference: 'VET-M-NOIR', quantity: 23, price: 210, image: null },
  ],
};

test('editing rewrites the declinations and keeps the identifiers of the existing ones', async ({ page }) => {
  let body = '';
  await page.route('**/api/v1/workspace/projects/42/stock/products', (route) => route.fulfill({ json: catalog() }));
  await page.route('**/api/v1/workspace/projects/42/stock/products/7', async (route) => {
    if (route.request().method() === 'POST') { body = route.request().postData() || ''; return route.fulfill({ json: { data: withVariants } }); }
    return route.fulfill({ json: { data: withVariants } });
  });

  await page.goto('/app/store/42/stock/7');
  await expect(page.getByRole('heading', { name: 'T-shirt essentiel' })).toBeVisible();
  const edit = page.getByRole('link', { name: 'Modifier' });
  await expect(edit).toHaveAttribute('href', '/app/store/42/stock/7/edit');
  await edit.click();

  await expect(page.getByRole('heading', { name: 'Modifier T-shirt essentiel' })).toBeVisible();
  await expect(page.getByLabel('Titre du produit')).toHaveValue('T-shirt essentiel');
  await expect(page.getByLabel('SKU de la déclinaison 2')).toHaveValue('VET-M-NOIR');
  await expect(page.getByLabel('Prix spécifique de la déclinaison 2')).toHaveValue('210');
  await expect(page.getByLabel('Produit actif')).toBeChecked();

  await page.getByLabel('Titre du produit').fill('T-shirt premium');
  await page.getByLabel('Quantité de la déclinaison 1').fill('25');
  await expect(page.getByRole('status')).toContainText('La quantité distribuée (48) doit être égale à la quantité totale renseignée (43).');
  await expect(page.getByRole('button', { name: 'Enregistrer les modifications' })).toBeDisabled();
  await page.getByLabel('Quantité totale').fill('48');

  await page.getByRole('button', { name: 'Ajouter une déclinaison' }).click();
  await page.getByLabel('Nom de la déclinaison 3').fill('Taille: L / Couleur: Noir');
  await page.getByLabel('SKU de la déclinaison 3').fill('VET-L-NOIR');
  await page.getByLabel('Quantité de la déclinaison 3').fill('0');
  await page.screenshot({ path: '/tmp/seller-stock-edit.png', fullPage: true });

  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(page).toHaveURL(/store\/42\/stock\/7$/);
  expect(body).toContain('name="_method"');
  expect(body).toContain('PUT');
  expect(body).toContain('T-shirt premium');
  expect(body).toContain('name="variants[0][id]"');
  expect(body).toContain('name="variants[1][id]"');
  expect(body).toContain('VET-L-NOIR');
  expect(body).not.toContain('name="variants[2][id]"');
});

test('a declination used by an order cannot be removed and deletion is confirmed first', async ({ page }) => {
  let deletes = 0;
  await page.route('**/api/v1/workspace/projects/42/stock/products', (route) => route.fulfill({ json: catalog() }));
  await page.route('**/api/v1/workspace/projects/42/stock/products/7', async (route) => {
    const method = route.request().method();
    if (method === 'POST') return route.fulfill({ status: 422, json: { message: 'Les données envoyées sont invalides.', errors: { variants: ['Une déclinaison déjà utilisée dans une commande ne peut pas être supprimée.'] } } });
    if (method === 'DELETE') { deletes++; return route.fulfill({ json: { deleted: true } }); }
    return route.fulfill({ json: { data: withVariants } });
  });

  await page.goto('/app/store/42/stock/7/edit');
  await page.getByRole('button', { name: 'Retirer la déclinaison 2' }).click();
  await page.getByLabel('Quantité totale').fill('20');
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(page.getByRole('alert').first()).toContainText('déjà utilisée dans une commande');
  await expect(page).toHaveURL(/stock\/7\/edit$/);

  await page.getByRole('button', { name: 'Supprimer le produit' }).click();
  expect(deletes).toBe(0);
  await page.getByRole('button', { name: 'Confirmer la suppression' }).click();
  await expect(page).toHaveURL(/store\/42\/stock$/);
  expect(deletes).toBe(1);
});
