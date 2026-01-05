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
  // Exclude real simulation tests from mock config - they run with playwright.real.config.ts
  testIgnore: '**/real-simulation.spec.ts',
  // Run tests sequentially to avoid race conditions with dev server
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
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
    command: 'pnpm dev --host 0.0.0.0 --port 4321',
    url: 'http://localhost:4321',
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      PUBLIC_SIMLINKS_MOCK: '1',
    },
  },
});
