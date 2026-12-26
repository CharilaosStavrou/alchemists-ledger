import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

/** Some machines ship their own Chromium. Use it when it is there. */
const ownChromium = '/opt/pw-browsers/chromium'

export default defineConfig({
  testDir: 'tests/e2e',
  // The full loop is played in real time, at the speed of a person.
  timeout: 15 * 60_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    actionTimeout: 30_000,
    viewport: { width: 1000, height: 600 },
    launchOptions: {
      ...(existsSync(ownChromium) ? { executablePath: ownChromium } : {}),
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 120_000 },
})
