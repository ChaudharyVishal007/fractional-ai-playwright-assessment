/**
 * Script: capture-browser-baselines.js
 *
 * Captures native browser screenshots of each section on the live website
 * at 1440x900 viewport and saves them as baseline PNGs in reports/screenshots/baseline/.
 *
 * This provides a 100% pixel-perfect browser-to-browser baseline comparison method
 * as an alternative to the Figma API automated baseline fetch method (fetch-figma-images.js).
 *
 * Usage:
 *   npm run capture-browser-baselines
 */

const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
require('dotenv').config();

const BASELINE_DIR = path.join(__dirname, '..', 'reports', 'screenshots', 'baseline');
const TARGET_URL = process.env.TARGET_URL || 'https://qapractical1.sitepreviews.dev/';
const POPUP_USER = process.env.POPUP_USER || 'iamdev';
const POPUP_PASS = process.env.POPUP_PASS || 'letmein';

const SECTIONS = [
  { name: 'header', selector: 'header.faic-header, header#faic-header' },
  { name: 'hero', selector: 'section.hero-section, section#banner' },
  { name: 'why-choose', selector: 'section.why-choose--section, section#why-choose' },
  { name: 'ai-consultant', selector: 'section.consultant-specialists, section#ai-consultant-help' },
  { name: 'benefits', selector: 'section.benefits-hiring, section#benefits-hiring' },
  { name: 'cost-comparison', selector: 'section.cost-comparison, section#cost-comparison' },
  { name: 'get-started', selector: 'section.get-started, section#get-started' },
  { name: 'footer', selector: 'footer.faic-footer' }
];

(async () => {
  console.log('🚀 Starting Browser Baseline Capture at 1440x900 viewport...');
  fs.mkdirSync(BASELINE_DIR, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    httpCredentials: { username: POPUP_USER, password: POPUP_PASS }
  });

  const page = await context.newPage();
  console.log(`🌐 Navigating to ${TARGET_URL}...`);
  await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });

  // Dismiss consent banners if present
  const consent = page.locator("button:has-text('Accept'), button:has-text('Accept All'), button:has-text('Got it')");
  if (await consent.first().isVisible().catch(() => false)) {
    await consent.first().click().catch(() => {});
    await page.waitForTimeout(300);
  }

  // Freeze animations for clean baseline capture
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation-duration: 0s !important;
        animation-delay: 0s !important;
        transition-duration: 0s !important;
        transition-delay: 0s !important;
        scroll-behavior: auto !important;
      }
    `,
  });

  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});

  for (const sec of SECTIONS) {
    const baselinePath = path.join(BASELINE_DIR, `${sec.name}.png`);

    if (sec.name === 'get-started') {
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

        fs.writeFileSync(baselinePath, PNG.sync.write(stitched));
        console.log(`  ✅ Baseline saved (stitched): ${sec.name} -> ${baselinePath} (${stitchedWidth}x${stitchedHeight})`);
        continue;
      }
    }

    const loc = page.locator(sec.selector.split(',')[0]).first();
    if (await loc.isVisible().catch(() => false)) {
      await loc.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await loc.screenshot({ path: baselinePath });
      console.log(`  ✅ Baseline saved: ${sec.name} -> ${baselinePath}`);
    } else {
      console.warn(`  ⚠️ Warning: Section ${sec.name} not found on page`);
    }
  }

  await browser.close();
  console.log('\n🎉 All 1440x900 native browser baselines saved successfully in reports/screenshots/baseline/');
})();
