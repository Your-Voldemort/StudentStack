import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import dirStyles from "@/components/directory/directory.module.css";
import { VerifiedStudentBadge } from "./verified-student-badge";

const css = readFileSync("src/components/directory/directory.module.css", "utf8");
const block = (selector: string) => css.slice(css.indexOf(selector)).split("}")[0];
const dark = block(".root,");
const light = block(":global(.light) .root,");

const token = (palette: string, name: string) => palette.match(new RegExp(`${name}: (#[0-9a-f]{6});`))?.[1];

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("VerifiedStudentBadge", () => {
  it("takes its color from the directory palette, not the site theme", () => {
    render(<VerifiedStudentBadge />);
    expect(screen.getByText("Verified student").className).toBe(dirStyles.verifiedStudent);
    expect(block(".verifiedStudent {")).toContain("color: var(--d-green);");
  });

  // Review cards are a mix of these two backgrounds.
  it.each([
    ["dark", "--d-ground"],
    ["dark", "--d-surface"],
    ["light", "--d-ground"],
    ["light", "--d-surface"],
  ])("is readable with the %s palette on %s", (palette, background) => {
    const values = palette === "dark" ? dark : light;
    // The light palette only lists what it changes.
    const green = token(values, "--d-green") ?? token(dark, "--d-green")!;
    expect(contrast(green, token(values, background)!)).toBeGreaterThanOrEqual(4.5);
  });
});
