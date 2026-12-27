import { expect, test } from '@playwright/test';

const subscription = {
  current: { title: 'Free', code: 'free', users_used: 1, users_limit: 1, stores_used: 1, stores_limit: 1, can_add_member: false },
  plans: [
    { code: 'free', title: 'Free', users_limit: 1, stores_limit: 1, monthly_price: 0, is_free: true },
    { code: 'team', title: 'Team', users_limit: 5, stores_limit: 3, monthly_price: 100, is_free: false },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'test-session');
    localStorage.setItem('growmax-language', 'fr');
    localStorage.setItem('growmax-seller', JSON.stringify({ state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0 }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/subscription', (route) => route.fulfill({ json: subscription }));
});

test('shows the real Free plan and warns about the quota before filling the wizard', async ({ page }) => {
  await page.goto('/app/members/new');
  await expect(page.locator('.plan-card strong')).toHaveText('Free');
  await expect(page.getByRole('alert')).toContainText('forfait Free autorise 1 utilisateurs');
  await expect(page.getByRole('alert')).toContainText('compte administrateur inclus');
  await page.getByRole('link', { name: 'Voir les forfaits' }).click();
  await expect(page).toHaveURL('/app/subscription');
  await expect(page.getByRole('heading', { name: 'Abonnement', exact: true })).toBeVisible();
  await expect(page.getByText('1 / 1 utilisateurs', { exact: true })).toBeVisible();
});

test('upgrade opens the existing checkout without claiming that the plan has changed', async ({ page }) => {
  let checkouts = 0;
  await page.route('**/api/v1/subscription/checkout', (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ plan: 'team' });
    checkouts++;
    return route.fulfill({ status: 201, json: { code: 'upgrade-test' } });
  });
  await page.route('**/api/v1/checkout/upgrade-test', (route) => route.fulfill({
    json: { checkout_url: `${new URL(route.request().url()).origin}/auth/payment/upgrade-test?embedded=1` },
  }));
  await page.route('**/auth/payment/upgrade-test*', (route) => route.fulfill({ contentType: 'text/html', body: '<p>Payment form</p>' }));
  await page.goto('/app/subscription');
  await page.getByRole('button', { name: 'Choisir ce forfait' }).click();
  await expect(page.locator('iframe')).toHaveAttribute('src', /\/auth\/payment\/upgrade-test/);
  await expect(page.getByText('Votre forfait sera modifié après validation du paiement.')).toBeVisible();
  await expect(page.locator('.plan-card strong')).toHaveText('Free');
  expect(checkouts).toBe(1);
});
