import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { SHOTS, account, login, sql, sqlValue } from './helpers';

/**
 * Accounting plan: the six-step profile wizard, the company-branded header and
 * the on-demand PDF/CSV exports, against the real Laravel backend.
 *
 * Company identity is written straight into `settings` — the table the Settings
 * screen owns — to prove the exports read that source and nothing else.
 */
test.describe.serial('Accounting plan exports', () => {
  const { owner_id: ownerId } = account();
  const page$ = '/app/general/accounting';

  test('starts from an owner with no chart and no branding', async () => {
    sql(`DELETE FROM accounting_accounts WHERE owner_id=${ownerId}`);
    sql(`DELETE FROM accounting_chart_settings WHERE owner_id=${ownerId}`);
    sql(`DELETE FROM settings WHERE owner_id=${ownerId}`);
    sql(`UPDATE owners SET ice=NULL WHERE id=${ownerId}`);
    expect(sqlValue(`SELECT COUNT(*) FROM accounting_accounts WHERE owner_id=${ownerId}`)).toBe('0');
  });

  test('configures the plan through country, legal form, tax regime and activity', async ({ page }) => {
    await login(page);
    await page.goto(page$);

    await expect(page.locator('.accounting-steps li')).toHaveCount(6);
    // Step 1 — country.
    await expect(page.getByLabel('Choisissez le pays comptable')).toHaveValue('MA');
    await page.getByRole('button', { name: 'Continuer' }).click();

    // Step 2 — legal form; an unverified one is badged.
    await expect(page.getByRole('radio', { name: /SAS/ })).toContainText('À vérifier');
    await page.getByRole('radio', { name: 'SARL', exact: true }).click();
    await page.getByRole('button', { name: 'Continuer' }).click();

    // Step 3 — only the regimes a SARL may use.
    await expect(page.getByRole('radio', { name: /Contribution professionnelle unique/ })).toHaveCount(0);
    await page.getByRole('radio', { name: /IS — Résultat net réel/ }).click();
    await page.getByRole('button', { name: 'Continuer' }).click();

    // Step 4 — activity.
    await page.getByRole('radio', { name: 'E-commerce', exact: true }).click();
    await page.getByRole('button', { name: 'Continuer' }).click();

    // Step 5 — the suggested model, with its reference, version and effective date.
    await expect(page.getByText('CGNC — modèle normal')).toBeVisible();
    await expect(page.getByText('Modèle suggéré et modifiable')).toBeVisible();
    await expect(page.getByText('1994-01-01')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/accounting-wizard-model.png`, fullPage: true });
    await page.getByRole('button', { name: 'Continuer' }).click();

    // Step 6 — confirmation carries the company identity from Settings.
    await expect(page.getByText('Vérifiez avant de créer le plan')).toBeVisible();
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/accounting/chart') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Créer mon plan comptable' }).click(),
    ]);

    expect(sqlValue(`SELECT template_key FROM accounting_chart_settings WHERE owner_id=${ownerId}`)).toBe('ma-cgnc-normal');
    const metadata = sqlValue(`SELECT template_metadata FROM accounting_chart_settings WHERE owner_id=${ownerId}`);
    // MySQL stores JSON normalised, so the profile is read back rather than string-matched.
    const stored = JSON.parse(metadata) as Record<string, string>;
    expect(stored.legal_form).toBe('sarl');
    expect(stored.tax_regime).toBe('is_rnr');
    expect(stored.business_activity).toBe('ecommerce');
    expect(stored.effective_date).toBe('1994-01-01');
    expect(Number(sqlValue(`SELECT COUNT(*) FROM accounting_accounts WHERE owner_id=${ownerId}`))).toBeGreaterThan(15);
  });

  test('offers exports and a settings shortcut while the branding is incomplete', async ({ page }) => {
    await login(page);
    await page.goto(page$);

    await expect(page.getByText(/logo de votre entreprise est absent|nom et le logo/)).toBeVisible();
    const cta = page.getByRole('link', { name: /Configurer les informations de l’entreprise/ });
    await expect(cta).toHaveAttribute('href', '/app/settings/company');
    // No broken image, and exporting stays possible.
    await expect(page.locator('.accounting-identity-logo img')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Exporter en PDF/ })).toBeEnabled();
  });

  test('shows the company branding saved in Settings and exports real files', async ({ page }) => {
    // The application creates a settings row lazily, so replace whatever is there.
    sql(`DELETE FROM settings WHERE owner_id=${ownerId}`);
    sql(`INSERT INTO settings (owner_id, name, short_name, email, phone, address, country, logo, locale, created_at, updated_at)
         VALUES (${ownerId}, 'ACME Distribution SARL', 'ACME Store', 'contact@acme.test', '+212600112233',
                 '12 rue des Fleurs, Casablanca', 'Maroc', 'e2e-logo-test.png', 'fr', NOW(), NOW())`);
    sql(`UPDATE owners SET ice='002589634000071' WHERE id=${ownerId}`);
    expect(sqlValue(`SELECT name FROM settings WHERE owner_id=${ownerId}`)).toBe('ACME Distribution SARL');

    await login(page);
    await page.goto(page$);
    await expect(page.getByRole('heading', { name: 'ACME Distribution SARL' })).toBeVisible();
    await expect(page.getByText('ACME Store')).toBeVisible();
    await expect(page.getByText('002589634000071')).toBeVisible();
    await expect(page.getByText('12 rue des Fleurs, Casablanca')).toBeVisible();
    await expect(page.getByText(/Le logo de votre entreprise est absent/)).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/accounting-branded-header.png`, fullPage: true });

    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Exporter en PDF/ }).click(),
    ]);
    expect(pdf.suggestedFilename()).toMatch(/^plan-comptable-acme-distribution-sarl-ma-sarl-\d{4}-\d{2}-\d{2}\.pdf$/);
    const pdfPath = await pdf.path();
    expect(readFileSync(pdfPath!).subarray(0, 5).toString()).toBe('%PDF-');
    await expect(page.getByRole('status').filter({ hasText: 'Document téléchargé.' })).toBeVisible();

    const [csv] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Exporter en CSV/ }).click(),
    ]);
    expect(csv.suggestedFilename()).toMatch(/\.csv$/);
    const body = readFileSync((await csv.path())!).toString('utf8');
    expect(body.charCodeAt(0)).toBe(0xfeff); // BOM for Excel
    expect(body).toContain('company_name,country,legal_form,tax_regime,business_activity');
    expect(body).toContain('ACME Distribution SARL');
    expect(body).toContain('Trésorerie');
    expect(body).toContain('\t1111');
  });

  test('a company renamed in Settings appears in the very next export', async ({ page }) => {
    sql(`UPDATE settings SET name='ACME Renommée SARL' WHERE owner_id=${ownerId}`);
    await login(page);
    await page.goto(page$);
    await expect(page.getByRole('heading', { name: 'ACME Renommée SARL' })).toBeVisible();

    const [csv] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Exporter en CSV/ }).click(),
    ]);
    const body = readFileSync((await csv.path())!).toString('utf8');
    expect(body).toContain('ACME Renommée SARL');
    expect(body).not.toContain('ACME Distribution SARL');
  });

  test('exports only the filtered rows when the option is ticked', async ({ page }) => {
    await login(page);
    await page.goto(page$);
    await page.getByLabel('Rechercher un compte').fill('Banques');
    await expect(page.locator('tbody tr')).toHaveCount(1);

    await page.getByRole('checkbox', { name: /Exporter les résultats filtrés/ }).check();
    const [csv] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Exporter en CSV/ }).click(),
    ]);
    const rows = readFileSync((await csv.path())!).toString('utf8').trim().split('\n');
    expect(rows).toHaveLength(2); // header + the single match
    expect(rows[1]).toContain('Banques');
  });

  test('a rapid double click produces one download, not two', async ({ page }) => {
    await login(page);
    await page.goto(page$);
    const downloads: string[] = [];
    page.on('download', (d) => downloads.push(d.suggestedFilename()));

    await page.getByRole('button', { name: /Exporter en PDF/ }).click({ clickCount: 3, delay: 10 });
    await expect(page.getByRole('status').filter({ hasText: 'Document téléchargé.' })).toBeVisible();
    await page.waitForTimeout(700);
    expect(downloads).toHaveLength(1);
  });

  test('reads correctly in English, in Arabic RTL and on a phone', async ({ page }) => {
    await login(page);
    await page.evaluate(() => localStorage.setItem('growmax-language', 'en'));
    await page.goto(page$);
    await expect(page.getByRole('button', { name: /Export as PDF/ })).toBeVisible();
    await expect(page.getByText('Legal form')).toBeVisible();

    await page.evaluate(() => localStorage.setItem('growmax-language', 'ar'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('.accounting-page')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('button', { name: /تصدير إلى PDF/ })).toBeVisible();
    await expect(page.getByText('الشكل القانوني')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/accounting-arabic-rtl.png`, fullPage: true });

    // The Arabic export is generated server-side with an RTL layout.
    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /تصدير إلى PDF/ }).click(),
    ]);
    expect(readFileSync((await pdf.path())!).subarray(0, 5).toString()).toBe('%PDF-');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.getByRole('button', { name: /تصدير إلى PDF/ })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/accounting-arabic-mobile.png`, fullPage: true });

    await page.evaluate(() => localStorage.setItem('growmax-language', 'fr'));
  });
});
