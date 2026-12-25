import { test, expect } from '@playwright/test';

test.describe('Eligibility reasons', () => {
  const copilot = '[data-resource-card]:has-text("GitHub Copilot")';

  test('are hidden until a profile is saved', async ({ page }) => {
    await page.goto('/directory?q=GitHub%20Copilot');
    await expect(page.locator(copilot)).toBeVisible();
    await expect(page.locator('[data-resource-card] details')).toHaveCount(0);
  });

  test('explain a saved profile and open with the keyboard', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('studentstack:eligibility:v1', JSON.stringify({ country: 'IN' }))
    );
    await page.goto('/directory?q=GitHub%20Copilot');
    const card = page.locator(copilot);
    const summary = card.locator('summary');
    await expect(summary).toContainText('Needs attention: Requires GitHub Student Pack');
    const details = card.getByText('No country limit listed');
    await expect(details).toBeHidden();
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(details).toBeVisible();
    await expect(card.getByText('Based only on the profile you entered.')).toBeVisible();
  });
});
