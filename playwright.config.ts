import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'testes',
  forbidOnly: true,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  timeout: process.env.CI ? 60_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  use: {
    baseURL: 'http://localhost:5189',
    channel: process.env.PLAYWRIGHT_CHANNEL || (process.env.CI ? undefined : 'msedge'),
    locale: 'pt-BR',
    launchOptions: {
      args: process.env.CI
        ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
        : ['--enable-unsafe-swiftshader'],
    },
  },
  projects: [
    { name: 'computador', use: { viewport: { width: 1366, height: 768 } } },
    { name: 'celular', use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:5189', reuseExistingServer: false },
})
