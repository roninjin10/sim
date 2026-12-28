import { test, expect } from '@playwright/test';

test.describe('/s/[cid] - Results Page', () => {
  test('shows loading stepper initially', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Loading stepper should be visible initially
    await expect(page.getByTestId('loading-stepper')).toBeVisible();

    // Should contain loading step text
    await expect(page.getByText('Loading artifact')).toBeVisible();
  });

  test('displays summary cards after loading', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Wait for loading to complete
    await expect(page.getByTestId('net-effect-card')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('approvals-card')).toBeVisible();
    await expect(page.getByTestId('warnings-card')).toBeVisible();
  });

  test('shows correct net effect for swap', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Wait for content
    await expect(page.getByTestId('net-effect-card')).toBeVisible({ timeout: 10000 });

    // Verify mock data is displayed
    await expect(page.getByTestId('net-effect-card')).toContainText('You send');
    await expect(page.getByTestId('net-effect-card')).toContainText('250.00 USDC');
    await expect(page.getByTestId('net-effect-card')).toContainText('You receive');
    await expect(page.getByTestId('net-effect-card')).toContainText('0.1432 ETH');
  });

  test('shows approval changes', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Wait for content
    await expect(page.getByTestId('approvals-card')).toBeVisible({ timeout: 10000 });

    // Verify approval shows 0 → Unlimited
    await expect(page.getByTestId('approvals-card')).toContainText('Unlimited');
  });

  test('shows warnings', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Wait for content
    await expect(page.getByTestId('warnings-card')).toBeVisible({ timeout: 10000 });

    // Verify warnings are displayed
    await expect(page.getByTestId('warnings-card')).toContainText('Unlimited approval detected');
  });

  test('status banner shows success for successful simulation', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Wait for content
    await expect(page.getByTestId('status-banner')).toBeVisible({ timeout: 10000 });

    // Verify success status
    await expect(page.getByTestId('status-banner')).toContainText('Simulation: Success');
    await expect(page.getByTestId('status-banner')).toContainText('Example data');
  });

  test('tabs work correctly', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Wait for content
    await expect(page.getByTestId('call-tree')).toBeVisible({ timeout: 10000 });

    // Calls tab should be visible by default
    await expect(page.getByTestId('call-tree')).toBeVisible();

    // Click Events tab
    await page.getByTestId('tabs-events').click();
    await expect(page.locator('#tab-events')).toBeVisible();
    await expect(page.getByTestId('call-tree')).not.toBeVisible();

    // Click Raw tab
    await page.getByTestId('tabs-raw').click();
    await expect(page.getByTestId('raw-artifact')).toBeVisible();
    await expect(page.getByTestId('raw-result')).toBeVisible();

    // Click back to Calls
    await page.getByTestId('tabs-calls').click();
    await expect(page.getByTestId('call-tree')).toBeVisible();
  });

  test('chain badge shows correct chain on results page', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Chain badge should show Ethereum Mainnet
    const chainBadge = page.getByTestId('chain-badge');
    await expect(chainBadge).toBeVisible();
    await expect(chainBadge).toContainText('Ethereum Mainnet');
  });

  test('has NO chain picker on results page', async ({ page }) => {
    await page.goto('/s/mockcid_swap');

    // Wait for content
    await expect(page.getByTestId('status-banner')).toBeVisible({ timeout: 10000 });

    // No "Switch chain" or "Select chain" text
    await expect(page.getByText(/switch chain/i)).not.toBeVisible();
    await expect(page.getByText(/select chain/i)).not.toBeVisible();

    // Chain badge is not a button
    const chainBadge = page.getByTestId('chain-badge');
    const tagName = await chainBadge.evaluate(el => el.tagName.toLowerCase());
    expect(tagName).not.toBe('button');
  });
});

test.describe('/s/[cid] - Copy SimLink', () => {
  test('copy simlink button copies correct URL', async ({ page, context }) => {
    // Grant clipboard permissions
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.goto('/s/mockcid_swap');

    // Wait for content
    await expect(page.getByTestId('copy-simlink')).toBeVisible({ timeout: 10000 });

    // Click copy simlink
    await page.getByTestId('copy-simlink').click();

    // Read clipboard and verify
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('/s/mockcid_swap');
  });
});

test.describe('Base Host Variant', () => {
  test('Base host shows Base chain badge', async ({ page }) => {
    // Navigate to Base subdomain
    await page.goto('http://base.localhost:4321/sim');

    // Chain badge should show Base
    const chainBadge = page.getByTestId('chain-badge');
    await expect(chainBadge).toBeVisible();
    await expect(chainBadge).toContainText('Base');
  });

  test('Base host simulation works', async ({ page }) => {
    await page.goto('http://base.localhost:4321/sim');

    // Wait for React hydration
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 10000 });

    // Fill with swap example
    await page.getByTestId('example-chip-swap').click();

    // Wait for input to be populated
    await expect(page.getByTestId('tx-input')).not.toBeEmpty();

    // Click simulate
    await page.getByTestId('simulate-btn').click();

    // Should navigate to results
    await expect(page).toHaveURL(/\/s\/mockcid_swap/);

    // Wait for content and verify Base chain
    await expect(page.getByTestId('status-banner')).toBeVisible({ timeout: 10000 });

    // Chain badge should still show Base
    const chainBadge = page.getByTestId('chain-badge');
    await expect(chainBadge).toContainText('Base');
  });
});

test.describe('Failed Simulation', () => {
  test('shows revert status for failed simulation', async ({ page }) => {
    await page.goto('/s/mockcid_failed');

    // Wait for content
    await expect(page.getByTestId('status-banner')).toBeVisible({ timeout: 10000 });

    // Verify revert status
    await expect(page.getByTestId('status-banner')).toContainText('Reverted');
  });
});

test('example exports match the visible transaction and result', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/s/mockcid_swap');
  await page.getByTestId('copy-tx-json').click();
  await expect(page.getByRole('status')).toHaveText('Copied to clipboard');
  const tx = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
  expect(tx.atBlock).toBe(19845233);
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('download-report').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('mockcid_swap.json');
  const stream = await download.createReadStream();
  let contents = '';
  for await (const chunk of stream) contents += chunk.toString();
  const report = JSON.parse(contents);
  expect(report.cid).toBe('mockcid_swap');
  expect(report.artifact).toEqual(tx);
  await page.getByTestId('tabs-raw').click();
  for (const [id, data] of [['raw-artifact', tx], ['raw-result', report.result]] as const) {
    const text = await page.getByTestId(id).locator('pre').innerText();
    expect(JSON.parse(text)).toEqual(data);
  }
  const wallet = page.getByRole('button', { name: 'Connect wallet' });
  await expect(wallet).toBeDisabled();
  await expect(wallet).toHaveAccessibleDescription(/Wallet connections are unavailable/);
});
