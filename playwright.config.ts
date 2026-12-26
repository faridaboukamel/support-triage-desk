import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  workers: 1, // the tests share one database
  use: {
    baseURL: 'http://127.0.0.1:3100',
    // Set CHROMIUM_PATH to use a browser that is already installed.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: 'npm run build && npm run seed && npm start',
    url: 'http://127.0.0.1:3100/api/meta',
    // An empty key keeps the browser tests in demo mode, whatever is in .env.
    env: { PORT: '3100', DATABASE_PATH: 'test-results-e2e.db', ANTHROPIC_API_KEY: '' },
    reuseExistingServer: false,
  },
})
