import { test, expect } from '@playwright/test';
import { unlockSite } from '../utils/auth';
import { stabilizePage } from '../utils/sections';
import { getComponentStyle } from '../utils/styleExtractor';
import { appendResults } from '../utils/report';
import designTokens from '../config/design-tokens.json';

test.describe('Button & component validation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await unlockSite(page);
    await stabilizePage(page);
  });

  for (const [componentName, spec] of Object.entries(designTokens.components)) {
    test(`${componentName} matches design spec`, async ({ page }) => {
      const locator = page.locator(spec.selector).first();
      const count = await locator.count();
      test.skip(!count, `No "${componentName}" found (selector: ${spec.selector})`);

      const style = await getComponentStyle(locator);
      test.skip(!style, `Could not read computed style for "${componentName}"`);
      if (!style) return;

      const checks: Array<[string, string, string, boolean]> = [
        [
          'background-color',
          spec.backgroundColor,
          style.backgroundColor,
          style.backgroundColor.toUpperCase() === spec.backgroundColor.toUpperCase(),
        ],
        [
          'text-color',
          spec.textColor,
          style.color,
          style.color.toUpperCase() === spec.textColor.toUpperCase(),
        ],
        [
          'border-radius',
          `${spec.borderRadiusPx}px`,
          `${style.borderRadiusPx}px`,
          Math.abs(style.borderRadiusPx - spec.borderRadiusPx) <= designTokens.toleranceRules.spacingPx,
        ],
      ];

      appendResults({
        components: checks.map(([property, design, actual, pass]) => ({
          component: componentName,
          property,
          design,
          actual,
          result: pass ? ('PASS' as const) : ('FAIL' as const),
        })),
      });

      for (const [property, design, actual, pass] of checks) {
        expect.soft(pass, `${componentName} ${property}: expected ${design}, got ${actual}`).toBeTruthy();
      }
    });
  }

  test('primary button styling is consistent across all instances', async ({ page }) => {
    const primaryButtons = page.locator(designTokens.components.primaryButton.selector);
    const count = await primaryButtons.count();
    test.skip(count < 2, 'Fewer than 2 primary buttons found');

    const styles = [];
    for (let i = 0; i < count; i++) {
      styles.push(await getComponentStyle(primaryButtons.nth(i)));
    }

    const first = styles[0];
    const allConsistent = styles.every(
      (s) => s && first && s.backgroundColor === first.backgroundColor && s.borderRadiusPx === first.borderRadiusPx
    );

    appendResults({
      observations: [
        allConsistent
          ? `All ${count} primary buttons share consistent styling`
          : `Primary button styling is inconsistent across ${count} instances`,
      ],
    });

    expect.soft(allConsistent).toBeTruthy();
  });

  test('header layout — logo and CTA button co-exist', async ({ page }) => {
    const header = page.locator('header.faic-header, header#faic-header, header').first();
    const count = await header.count();
    test.skip(!count, 'Header element not found');

    const logo    = header.locator('.faic-logo, a[rel="home"] img, img[alt*="logo" i]').first();
    const ctaBtn  = header.locator('.faic-btn, a.faic-btn').first();
    const navMenu = header.locator('nav, ul.nav, ul.menu').first();

    const logoVisible  = await logo.isVisible().catch(() => false);
    const ctaVisible   = await ctaBtn.isVisible().catch(() => false);
    const navVisible   = await navMenu.isVisible().catch(() => false);

    // Check logo is left-aligned (x < 400px for 1440 viewport)
    let logoLeftAligned = false;
    if (logoVisible) {
      const logoBB = await logo.boundingBox();
      logoLeftAligned = logoBB ? logoBB.x < 400 : false;
    }

    // Check nav menu items
    const navItems = header.locator('nav a, ul.nav li, ul.menu li');
    const navItemCount = await navItems.count();

    appendResults({
      components: [
        { component: 'header', property: 'logo-visible',       design: 'visible',   actual: String(logoVisible),  result: logoVisible  ? 'PASS' : 'FAIL' },
        { component: 'header', property: 'logo-left-aligned',  design: 'x < 400px', actual: logoLeftAligned ? 'left-aligned' : 'not left-aligned', result: logoLeftAligned ? 'PASS' : 'FAIL' },
        { component: 'header', property: 'cta-button-visible', design: 'visible',   actual: String(ctaVisible),   result: ctaVisible   ? 'PASS' : 'FAIL' },
        { component: 'header', property: 'nav-menu-visible',   design: 'visible',   actual: String(navVisible),   result: navVisible   ? 'PASS' : 'FAIL' },
        { component: 'header', property: 'nav-items-count',    design: '>= 3 items', actual: `${navItemCount} items`, result: navItemCount >= 3 ? 'PASS' : 'FAIL' },
      ],
      observations: [
        `Header logo visible: ${logoVisible}, left-aligned: ${logoLeftAligned}`,
        `Header CTA button visible: ${ctaVisible}`,
        `Header nav menu visible: ${navVisible}, items: ${navItemCount}`,
      ],
    });

    expect.soft(logoVisible,     'Header logo should be visible').toBeTruthy();
    expect.soft(logoLeftAligned, 'Header logo should be left-aligned (x < 400px)').toBeTruthy();
    expect.soft(ctaVisible,      'Header CTA button should be visible').toBeTruthy();
    expect.soft(navVisible,      'Header nav menu should be visible').toBeTruthy();
    expect.soft(navItemCount >= 3, `Header nav should have ≥ 3 menu items (found ${navItemCount})`).toBeTruthy();
  });

  test('footer has social links and newsletter form', async ({ page }) => {
    const footer = page.locator('footer.faic-footer').first();
    const count = await footer.count();
    test.skip(!count, 'Footer element not found');

    const socialLinks = footer.locator('.foot-social a');
    const socialCount = await socialLinks.count();

    const newsletterInput = footer.locator('input[type="email"]');
    const hasNewsletter = await newsletterInput.first().isVisible().catch(() => false);

    const footerLogo = footer.locator('.foot-faic-logo, a[rel="home"] img').first();
    const logoVisible = await footerLogo.isVisible().catch(() => false);

    appendResults({
      observations: [
        `Footer social links: ${socialCount} found`,
        `Footer newsletter form visible: ${hasNewsletter}`,
        `Footer logo visible: ${logoVisible}`,
      ],
    });

    expect.soft(socialCount >= 1, `Footer social links count: ${socialCount}`).toBeTruthy();
    expect.soft(hasNewsletter, 'Footer newsletter email input should be visible').toBeTruthy();
    expect.soft(logoVisible, 'Footer logo should be visible').toBeTruthy();
  });
});
