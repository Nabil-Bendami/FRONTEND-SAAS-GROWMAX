import { expect, test } from '@playwright/test';
import { account, api, login, sql, sqlValue } from './helpers';

test('extension records beyond the first 100 survive pagination, refresh and browser back', async ({ page }) => {
  const { owner_id, project_id } = account();
  await login(page);
  const activated = await api(page, 'PUT', `/api/v1/workspace/projects/${project_id}/extensions/black_list`, { active: true });
  expect(activated.status()).toBe(200);
  // Isolated initial-state fixture; all records are removed in finally and tenant teardown.
  const rows = Array.from({ length: 101 }, (_, i) => `(${project_id},${owner_id},'+212699${String(i).padStart(6, '0')}','pagination-test')`);
  sql(`INSERT INTO blacklist_phones (project_id,owner_id,phone,source) VALUES ${rows.join(',')}`);
  try {
    await page.goto(`/app/store/${project_id}/extensions/black_list`);
    await expect(page.locator('.ext-record')).toHaveCount(100);
    const [next] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/extensions/black_list?page=2')),
      page.getByRole('button', { name: 'Suivant', exact: true }).click(),
    ]);
    expect(next.status()).toBe(200);
    expect((await next.json()).records_pagination.total).toBe(Number(sqlValue(`SELECT COUNT(*) FROM blacklist_phones WHERE project_id=${project_id}`)));
    await expect(page).toHaveURL(/records_page=2/);
    await expect(page.locator('.ext-record')).toHaveCount(1);
    await expect(page.locator('.ext-record')).toContainText('+212699000000');
    await page.reload();
    await expect(page.locator('.ext-record')).toHaveCount(1);
    await page.goBack();
    await expect(page.locator('.ext-record')).toHaveCount(100);
  } finally {
    sql(`DELETE FROM blacklist_phones WHERE project_id=${project_id} AND owner_id=${owner_id} AND source='pagination-test'`);
  }
});
