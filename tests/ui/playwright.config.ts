import { defineConfig } from '@playwright/test';

import { baseUrl } from './server';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  // The tests share one instance and change its data, so they run in turn.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  reporter: [['list']],
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  use: {
    baseURL: baseUrl,
    channel: 'chrome',
    viewport: { width: 1366, height: 900 },
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
});
