import { z } from "zod";
import { finalize } from "@/lib/finalize";
import { ExplainError, explain, transcribe } from "@/lib/gemini";
import { LIMITS } from "@/lib/limits";
import { createRateLimiter } from "@/lib/rateLimit";
import { detectScam } from "@/lib/scam";

export const runtime = "nodejs";
export const maxDuration = 120;

const allow = createRateLimiter(8, 60_000);

const bodySchema = z
  .object({
    lang: z.enum(["uk", "en"]),
    text: z.string().max(LIMITS.textChars).optional(),
    images: z
      .array(z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.base64().min(1) }))
      .max(LIMITS.pages)
      .optional(),
  })
  .refine((b) => Boolean(b.text?.trim()) !== Boolean(b.images?.length));

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

const STATUS = { no_key: 503, quota: 429, unreadable: 422, bad_output: 502, upstream: 502 } as const;

// Document content lives only in this request. It is never written to a log, file or database.
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const gate = allow(ip);
  if (!gate.ok) return reply({ error: "rate_limited" }, 429, { "Retry-After": String(gate.retryAfter) });

  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.requestBytes) return reply({ error: "too_large" }, 413);
  const raw = await req.text();
  if (raw.length > LIMITS.requestBytes) return reply({ error: "too_large" }, 413);

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  const body = bodySchema.safeParse(json);
  if (!body.success) return reply({ error: "bad_request" }, 400);

  const { lang, images } = body.data;
  let source = body.data.text?.trim() ?? "";
  try {
    if (images?.length) source = await transcribe(images);
    const draft = await explain(source, lang);
    if (!draft.isDocument && !detectScam(source).suspicious) return reply({ error: "not_document" }, 422);
    return reply(finalize(draft, source, lang));
  } catch (e) {
    const code = e instanceof ExplainError ? e.code : "upstream";
    // The rule-based scam check needs no AI, so warn even when the model failed.
    return reply({ error: code, scam: source ? detectScam(source) : null }, STATUS[code]);
  }
}
