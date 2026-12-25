import type { Page } from '@playwright/test';

/**
 * Text under `selector` whose contrast is below 4.5:1, worst case first seen.
 * Follows what each ancestor paints: background colors, gradients (every part
 * of them), opacity, and text filled by a gradient. Text over an image can't
 * be measured from styles, so it is reported rather than passed.
 */
export async function lowContrastText(page: Page, selector = 'main') {
  return page.evaluate((root) => {
    type Color = number[]; // r, g, b (0-255), alpha (0-1)
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    // Let the browser turn any CSS color (oklch, color-mix, ...) into RGBA.
    const rgba = (color: string): Color => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const mix = (top: Color, below: Color, amount: number): Color => [
      ...[0, 1, 2].map((i) => top[i] * amount + below[i] * (1 - amount)),
      1,
    ];
    const over = (top: Color, below: Color) => mix(top, below, top[3]);
    const luminance = (color: Color) => {
      const [r, g, b] = color.map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: Color, b: Color) => {
      const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    };

    // Colors along a gradient: its stops, plus steps between neighbors.
    const gradientColors = (image: string): Color[] => {
      const stops = (image.match(/[a-z-]+\((?=[^()]*\))[^()]*\)|#[0-9a-f]{3,8}\b|\btransparent\b/gi) ?? [])
        .filter((value) => CSS.supports('color', value))
        .map(rgba);
      return stops.flatMap((stop, i) => {
        const next = stops[i + 1];
        if (!next) return [stop];
        return [0, 0.25, 0.5, 0.75].map((t) => stop.map((v, k) => v + (next[k] - v) * t));
      });
    };

    /** Every color an element's own background can show over `backdrop`; null for images. */
    const fills = (style: CSSStyleDeclaration, backdrop: Color): Color[] | null => {
      const base = over(rgba(style.backgroundColor), backdrop);
      if (style.backgroundImage === 'none') return [base];
      if (style.backgroundImage.includes('url(')) return null;
      const colors = gradientColors(style.backgroundImage);
      return colors.length ? colors.map((color) => over(color, base)) : null;
    };

    /** Possible [text, background] pairs for the last element of `chain`; null if unknown. */
    const paint = (chain: Element[], backdrop: Color, textFill: Color[] | null): [Color, Color][] | null => {
      const [element, ...rest] = chain;
      const style = getComputedStyle(element);
      const own = fills(style, backdrop);
      if (!own) return null;
      // background-clip: text paints the background inside the letters only.
      const clipped = style.backgroundClip === 'text' || style.webkitBackgroundClip === 'text';
      const surfaces = clipped ? [backdrop] : own;
      const letters = clipped ? own : textFill;
      const pairs: [Color, Color][] = [];
      for (const surface of surfaces) {
        if (rest.length) {
          const inner = paint(rest, surface, letters);
          if (!inner) return null;
          pairs.push(...inner);
        } else {
          for (const letter of letters ?? [surface]) pairs.push([over(rgba(style.color), letter), surface]);
        }
      }
      const opacity = Number(style.opacity);
      return pairs.map(([text, surface]) => [mix(text, backdrop, opacity), mix(surface, backdrop, opacity)]);
    };

    const failures = new Set<string>();
    const walker = document.createTreeWalker(document.querySelector(root)!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent!.trim();
      const element = walker.currentNode.parentElement!;
      if (!text || !element.getClientRects().length || element.closest('.sr-only, script, style')) continue;
      const chain: Element[] = [];
      for (let e: Element | null = element; e; e = e.parentElement) chain.unshift(e);
      const pairs = paint(chain, [255, 255, 255, 1], null);
      if (!pairs) {
        failures.add(`unknown background: ${text}`);
        continue;
      }
      const ratio = Math.min(...pairs.map(([letter, surface]) => contrast(letter, surface)));
      if (ratio < 4.5) failures.add(`${ratio.toFixed(2)}: ${text}`);
    }
    return [...failures];
  }, selector);
}
