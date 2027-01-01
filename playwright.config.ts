import { defineConfig, devices } from "@playwright/test";

const external = process.env.BASE_URL;
const port = 3217;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: "list",
  use: { baseURL: external ?? `http://localhost:${port}` },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  // Runs against the production build: `npm run build` first.
  webServer: external
    ? undefined
    : { command: `npx next start -p ${port}`, env: { GEMINI_API_KEY: "" }, port, reuseExistingServer: false, timeout: 60_000 },
});
