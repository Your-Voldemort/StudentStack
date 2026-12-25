import { test, expect, type Page } from '@playwright/test';

const KEY = 'studentstack:eligibility:v1';
const figma = '[data-resource-card]:has-text("Figma")';

async function openSheet(page: Page) {
  await page.goto('/directory?q=Figma');
  await page.getByText('Set my eligibility').first().click();
  return page.getByRole('dialog');
}

test.describe('Verification answers', () => {
  test('refuse a full address, then save the domain and explain the offer', async ({ page }) => {
    const sheet = await openSheet(page);
    const domain = sheet.getByLabel('School email domain (optional)');
    await domain.fill('me@ox.ac.uk');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(sheet.getByRole('alert')).toContainText('only the part after the @');
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();

    await domain.fill('ox.ac.uk');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(sheet).toBeHidden();
    expect(JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!)).toEqual({
      country: 'IN',
      emailDomain: 'ox.ac.uk',
      version: 2,
    });
    const reasons = page.locator(figma).first().locator('details');
    await expect(reasons).toContainText('a school email the provider accepts and a check by SheerID');
    await expect(reasons).not.toContainText('You said you have');
  });

  test('leave an older saved profile matching as before', async ({ page }) => {
    await page.addInitScript(
      (key) => localStorage.setItem(key, JSON.stringify({ country: 'IN', hasStudentId: true })),
      KEY
    );
    await page.goto('/directory?q=Figma');
    await expect(page.locator(figma).first().locator('summary')).toContainText('You said you have a student ID');
  });
});
