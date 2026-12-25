import { test, expect } from '@playwright/test';
import { lowContrastText } from './contrast';

test.describe('Application fees and reports', () => {
  test('a reviewed fee shows its source; an unreviewed one says nothing', async ({ page, request }) => {
    await page.goto('/r/knight-hennessy-scholars');
    const fee = page.getByRole('region', { name: 'Application fee' });
    await expect(fee.getByText('The provider says there is no application fee.')).toBeVisible();
    await expect(fee.getByRole('link', { name: /^Official source: knight-hennessy\.stanford\.edu/ })).toBeVisible();
    await page.goto('/r/figma');
    await expect(page.getByRole('heading', { name: 'Figma', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Application fee' })).toHaveCount(0);
    expect((await (await request.get('/api/resources/figma')).json()).applicationFee).toBeNull();
  });

  test('a student can report a scam concern from the offer page', async ({ page }) => {
    let sent: unknown;
    await page.route('**/api/reports', async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: { ok: true } });
    });
    await page.goto('/r/figma');
    await page.getByRole('button', { name: 'Report a problem with Figma' }).click();
    const form = page.getByRole('form', { name: 'Report a problem with Figma' });
    await form.getByRole('radio', { name: 'Might be a scam' }).check();
    await form.getByPlaceholder(/Optional note/).fill('Asked me for ₹500');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await lowContrastText(page)).toEqual([]);
    await form.getByRole('button', { name: 'Submit report' }).click();
    await expect(page.getByRole('status')).toContainText('reported for review');
    expect(sent).toMatchObject({ kind: 'suspected-scam', note: 'Asked me for ₹500' });
  });
});
