import { Page } from '@playwright/test';

/**
 * Handles HTTP Basic Authentication and in-page authentication modals.
 * Default credentials match the assignment specification (.env.example).
 * In production, these would be injected exclusively via CI secrets.
 */
export async function unlockSite(page: Page): Promise<void> {
  const user = process.env.POPUP_USER || 'iamdev';
  const pass = process.env.POPUP_PASS || 'letmein';
  const targetUrl = process.env.TARGET_URL || 'https://qapractical1.sitepreviews.dev/';

  const url = new URL(targetUrl);
  url.username = user;
  url.password = pass;

  const currentUrl = page.url();
  if (!currentUrl || currentUrl === 'about:blank') {
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  } else {
    const title = await page.title().catch(() => '');
    if (title.toLowerCase().includes('401') || title.toLowerCase().includes('unauthorized') || title === '') {
      await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
    }
  }

  const passwordField = page.locator("input[type='password']");
  const hasModal = await passwordField.first().isVisible().catch(() => false);

  if (hasModal) {
    const usernameField = page.locator(
      "input[type='text'][name*='user' i], input[name*='user' i], input[id*='user' i]"
    );
    if (await usernameField.first().isVisible().catch(() => false)) {
      await usernameField.first().fill(user);
    }
    await passwordField.first().fill(pass);

    const submitButton = page.locator(
      "button[type='submit'], button:has-text('Login'), button:has-text('Enter'), button:has-text('Submit')"
    );
    if (await submitButton.first().isVisible().catch(() => false)) {
      await submitButton.first().click();
    } else {
      await passwordField.first().press('Enter');
    }
    await page.waitForLoadState('networkidle');
  }
}
