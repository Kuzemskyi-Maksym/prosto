// Takes the README and Devpost screenshots from a running site:
//   BASE_URL=https://... node scripts/screenshots.ts
import { mkdirSync } from "node:fs";
import { chromium, devices, type Page } from "@playwright/test";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const out = "docs/screenshots";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();

async function shot(name: string, query: string, act: (p: Page) => Promise<unknown>) {
  const context = await browser.newContext({ ...devices["Pixel 7"], serviceWorkers: "block" });
  const page = await context.newPage();
  await page.goto(`${base}/${query}`, { waitUntil: "networkidle" });
  await act(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/${name}.png` });
  await context.close();
}

await Promise.all([
  shot("1-home", "?lang=en", async () => {}),
  shot("2-checklist", "?lang=en", async (p) => {
    await p.getByTestId("sample-heating").click();
    await p.evaluate(() => document.querySelector("[data-testid=steps] li:nth-child(2)")!.scrollIntoView());
  }),
  shot("3-source", "?lang=en", async (p) => {
    await p.getByTestId("sample-heating").click();
    await p.getByRole("button", { name: "1 847,36 грн" }).click();
  }),
  shot("4-scam", "?lang=en", (p) => p.getByTestId("sample-scam").click()),
  shot("5-ukrainian-large-contrast", "?lang=uk", async (p) => {
    await p.getByRole("button", { name: "Великий шрифт" }).click();
    await p.getByRole("button", { name: "Контраст" }).click();
    await p.getByTestId("sample-heating").click();
  }),
]);
await browser.close();
