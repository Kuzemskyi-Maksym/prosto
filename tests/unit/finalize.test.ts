import { describe, expect, it } from "vitest";
import { finalize } from "@/lib/finalize";
import { parseDraft, type Draft } from "@/lib/schema";

const source = "Борг за опалення 1 250,50 грн. Просимо сплатити до 25.01.2027. Тел. 0 800 000 000.";
const draft = (over: Partial<Draft> = {}): Draft => ({
  isDocument: true,
  summary: "Ви винні 1250,50 грн.",
  steps: [{ action: "Сплатіть борг.", deadline: "25.01.2027", amount: "1 250,50 грн", evidence: "Просимо сплатити до 25.01.2027" }],
  contacts: [{ label: "Телефон", value: "0 800 000 000" }],
  glossary: [],
  scam: { suspected: false, reason: null },
  ...over,
});

describe("finalize", () => {
  it("keeps quoted facts and points at them in the source", () => {
    const r = finalize(draft(), source, "uk");
    const step = r.steps[0]!;
    expect(source.slice(step.deadline!.span.start, step.deadline!.span.end)).toBe("25.01.2027");
    expect(step.amount!.text).toBe("1 250,50 грн");
    expect(source.slice(step.evidence!.start, step.evidence!.end)).toBe("Просимо сплатити до 25.01.2027");
    expect(r.contacts).toHaveLength(1);
    expect(r.removed).toBe(0);
  });

  it("never shows an invented date, sum or contact", () => {
    const r = finalize(
      draft({
        summary: "Ви винні 9 999 грн.",
        steps: [{ action: "Сплатіть 7 777 грн до 1 лютого 2027.", deadline: "01.02.2027", amount: "7 777 грн", evidence: "вигадане речення" }],
        contacts: [{ label: "Телефон", value: "0 800 111 222" }],
        glossary: [{ term: "Пеня", meaning: "Штраф 5% на день." }],
      }),
      source,
      "uk",
    );
    expect(r.steps[0]).toMatchObject({ deadline: null, amount: null, evidence: null });
    expect(r.contacts).toEqual([]);
    const shown = JSON.stringify({ ...r, source: "" });
    for (const fake of ["9 999", "7 777", "лютого", "01.02.2027", "111 222", "5%"]) expect(shown).not.toContain(fake);
    expect(r.removed).toBeGreaterThanOrEqual(7);
  });

  it("does not accept ordinary words as a deadline or sum", () => {
    const r = finalize(draft({ steps: [{ action: "Сплатіть.", deadline: "Просимо сплатити", amount: "25.01.2027", evidence: null }] }), source, "uk");
    expect(r.steps[0]).toMatchObject({ deadline: null, amount: null });
  });

  it("hides the demands and contacts of a suspicious message", () => {
    const scam = "Картка заблокована! Терміново назвіть код з SMS за номером 0 800 000 000.";
    const r = finalize(draft({ steps: [{ action: "Назвіть код.", deadline: null, amount: null, evidence: null }] }), scam, "uk");
    expect(r.scam.suspicious).toBe(true);
    expect(r.steps).toEqual([]);
    expect(r.contacts).toEqual([]);
  });

  it("trusts the model when only the model is suspicious", () => {
    expect(finalize(draft({ scam: { suspected: true, reason: "Дивна адреса" } }), source, "uk").scam.suspicious).toBe(true);
  });
});

describe("parseDraft", () => {
  it("accepts valid JSON, with or without a code fence", () => {
    const json = JSON.stringify(draft());
    expect(parseDraft(json)).toEqual(draft());
    expect(parseDraft("```json\n" + json + "\n```")).toEqual(draft());
  });
  it.each(["", "not json", "{}", '{"summary":"x"}', JSON.stringify({ ...draft(), steps: "none" })])("rejects %j", (raw) =>
    expect(parseDraft(raw)).toBeNull(),
  );
});
