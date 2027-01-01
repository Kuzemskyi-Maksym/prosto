import { extractFacts, findQuote, redactUnsupported, type FactKind, type Span } from "./facts";
import { detectScam, type ScamSignal } from "./scam";
import type { Draft, Lang } from "./schema";

export interface Fact {
  /** Exact characters from the document. */
  text: string;
  span: Span;
}

export interface Step {
  action: string;
  deadline: Fact | null;
  amount: Fact | null;
  /** Where in the document the step comes from; null = general advice. */
  evidence: Span | null;
}

export interface Explanation {
  source: string;
  summary: string;
  steps: Step[];
  contacts: { label: string; value: string; span: Span }[];
  glossary: { term: string; meaning: string }[];
  scam: { suspicious: boolean; signals: ScamSignal[]; reason: string | null };
  /** How many facts the check removed because the document does not contain them. */
  removed: number;
}

export const PLACEHOLDER: Record<Lang, string> = {
  uk: "[у документі не вказано]",
  en: "[not stated in the document]",
};

const DEADLINE: FactKind[] = ["date", "month", "weekday", "relative", "duration", "time"];

function verifiedFact(quote: string | null, source: string, kinds: FactKind[]): Fact | null {
  if (!quote) return null;
  const span = findQuote(quote, source);
  if (!span) return null;
  const text = source.slice(span.start, span.end);
  return extractFacts(text).some((f) => kinds.includes(f.kind)) ? { text: text.replace(/\s+/g, " "), span } : null;
}

/**
 * Turns an untrusted model draft into what the user sees.
 * Deadlines, sums and contacts are shown only as exact quotes from the document;
 * free text loses every number, date or sum the document does not contain.
 */
export function finalize(draft: Draft, source: string, lang: Lang): Explanation {
  let removed = 0;
  const clean = (text: string) => {
    const r = redactUnsupported(text, source, PLACEHOLDER[lang]);
    removed += r.removed.length;
    return r.text;
  };
  const fact = (quote: string | null, kinds: FactKind[]) => {
    const f = verifiedFact(quote, source, kinds);
    if (quote && !f) removed++;
    return f;
  };

  const rules = detectScam(source);
  const suspicious = rules.suspicious || draft.scam.suspected;

  return {
    source,
    summary: clean(draft.summary),
    // A suspicious message gets fixed safety steps in the interface instead of its own demands.
    steps: suspicious
      ? []
      : draft.steps.map((s) => ({
          action: clean(s.action),
          deadline: fact(s.deadline, DEADLINE),
          amount: fact(s.amount, ["money"]),
          evidence: s.evidence ? findQuote(s.evidence, source) : null,
        })),
    contacts: suspicious
      ? []
      : draft.contacts.flatMap((c) => {
          const span = findQuote(c.value, source);
          if (!span) {
            removed++;
            return [];
          }
          return [{ label: clean(c.label), value: source.slice(span.start, span.end).replace(/\s+/g, " "), span }];
        }),
    glossary: draft.glossary.map((g) => ({ term: clean(g.term), meaning: clean(g.meaning) })),
    scam: { suspicious, signals: rules.signals, reason: draft.scam.reason ? clean(draft.scam.reason) : null },
    removed,
  };
}
