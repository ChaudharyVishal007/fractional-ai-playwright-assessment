import { Page, Locator } from '@playwright/test';
import designTokens from '../config/design-tokens.json';

const POST_CONSENT_SETTLE_MS = 300;
const POST_STABILIZE_SETTLE_MS = 500;

export interface SectionDef {
  name: string;
  selector: string;
}

export function getSectionDefs(): SectionDef[] {
  return designTokens.sections;
}

/**
 * Resolves a section definition to its live Playwright Locator.
 */
export async function resolveSection(page: Page, def: SectionDef): Promise<Locator | null> {
  const candidates = def.selector.split(',').map((s) => s.trim());
  for (const candidate of candidates) {
    try {
      const loc = page.locator(candidate).first();
      const count = await loc.count();
      if (count > 0) {
        const visible = await loc.isVisible().catch(() => false);
        if (visible) return loc;
      }
    } catch {
      // Skip invalid selectors
    }
  }
  return null;
}

/**
 * Handles page stabilization prior to screenshot capture by disabling CSS animations,
 * dismissing consent banners, and waiting for web font rendering.
 */
export async function stabilizePage(page: Page): Promise<void> {
  await page.waitForLoadState('domcontentloaded');

  const consent = page.locator(
    "button:has-text('Accept'), button:has-text('Accept All'), button:has-text('Got it'), button:has-text('OK')"
  );
  if (await consent.first().isVisible().catch(() => false)) {
    await consent.first().click().catch(() => {});
    await page.waitForTimeout(POST_CONSENT_SETTLE_MS);
  }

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
  await page.waitForTimeout(POST_STABILIZE_SETTLE_MS);
}
