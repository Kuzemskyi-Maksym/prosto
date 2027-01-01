import { describe, expect, it } from "vitest";
import { finalize } from "@/lib/finalize";
import { SAMPLES } from "@/lib/samples";
import { draftSchema } from "@/lib/schema";

describe.each(SAMPLES)("sample $id", (sample) => {
  it("is clearly marked as a sample", () => expect(sample.text).toMatch(/^(ЗРАЗОК|SAMPLE)/));

  it.each(["uk", "en"] as const)("its %s explanation passes the fact check untouched", (lang) => {
    const draft = draftSchema.parse(sample.drafts[lang]);
    const r = finalize(draft, sample.text, lang);
    expect(r.removed).toBe(0);
    expect(r.summary).toBe(draft.summary);
    expect(r.scam.suspicious).toBe(sample.id === "scam");
    r.steps.forEach((s, i) => expect(Boolean(s.evidence)).toBe(Boolean(draft.steps[i]!.evidence)));
  });
});
