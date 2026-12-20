import { defineConfig } from '@playwright/test';

const singleProcess = Boolean(process.env.PLAYWRIGHT_SINGLE_PROCESS);
export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  timeout: process.env.PLAYWRIGHT_FILE_RELAY ? 90000 : 45000,
  expect: { timeout: 15000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  // Single-process Chromium needs a fresh browser for each context. Separate
  // projects isolate those launches; standard CI uses the normal browser pool.
  projects: singleProcess ? [
    { name: 'lifecycle', grep: /initial city/ },
    { name: 'mobile', grep: /narrow screen/ },
    { name: 'outage', grep: /explicitly mocked connection loss/ },
    { name: 'closure', grep: /switching to lane closure/ },
    { name: 'live', grep: /real Jev browser driving integration/ },
  ] : undefined,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000',
    viewport: { width: 1440, height: 1000 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader-webgl',
        ...(singleProcess ? ['--single-process', '--in-process-gpu', '--no-zygote'] : [])],
    },
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : {
    command: 'npm run dev', url: 'http://127.0.0.1:3000', reuseExistingServer: true, timeout: 120000,
  },
});
