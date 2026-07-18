import { test, expect } from '@playwright/test';
import { unlockSite } from '../utils/auth';
import { stabilizePage } from '../utils/sections';
import { getComputedTypography, normalizeFontFamily } from '../utils/styleExtractor';
import { appendResults } from '../utils/report';
import designTokens from '../config/design-tokens.json';

const ELEMENT_SELECTORS: Record<string, string> = {
  h1: 'section.hero-section h1.h1, section#banner h1',
  h2: 'section.why-choose--section h2.h2, section#why-choose h2',
  h3: 'section.why-choose--section h3.h3, section#why-choose h3',
  paragraph: 'section.hero-section p, section.why-choose--section p',
  button: 'a.faic-btn:not(.faic-btn-white)',
};

const FONT_SIZE_TOLERANCE = designTokens.toleranceRules.fontSizePx;

test.describe('Typography validation (design vs actual)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await unlockSite(page);
    await stabilizePage(page);
  });

  for (const [key, expected] of Object.entries(designTokens.typography)) {
    test(`${key} matches design spec`, async ({ page }) => {
      const selector = ELEMENT_SELECTORS[key];
      const locator = page.locator(selector).first();

      const count = await locator.count();
      test.skip(!count, `No "${key}" element found on page (selector: ${selector})`);

      const actual = await getComputedTypography(locator);
      test.skip(!actual, `Could not read computed styles for "${key}"`);
      if (!actual) return;

      const sizeMatch   = Math.abs(actual.fontSizePx - expected.fontSizePx) <= FONT_SIZE_TOLERANCE;
      const weightMatch = String(actual.fontWeight) === String(expected.fontWeight);
      const colorMatch  = actual.color.toUpperCase() === expected.color.toUpperCase();
      const fontMatch = normalizeFontFamily(actual.fontFamily) === expected.fontFamily.toLowerCase();
      const overallMatch = sizeMatch && weightMatch && colorMatch;

      const isExpectedBold = String(expected.fontWeight) === '700' || String(expected.fontWeight).toLowerCase() === 'bold';
      const isActualBold = String(actual.fontWeight) === '700' || String(actual.fontWeight).toLowerCase() === 'bold';

      const designStr = `${expected.fontSizePx}px ${isExpectedBold ? 'Bold' : 'Regular'}`;
      const actualStr = `${actual.fontSizePx}px ${isActualBold ? 'Bold' : 'Regular'}`;

      appendResults({
        typography: [
          {
            element: key.toUpperCase(),
            design: designStr,
            actual: actualStr,
            result: overallMatch ? 'PASS' : 'FAIL',
          },
        ],
      });

      expect.soft(sizeMatch,   `${key} font-size: design=${expected.fontSizePx}px, actual=${actual.fontSizePx}px (±${FONT_SIZE_TOLERANCE})`).toBeTruthy();
      expect.soft(weightMatch, `${key} font-weight: design=${expected.fontWeight}, actual=${actual.fontWeight}`).toBeTruthy();
      expect.soft(colorMatch,  `${key} color: design=${expected.color}, actual=${actual.color}`).toBeTruthy();
      expect.soft(fontMatch,   `${key} font-family: design="${expected.fontFamily}", actual="${normalizeFontFamily(actual.fontFamily)}"`).toBeTruthy();
    });
  }

  test('heading line-height is within design spec (≤ 1.4)', async ({ page }) => {
    const h1 = page.locator('section.hero-section h1, section#banner h1').first();
    const count = await h1.count();
    test.skip(!count, 'Hero H1 not found');

    const style = await getComputedTypography(h1);
    if (!style) return;

    const lineHeightNum = parseFloat(style.lineHeight);
    const fontSizeNum   = style.fontSizePx;
    const ratio         = lineHeightNum / fontSizeNum;

    appendResults({
      observations: [
        `Hero H1 computed: size=${fontSizeNum}px, lh=${lineHeightNum}px, ratio=${ratio.toFixed(2)}`,
      ],
    });

    expect.soft(ratio <= 1.4, `H1 line-height ratio is ${ratio.toFixed(2)} (expected ≤ 1.4)`).toBeTruthy();
  });

  test('h2 in body sections uses navy blue color (#0C374A)', async ({ page }) => {
    const h2 = page.locator('section.benefits-hiring h2, section#benefits-hiring h2').first();
    const count = await h2.count();
    test.skip(!count, 'Benefits H2 not found');

    const style = await getComputedTypography(h2);
    if (!style) return;

    const colorMatch = style.color.toUpperCase() === '#0C374A';

    appendResults({
      typography: [{
        element: 'H2 (benefits section)',
        design: '#0C374A',
        actual: style.color,
        result: colorMatch ? 'PASS' : 'FAIL',
      }],
    });

    expect.soft(colorMatch, `Benefits H2 color: expected #0C374A, got ${style.color}`).toBeTruthy();
  });
});
