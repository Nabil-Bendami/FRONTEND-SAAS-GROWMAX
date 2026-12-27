import { expect, test } from '@playwright/test';
import { SHOTS, account, api, login, sqlValue } from './helpers';

test.describe.serial('Members then Excel import (needs a confirmation operator)', () => {
  const tag = Date.now().toString(36);
  let operatorId = '';

  test('operator created through the wizard is persisted with roles, statuses and store', async ({ page }) => {
    const { owner_id, project_id } = account();
    await login(page);
    await page.goto('/app/members/new');
    await page.getByLabel(/^Prénom/).fill('Op');
    await page.getByLabel(/^Nom de famille/).fill(`E2E ${tag}`);
    await page.getByLabel(/^Email/).fill(`op-${tag}@example.test`);
    await page.getByLabel(/^Nom d.utilisateur/).fill(`op-${tag}`);
    await page.getByLabel(/^Mot de passe/).first().fill('operator-password-1');
    await page.getByRole('button', { name: 'Continuer', exact: true }).click();
    // step 1: roles (confirmation by default) + store assignment
    await page.locator('.member-store-picker label input[type=checkbox]').first().check();
    for (let step = 1; step < 4; step++) await page.getByRole('button', { name: 'Continuer', exact: true }).click();
    const [created] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/users') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Créer l’opérateur', exact: true }).click(),
    ]);
    expect(created.status()).toBe(201);
    operatorId = String((await created.json()).id);
    expect(sqlValue(`SELECT CONCAT(owner_id,':',status,':',is_admin) FROM users WHERE id=${operatorId}`)).toBe(`${owner_id}:enabled:0`);
    expect(sqlValue(`SELECT COUNT(*) FROM project_members WHERE user_id=${operatorId} AND project_id=${project_id}`)).toBe('1');
    expect(Number(sqlValue(`SELECT COUNT(*) FROM user_roles WHERE user_id=${operatorId}`))).toBeGreaterThanOrEqual(1);
    expect(Number(sqlValue(`SELECT COUNT(*) FROM user_order_status WHERE user_id=${operatorId}`))).toBeGreaterThanOrEqual(1);
    await expect(page).toHaveURL(/\/app\/members$/);
    await expect(page.locator('.member-card', { hasText: `E2E ${tag}` })).toHaveCount(1);
    await page.screenshot({ path: `${SHOTS}/members-list.png`, fullPage: true });
  });

  test('suspend / reactivate persist users.status', async ({ page }) => {
    await login(page);
    await page.goto('/app/members');
    const card = page.locator('.member-card', { hasText: `E2E ${tag}` });
    await card.getByRole('button', { name: 'Suspendre', exact: true }).click();
    await expect.poll(() => sqlValue(`SELECT status FROM users WHERE id=${operatorId}`)).toBe('disabled');
    await card.getByRole('button', { name: 'Réactiver', exact: true }).click();
    await expect.poll(() => sqlValue(`SELECT status FROM users WHERE id=${operatorId}`)).toBe('enabled');
  });

  test('CSV import creates dispatched orders after a dry run', async ({ page }) => {
    const { project_id } = account();
    await login(page);
    await page.goto('/app/orders/import');
    const [template] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/orders/import/template')),
      page.getByRole('button', { name: 'Télécharger le modèle' }).click(),
    ]);
    expect(template.status()).toBe(200);
    expect(template.headers()['content-type']).toContain('spreadsheet');
    const csv = ['Nom du client,Ville,Adresse,Produit,Prix,Quantité,Total,Téléphone', 'Import Un,Casablanca,Rue 1,Produit X,100,1,100,0611111111', 'Import Deux,Rabat,Rue 2,Produit Y,50,2,100,0622222222', 'Sans tel,Fès,Rue 3,Produit Z,10,1,10,'].join('\n');
    await page.getByLabel(/^Boutique/).selectOption(String(project_id));
    await page.locator('input[type=file]').setInputFiles({ name: 'commandes.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await page.getByRole('button', { name: 'Vérifier le fichier' }).click();
    await expect(page.getByRole('status')).toContainText('2 ligne(s) importable(s) · 1 ignorée(s)');
    const before = Number(sqlValue(`SELECT COUNT(*) FROM orders WHERE project_id=${project_id} AND source='excel'`));
    const [imported] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/orders/import') && r.request().method() === 'POST' && !r.url().includes('template')),
      page.getByRole('button', { name: 'Importer les commandes' }).click(),
    ]);
    expect(imported.status()).toBe(201);
    await expect(page.getByRole('status')).toContainText('2 importée(s)');
    expect(Number(sqlValue(`SELECT COUNT(*) FROM orders WHERE project_id=${project_id} AND source='excel'`))).toBe(before + 2);
    expect(sqlValue(`SELECT COUNT(*) FROM orders WHERE project_id=${project_id} AND source='excel' AND assigned_to IS NULL`)).toBe('0');
    expect(sqlValue(`SELECT field_value FROM order_data WHERE field_name='Shipping Name' AND order_id=(SELECT MAX(id) FROM orders WHERE project_id=${project_id} AND source='excel')`)).toBe('Import Deux');
    await page.screenshot({ path: `${SHOTS}/orders-import.png`, fullPage: true });
  });

  test('an operator with assigned orders cannot be deleted; without them the deletion goes through', async ({ page }) => {
    const { project_id } = account();
    await login(page);
    page.on('dialog', (dialog) => dialog.accept());
    await page.goto('/app/members');
    const card = page.locator('.member-card', { hasText: `E2E ${tag}` });
    // Imported orders were dispatched to this operator: the server refuses (MemberDeletionTest rule).
    const [refused] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/api/v1/users/${operatorId}`) && r.request().method() === 'DELETE'),
      card.getByRole('button', { name: /^Supprimer/ }).click(),
    ]);
    expect(refused.status()).toBeGreaterThanOrEqual(400);
    await expect(page.getByRole('alert')).toBeVisible();
    expect(sqlValue(`SELECT COUNT(*) FROM users WHERE id=${operatorId}`)).toBe('1');

    // Remove the imported orders through the API, then the operator can be deleted.
    const ids = sqlValue(`SELECT GROUP_CONCAT(id) FROM orders WHERE project_id=${project_id} AND assigned_to=${operatorId} AND deleted_at IS NULL`).split(',').filter(Boolean);
    for (const id of ids) expect((await api(page, 'DELETE', `/api/v1/deleteOrder/${id}`)).status()).toBe(200);
    await page.reload();
    const [deleted] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/api/v1/users/${operatorId}`) && r.request().method() === 'DELETE'),
      page.locator('.member-card', { hasText: `E2E ${tag}` }).getByRole('button', { name: /^Supprimer/ }).click(),
    ]);
    expect(deleted.status()).toBe(200);
    await expect.poll(() => sqlValue(`SELECT COUNT(*) FROM users WHERE id=${operatorId}`)).toBe('0');
  });
});
