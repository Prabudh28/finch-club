import { defineConfig, devices } from '@playwright/test';

// Runs against the built static site in offline demo mode (no Supabase needed).
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:4300', trace: 'retain-on-failure' },
  webServer: {
    command: 'python3 -m http.server 4300 --directory site',
    port: 4300,
    reuseExistingServer: true,
  },
  projects: [
    {
      name: 'mobile-chrome',
      use: {
        ...devices['Pixel 7'],
        ...(process.env.CHROME_PATH
          ? { launchOptions: { executablePath: process.env.CHROME_PATH } }
          : {}),
      },
    },
  ],
});
