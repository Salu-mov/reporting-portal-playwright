import { defineConfig, devices } from '@playwright/test';
import { env } from './src/config/env';

const isCI = !!process.env.CI;
const allBrowsers = !!process.env.ALL_BROWSERS;
const uiTests = ['tests/ui/**/*.spec.ts', 'tests/regression/**/*.spec.ts'];

export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: isCI
    ? [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/junit.xml' }], ['github']]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: env.baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    testIdAttribute: 'data-testid',
  },
  projects: [
    // 1. Reset the system under test and create one signed-in session per persona.
    { name: 'setup', testMatch: 'tests/setup/**/*.setup.ts' },

    // 2. Contract tests straight against the REST API (no browser).
    { name: 'api', testMatch: 'tests/api/**/*.spec.ts', dependencies: ['setup'] },

    // 3. UI tests. Chromium always; Firefox and WebKit on demand / in CI.
    { name: 'chromium', testMatch: uiTests, use: { ...devices['Desktop Chrome'] }, dependencies: ['setup'] },
    ...(allBrowsers
      ? [
          { name: 'firefox', testMatch: uiTests, use: { ...devices['Desktop Firefox'] }, dependencies: ['setup'] },
          { name: 'webkit', testMatch: uiTests, use: { ...devices['Desktop Safari'] }, dependencies: ['setup'] },
        ]
      : []),

    // 4. Tests that change shared state (role permissions, new orders) run last, after every read-only test.
    {
      name: 'mutating',
      testMatch: 'tests/mutating/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['api', 'chromium'],
      fullyParallel: false,
      workers: 1, // one state-changing file at a time
    },
  ],
  webServer: {
    command: 'node app/server.js',
    url: `${env.baseURL}/health`,
    reuseExistingServer: !isCI,
    timeout: 30_000,
    env: { TEST_MODE: '1', PORT: String(env.port) },
  },
});
