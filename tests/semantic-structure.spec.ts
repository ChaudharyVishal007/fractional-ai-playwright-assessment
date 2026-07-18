import { test, expect } from '@playwright/test';
import { unlockSite } from '../utils/auth';
import { getSectionDefs, resolveSection, stabilizePage } from '../utils/sections';
import { getHeadingSequence, validateHeadingHierarchy } from '../utils/styleExtractor';
import { appendResults } from '../utils/report';
import designTokens from '../config/design-tokens.json';

test.describe('Semantic tag / heading hierarchy validation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await unlockSite(page);
    await stabilizePage(page);
  });

  test('page-wide heading hierarchy validation', async ({ page }) => {
    const tags = await getHeadingSequence(page);
    const { valid, issues } = validateHeadingHierarchy(tags);

    const summary = tags.reduce<Record<string, number>>((acc, t) => {
      acc[t] = (acc[t] || 0) + 1;
      return acc;
    }, {});

    const countStr = Object.entries(summary)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([tag, n]) => `${tag.toUpperCase()}×${n}`)
      .join(', ');

    appendResults({
      observations: [
        `Page heading count: ${tags.length} total (${countStr})`,
        ...(issues.length
          ? issues.map((i) => `Hierarchy finding: ${i}`)
          : ['Heading hierarchy is valid']),
      ],
      semantic: [
        {
          section: 'full-page',
          design: 'H1 → H2 → H3 hierarchy',
          actual: issues.length ? issues.join('; ') : `Valid (${countStr})`,
          result: valid ? 'PASS' : 'FAIL',
        },
      ],
    });

    expect.soft(valid, `Heading hierarchy issues: ${issues.join('; ')}`).toBeTruthy();
  });

  test('page has exactly one H1', async ({ page }) => {
    const h1Count = await page.locator('h1').count();

    appendResults({
      semantic: [
        {
          section: 'full-page',
          design: 'Single H1 element',
          actual: `${h1Count} H1 element(s)`,
          result: h1Count === 1 ? 'PASS' : 'FAIL',
        },
      ],
    });

    expect.soft(h1Count === 1, `Expected exactly 1 H1, found ${h1Count}`).toBeTruthy();
  });

  test('H1 text relevance check', async ({ page }) => {
    const h1 = page.locator('h1').first();
    const count = await h1.count();
    test.skip(!count, 'No H1 found');

    const text = (await h1.textContent() || '').trim();
    const isRelevant = /fractional|ai|consultant|specialist/i.test(text);

    appendResults({
      observations: [`H1 text: "${text.substring(0, 120)}"`],
    });

    expect.soft(isRelevant, `H1 text relevance: "${text.substring(0, 80)}"`).toBeTruthy();
  });

  for (const [sectionName, expectedTag] of Object.entries(designTokens.semanticStructure)) {
    test(`"${sectionName}" section uses expected heading tag (${expectedTag.toUpperCase()})`, async ({ page }) => {
      const def = getSectionDefs().find((s) => s.name === sectionName) || {
        name: sectionName,
        selector: `[data-section='${sectionName}']`,
      };
      const section = await resolveSection(page, def);
      test.skip(!section, `Section "${sectionName}" not found on page`);
      if (!section) return;

      const tags = await getHeadingSequence(section);
      const actualTag = tags[0] || 'none';
      const result: 'PASS' | 'FAIL' = actualTag === expectedTag ? 'PASS' : 'FAIL';

      appendResults({
        semantic: [
          {
            section: sectionName,
            design: expectedTag.toUpperCase(),
            actual: actualTag.toUpperCase(),
            result,
          },
        ],
      });

      expect
        .soft(
          actualTag,
          `${sectionName}: expected first heading ${expectedTag.toUpperCase()}, got ${actualTag.toUpperCase()}`
        )
        .toBe(expectedTag);
    });
  }

  test('get-started section heading structure check', async ({ page }) => {
    const getStarted = page.locator('section.get-started, section#get-started').first();
    const count = await getStarted.count();
    test.skip(!count, 'get-started section not found');

    const tags = await getHeadingSequence(getStarted);
    const hasH5 = tags.includes('h5');
    const hasH4Instead = tags.includes('h4');

    appendResults({
      observations: [
        `get-started section heading sequence: ${tags.map((t) => t.toUpperCase()).join(' → ')}`,
      ],
      semantic: [
        {
          section: 'get-started (items)',
          design: 'H3 / H4',
          actual: hasH5 ? 'H5 (skips levels)' : tags.slice(1).map((t) => t.toUpperCase()).join(', ') || 'none',
          result: hasH5 ? 'FAIL' : 'PASS',
        },
      ],
    });

    expect.soft(!hasH5 || hasH4Instead, 'get-started section uses H5 after H2').toBeTruthy();
  });
});
