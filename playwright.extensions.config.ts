import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'extensions-workspace.spec.ts', timeout: 30000,
  use: { baseURL: 'http://127.0.0.1:5208', trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 5208 --strictPort', url: 'http://127.0.0.1:5208', reuseExistingServer: false },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
