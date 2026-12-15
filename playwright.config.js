const { defineConfig } = require('@playwright/test');
const { ENV_NAME, BASE_URL } = require('./config/environments');

console.log(`>>> Running against ${ENV_NAME}: ${BASE_URL}`);

module.exports = defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  retries: 0,            // POC: no retries so failures are reported straight away
  workers: process.env.CI ? 4 : undefined,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'results/results.json' }],
  ],
  use: {
    baseURL: BASE_URL,
    headless: true,
    viewport: { width: 1366, height: 800 },
    actionTimeout: 10_000,
    screenshot: 'only-on-failure',
        trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});

