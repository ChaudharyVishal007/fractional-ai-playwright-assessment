import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Central configuration for UI/Design Validation automation suite.
 * Target: Fractional AI Consultant Landing Page (1920x1080 Desktop Viewport).
 * NOTE: 1920px matches the Figma design canvas width, minimising scaling
 * distortion when comparing Figma API exports against browser screenshots.
 */
export default defineConfig({
  testDir: './tests',
  globalSetup: require.resolve('./global-setup'),
  timeout: 90_000,
  expect: {
    timeout: 15_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.05 },
  },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html-report', open: 'never' }],
    ['json', { outputFile: 'reports/results.json' }],
  ],
  use: {
    baseURL: process.env.TARGET_URL || 'https://qapractical1.sitepreviews.dev/',
    httpCredentials: {
      username: process.env.POPUP_USER || 'iamdev',
      password: process.env.POPUP_PASS || 'letmein',
    },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    viewport: { width: 1920, height: 1080 },
    ignoreHTTPSErrors: true,
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
      },
    },
  ],
  outputDir: 'reports/test-results',
});
