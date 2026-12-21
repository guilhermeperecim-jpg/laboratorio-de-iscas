import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'testes',
  forbidOnly: true,
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:5189',
    channel: process.env.PLAYWRIGHT_CHANNEL || (process.env.CI ? undefined : 'msedge'),
    locale: 'pt-BR',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'computador', use: { viewport: { width: 1366, height: 768 } } },
    { name: 'celular', use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:5189', reuseExistingServer: false },
})
