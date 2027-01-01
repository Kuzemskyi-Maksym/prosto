// Films the running site in a phone frame and builds docs/video/prosto-demo.mp4 with burned-in subtitles.
//   BASE_URL=https://... node scripts/video/make-video.ts <folder with voice.wav and timeline.json>
// Needs ffmpeg. Run scripts/video/tts.py first. With --live narration the letter goes through the real model.
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { chromium, type Locator, type Page } from "@playwright/test";
import { redactUnsupported } from "../../src/lib/facts.ts";
import { SAMPLES } from "../../src/lib/samples.ts";

interface Cue { text: string; start: number; end: number }
interface Segment { id: string; part: string; heading: string; start: number; end: number; cues: Cue[] }

const run = promisify(execFile);
const work = path.resolve(process.argv[2]!);
const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const site = base.includes("localhost") ? "" : base.replace("https://", "");
const { live, segments } = JSON.parse(readFileSync(path.join(work, "timeline.json"), "utf8")) as { live: boolean; segments: Segment[] };
const out = "docs/video";
const FPS = 30;
const SCREEN = { x: 1330, y: 66, w: 424, h: 918 };
mkdirSync(out, { recursive: true });
rmSync(path.join(work, "frames"), { recursive: true, force: true });
mkdirSync(path.join(work, "frames"));

const browser = await chromium.launch();

// ---------- Stage: everything around the phone ----------
const stage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const img = (id: string) => `data:image/png;base64,${readFileSync(`public/samples/${id}.png`).toString("base64")}`;
const CSS = `*{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;background:#f2f6f4;color:#14211c;font-family:"Segoe UI",Arial,sans-serif;position:relative;overflow:hidden}
h1{position:absolute;left:120px;top:110px;width:1080px;font-size:76px;line-height:1.12;font-weight:700;letter-spacing:-1px;text-wrap:balance}
.doc{position:absolute;left:120px;top:330px;width:700px;height:520px;object-fit:cover;object-position:top;border:3px solid #a9bab1;border-radius:16px}
mark{background:#ffe45c;padding:0 .15em;border-radius:6px}.src{position:absolute;left:120px;top:770px;width:1500px;font-size:27px;color:#46574f}
.panel{position:absolute;top:330px;width:800px;height:470px;padding:44px;background:#fff;border:3px solid #a9bab1;border-radius:24px;font-size:42px;line-height:1.4}
.panel b{display:block;font-size:30px;color:#46574f;margin-bottom:22px;font-weight:600}`;
const heading = (s: Segment) => `<h1>${s.heading}</h1>`;
const doc = (id: string) => `<img class="doc" src="${img(id)}">`;

async function still(name: string, html: string, transparent = false) {
  await stage.setContent(`<style>${CSS}${transparent ? "html,body{background:transparent}" : ""}</style>${html}`);
  const file = path.join(work, "frames", `${name}.png`);
  await stage.screenshot({ path: file, omitBackground: transparent });
  return file;
}

// ---------- Phone: the real site ----------
const context = await browser.newContext({
  viewport: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block",
});
// Headless Chromium has no voices. A silent stand-in lets the button change state as it does on a phone.
await context.addInitScript(() => {
  Object.defineProperty(speechSynthesis, "getVoices", { value: () => [{ lang: "en-US", name: "stand-in" }] });
  Object.defineProperty(speechSynthesis, "speak", { value: () => {} });
  Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class {} });
});
const phone = await context.newPage();
await phone.goto(`${base}/?lang=en`, { waitUntil: "networkidle" });

let count = 0;
class Camera {
  frames: { file: string; seconds: number }[] = [];
  clock = 0;
  readonly seg: Segment;
  readonly page: Page;
  constructor(seg: Segment, page: Page) {
    this.seg = seg;
    this.page = page;
  }
  async hold(seconds: number) {
    if (seconds <= 0) return;
    const file = path.join(work, "frames", `p${String(count++).padStart(5, "0")}.jpg`);
    await this.page.screenshot({ path: file, type: "jpeg", quality: 95 });
    this.frames.push({ file, seconds });
    this.clock += seconds;
  }
  /** Waits until the given sentence starts. */
  until(cue: number, offset = 0) {
    return this.hold(this.seg.cues[cue]!.start - this.seg.start + offset - this.clock);
  }
  async glide(from: number, to: number, seconds: number) {
    const n = Math.round(seconds * FPS);
    for (let i = 1; i <= n; i++) {
      const e = i / n;
      const ease = e < 0.5 ? 2 * e * e : 1 - (-2 * e + 2) ** 2 / 2;
      await this.page.evaluate((y) => window.scrollTo(0, y), from + (to - from) * ease);
      await this.hold(1 / FPS);
    }
  }
  async scrollTo(target: Locator, seconds: number, top = 40) {
    const from = await this.page.evaluate(() => scrollY);
    const box = (await target.boundingBox())!;
    const max = await this.page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await this.glide(from, Math.min(max, Math.max(0, from + box.y - top)), seconds);
  }
  /** Shows a touch mark, then taps. */
  async tap(target: Locator, seconds = 0.5) {
    const b = (await target.boundingBox())!;
    await this.page.evaluate(([x, y]) => {
      const d = document.createElement("div");
      d.id = "touch";
      d.style.cssText = `position:fixed;left:${x! - 26}px;top:${y! - 26}px;width:52px;height:52px;border-radius:50%;background:#14211c66;border:3px solid #fff;z-index:99;pointer-events:none`;
      document.body.append(d);
    }, [b.x + b.width / 2, b.y + b.height / 2]);
    await this.hold(seconds);
    await this.page.evaluate(() => document.getElementById("touch")!.remove());
    await target.click();
    await this.page.waitForTimeout(150);
  }
}

const button = (name: string) => phone.getByRole("button", { name, exact: true });
const scenes: Record<string, (c: Camera) => Promise<void>> = {
  async solution(c) {
    await c.until(3, 1.5);
    await c.tap(button("Large text"));
    await c.until(4);
    await c.tap(button("Large text"));
    await c.hold(0.4);
  },
  async open(c) {
    if (live) {
      await c.until(0, 1.2);
      await phone.getByTestId("camera").setInputFiles("public/samples/heating.png");
      await phone.getByTestId("loading").waitFor();
      await c.until(1, 1.8); // The real wait is longer and is cut here.
      await phone.getByTestId("steps").waitFor({ timeout: 90_000 });
    } else {
      await c.scrollTo(phone.getByText("Try a sample"), 1.2);
      await c.until(1);
      await c.tap(phone.getByTestId("sample-heating"));
    }
  },
  async steps(c) {
    const items = phone.getByTestId("steps").locator("li");
    await c.scrollTo(phone.getByRole("heading", { name: "What to do" }), 1.5);
    await c.until(2);
    await c.scrollTo(items.nth(1), 1.2);
    await c.until(3);
    await c.scrollTo(items.last(), 1, 200);
  },
  async source(c) {
    const sum = phone.locator(".marker", { hasText: "847" }).first();
    await c.scrollTo(sum, 0.6, 420);
    await c.until(1);
    const from = await phone.evaluate(() => scrollY);
    await c.tap(sum);
    const to = await phone.evaluate(() => scrollY);
    await c.glide(from, to, 1.4);
  },
  async aloud(c) {
    await c.hold(0.5);
    await c.tap(button("Read aloud"));
    await c.until(1);
    await c.tap(button("Stop"), 0.3);
    await c.until(2);
    await phone.evaluate(() => window.scrollTo(0, 0));
    await c.tap(button("Large text"));
    await c.hold(0.6);
    await c.tap(button("Contrast"));
  },
  async scam(c) {
    await button("Large text").click();
    await button("Contrast").click();
    await button("← Another letter").click();
    await phone.getByTestId("sample-scam").scrollIntoViewIfNeeded();
    await c.until(1);
    await c.tap(phone.getByTestId("sample-scam"));
    await c.until(4);
    await c.scrollTo(phone.getByRole("heading", { name: "What to do" }), 1.5);
  },
  async impact(c) {
    await phone.evaluate(() => window.scrollTo(0, 0));
    await button("← Another letter").click();
    await phone.evaluate(() => window.scrollTo(0, 0));
    await c.until(1);
    await c.tap(button("Українська"));
  },
};

// ---------- Segments without a phone ----------
const heatingText = SAMPLES.find((s) => s.id === "heating")!.text;
const draft = "Pay 1,874.36 UAH by 26 January 2027.";
// Produced by the same function the site uses.
const checked = redactUnsupported(draft, heatingText, "§").text.replaceAll("§", "<u>[not stated in the document]</u>");
if (checked.split("<u>").length !== 3) throw new Error("the check did not remove both wrong facts");
const panelA = `<div class="panel" style="left:120px"><b>AI draft with two mistakes</b>${draft}</div>`;
const panelB = `<div class="panel" style="left:1000px"><b>After the check</b>${checked}<p style="margin-top:34px;font-size:32px">In the letter: <mark>1 847,36 грн</mark> <mark>25.01.2027</mark></p></div>`;

const stills: Record<string, (s: Segment) => { from: number; html: string }[]> = {
  letter: (s) => {
    const big = `<img src="${img("heating")}" style="position:absolute;right:120px;top:60px;height:960px;border:3px solid #a9bab1;border-radius:16px">`;
    return [{ from: 0, html: big }, { from: 3, html: `${big}<h1 style="width:900px;top:300px">${s.heading}</h1>` }];
  },
  stat: () => [
    {
      from: 0,
      html: `<h1 style="font-size:230px;top:170px">74%</h1><h1 style="top:450px;font-size:58px;width:1500px;font-weight:600">of people aged 60 to 70 in Ukraine had low digital skills or none in 2023</h1>
      <p class="src">17.4% no skills + 56.7% low skills. Ministry of Digital Transformation of Ukraine and partners, “Digital Literacy Research, Ukraine 2023”, page 31.</p>`,
    },
  ],
  check: (s) => [{ from: 0, html: heading(s) }, { from: 1, html: heading(s) + panelA }, { from: 3, html: heading(s) + panelA + panelB }],
  privacy: (s) => [
    { from: 0, html: `${heading(s)}<div class="panel" style="left:120px"><b>Prosto</b>No database.<br>No letters in logs.<br>Only display settings stay on the phone.</div>` },
    {
      from: 1,
      html: `${heading(s)}<div class="panel" style="left:120px"><b>Prosto</b>No database.<br>No letters in logs.<br>Only display settings stay on the phone.</div>
      <div class="panel" style="left:1000px"><b>Google Gemini</b>Receives the text or photo. On the free tier Google may use it to improve its products, so the app asks people to cover private details.</div>`,
    },
  ],
  end: () => [
    {
      from: 0,
      html: `<h1 style="font-size:170px;top:200px">Prosto</h1><h1 style="top:430px;font-size:60px;font-weight:600">Track: AI for People</h1>
      <p style="position:absolute;left:120px;top:560px;font-size:42px;line-height:1.6">${site ? `${site}<br>` : ""}github.com/Kuzemskyi-Maksym/prosto<br>Maksym Kuzemskyi, Igor Sikorsky Kyiv Polytechnic Institute</p>
      <p class="src" style="top:800px">Built with Claude Code. Explanations by Google Gemini. Synthetic voice: Kokoro. All letters shown are fictional.</p>`,
    },
  ],
};

const concat = (name: string, frames: { file: string; seconds: number }[]) => {
  const list = path.join(work, `${name}.txt`);
  const lines = frames.map((f) => `file '${f.file.replaceAll("\\", "/")}'\nduration ${f.seconds.toFixed(5)}`);
  writeFileSync(list, `${lines.join("\n")}\nfile '${frames.at(-1)!.file.replaceAll("\\", "/")}'\n`);
  return list;
};
// One colour range for every segment, or joined parts differ in brightness.
const RANGE = "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p";
const X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", String(FPS)];

const bezel = await still(
  "bezel",
  `<div style="position:absolute;left:${SCREEN.x - 16}px;top:${SCREEN.y - 16}px;width:${SCREEN.w + 32}px;height:${SCREEN.h + 32}px;border:18px solid #14211c;border-radius:54px"></div>`,
  true,
);

const jobs: (() => Promise<unknown>)[] = [];
for (const s of segments) {
  const seconds = s.end - s.start;
  const target = path.join(work, `${s.id}.mp4`);
  const length = ["-t", seconds.toFixed(3)];
  if (scenes[s.id]) {
    const back = await still(`back-${s.id}`, heading(s) + (s.id === "scam" ? doc("scam") : ["open", "steps", "source"].includes(s.id) ? doc("heating") : ""));
    const cam = new Camera(s, phone);
    await scenes[s.id]!(cam);
    if (cam.clock > seconds) throw new Error(`${s.id}: actions take ${cam.clock.toFixed(1)} s of ${seconds.toFixed(1)} s`);
    await cam.hold(seconds - cam.clock);
    const list = concat(s.id, cam.frames);
    jobs.push(() =>
      run("ffmpeg", ["-v", "error", "-y", "-loop", "1", "-framerate", String(FPS), "-i", back, "-f", "concat", "-safe", "0", "-i", list, "-loop", "1", "-framerate", String(FPS), "-i", bezel,
        "-filter_complex", `[1:v]fps=${FPS},scale=${SCREEN.w}:${SCREEN.h}:flags=lanczos,format=gbrp[p];[0:v]format=gbrp[b];[b][p]overlay=format=gbrp:x=${SCREEN.x}:y=${SCREEN.y}[a];[a][2:v]overlay=format=gbrp,${RANGE}`, ...length, ...X264, target]),
    );
  } else {
    const parts = stills[s.id]!(s);
    const at = (i: number) => (i >= parts.length ? seconds : parts[i]!.from === 0 ? 0 : s.cues[parts[i]!.from]!.start - s.start);
    const frames: { file: string; seconds: number }[] = [];
    for (const [i, p] of parts.entries()) frames.push({ file: await still(`${s.id}-${i}`, p.html), seconds: at(i + 1) - at(i) });
    const list = concat(s.id, frames);
    jobs.push(() => run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", `fps=${FPS},${RANGE}`, ...length, ...X264, target]));
  }
}
await browser.close();
for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map((j) => j()));

// ---------- Subtitles ----------
const stamp = (t: number, sep: string, digits: number) => {
  const units = Math.round(t * 10 ** digits);
  const whole = Math.floor(units / 10 ** digits);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(whole / 3600))}:${two(Math.floor(whole / 60) % 60)}:${two(whole % 60)}${sep}${String(units % 10 ** digits).padStart(digits, "0")}`;
};
const cues = segments.flatMap((s) => s.cues.map((c) => ({ ...c, narrow: Boolean(scenes[s.id]) })));
writeFileSync(`${out}/prosto-demo.srt`, cues.map((c, i) => `${i + 1}\n${stamp(c.start, ",", 3)} --> ${stamp(c.end + 0.25, ",", 3)}\n${c.text}\n`).join("\n"));
const style = (name: string, right: number) => `Style: ${name},Segoe UI,46,&H00FFFFFF,&H00FFFFFF,&H001C2114,&H001C2114,1,0,0,0,100,100,0,0,3,14,0,1,134,${right},70,1`;
writeFileSync(
  path.join(work, "subs.ass"),
  `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\n\n[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${style("Wide", 420)}\n${style("Narrow", 720)}\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${cues.map((c) => `Dialogue: 0,${stamp(c.start, ".", 2)},${stamp(c.end + 0.25, ".", 2)},${c.narrow ? "Narrow" : "Wide"},,0,0,0,,${c.text}`).join("\n")}\n`,
);

writeFileSync(path.join(work, "all.txt"), segments.map((s) => `file '${s.id}.mp4'`).join("\n"));
await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", "all.txt", "-i", "voice.wav", "-vf", "ass=subs.ass", "-af", "loudnorm=I=-16:TP=-1.5",
  "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", "-shortest", path.resolve(out, "prosto-demo.mp4")], { cwd: work });

// ---------- Script document, always in step with the video ----------
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const total = segments.at(-1)!.end;
writeFileSync(
  `${out}/script.md`,
  `# Video script\n\nGenerated by \`scripts/video/make-video.ts\` from \`scripts/video/narration.json\`. Length: ${clock(total)}.\n
- Filmed from: ${site ? base : "a local build (draft, not the live site)"}
- Letter in the demo: ${live ? "a picture of the fictional letter sent through the real model; the waiting time is cut" : "the built-in sample with an explanation prepared in advance"}
- Voice: Kokoro-82M, synthetic, run locally. Headless Chromium has no voices, so the app's own read-aloud voice is not heard.
- Every letter shown is fictional.\n
${segments.map((s) => `## ${clock(s.start)}–${clock(s.end)} ${s.part}${s.heading ? `: ${s.heading}` : ""}\n\n${s.cues.map((c) => c.text).join(" ")}\n`).join("\n")}`,
);
console.log(`done: ${clock(total)}`);
