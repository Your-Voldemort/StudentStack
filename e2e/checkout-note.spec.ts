import { test, expect } from '@playwright/test';
import { lowContrastText } from './contrast';

test.describe('Checkout note', () => {
  test('shows a reviewed requirement with its source and date', async ({ page }) => {
    await page.goto('/r/spotify-premium-student');
    const note = page.getByRole('region', { name: 'Before you check out' });
    await expect(note.getByText('Your account country or region must match the country where you study.')).toBeVisible();
    await expect(note.getByRole('link', { name: /^Official source: support\.spotify\.com/ })).toHaveAttribute(
      'href',
      /^https:\/\/support\.spotify\.com\//
    );
    await expect(note.getByText(/checked on/)).toBeVisible();
    expect(await lowContrastText(page, '#checkout')).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('is absent for an unreviewed offer, and the API says null', async ({ page, request }) => {
    await page.goto('/r/figma');
    await expect(page.getByRole('heading', { name: 'Student verification' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Before you check out' })).toHaveCount(0);
    expect((await (await request.get('/api/resources/figma')).json()).checkoutConstraints).toBeNull();
  });

  test('does not change what the region filter returns', async ({ request }) => {
    const { resources } = await (await request.get('/api/resources?region=IN&limit=100')).json();
    const spotify = resources.find((r: { slug: string }) => r.slug === 'spotify-premium-student');
    expect(spotify).toMatchObject({ regions: [], regionLocked: false, checkoutConstraints: { account: { rule: 'study_country' } } });
  });
});
