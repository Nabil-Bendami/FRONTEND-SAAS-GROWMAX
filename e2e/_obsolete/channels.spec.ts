import { expect, test } from '@playwright/test';

const store = { id: '42', name: 'Boutique test', slug: 'test', active: true };
const extension = { key: 'whatsapp_cloud', name: 'GrowMax Connect', description: 'Connectez WhatsApp, Instagram et Messenger à votre boîte de réception.', category: 'Messagerie', logo_url: null, active: true, state: 'setup', can_manage: true, blocked_reason: null, price: 0, currency: 'MAD', manage_url: '/app/store/42/channels' };
const channel = (key: string, connected: boolean, details: Record<string, unknown> = {}) => ({
  key, status: connected ? 'connected' : 'not_connected', connected, connected_at: connected ? '2026-09-14T10:30:00+01:00' : null,
  webhook_subscribed: connected, has_received_message: false, details, inbox_url: '/app/store/42/channels/inbox',
});
const overview = (whatsapp = false, unassigned = 0) => ({
  project: { id: '42', name: 'Boutique test' }, can_manage: true, unassigned, inbox_url: '/app/store/42/channels/inbox',
  channels: [
    channel('whatsapp', whatsapp, whatsapp ? { phone_number: '+212 600-000000', verified_name: 'Atlas', quality_rating: 'GREEN', phone_linked: true, test_link: 'https://wa.me/212600000000', templates_url: '/app/store/42/channels/templates', template_create_url: '/app/store/42/channels/templates?new=1' } : { phone_number: null, phone_linked: false, test_link: null }),
    channel('instagram', true, { username: 'atlasbeauty', page_name: 'Atlas Beauty', account_linked: true, test_link: 'https://m.me/123' }),
    channel('messenger', false, { page_name: null, page_linked: false, test_link: null }),
  ],
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('growmax.seller.token', 'channels-test');
    localStorage.setItem('growmax-seller', JSON.stringify({ state: { role: 'owner', ownerEmail: 'owner@example.test' }, version: 0 }));
  });
  await page.route('**/api/**', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/workspace/projects', (route) => route.fulfill({ json: { data: [store] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions', (route) => route.fulfill({ json: { data: [extension] } }));
  await page.route('**/api/v1/workspace/projects/42/extensions/whatsapp_cloud', (route) => route.fulfill({ json: { extension, settings: {}, choices: {}, records: [] } }));
});

test('« Connecter mes canaux » opens the channels workspace with the real statuses', async ({ page }) => {
  await page.route('**/api/v1/workspace/projects/42/channels', (route) => route.fulfill({ json: overview(false, 3) }));
  await page.goto('/app/store/42/extensions/whatsapp_cloud');
  const open = page.getByRole('link', { name: 'Connecter mes canaux' });
  await expect(open).toHaveAttribute('href', '/app/store/42/channels');
  await open.click();
  await expect(page.getByRole('heading', { name: 'Canaux' })).toBeVisible();
  await expect(page.locator('.ch-card')).toHaveCount(3);
  await expect(page.locator('#channel-whatsapp')).toContainText('Non connecté');
  await expect(page.locator('#channel-instagram')).toContainText('Connecté — @atlasbeauty');
  await expect(page.locator('#channel-instagram').getByRole('link', { name: 'Gérer' })).toHaveAttribute('href', '/app/store/42/channels/instagram');
  await expect(page.getByText('3 non attribués')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Accéder à la boîte de réception' })).toHaveAttribute('href', '/app/store/42/channels/inbox');
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Extensions' })).toHaveClass(/active/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test('connecting opens the Meta popup, receives the callback message and refreshes the status', async ({ page, context }) => {
  let connected = false;
  let urlRequests = 0;
  await page.route('**/api/v1/workspace/projects/42/channels', (route) => route.fulfill({ json: overview(connected) }));
  await page.route('**/api/v1/workspace/projects/42/channels/whatsapp/connect-url', (route) => {
    urlRequests++;
    return route.fulfill({ json: { url: 'http://seller.localhost:8888/auth/whatsapp-cloud/callback?code=abc&state=42%3Aspa' } });
  });
  // The backend callback page: it notifies the opener and closes itself (MessagingChannels::popupResponse).
  await context.route('http://seller.localhost:8888/auth/whatsapp-cloud/callback**', (route) => {
    connected = true;
    return route.fulfill({ contentType: 'text/html', body: '<script>window.opener.postMessage({"source":"growmax-channels","channel":"whatsapp","project":42,"success":true}, "http://127.0.0.1:4173"); window.close();</script>' });
  });
  await page.goto('/app/store/42/channels/whatsapp');
  await expect(page.getByRole('heading', { name: 'WhatsApp Business', exact: true })).toBeVisible();
  const popupPromise = context.waitForEvent('page');
  const button = page.getByRole('button', { name: 'Connecter un compte WhatsApp Business' });
  await button.click();
  const popup = await popupPromise;
  await popup.waitForEvent('close');
  await expect(page.getByRole('status')).toContainText('Le compte WhatsApp Business a été connecté avec succès.');
  await expect(page.getByText('Connecté — +212 600-000000')).toBeVisible();
  await expect(page.getByText('Votre compte WhatsApp Business Platform (API) a été connecté avec succès !')).toBeVisible();
  await expect(page.getByRole('img', { name: 'QR code vers https://wa.me/212600000000' })).toBeVisible();
  await expect(page.locator('.ch-steps li.done')).toHaveCount(3);
  await expect(page.getByRole('link', { name: /Créer un modèle/ })).toHaveAttribute('href', '/app/store/42/channels/templates?new=1');
  expect(urlRequests).toBe(1);
});

test('a cancelled popup keeps the channel disconnected and a failed return shows the error', async ({ page, context }) => {
  await page.route('**/api/v1/workspace/projects/42/channels', (route) => route.fulfill({ json: overview(false) }));
  await page.route('**/api/v1/workspace/projects/42/channels/messenger/connect-url', (route) => route.fulfill({ json: { url: 'http://seller.localhost:8888/auth/messenger/callback?state=42%3Aspa' } }));
  await context.route('http://seller.localhost:8888/auth/messenger/callback**', (route) => route.fulfill({ contentType: 'text/html', body: '<script>window.close();</script>' }));
  await page.goto('/app/store/42/channels');
  const popupPromise = context.waitForEvent('page');
  await page.locator('#channel-messenger').getByRole('button', { name: 'Connecter' }).click();
  const popup = await popupPromise;
  await popup.waitForEvent('close');
  await expect(page.locator('#channel-messenger').getByRole('button', { name: 'Connecter' })).toBeEnabled();
  await expect(page.locator('#channel-messenger')).toContainText('Non connecté');

  await page.goto('/app/store/42/channels/instagram?connected=0');
  await expect(page.getByRole('status')).toContainText('Échec de la connexion du compte Instagram');
  await expect(page).toHaveURL(/\/channels\/instagram$/);
});

test('disconnecting asks for confirmation and read-only users cannot connect', async ({ page }) => {
  let posts = 0;
  await page.route('**/api/v1/workspace/projects/42/channels', (route) => route.fulfill({ json: overview(false) }));
  await page.route('**/api/v1/workspace/projects/42/channels/instagram/disconnect', (route) => { posts++; return route.fulfill({ json: { ...overview(false), channels: overview(false).channels.map((c) => c.key === 'instagram' ? { ...c, connected: false, status: 'disconnected' } : c) } }); });
  await page.goto('/app/store/42/channels/instagram');
  await expect(page.getByText('Connecté — @atlasbeauty')).toBeVisible();
  await page.getByRole('button', { name: 'Déconnecter' }).click();
  await expect(page.getByRole('dialog')).toContainText('Déconnecter ce compte Instagram ?');
  await page.getByRole('button', { name: 'Oui, déconnecter' }).click();
  await expect(page.getByRole('status')).toContainText('Canal déconnecté.');
  await expect(page.getByRole('button', { name: 'Connecter un compte Instagram' })).toBeVisible();
  await expect(page.getByText('Ce canal a été déconnecté.')).toBeVisible();
  expect(posts).toBe(1);

  await page.route('**/api/v1/workspace/projects/42/channels', (route) => route.fulfill({ json: { ...overview(false), can_manage: false } }));
  await page.goto('/app/store/42/channels');
  await expect(page.getByRole('button', { name: 'Connecter' })).toHaveCount(0);
  await expect(page.getByText('Seul un administrateur peut connecter ou déconnecter un canal.')).toBeVisible();
});
