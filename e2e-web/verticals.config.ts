import { defineConfig } from '@playwright/test';

/**
 * Hermetic vertical flows (verticals-*.spec.ts): the Expo web export built against fake API hosts (*.mock.test), every API answer served by Playwright routes.
 * No backend, no database, no credentials. Build: EXPO_PUBLIC_{CLINIC,PHARMACY,LAB}_API=http://<p>.mock.test/api/v1 EXPO_PUBLIC_{RADIOLOGY,DENTAL}_API=http://<p>.mock.test/v1
 * npx expo export --platform web --output-dir $WEB_DIR. Screenshots (EN and AR per screen) land in SHOTS_DIR (default ../Docs/screenshots/verticals).
 */
const executablePath = process.env.CHROMIUM_PATH ?? `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const port = Number(process.env.PORT ?? 8093);
export default defineConfig({
  testDir: '.', testMatch: /verticals-.*\.spec\.ts/, timeout: 60_000, expect: { timeout: 15_000 }, workers: 1, fullyParallel: false, retries: 0,
  reporter: [['list']], outputDir: './test-results/verticals',
  webServer: { command: `node serve.mjs ${process.env.WEB_DIR ?? '/private/tmp/claude-501/kiorly-web-mock'} ${port}`, port, reuseExistingServer: true },
  use: { baseURL: `http://localhost:${port}`, viewport: { width: 390, height: 844 }, locale: 'en-US', launchOptions: { executablePath } },
});
