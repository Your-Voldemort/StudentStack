import { test, expect } from '@playwright/test';
import { lowContrastText } from './contrast';

// These pages are always dark, but shared components on them used the site's
// theme colors, which turn dark in light mode and left text unreadable.
for (const theme of ['light', 'dark']) {
  for (const path of ['/r/figma', '/compare/design-tools', '/deadlines', '/directory']) {
    test(`${path} text is readable with the ${theme} site theme`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      expect(await lowContrastText(page)).toEqual([]);
    });
  }
}

// Nothing sets the .light class yet, but the directory palette supports it.
test('"Opens again" badges are readable with the light directory palette', async ({ page }) => {
  await page.goto('/deadlines');
  await page.evaluate(() => document.documentElement.classList.add('light'));
  await page.locator('details summary').first().click();
  const badge = page.getByText(/^Opens again/).first();
  await expect(badge).toBeVisible();
  await badge.evaluate((element) => element.setAttribute('data-contrast', ''));
  expect(await lowContrastText(page, '[data-contrast]')).toEqual([]);
});

test('feed buttons stay readable on hover', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Touch screens have no hover');
  await page.goto('/deadlines');
  const button = page.getByRole('link', { name: /RSS Feed/ });
  await button.evaluate((element) => {
    element.style.transition = 'none';
    element.setAttribute('data-contrast', '');
  });
  await button.hover();
  expect(await lowContrastText(page, '[data-contrast]')).toEqual([]);
});

test.describe('the contrast check itself', () => {
  const cases: [name: string, html: string, result: string[]][] = [
    ['readable text', '<p style="color:#000;background:#fff">ok</p>', []],
    ['a see-through color', '<div style="background:#000"><p style="background:#fff2;color:#000">x</p></div>', ['1.32: x']],
    ['a faded ancestor', '<div style="opacity:.3"><p style="color:#000;background:#fff">x</p></div>', ['2.11: x']],
    ['a gradient background', '<p style="color:#fff;background:linear-gradient(90deg,#000,#fff)">x</p>', ['1.00: x']],
    ['a gradient that only passes the text color midway', '<p style="color:#808080;background:linear-gradient(#000,#fff)">x</p>', ['1.01: x']],
    ['readable gradient text', '<div style="background:#000"><p style="color:transparent;background:linear-gradient(#fff,#ddd) text">ok</p></div>', []],
    ['unreadable gradient text', '<div style="background:#000"><p style="color:transparent;background:linear-gradient(#fff,#111) text">x</p></div>', ['1.11: x']],
    ['an image', `<p style="background:url('data:image/gif;base64,R0lGODlhAQABAAAAACw=')">x</p>`, ['unknown background: x']],
  ];
  for (const [name, html, result] of cases) {
    test(`handles ${name}`, async ({ page }) => {
      await page.setContent(`<body><main>${html}</main></body>`);
      expect(await lowContrastText(page)).toEqual(result);
    });
  }
});
