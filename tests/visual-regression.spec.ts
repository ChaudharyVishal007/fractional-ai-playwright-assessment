import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import { PNG } from 'pngjs';
import { unlockSite } from '../utils/auth';
import { getSectionDefs, resolveSection, stabilizePage } from '../utils/sections';
import { compareImages } from '../utils/imageDiff';
import { appendResults } from '../utils/report';

const BASELINE_DIR = path.join(__dirname, '..', 'reports', 'screenshots', 'baseline');
const ACTUAL_DIR   = path.join(__dirname, '..', 'reports', 'screenshots', 'actual');
const DIFF_DIR     = path.join(__dirname, '..', 'reports', 'screenshots', 'diff');

test.beforeAll(() => {
  [BASELINE_DIR, ACTUAL_DIR, DIFF_DIR].forEach((d) => fs.mkdirSync(d, { recursive: true }));
});

test.describe('Section-wise visual regression', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await unlockSite(page);
    await stabilizePage(page);
  });

  for (const def of getSectionDefs()) {
    test(`${def.name} section matches baseline`, async ({ page }) => {
      const section = await resolveSection(page, def);

      if (!section && def.name !== 'get-started') {
        appendResults({
          observations: [`Section "${def.name}" not found on page (selector: ${def.selector})`],
        });
        test.skip(true, `Section "${def.name}" not found on page (selector: ${def.selector})`);
        return;
      }

      const actualPath   = path.join(ACTUAL_DIR,   `${def.name}.png`);
      const baselinePath = path.join(BASELINE_DIR, `${def.name}.png`);
      const diffPath     = path.join(DIFF_DIR,     `${def.name}.png`);

      if (def.name === 'get-started') {
        const s1 = page.locator('section.get-started').first();
        const s2 = page.locator('section.hire-ai').first();
        if (await s1.isVisible().catch(() => false) && await s2.isVisible().catch(() => false)) {
          await s1.scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
          const buf1 = await s1.screenshot();
          await s2.scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
          const buf2 = await s2.screenshot();

          const img1 = PNG.sync.read(buf1);
          const img2 = PNG.sync.read(buf2);
          const stitchedWidth = Math.max(img1.width, img2.width);
          const stitchedHeight = img1.height + img2.height;
          const stitched = new PNG({ width: stitchedWidth, height: stitchedHeight });

          PNG.bitblt(img1, stitched, 0, 0, img1.width, img1.height, 0, 0);
          PNG.bitblt(img2, stitched, 0, 0, img2.width, img2.height, 0, img1.height);

          fs.writeFileSync(actualPath, PNG.sync.write(stitched));
        } else if (section) {
          await section.scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
          await section.screenshot({ path: actualPath });
        }
      } else if (section) {
        await section.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await section.screenshot({ path: actualPath });
      }

      const result = compareImages(def.name, baselinePath, actualPath, diffPath);

      appendResults({
        visual: [
          {
            section: def.name,
            match: result.match,
            diffRatio: Number((result.diffRatio * 100).toFixed(2)),
            notes: result.notes || 'Within tolerance',
            baseline: path.relative(path.join(__dirname, '..'), baselinePath),
            actual:   path.relative(path.join(__dirname, '..'), actualPath),
            diff:     result.diffPath ? path.relative(path.join(__dirname, '..'), result.diffPath) : '',
          },
        ],
      });

      expect
        .soft(result.match, `${def.name}: ${result.reason || 'pixel diff exceeds threshold'}`)
        .toBeTruthy();
    });
  }

  test('full page screenshot capture', async ({ page }) => {
    const fullPagePath = path.join(ACTUAL_DIR, 'full-page.png');
    await page.screenshot({ path: fullPagePath, fullPage: true });

    appendResults({
      observations: [`Full-page screenshot captured: ${fullPagePath}`],
    });

    expect(fs.existsSync(fullPagePath)).toBeTruthy();
  });
});
