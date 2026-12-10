import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PLAYWRIGHT_PORT || 3100);
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${PORT}`;
const USE_EXTERNAL_SERVER = Boolean(process.env.PLAYWRIGHT_BASE_URL);

export default defineConfig({
    testDir: "./e2e/specs",
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 2 : 3,
    timeout: 35_000,
    expect: {
        timeout: 10_000,
    },
    reporter: process.env.CI
        ? [["github"], ["html", { open: "never", outputFolder: "playwright-report" }]]
        : [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],

    use: {
        baseURL: BASE_URL,
        locale: "es-PE",
        timezoneId: "America/Lima",
        trace: "on-first-retry",
        screenshot: "only-on-failure",
        video: "retain-on-failure",
        actionTimeout: 12_000,
        navigationTimeout: 20_000,
    },

    projects: [
        {
            name: "desktop-light",
            use: {
                ...devices["Desktop Chrome"],
                viewport: { width: 1440, height: 900 },
                colorScheme: "light",
            },
        },
        {
            name: "desktop-dark",
            use: {
                ...devices["Desktop Chrome"],
                viewport: { width: 1440, height: 900 },
                colorScheme: "dark",
            },
        },
        {
            name: "mobile-light",
            use: {
                ...devices["Pixel 7"],
                viewport: { width: 390, height: 844 },
                colorScheme: "light",
            },
        },
    ],

    webServer: USE_EXTERNAL_SERVER
        ? undefined
        : {
              command: `npx next start -H 127.0.0.1 -p ${PORT}`,
              url: `${BASE_URL}/api/health`,
              reuseExistingServer: !process.env.CI,
              timeout: 60_000,
          },
});
