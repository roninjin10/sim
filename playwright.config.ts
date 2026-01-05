import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E test configuration for Tevm SimLinks.
 *
 * Uses subdomain-based chain detection:
 * - eth.localhost:4321 -> Ethereum Mainnet
 * - base.localhost:4321 -> Base
 *
 * Mock mode: Set PUBLIC_SIMLINKS_MOCK=1 for deterministic tests without real RPC.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',

  use: {
    baseURL: 'http://eth.localhost:4321',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    command: 'pnpm build && pnpm preview --host 0.0.0.0 --port 4321',
    url: 'http://localhost:4321',
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      PUBLIC_SIMLINKS_MOCK: '1',
    },
  },
});
