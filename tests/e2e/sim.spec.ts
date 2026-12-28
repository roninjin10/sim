import { test, expect } from '@playwright/test';

test.describe('/sim - Create/Paste Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/sim');
  });

  test('renders page and respects constraints', async ({ page }) => {
    // Assert header wordmark visible
    await expect(page.getByTestId('header-wordmark-tevm')).toBeVisible();
    await expect(page.getByTestId('header-wordmark-simlinks')).toBeVisible();

    // Assert chain badge shows Ethereum Mainnet
    const chainBadge = page.getByTestId('chain-badge');
    await expect(chainBadge).toBeVisible();
    await expect(chainBadge).toContainText('Ethereum Mainnet');

    // Assert textarea visible
    await expect(page.getByTestId('tx-input')).toBeVisible();

    // Assert simulate button visible
    await expect(page.getByTestId('simulate-btn')).toBeVisible();
  });

  test('has NO chain picker anywhere', async ({ page }) => {
    // No combobox related to chain
    const comboboxes = await page.getByRole('combobox').all();
    for (const combobox of comboboxes) {
      const text = await combobox.textContent();
      expect(text?.toLowerCase()).not.toContain('chain');
    }

    // No "Switch chain" or "Select chain" text
    await expect(page.getByText(/switch chain/i)).not.toBeVisible();
    await expect(page.getByText(/select chain/i)).not.toBeVisible();

    // Chain badge is not a button (it's a div)
    const chainBadge = page.getByTestId('chain-badge');
    const role = await chainBadge.getAttribute('role');
    expect(role).not.toBe('button');

    // Verify it doesn't have button-like behavior
    const tagName = await chainBadge.evaluate(el => el.tagName.toLowerCase());
    expect(tagName).not.toBe('button');
  });

  test('example chip populates input and shows parsed panel', async ({ page }) => {
    // Wait for React hydration
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 10000 });

    // Click swap example chip
    await page.getByTestId('example-chip-swap').click();

    // Verify textarea has content
    const textarea = page.getByTestId('tx-input');
    await expect(textarea).not.toBeEmpty();

    // Verify parsed panel is visible
    await expect(page.getByTestId('parsed-panel')).toBeVisible();

    // Verify parsed fields show data
    await expect(page.locator('#parsed-to')).not.toHaveText('-');
  });

  test('error state: shows error for calldata missing to address', async ({ page }) => {
    // Wait for React hydration
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 10000 });

    // Fill with just calldata (no "to" in JSON format, short enough to trigger error)
    await page.getByTestId('tx-input').fill('0xdeadbeef12345678');

    // Error callout should be visible
    await expect(page.getByTestId('error-callout')).toBeVisible();
    await expect(page.getByTestId('error-callout')).toContainText('Target address required');
  });

  test('clear button clears input and hides parsed panel', async ({ page }) => {
    // Wait for React hydration
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 10000 });

    // First populate with example
    await page.getByTestId('example-chip-swap').click();
    await expect(page.getByTestId('parsed-panel')).toBeVisible();

    // Click clear
    await page.getByTestId('clear-btn').click();

    // Verify input is empty
    await expect(page.getByTestId('tx-input')).toBeEmpty();

    // Verify parsed panel is hidden
    await expect(page.getByTestId('parsed-panel')).not.toBeVisible();
  });

  test('advanced settings accordion works', async ({ page }) => {
    const accordion = page.getByTestId('advanced-accordion');
    await expect(accordion).toBeVisible();

    // Click to open
    await accordion.click();

    // Verify content is visible (sender, context, RPC options)
    await expect(accordion).toContainText('Overrides are unavailable in mock mode');
    await expect(page.getByTestId('custom-sender')).toBeDisabled();
    await expect(page.getByTestId('pin-block')).toBeDisabled();
    await expect(page.getByTestId('deep-trace')).toBeDisabled();
    await expect(page.getByText('Pin to block')).toBeVisible();
    await expect(page.getByText('RPC source')).toBeVisible();
  });
});

test.describe('/sim - Simulation Flow', () => {
  test('happy path: simulate navigates to report page', async ({ page }) => {
    await page.goto('/sim');

    // Wait for React hydration
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 10000 });

    // Fill with valid swap example
    await page.getByTestId('example-chip-swap').click();

    // Wait for input to be populated
    await expect(page.getByTestId('tx-input')).not.toBeEmpty();

    // Click simulate
    await page.getByTestId('simulate-btn').click();

    // Should navigate to results page
    await expect(page).toHaveURL(/\/s\/mockcid_swap/);

    // Wait for loading to complete and verify main content
    await expect(page.getByTestId('loading-stepper')).toBeVisible();
    await expect(page.getByTestId('net-effect-card')).toBeVisible({ timeout: 10000 });
  });

  test('simulate with approve example goes to approve results', async ({ page }) => {
    await page.goto('/sim');

    // Wait for React hydration
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 10000 });

    // Fill with approve example
    await page.getByTestId('example-chip-approve').click();

    // Wait for input to be populated
    await expect(page.getByTestId('tx-input')).not.toBeEmpty();

    // Click simulate
    await page.getByTestId('simulate-btn').click();

    // Should navigate to approve results page
    await expect(page).toHaveURL(/\/s\/mockcid_approve/);
  });

  test('empty input shows error on simulate', async ({ page }) => {
    await page.goto('/sim');

    // Wait for React hydration
    await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true', { timeout: 10000 });

    // Click simulate without input
    await page.getByTestId('simulate-btn').click();

    // Error should be visible
    await expect(page.getByTestId('error-callout')).toBeVisible();
    await expect(page.getByTestId('error-callout')).toContainText('Input required');
  });
});

test('invalid input stays editable before a mock simulation', async ({ page }) => {
  await page.goto('/sim');
  await expect(page.getByTestId('simulator-island')).toHaveAttribute('data-hydrated', 'true');
  const input = page.getByTestId('tx-input');
  for (const draft of ['not a transaction', '{"to":', '{"to":"0x123"}', '{"data":"0xgg"}']) {
    await input.fill(draft);
    await page.getByTestId('simulate-btn').click();
    await expect(page).toHaveURL(/\/sim$/);
    await expect(input).toHaveValue(draft);
    await expect(page.getByRole('alert')).toContainText('Invalid input');
    await expect(page.getByTestId('parsed-panel')).toBeHidden();
  }
  await page.getByTestId('example-chip-swap').click();
  await expect(page.getByRole('alert')).toBeHidden();
  await page.getByTestId('simulate-btn').click();
  await expect(page).toHaveURL(/\/s\/mockcid_swap$/);
});
