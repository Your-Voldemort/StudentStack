import { test, expect } from '@playwright/test';
import { lowContrastText } from './contrast';

const url = '**/api/claim-outcomes?*';

test.describe('Claim outcome reports', () => {
  test('without enough reports, the page says so and offers a sign-in', async ({ page, request }) => {
    await page.goto('/r/figma');
    const section = page.getByRole('region', { name: 'What happened when students claimed it' });
    await expect(section.getByText(/at least 10 students have reported/)).toBeVisible();
    await expect(section.getByRole('link', { name: 'Sign in' })).toBeVisible();
    // The public API never mentions them.
    expect(JSON.stringify(await (await request.get('/api/resources/figma')).json())).not.toContain('claimOutcome');
  });

  test('the form explains itself, is readable and fits the screen', async ({ page }) => {
    await page.route(url, (route) => route.fulfill({ json: { signedIn: true, outcome: null } }));
    await page.goto('/r/figma');
    const section = page.getByRole('region', { name: 'What happened when students claimed it' });
    await expect(section.getByText(/Your answer stays private/)).toBeVisible();
    await section.getByLabel('What happened?').selectOption('worked');
    expect(await lowContrastText(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
