import { expect, test } from '@playwright/test';
import { SHOTS, account, login, sqlValue } from './helpers';

test('"Mon profil" reads and writes the users row, including a verified password change', async ({ page }) => {
  const acc = account();
  await login(page);
  await page.goto('/app/settings/profile');
  await expect(page.getByTestId('settings-layout')).toBeVisible();
  await expect(page.getByLabel('Prénom')).toHaveValue(sqlValue(`SELECT first_name FROM users WHERE id=${acc.user_id}`));

  await page.getByLabel('Prénom').fill('Prénom E2E');
  await page.getByLabel('Téléphone').fill('+212 655 000 000');
  await page.getByLabel('Adresse', { exact: true }).fill('Adresse e2e');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await expect.poll(() => sqlValue(`SELECT CONCAT(first_name,'|',contact_number,'|',address) FROM users WHERE id=${acc.user_id}`)).toBe('Prénom E2E|+212 655 000 000|Adresse e2e');
  await page.screenshot({ path: `${SHOTS}/profile-saved.png`, fullPage: true });

  // wrong current password → field error, hash unchanged
  await page.getByLabel(/^Mot de passe actuel/).fill('wrong-password');
  await page.getByLabel(/^Nouveau mot de passe/).fill('E2E-new-pass-1');
  await page.getByLabel(/^Confirmer le nouveau/).fill('E2E-new-pass-1');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('.st-field .error')).toContainText(/mot de passe actuel/i);

  await page.getByLabel(/^Mot de passe actuel/).fill(acc.password);
  await page.getByLabel(/^Nouveau mot de passe/).fill('E2E-new-pass-1');
  await page.getByLabel(/^Confirmer le nouveau/).fill('E2E-new-pass-1');
  const [changed] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/profile') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Enregistrer' }).click(),
  ]);
  expect(changed.status()).toBe(200);

  // the new password is the one Laravel accepts now; restore the original afterwards
  await page.locator('.settings-avatar').click();
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await login(page, { ...acc, password: 'E2E-new-pass-1' });
  await page.goto('/app/settings/profile');
  await page.getByLabel(/^Mot de passe actuel/).fill('E2E-new-pass-1');
  await page.getByLabel(/^Nouveau mot de passe/).fill(acc.password);
  await page.getByLabel(/^Confirmer le nouveau/).fill(acc.password);
  const [restored] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/profile') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Enregistrer' }).click(),
  ]);
  expect(restored.status()).toBe(200);
});
