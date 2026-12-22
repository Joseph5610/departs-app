import { defineConfig, devices } from '@playwright/test';

/** A Chromium other than the one this Playwright version downloads, e.g. a cloud image's; it ships no matching ffmpeg, so no video. */
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60000,
  expect: {
    timeout: 10000,
  },
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Run tests in parallel with 2 workers on CI. */
  workers: process.env.CI ? 2 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: 'http://localhost:8788',
    /* The first city shown depends on the viewer's country, so it must not be the machine's. */
    timezoneId: 'Europe/Prague',

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',

    /* Use data-testid for stable locators */
    testIdAttribute: 'data-testid',

    /* Capture screenshot on failure */
    screenshot: 'only-on-failure',

    /* Record video on failure */
    video: chromiumPath ? 'off' : 'retain-on-failure',
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          executablePath: chromiumPath,
          args: process.env.CI
            ? ['--disable-dev-shm-usage', '--no-sandbox', '--disable-gpu']
            : [],
        },
      },
    },
  ],

  /* Run local dev server before starting the tests */
  webServer: {
    command: 'npm run build && npx wrangler pages dev dist',
    // Turnstile's always-passing test key, so the feedback form renders its widget (stubbed in the spec).
    env: { VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' },
    url: 'http://localhost:8788',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
