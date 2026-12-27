import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';

const HERE = dirname(fileURLToPath(import.meta.url));
// Local workspace has sibling backend/frontend folders; the Git checkout puts Laravel at its root.
const SIBLING_BACKEND = resolve(HERE, '..', '..', 'backend');
export const BACKEND_DIR = existsSync(resolve(SIBLING_BACKEND, 'artisan'))
  ? SIBLING_BACKEND
  : resolve(HERE, '..', '..');
export const ACCOUNT_FILE = resolve(HERE, '.account.json');

export interface E2eAccount { owner_id: number; user_id: number; project_id: number; email: string; password: string; tag: string }

export function account(): E2eAccount {
  return JSON.parse(readFileSync(ACCOUNT_FILE, 'utf8')) as E2eAccount;
}

/** Database connection of the backend the browser talks to (parsed from backend/.env). */
function dbEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(resolve(BACKEND_DIR, '.env'), 'utf8').split('\n')) {
    const match = /^(DB_[A-Z_]+)=(.*)$/.exec(line.trim());
    if (match) env[match[1]] = match[2].replace(/^"|"$/g, '');
  }
  return env;
}

function mysqlBinary(): string {
  const candidates = [process.env.E2E_MYSQL_BIN, '/Applications/MAMP/Library/bin/mysql80/bin/mysql', '/Applications/MAMP/Library/bin/mysql', 'mysql'].filter(Boolean) as string[];
  return candidates.find((path) => path === 'mysql' || existsSync(path)) ?? 'mysql';
}

/** Runs one SQL statement against the app database and returns the raw tab-separated output (no header). */
export function sql(statement: string): string {
  const env = dbEnv();
  return execFileSync(mysqlBinary(), [
    `-h${env.DB_HOST ?? '127.0.0.1'}`, `-P${env.DB_PORT ?? '3306'}`, `-u${env.DB_USERNAME ?? 'root'}`, `-p${env.DB_PASSWORD ?? ''}`,
    env.DB_DATABASE ?? 'seller', '-N', '-e', statement,
  ], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
}
export const sqlValue = (statement: string) => sql(statement).split('\n')[0] ?? '';

export async function login(page: Page, credentials = account()) {
  await page.goto('/login');
  await page.fill('#email', credentials.email);
  await page.fill('#password', credentials.password);
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/app\/workspaces/);
  await page.evaluate(() => localStorage.setItem('growmax-language', 'fr'));
}

export async function logout(page: Page) {
  const token = await apiToken(page);
  const tokenHash = createHash('sha256').update(token.split('|').pop() ?? '').digest('hex');
  await page.locator('.workspace-profile, .settings-avatar').first().click();
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/adminLogout')),
    page.getByRole('button', { name: 'Se déconnecter' }).click(),
  ]);
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/login/);
  expect(sqlValue(`SELECT COUNT(*) FROM personal_access_tokens WHERE token='${tokenHash}'`)).toBe('0');
}

export const apiToken = (page: Page) => page.evaluate(() => sessionStorage.getItem('growmax.seller.token') ?? '');

export async function api(page: Page, method: string, path: string, body?: unknown) {
  const token = await apiToken(page);
  const base = await page.evaluate(() => (import.meta as unknown as { env: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL ?? '').catch(() => '');
  return page.request.fetch(`${base || 'http://seller.localhost:8888'}${path}`, {
    method, data: body, headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-Authorization': `Bearer ${token}`, 'Accept-Language': 'fr' },
  });
}

/** Screenshot folder used as audit evidence. */
export const SHOTS = resolve(HERE, '..', 'test-results', 'evidence');
