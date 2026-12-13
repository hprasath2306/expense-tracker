import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  workers: 2,
  timeout: 40000,
  expect: { timeout: 5500 },
  webServer: {
    command: 'pnpm preview --host 127.0.0.1 --port 4329 --strictPort',
    url: 'http://127.0.0.1:4329',
  },
  use: {
    baseURL: 'http://127.0.0.1:4329',
    browserName: process.env.PW_WEBKIT ? 'webkit' : 'chromium',
    channel: process.env.PW_WEBKIT ? undefined : process.env.PW_CHANNEL,
    viewport: { width: 375, height: 740 },
    isMobile: true,
    hasTouch: true,
  },
});
