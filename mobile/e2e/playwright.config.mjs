// Browser QA run of the app. Start the app first: `npx expo start --web --port 8091` in mobile/.
// Then from mobile/e2e: `npx playwright test` (all areas) or `npx playwright test specs/medicines`.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './specs',
  testMatch: /.*\.spec\.mjs$/,
  // Each spec file walks one area start to finish on its own fresh account
  fullyParallel: false,
  workers: Number(process.env.E2E_WORKERS || 4),
  timeout: 15 * 60_000,
  expect: { timeout: 8_000 },
  retries: 0,
  reporter: [['list']],
  outputDir: './test-output',
  use: {
    baseURL: process.env.E2E_URL || 'http://localhost:8091',
    // Edge is used because the bundled headless shell cannot start on this Windows machine.
    // Set PW_CHANNEL=chromium (or empty) on machines where it can.
    channel: process.env.PW_CHANNEL ?? 'msedge',
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: false,
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    actionTimeout: 10_000,
    navigationTimeout: 180_000,
  },
});
