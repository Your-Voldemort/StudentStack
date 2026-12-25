import { test, expect } from '@playwright/test';

test.describe('Verification facts', () => {
  test('a reviewed offer shows its requirements and source without signing in', async ({ page }) => {
    await page.goto('/r/figma');
    const section = page.getByRole('region', { name: 'Student verification' });
    await expect(section.getByText('You need all of these:')).toBeVisible();
    await expect(section.getByRole('listitem')).toHaveText(['School or university email', 'Check by SheerID']);
    await expect(section.getByText(/^Source checked on/)).toBeVisible();
    await expect(section.getByRole('link', { name: /^Official source: help\.figma\.com/ })).toHaveAttribute(
      'href',
      /^https:\/\/help\.figma\.com\//
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('an unreviewed offer shows no facts and does not confirm "none"', async ({ page, request }) => {
    const { resources } = await (await request.get('/api/resources?limit=100')).json();
    const guessed = resources.find(
      (r: { verificationNeeded: string; verificationDetails: unknown }) =>
        r.verificationNeeded === 'none' && r.verificationDetails === null
    );
    await page.goto(`/r/${guessed.slug}`);
    await expect(page.getByText('None listed, not confirmed')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Student verification' })).toHaveCount(0);
  });

  test('the API adds the facts and keeps the older field', async ({ request }) => {
    const figma = await (await request.get('/api/resources/figma')).json();
    expect(figma.verificationNeeded).toBe('student_id');
    expect(figma.verificationDetails).toMatchObject({ outcome: 'required', match: 'all', verifier: 'SheerID' });
  });
});
