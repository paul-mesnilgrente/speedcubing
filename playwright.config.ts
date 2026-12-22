import { defineConfig, devices } from '@playwright/test';

/** Layout checks in the engines of Chrome, Firefox and Safari. They run on the built site. */
const PHONE = { width: 384, height: 700 };
const COMPUTER = { width: 1280, height: 800 };

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 120_000,
  use: { baseURL: 'http://localhost:4173/speedcubing/', serviceWorkers: 'block', locale: 'fr-FR' },
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173/speedcubing/', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'chrome-phone', use: { ...devices['Pixel 7'], viewport: PHONE } },
    // Playwright has no phone mode for Firefox: a narrow window uses the same layout engine.
    { name: 'firefox-phone', use: { ...devices['Desktop Firefox'], viewport: PHONE } },
    { name: 'safari-phone', use: { ...devices['iPhone 13'] } },
    { name: 'chrome-computer', use: { ...devices['Desktop Chrome'], viewport: COMPUTER } },
    { name: 'firefox-computer', use: { ...devices['Desktop Firefox'], viewport: COMPUTER } },
    { name: 'safari-computer', use: { ...devices['Desktop Safari'], viewport: COMPUTER } },
  ],
});
