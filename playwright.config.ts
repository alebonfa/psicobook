import { defineConfig, devices } from '@playwright/test'

// Roda no modo demonstração (sem Supabase): os dados ficam no navegador de teste.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:3100',
    timezoneId: 'America/Sao_Paulo',
    locale: 'pt-BR',
    launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
    { name: 'celular', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
  ],
  webServer: {
    command: 'npx next dev -p 3100',
    env: { NEXT_PUBLIC_DEMO: '1', NEXT_TELEMETRY_DISABLED: '1' },
    url: 'http://localhost:3100/agenda',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
