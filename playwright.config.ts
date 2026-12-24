import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 15_000,
  snapshotPathTemplate: 'e2e/goruntu/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.005 } },
  use: { actionTimeout: 4_000, baseURL: 'http://localhost:4301', viewport: { width: 1280, height: 800 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' },
  webServer: { command: 'npx vite preview --port 4301 --strictPort', port: 4301, reuseExistingServer: false },
});
