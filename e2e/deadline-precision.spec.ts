import { test, expect } from '@playwright/test';
import { lowContrastText } from './contrast';

for (const timezoneId of ['Asia/Kolkata', 'America/Los_Angeles']) {
  test.describe(`Deadlines for a student in ${timezoneId}`, () => {
    test.use({ timezoneId });

    test('a confirmed time shows its zone and source', async ({ page }) => {
      await page.goto('/r/knight-hennessy-scholars');
      const row = page.locator('dl > div', { hasText: 'Deadline' });
      await expect(row).toContainText('Oct 6, 2026 at 1:00 PM (US Pacific time, UTC-7)');
      await expect(row).toContainText('That is Oct 7, 2026 at 1:30 AM India time.');
      await expect(row.getByRole('link', { name: /^Official source: knight-hennessy\.stanford\.edu/ })).toBeVisible();
      expect(await lowContrastText(page, 'dl')).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });

    test('a date without a time never shows one', async ({ page }) => {
      await page.goto('/r/tata-scholarship-cornell');
      const row = page.locator('dl > div', { hasText: 'Deadline' });
      await expect(row).toContainText('Jan 2, 2027');
      await expect(row).toContainText('The provider gives a date but no closing time.');
    });

    test('the deadlines page renders without a hydration mismatch', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' && /hydrat|#418|#425/i.test(message.text())) errors.push(message.text());
      });
      await page.goto('/deadlines');
      await page.getByText('Past deadlines').click();
      await expect(page.getByText(/Deadline Oct 6, 2026 at 1:00 PM \(US Pacific time, UTC-7\)/)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}

test('the calendar feed exports confirmed times as instants and the rest as days', async ({ request }) => {
  const ics = (await (await request.get('/deadlines.ics')).text()).replace(/\r\n /g, '');
  const event = (name: string) => ics.split('BEGIN:VEVENT').find((e) => e.includes(name))!;
  expect(event('Knight-Hennessy')).toContain('DTSTART:20261006T200000Z');
  expect(event('/tata-scholarship')).toContain('DTSTART;VALUE=DATE:20270102');
});
