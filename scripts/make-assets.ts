// Draws the fictional sample documents and the app icons: node scripts/make-assets.ts
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { SAMPLES } from "../src/lib/samples.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
mkdirSync("public/samples", { recursive: true });
const browser = await chromium.launch();

const split = (text: string) => {
  const [stamp = "", ...rest] = text.split("\n");
  return { stamp: esc(stamp), body: esc(rest.join("\n").trim()) };
};
const paper = (text: string) => {
  const { stamp, body } = split(text);
  return `<style>*{box-sizing:border-box}body{margin:0;width:900px;background:#fff;padding:70px 75px;font:23px/1.42 "Times New Roman",serif;color:#1b1b1b;position:relative}
  div{white-space:pre-wrap}i{position:absolute;right:60px;top:60px;border:5px solid #b3261e;color:#b3261e;font:700 40px Arial;padding:6px 18px;transform:rotate(8deg)}</style><i>${stamp}</i><div>${body}</div>`;
};
const sms = (text: string) => {
  const { stamp, body } = split(text);
  return `<style>*{box-sizing:border-box}body{margin:0;width:900px;background:#e9edf0;font:34px/1.42 Arial;color:#111;padding:50px}
  i{display:block;border:5px solid #b3261e;color:#b3261e;font:700 32px Arial;padding:10px 18px;margin-bottom:45px;text-align:center}
  h1{font:700 38px Arial;text-align:center;margin:0 0 45px}div{background:#fff;border-radius:36px;padding:36px;white-space:pre-wrap;overflow-wrap:anywhere}</style>
  <i>${stamp}</i><h1>BANK-ZRAZOK</h1><div>${body}</div>`;
};

for (const s of SAMPLES) {
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await page.setContent(s.id === "scam" ? sms(s.text) : paper(s.text));
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > 1200) throw new Error(`${s.id}: text does not fit (${height}px)`);
  await page.screenshot({ path: `public/samples/${s.id}.png` });
  await page.close();
}

// A letter with one marked line: the same yellow marker the app uses.
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}</style><svg width="${size}" height="${size}" viewBox="0 0 100 100" style="display:block">
    <rect width="100" height="100" fill="#0b5d46"/><rect x="27" y="20" width="46" height="60" rx="4" fill="#fff"/>
    <rect x="34" y="31" width="32" height="5" fill="#a9bab1"/><rect x="31" y="43" width="38" height="12" fill="#ffe45c"/>
    <rect x="34" y="46.500" width="32" height="5" fill="#14211c"/><rect x="34" y="62" width="22" height="5" fill="#a9bab1"/></svg>`);
  await page.screenshot({ path: `public/icon-${size}.png` });
  await page.close();
}
await browser.close();
