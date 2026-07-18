import { Locator, Page } from '@playwright/test';

export interface ComputedTypography {
  fontFamily: string;
  fontSizePx: number;
  fontWeight: string;
  color: string; // normalized to hex
  lineHeight: string;
}

/** Reads live computed styles for an element via getComputedStyle. */
export async function getComputedTypography(locator: Locator): Promise<ComputedTypography | null> {
  const handle = await locator.elementHandle();
  if (!handle) return null;

  const result = await handle.evaluate((el) => {
    const cs = window.getComputedStyle(el as Element);
    return {
      fontFamily: cs.fontFamily,
      fontSizePx: parseFloat(cs.fontSize),
      fontWeight: cs.fontWeight,
      color: cs.color,
      lineHeight: cs.lineHeight,
    };
  });

  return { ...result, color: rgbToHex(result.color) };
}

/**
 * Normalises a font-family string for comparison:
 * strips quotes, lowercases, trims, and extracts the first family name.
 */
export function normalizeFontFamily(ff: string): string {
  return ff
    .split(',')[0]
    .replace(/['"]/g, '')
    .trim()
    .toLowerCase();
}

export function rgbToHex(rgb: string): string {
  const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return rgb.toUpperCase();
  const [, r, g, b] = match;
  return (
    '#' +
    [r, g, b]
      .map((v) => parseInt(v, 10).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** Returns the sequence of heading tags (h1..h6) found within a scope, in DOM order. */
export async function getHeadingSequence(scope: Page | Locator): Promise<string[]> {
  const headings = scope.locator('h1, h2, h3, h4, h5, h6');
  const count = await headings.count();
  const tags: string[] = [];
  for (let i = 0; i < count; i++) {
    const tag = await headings.nth(i).evaluate((el) => el.tagName.toLowerCase());
    tags.push(tag);
  }
  return tags;
}

/** Simple hierarchy validator: flags any jump that skips a level (e.g. h1 -> h3) or starts below h1. */
export function validateHeadingHierarchy(tags: string[]): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  let prevLevel = 0;

  tags.forEach((tag, i) => {
    const level = parseInt(tag.replace('h', ''), 10);
    if (i === 0 && level !== 1) {
      issues.push(`Page does not start with H1 (starts with ${tag.toUpperCase()})`);
    }
    if (prevLevel && level - prevLevel > 1) {
      issues.push(`Heading level skips from H${prevLevel} to H${level} (position ${i + 1})`);
    }
    prevLevel = level;
  });

  return { valid: issues.length === 0, issues };
}

export interface ComponentStyle {
  backgroundColor: string;
  color: string;
  borderRadiusPx: number;
  fontSizePx: number;
  fontWeight: string;
  fontFamily: string;
}

export async function getComponentStyle(locator: Locator): Promise<ComponentStyle | null> {
  const handle = await locator.elementHandle();
  if (!handle) return null;

  const result = await handle.evaluate((el) => {
    const cs = window.getComputedStyle(el as Element);
    return {
      backgroundColor: cs.backgroundColor,
      color: cs.color,
      borderRadiusPx: parseFloat(cs.borderRadius) || 0,
      fontSizePx: parseFloat(cs.fontSize),
      fontWeight: cs.fontWeight,
      fontFamily: cs.fontFamily,
    };
  });

  return {
    backgroundColor: rgbToHex(result.backgroundColor),
    color: rgbToHex(result.color),
    borderRadiusPx: result.borderRadiusPx,
    fontSizePx: result.fontSizePx,
    fontWeight: result.fontWeight,
    fontFamily: result.fontFamily,
  };
}
