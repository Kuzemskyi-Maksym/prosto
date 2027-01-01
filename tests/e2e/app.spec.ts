import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { finalize } from "../../src/lib/finalize";
import { SAMPLES } from "../../src/lib/samples";

// The model is replaced here; everything else, including file reading, is real.
const heating = SAMPLES.find((s) => s.id === "heating")!;
type Sent = { lang: "uk" | "en"; text?: string; images?: { mimeType: string; data: string }[] };

async function fakeModel(page: Page): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route("**/api/explain", async (route) => {
    const body = route.request().postDataJSON() as Sent;
    sent.push(body);
    await route.fulfill({ json: finalize(heating.drafts[body.lang], heating.text, body.lang) });
  });
  return sent;
}

test.use({ serviceWorkers: "block" });

test("a sample opens in one tap and shows a checklist with quoted facts", async ({ page }) => {
  await page.goto("/?lang=uk");
  await page.getByTestId("sample-heating").click();
  const steps = page.getByTestId("steps").locator("li");
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(2)).toContainText("1 847,36 грн");
  await expect(steps.nth(2)).toContainText("до 25.01.2027 включно");
  await expect(page.getByTestId("scam-banner")).toHaveCount(0);

  await steps.nth(2).getByRole("button", { name: "1 847,36 грн" }).click();
  const active = page.getByTestId("letter").locator("[data-active]");
  await expect(active).toHaveText("1 847,36 грн");
  await expect(active).toBeInViewport();
});

test("the scam sample shows the red banner and none of the message's demands", async ({ page }) => {
  await page.goto("/?lang=uk");
  await page.getByTestId("sample-scam").click();
  await expect(page.getByTestId("scam-banner")).toContainText("Схоже на шахрайство");
  await expect(page.getByTestId("steps")).toContainText("Не називайте нікому коди");
  await expect(page.getByTestId("contacts")).toHaveCount(0);
});

test("a photo is shrunk, sent and explained", async ({ page }) => {
  const sent = await fakeModel(page);
  await page.goto("/?lang=uk");
  await page.getByTestId("file").setInputFiles("public/samples/heating.png");
  await expect(page.getByTestId("steps")).toContainText("до 25.01.2027");
  await expect(page.getByText("Текст прочитано з фото")).toBeVisible();
  expect(sent[0]!.images![0]!.mimeType).toBe("image/jpeg");
  expect(sent[0]!.images![0]!.data.startsWith("/9j/")).toBe(true);
});

test("a PDF with text is read on the device", async ({ page, browser }) => {
  const maker = await browser.newPage();
  await maker.setContent(`<pre style="white-space:pre-wrap">${heating.text}</pre>`);
  const pdf = await maker.pdf();
  await maker.close();
  const sent = await fakeModel(page);
  await page.goto("/?lang=uk");
  await page.getByTestId("file").setInputFiles({ name: "letter.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(page.getByTestId("steps")).toBeVisible();
  expect(sent[0]!.text).toContain("1 847,36 грн");
});

test("a scanned PDF is sent as pictures", async ({ page, browser, baseURL }) => {
  const maker = await browser.newPage();
  await maker.goto(`${baseURL}/samples/heating.png`);
  const pdf = await maker.pdf();
  await maker.close();
  const sent = await fakeModel(page);
  await page.goto("/?lang=uk");
  await page.getByTestId("file").setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(page.getByTestId("steps")).toBeVisible();
  expect(sent[0]!.images!.length).toBeGreaterThan(0);
});

test("unreadable files get a clear message", async ({ page }) => {
  await page.goto("/?lang=uk");
  await page.getByTestId("file").setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await expect(page.getByTestId("error")).toContainText("Не можу відкрити цей файл");
  await page.getByTestId("file").setInputFiles({ name: "a.heic", mimeType: "image/heic", buffer: Buffer.from("nope") });
  await expect(page.getByTestId("error")).toContainText("Не можу відкрити цей файл");
});

test("pasted scam text is flagged even when the model is unavailable", async ({ page }) => {
  await page.route("**/api/explain", (route) => route.abort());
  await page.goto("/?lang=uk");
  await page.getByRole("button", { name: "Вставити текст" }).click();
  await page.getByLabel("Текст листа").fill("Картка заблокована, терміново назвіть код з SMS");
  await page.getByRole("button", { name: "Пояснити" }).click();
  await expect(page.getByTestId("scam-banner")).toBeVisible();
  await expect(page.getByTestId("error")).toBeVisible();
});

test("language, size and contrast are remembered; the letter is not", async ({ page }) => {
  await page.goto("/?lang=uk");
  await page.getByRole("button", { name: "Великий шрифт" }).click();
  await page.getByRole("button", { name: "Контраст" }).click();
  await page.getByTestId("sample-heating").click();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByTestId("summary")).toContainText("25 January 2027");
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("data-large", "true");
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "true");
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie);
  expect(stored).not.toContain("847");
});

test("reads aloud and shares the explanation", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { spoken: string[]; shared: string };
    w.spoken = [];
    Object.defineProperty(speechSynthesis, "getVoices", { value: () => [{ lang: "uk-UA", name: "Test" }] });
    Object.defineProperty(speechSynthesis, "speak", { value: (u: SpeechSynthesisUtterance) => w.spoken.push(u.text) });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { constructor(public text: string) {} } });
    Object.defineProperty(navigator, "share", { value: async (d: ShareData) => { w.shared = d.text!; } });
  });
  await page.goto("/?lang=uk");
  await page.getByTestId("sample-heating").click();
  await page.getByRole("button", { name: "Прочитати вголос" }).click();
  await expect(page.getByRole("button", { name: "Зупинити" })).toBeVisible();
  const spoken = await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
  expect(spoken.join(" ")).toContain("до 25.01.2027 включно");
  await page.getByRole("button", { name: "Надіслати рідним" }).click();
  const shared = await page.evaluate(() => (window as unknown as { shared: string }).shared);
  expect(shared).toContain("1 847,36 грн");
});

for (const contrast of [false, true]) {
  test(`has no automatic accessibility violations, contrast ${contrast}`, async ({ page }) => {
    await page.addInitScript((c) => localStorage.setItem("prosto-settings", JSON.stringify({ lang: "uk", large: true, contrast: c })), contrast);
    await page.goto("/");
    const check = async () => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await check();
    for (const id of ["heating", "scam"]) {
      await page.getByTestId(`sample-${id}`).click();
      await expect(page.getByTestId("steps")).toBeVisible();
      await check();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await page.getByRole("button", { name: "Інший лист" }).click();
    }
  });
}

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("samples open offline after the first visit", async ({ page, context }) => {
    await page.goto("/?lang=uk");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload({ waitUntil: "networkidle" });
    await context.setOffline(true);
    await page.reload();
    await page.getByTestId("sample-passport").click();
    await expect(page.getByTestId("steps")).toContainText("ЦНАП");
  });
});

test("the real server answers without a key instead of crashing", async ({ request, baseURL }) => {
  test.skip(!baseURL!.includes("localhost"), "a deployed site has a key");
  const res = await request.post("/api/explain", { data: { lang: "uk", text: "Просимо сплатити борг" }, headers: { "x-forwarded-for": `e2e-${Math.random()}` } });
  expect(res.status()).toBe(503);
  expect(await res.json()).toMatchObject({ error: "no_key" });
});
