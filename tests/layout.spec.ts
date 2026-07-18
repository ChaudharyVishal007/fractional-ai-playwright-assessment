import { test, expect } from '@playwright/test';
import { unlockSite } from '../utils/auth';
import { getSectionDefs, resolveSection, stabilizePage } from '../utils/sections';
import { appendResults } from '../utils/report';
import designTokens from '../config/design-tokens.json';

test.describe('Layout & spacing validation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await unlockSite(page);
    await stabilizePage(page);
  });

  test('page does not overflow viewport horizontally', async ({ page }) => {
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const viewportWidth = page.viewportSize()?.width ?? 1440;

    appendResults({
      observations: [
        `Viewport width: ${viewportWidth}px, Page scrollWidth: ${scrollWidth}px`,
      ],
    });

    expect
      .soft(scrollWidth <= viewportWidth, `Horizontal overflow: scrollWidth ${scrollWidth}px > viewport ${viewportWidth}px`)
      .toBeTruthy();
  });

  test('header is present and spans full viewport width', async ({ page }) => {
    const header = page.locator('header.faic-header, header#faic-header').first();
    const count = await header.count();
    test.skip(!count, 'Header not found');

    const box = await header.boundingBox();
    if (!box) return;

    const viewportWidth = page.viewportSize()?.width ?? 1440;

    appendResults({
      observations: [
        `Header width: ${Math.round(box.width)}px`,
      ],
    });

    expect.soft(Math.abs(box.width - viewportWidth) <= 10, `Header width ${Math.round(box.width)}px ≠ viewport width ${viewportWidth}px`).toBeTruthy();
    expect.soft(box.y <= 5, `Header should be at top of page, found y=${box.y}`).toBeTruthy();
  });

  for (const def of getSectionDefs().filter((s) => s.name !== 'header' && s.name !== 'footer')) {
    test(`${def.name} — inner container ≤ ${designTokens.layout.contentMaxWidthPx}px`, async ({ page }) => {
      const section = await resolveSection(page, def);
      test.skip(!section, `Section "${def.name}" not found`);
      if (!section) return;

      const container = section.locator('> .container, > * > .container').first();
      const hasContainer = (await container.count()) > 0;

      if (!hasContainer) {
        test.skip(true, `${def.name} has no inner .container — full-width by design`);
        return;
      }

      const box = await container.boundingBox();
      if (!box) return;

      const maxAllowed = designTokens.layout.contentMaxWidthPx;
      const ok = box.width <= maxAllowed;

      appendResults({
        observations: [
          `${def.name} .container width: ${Math.round(box.width)}px (design max: ${maxAllowed}px)`,
        ],
      });

      expect.soft(ok, `${def.name} container width ${Math.round(box.width)}px exceeds max ${maxAllowed}px`).toBeTruthy();
    });
  }

  test('footer spans full width and is at the bottom of the page', async ({ page }) => {
    const footer = page.locator('footer.faic-footer').first();
    const count = await footer.count();
    test.skip(!count, 'Footer not found');

    const box = await footer.boundingBox();
    if (!box) return;

    const viewportWidth = page.viewportSize()?.width ?? 1440;

    appendResults({
      observations: [
        `Footer width: ${Math.round(box.width)}px`,
      ],
    });

    expect.soft(Math.abs(box.width - viewportWidth) <= 10, `Footer width ${Math.round(box.width)}px ≠ viewport width`).toBeTruthy();
  });

  test('all FAIC sections have reasonable vertical height (> 100px)', async ({ page }) => {
    const allSections = page.locator('section[class*="faic"], section[id]');
    const count = await allSections.count();

    const shortSections: string[] = [];
    for (let i = 0; i < count; i++) {
      const section = allSections.nth(i);
      const box = await section.boundingBox();
      if (!box) continue;
      const id = await section.getAttribute('id') || await section.getAttribute('class') || `section-${i}`;
      if (box.height < 100) {
        shortSections.push(`${id}: ${Math.round(box.height)}px`);
      }
    }

    appendResults({
      observations: shortSections.length
        ? [`Sections with height < 100px: ${shortSections.join(', ')}`]
        : [`All ${count} detected sections have height ≥ 100px`],
    });

    expect.soft(shortSections.length === 0, `Found ${shortSections.length} sections with tiny height`).toBeTruthy();
  });

  test('spacing between hero and first content section is non-negative', async ({ page }) => {
    const hero = page.locator('section.hero-section, section#banner').first();
    const nextSection = page.locator('section.why-choose--section, section#why-choose').first();

    const heroCount = await hero.count();
    const nextCount = await nextSection.count();
    test.skip(!heroCount || !nextCount, 'Hero or why-choose section not found');

    const heroBox = await hero.boundingBox();
    const nextBox = await nextSection.boundingBox();
    if (!heroBox || !nextBox) return;

    const gap = nextBox.y - (heroBox.y + heroBox.height);

    appendResults({
      observations: [
        `Gap between hero and why-choose: ${Math.round(gap)}px`,
      ],
    });

    expect.soft(gap >= -10, `Sections overlap: gap=${Math.round(gap)}px`).toBeTruthy();
    expect.soft(gap <= 200, `Unexpectedly large gap between hero and why-choose: ${Math.round(gap)}px`).toBeTruthy();
  });
});
