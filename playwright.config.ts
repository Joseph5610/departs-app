import { defineConfig, devices } from '@playwright/test';

/** A Chromium other than the one this Playwright version downloads, e.g. a cloud image's; it ships no matching ffmpeg, so no video. */
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60000,
  expect: {
    timeout: 10000,
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:8788',
    /* The first city shown depends on the viewer's country, so it must not be the machine's. */
    timezoneId: 'Europe/Prague',

    trace: 'on-first-retry',

    testIdAttribute: 'data-testid',

    screenshot: 'only-on-failure',

    video: chromiumPath ? 'off' : 'retain-on-failure',
  },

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

  webServer: {
    command: 'npm run build && npx wrangler pages dev dist',
    // Turnstile's always-passing test key, so the feedback form renders its widget (stubbed in the spec).
    env: { VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' },
    url: 'http://localhost:8788',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
