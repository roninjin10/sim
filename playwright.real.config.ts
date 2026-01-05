import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E test configuration for REAL simulations.
 *
 * Unlike the mock config, this runs actual Tevm simulations using real RPC calls.
 * Tests are slower but verify the full simulation pipeline.
 *
 * IMPORTANT: Requires VITE_ALCHEMY_KEY in .env file for RPC access.
 * Vite/Astro automatically loads .env files.
 */
export default defineConfig({
  testDir: './tests/e2e',
  // Only run real simulation tests
  testMatch: '**/real-simulation.spec.ts',

  // Real simulations are slower, run sequentially
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: 'html',

  use: {
    baseURL: 'http://eth.localhost:4321',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium-real',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    command: 'pnpm dev --host 0.0.0.0 --port 4321',
    url: 'http://localhost:4321',
    // Don't reuse existing server for real tests - we need fresh env vars
    reuseExistingServer: false,
    // Real simulations need more time to start
    timeout: 180000,
    // NO env overrides - let Vite/Astro load .env automatically
    // The key difference from mock config: no PUBLIC_SIMLINKS_MOCK=1
  },

  // Longer timeouts for real RPC operations
  timeout: 120000, // 2 minutes per test
  expect: {
    timeout: 60000, // 1 minute for assertions
  },
});
