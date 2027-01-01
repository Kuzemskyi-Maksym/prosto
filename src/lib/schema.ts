import { z } from "zod";

export type Lang = "uk" | "en";

/** What the model is asked to return. Nothing here is trusted until `finalize` has checked it. */
export const draftSchema = z.object({
  isDocument: z.boolean().describe("false if the text is not a letter, bill, notice or message"),
  summary: z.string().min(1).describe("2-3 short sentences: who wrote and what they want"),
  steps: z
    .array(
      z.object({
        action: z.string().min(1).describe("One thing to do, one short sentence"),
        deadline: z.string().nullable().describe("Date or time limit copied character for character from the document, or null"),
        amount: z.string().nullable().describe("Sum of money with currency copied character for character from the document, or null"),
        evidence: z.string().nullable().describe("Shortest passage copied character for character from the document that this step comes from, or null"),
      }),
    )
    .max(8),
  contacts: z
    .array(
      z.object({
        label: z.string().min(1).describe("What this contact is for"),
        value: z.string().min(1).describe("Phone, address, email or website copied character for character from the document"),
      }),
    )
    .max(8),
  glossary: z.array(z.object({ term: z.string().min(1), meaning: z.string().min(1) })).max(8),
  scam: z.object({ suspected: z.boolean(), reason: z.string().nullable() }),
});

export type Draft = z.infer<typeof draftSchema>;

/** Parses model output. Tolerates a Markdown code fence, nothing else. */
export function parseDraft(raw: string): Draft | null {
  const body = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const parsed = draftSchema.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
