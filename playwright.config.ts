import { defineConfig, devices } from '@playwright/test';

/**
 * Real-backend end-to-end suite.
 *
 * globalSetup creates an isolated tenant through `php artisan e2e:account create`
 * (owner + admin + one store) in the MAMP database the app really uses, the specs
 * drive the UI with those credentials and cross-check rows with SQL, and
 * globalTeardown deletes everything that tenant produced.
 */
export default defineConfig({
  testDir: './e2e',
  testIgnore: ['**/_obsolete/**'],
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  // Same origin as the one developers open (allowed by the backend's FRONTEND_URLS CORS list).
  webServer: { command: 'npm run dev -- --port 5173', url: 'http://localhost:5173', reuseExistingServer: true },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
