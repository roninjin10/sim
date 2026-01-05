import { test, expect } from '@playwright/test';

/**
 * Real simulation E2E tests.
 *
 * These tests run actual Tevm simulations using real RPC calls.
 * They require VITE_ALCHEMY_KEY to be set in .env.
 */

// USDC contract on mainnet
const USDC_ADDRESS = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';

// balanceOf(address) function selector
const BALANCE_OF_SELECTOR = '0x70a08231';

// Vitalik's address (well-known, stable for testing)
const VITALIK_ADDRESS = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';

// Encode balanceOf(vitalik) calldata
// balanceOf(address) = 0x70a08231 + address padded to 32 bytes
const BALANCE_OF_CALLDATA = BALANCE_OF_SELECTOR + VITALIK_ADDRESS.slice(2).padStart(64, '0');

// JSON-RPC style input for the simulation
const CALLDATA_INPUT = JSON.stringify({
  to: USDC_ADDRESS,
  data: BALANCE_OF_CALLDATA,
  value: '0x0',
}, null, 2);

test.describe('Real Simulation E2E', () => {
  test.beforeEach(async ({ page }) => {
    // Collect console errors for debugging
    page.on('console', msg => {
      if (msg.type() === 'error') {
        console.log(`Browser console error: ${msg.text()}`);
      }
    });
    page.on('pageerror', err => {
      console.log(`Page error: ${err.message}`);
    });

    await page.goto('/sim');
    // Wait for React hydration
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 15000 });
  });

  test('can simulate a balanceOf call to USDC', async ({ page }) => {
    // Fill in the calldata input
    await page.getByTestId('tx-input').fill(CALLDATA_INPUT);

    // Should show parsed panel
    await expect(page.getByTestId('parsed-panel')).toBeVisible();

    // Click simulate
    await page.getByTestId('simulate-btn').click();

    // Should navigate to results page (URL will contain encoded spec, not mock CID)
    await expect(page).not.toHaveURL(/mockcid/);
    await expect(page).toHaveURL(/\/s\//);

    // Should show loading stepper
    await expect(page.getByTestId('loading-stepper')).toBeVisible({ timeout: 10000 });

    // Wait for simulation to complete OR error - this can take a while with real RPC
    const statusBanner = page.getByTestId('status-banner');
    const errorState = page.getByTestId('error-state');

    // Wait for either success or error
    await expect(statusBanner.or(errorState)).toBeVisible({ timeout: 120000 });

    // If we got an error, fail with the error message
    if (await errorState.isVisible()) {
      const errorText = await errorState.textContent();
      throw new Error(`Simulation failed with error: ${errorText}`);
    }

    // Should show success (balanceOf is a read-only call, won't revert)
    await expect(statusBanner).toContainText('Success');

    // Summary cards should be visible
    await expect(page.getByTestId('net-effect-card')).toBeVisible();
    await expect(page.getByTestId('approvals-card')).toBeVisible();
    await expect(page.getByTestId('warnings-card')).toBeVisible();
  });

  test('can copy SimLink URL', async ({ page, context }) => {
    // Grant clipboard permissions
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    // Fill and simulate
    await page.getByTestId('tx-input').fill(CALLDATA_INPUT);
    await page.getByTestId('simulate-btn').click();

    // Wait for results
    await expect(page.getByTestId('status-banner')).toBeVisible({ timeout: 90000 });

    // Click copy SimLink
    await page.getByTestId('copy-simlink').click();

    // Verify clipboard contains the SimLink
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('/s/');
    expect(clipboardText).not.toContain('mockcid');
  });

  test('tabs work on real simulation results', async ({ page }) => {
    // Fill and simulate
    await page.getByTestId('tx-input').fill(CALLDATA_INPUT);
    await page.getByTestId('simulate-btn').click();

    // Wait for results
    await expect(page.getByTestId('status-banner')).toBeVisible({ timeout: 90000 });

    // Calls tab should be visible by default
    await expect(page.getByTestId('call-tree')).toBeVisible();

    // Click Events tab
    await page.getByTestId('tabs-events').click();
    // balanceOf doesn't emit events, but the tab should work
    await expect(page.locator('#tab-events')).toBeVisible();

    // Click Raw tab
    await page.getByTestId('tabs-raw').click();
    await expect(page.getByTestId('raw-artifact')).toBeVisible();
    await expect(page.getByTestId('raw-result')).toBeVisible();

    // Click back to Calls
    await page.getByTestId('tabs-calls').click();
    await expect(page.getByTestId('call-tree')).toBeVisible();
  });

  test('displays gas used for real simulation', async ({ page }) => {
    // Fill and simulate
    await page.getByTestId('tx-input').fill(CALLDATA_INPUT);
    await page.getByTestId('simulate-btn').click();

    // Wait for results
    await expect(page.getByTestId('status-banner')).toBeVisible({ timeout: 90000 });

    // Should display gas used (balanceOf uses minimal gas)
    await expect(page.getByTestId('status-banner')).toContainText('Gas used');
  });
});

test.describe('Real Simulation Error Handling', () => {
  test('handles invalid input gracefully', async ({ page }) => {
    await page.goto('/sim');
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 15000 });

    // Enter invalid calldata (too short, no target)
    await page.getByTestId('tx-input').fill('0xdeadbeef');

    // Should show error
    await expect(page.getByTestId('error-callout')).toBeVisible();
    await expect(page.getByTestId('error-callout')).toContainText('Target address required');
  });
});
