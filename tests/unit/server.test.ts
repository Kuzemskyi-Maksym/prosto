import { ApiError } from "@google/genai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/explain/route";
import { explain, transcribe, type Generate } from "@/lib/gemini";
import { createRateLimiter } from "@/lib/rateLimit";

const good = JSON.stringify({ isDocument: true, summary: "Лист.", steps: [], contacts: [], glossary: [], scam: { suspected: false, reason: null } });
const post = (body: unknown, ip: string) =>
  POST(new Request("http://x/api/explain", { method: "POST", headers: { "x-forwarded-for": ip }, body: typeof body === "string" ? body : JSON.stringify(body) }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("model calls", () => {
  it("retries once when the JSON is invalid", async () => {
    const gen = vi.fn<Generate>().mockResolvedValueOnce("oops").mockResolvedValueOnce(good);
    expect((await explain("text", "uk", gen)).summary).toBe("Лист.");
    expect(gen).toHaveBeenCalledTimes(2);
  });
  it("gives up after two invalid answers", async () => {
    await expect(explain("text", "uk", vi.fn<Generate>().mockResolvedValue("oops"))).rejects.toMatchObject({ code: "bad_output" });
  });
  it("uses the fallback model on 429 and reports quota when both are exhausted", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const quota = new ApiError({ status: 429, message: "СЕКРЕТНИЙ ЗМІСТ" });
    const gen = vi.fn<Generate>().mockRejectedValueOnce(quota).mockResolvedValueOnce(good);
    await explain("text", "uk", gen);
    expect(gen.mock.calls[0]![0]).not.toBe(gen.mock.calls[1]![0]);
    await expect(explain("text", "uk", vi.fn<Generate>().mockRejectedValue(quota))).rejects.toMatchObject({ code: "quota" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("СЕКРЕТНИЙ");
  });
  it("asks the main model once more when both are briefly overloaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const busy = new ApiError({ status: 503, message: "busy" });
    const gen = vi.fn<Generate>().mockRejectedValueOnce(busy).mockRejectedValueOnce(busy).mockResolvedValueOnce(good);
    expect((await explain("text", "uk", gen)).summary).toBe("Лист.");
    expect(gen.mock.calls[2]![0]).toBe(gen.mock.calls[0]![0]);
  });
  it("reports an unreadable photo", async () => {
    await expect(transcribe([], vi.fn<Generate>().mockResolvedValue("NO_TEXT"))).rejects.toMatchObject({ code: "unreadable" });
  });
});

describe("POST /api/explain", () => {
  it.each([["{"], [{}], [{ lang: "uk", text: " " }], [{ lang: "fr", text: "a" }], [{ lang: "uk", text: "a".repeat(20_001) }], [{ lang: "uk", images: [{ mimeType: "text/html", data: "AAAA" }] }]])(
    "rejects bad input %#",
    async (body) => expect((await post(body, `bad-${Math.random()}`)).status).toBe(400),
  );
  it("rejects a body that is too large", async () => {
    expect((await post("x".repeat(4_300_000), "big")).status).toBe(413);
  });
  it("still warns about a scam when the model is unavailable, and logs nothing", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const logs = (["log", "info", "warn", "error"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const res = await post({ lang: "uk", text: "Картка заблокована, терміново назвіть код з SMS" }, "scam");
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ error: "no_key", scam: { suspicious: true } });
    for (const l of logs) expect(l).not.toHaveBeenCalled();
  });
  it("limits requests per address", async () => {
    const codes = [];
    for (let i = 0; i < 9; i++) codes.push((await post("{", "flood")).status);
    expect(codes.slice(0, 8).every((c) => c === 400)).toBe(true);
    expect(codes[8]).toBe(429);
  });
});

it("rate limiter lets requests through again after the window", () => {
  const allow = createRateLimiter(1, 1000);
  expect(allow("a", 0).ok).toBe(true);
  expect(allow("a", 500)).toEqual({ ok: false, retryAfter: 1 });
  expect(allow("b", 500).ok).toBe(true);
  expect(allow("a", 1001).ok).toBe(true);
});
