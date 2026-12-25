import { test, expect, type Page } from '@playwright/test';

// These pages are always dark, but shared components on them used the site's
// theme colors, which turn dark in light mode and left text unreadable.
async function lowContrastText(page: Page) {
  return page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    // Let the browser turn any CSS color (oklch, color-mix, ...) into RGBA.
    const rgba = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const blend = (top: number[], below: number[]) =>
      [0, 1, 2].map((i) => top[i] * top[3] + below[i] * (1 - top[3]));
    const luminance = (color: number[]) => {
      const [r, g, b] = color.map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    const failures = new Set<string>();
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent!.trim();
      const element = walker.currentNode.parentElement!;
      if (!text || !element.getClientRects().length || element.closest('.sr-only, script, style')) continue;
      const style = getComputedStyle(element);
      if (style.backgroundClip === 'text') continue; // gradient headline
      const ancestors: Element[] = [];
      for (let e: Element | null = element; e; e = e.parentElement) ancestors.unshift(e);
      const background = ancestors.reduce(
        (below, e) => blend(rgba(getComputedStyle(e).backgroundColor), below),
        [255, 255, 255]
      );
      const [light, dark] = [luminance(blend(rgba(style.color), background)), luminance(background)].sort(
        (a, b) => b - a
      );
      const ratio = (light + 0.05) / (dark + 0.05);
      if (ratio < 4.5) failures.add(`${ratio.toFixed(1)}: ${text}`);
    }
    return [...failures];
  });
}

for (const theme of ['light', 'dark']) {
  for (const path of ['/r/figma', '/compare/design-tools', '/deadlines']) {
    test(`${path} text is readable with the ${theme} site theme`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      expect(await lowContrastText(page)).toEqual([]);
    });
  }
}
