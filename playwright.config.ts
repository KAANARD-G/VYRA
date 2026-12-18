import { defineConfig, devices } from "@playwright/test";

const enIntegrationContinue = process.env.CI !== undefined && process.env.CI !== "";

/**
 * Tests de bout en bout : on lance la version construite (npm run build) dans un vrai navigateur.
 * - En local : Chromium seul. Si ton Chromium est ailleurs, donne son chemin dans VYRA_CHROMIUM.
 * - Dans GitHub Actions (CI) : Chromium, Firefox et WebKit (le moteur de Safari).
 */
const cheminChromium = process.env.VYRA_CHROMIUM;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: enIntegrationContinue,
  retries: 0,
  reporter: enIntegrationContinue ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "off",
  },
  webServer: {
    command: "npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !enIntegrationContinue,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(cheminChromium === undefined ? {} : { launchOptions: { executablePath: cheminChromium } }),
      },
    },
    ...(enIntegrationContinue
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
        ]
      : []),
  ],
});
