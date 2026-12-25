import { test, expect } from '@playwright/test';

test.describe('Claim guides', () => {
  test('a resource with a guide explains how to claim it', async ({ page }) => {
    await page.goto('/r/figma');
    const guide = page.getByRole('region', { name: 'How to claim' });
    await expect(guide.locator('ol > li').first()).toBeVisible();
    await expect(guide.getByText(/^Instructions checked on/)).toBeVisible();
    await expect(guide.getByRole('link', { name: /^Figma Help Center/ })).toHaveAttribute(
      'href',
      /^https:\/\/help\.figma\.com\//
    );
    await expect(page.getByRole('link', { name: 'Claim Offer' })).toBeVisible();
  });

  test('a resource without a guide shows no guide section', async ({ page }) => {
    await page.goto('/r/jetbrains');
    await expect(page.getByRole('link', { name: 'Claim Offer' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How to claim' })).toHaveCount(0);
  });
});
