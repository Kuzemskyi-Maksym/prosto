"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Explanation, Fact } from "@/lib/finalize";
import type { Span } from "@/lib/facts";
import type { Messages } from "@/lib/i18n";
import type { Lang } from "@/lib/schema";
import { speak, stopSpeaking } from "@/lib/speech";

interface Props {
  result: Explanation;
  lang: Lang;
  t: Messages;
  /** Picture of the document, when there is one. */
  image: string | null;
  fromPhoto: boolean;
  onBack: () => void;
}

/** Plain-text version, used for reading aloud and for sharing. */
function toText(r: Explanation, t: Messages): string {
  const lines: string[] = [];
  if (r.scam.suspicious) lines.push(`${t.scamTitle}! ${t.scamLead}`, "");
  lines.push(`${t.about}:`, r.summary, "", `${t.todo}:`);
  if (r.scam.suspicious) t.scamSteps.forEach((s, i) => lines.push(`${i + 1}) ${s}`));
  else if (!r.steps.length) lines.push(t.nothing);
  else
    r.steps.forEach((s, i) => {
      const extra = [s.deadline && `${t.deadline}: ${s.deadline.text}.`, s.amount && `${t.amount}: ${s.amount.text}.`];
      lines.push([`${i + 1}) ${s.action}`, ...extra.filter(Boolean)].join(" "));
    });
  if (!r.scam.suspicious && r.contacts.length) lines.push("", `${t.contacts}:`, ...r.contacts.map((c) => `${c.label}: ${c.value}.`));
  lines.push("", r.scam.suspicious ? t.disclaimerScam : t.disclaimer);
  return lines.join("\n");
}

/** Sorted, non-overlapping spans. */
function merge(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    const last = out.at(-1);
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else out.push({ ...s });
  }
  return out;
}

export function Result({ result: r, lang, t, image, fromPhoto, onBack }: Props) {
  const [speaking, setSpeaking] = useState(false);
  const [note, setNote] = useState("");
  const [active, setActive] = useState<Span | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const letter = useRef<HTMLDivElement>(null);
  const text = useMemo(() => toText(r, t), [r, t]);

  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
    return stopSpeaking;
  }, [r]);

  const facts = useMemo(
    () => merge([...r.steps.flatMap((s) => [s.deadline?.span, s.amount?.span]), ...r.contacts.map((c) => c.span)].filter((s) => s != null)),
    [r],
  );

  function show(span: Span) {
    setActive(span);
    requestAnimationFrame(() => {
      const el = letter.current?.querySelector<HTMLElement>("[data-active]");
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      letter.current?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    });
  }

  async function toggleSpeech() {
    setNote("");
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    if (!(await speak(text, lang, () => setSpeaking(false)))) {
      setSpeaking(false);
      setNote(t.noVoice);
    }
  }

  async function share() {
    setNote("");
    const message = `${t.shareHeader}\n\n${text}`;
    try {
      if (navigator.share) await navigator.share({ text: message });
      else {
        await navigator.clipboard.writeText(message);
        setNote(t.copied);
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setNote(t.shareFailed);
    }
  }

  const factLine = (label: string, fact: Fact) => (
    <p>
      <span className="text-muted">{label}: </span>
      <button type="button" className="marker" onClick={() => show(fact.span)} title={t.showSource}>
        {fact.text}
      </button>
    </p>
  );

  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-44 pt-4">
      <button type="button" className="link" onClick={onBack}>
        ← {t.back}
      </button>

      {r.scam.suspicious && (
        <section role="alert" className="mt-4 rounded-2xl bg-danger p-5 text-on-danger" data-testid="scam-banner">
          <h2 className="text-3xl font-bold">{t.scamTitle}</h2>
          <p className="mt-2 text-xl">{t.scamLead}</p>
          <p className="mt-4 font-bold">{t.scamWhy}:</p>
          <ul className="list-disc pl-6">
            {r.scam.signals.map((s) => (
              <li key={s}>{t.signals[s]}</li>
            ))}
            {r.scam.reason && <li>{r.scam.reason}</li>}
            {!r.scam.signals.length && !r.scam.reason && <li>{t.scamOther}</li>}
          </ul>
        </section>
      )}

      <h1 ref={heading} tabIndex={-1} className="mt-6 text-3xl font-bold outline-none">
        {t.about}
      </h1>
      <p className="mt-3 text-xl leading-relaxed" data-testid="summary">
        {r.summary}
      </p>

      <h2 className="mt-10 text-3xl font-bold">{t.todo}</h2>
      {r.scam.suspicious ? (
        <ol className="steps" data-testid="steps">
          {t.scamSteps.map((s) => (
            <li key={s}>
              <p className="text-xl font-semibold">{s}</p>
            </li>
          ))}
        </ol>
      ) : r.steps.length ? (
        <ol className="steps" data-testid="steps">
          {r.steps.map((s, i) => (
            <li key={i}>
              <p className="text-xl font-semibold">{s.action}</p>
              {s.deadline && factLine(t.deadline, s.deadline)}
              {s.amount && factLine(t.amount, s.amount)}
              {s.evidence ? (
                <>
                  {!s.deadline && (
                    <p className="text-muted">
                      {t.deadline}: {t.notStated}
                    </p>
                  )}
                  <button type="button" className="link" onClick={() => show(s.evidence!)}>
                    {t.showSource}
                  </button>
                </>
              ) : (
                !s.deadline && !s.amount && <p className="text-muted">{t.advice}</p>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-xl">{t.nothing}</p>
      )}

      {!r.scam.suspicious && (
        <>
          <h2 className="mt-10 text-3xl font-bold">{t.contacts}</h2>
          {r.contacts.length ? (
            <dl className="mt-3 space-y-3" data-testid="contacts">
              {r.contacts.map((c, i) => (
                <div key={i}>
                  <dt className="text-muted">{c.label}</dt>
                  <dd className="text-xl">
                    <button type="button" className="marker" onClick={() => show(c.span)} title={t.showSource}>
                      {c.value}
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-xl">{t.noContacts}</p>
          )}
        </>
      )}

      {r.glossary.length > 0 && (
        <>
          <h2 className="mt-10 text-3xl font-bold">{t.glossary}</h2>
          <dl className="mt-3 space-y-3">
            {r.glossary.map((g, i) => (
              <div key={i}>
                <dt className="text-xl font-semibold">{g.term}</dt>
                <dd>{g.meaning}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {r.removed > 0 && (
        <p className="mt-8 rounded-xl border-2 border-line p-4" data-testid="removed">
          {t.removed.replace("{n}", String(r.removed))}
        </p>
      )}
      <p className="mt-8 rounded-xl border-2 border-line p-4">{r.scam.suspicious ? t.disclaimerScam : t.disclaimer}</p>

      <h2 className="mt-10 text-3xl font-bold">{t.original}</h2>
      {facts.length > 0 && <p className="mt-2 text-muted">{t.originalNote}</p>}
      {fromPhoto && <p className="mt-2 font-semibold">{t.photoNote}</p>}
      <div ref={letter} tabIndex={-1} className="letter" data-testid="letter">
        <Letter source={r.source} facts={facts} active={active} />
      </div>
      {image && (
        // A local blob: URL or a static sample, so next/image has nothing to optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt={t.original} className="mt-4 w-full rounded-xl border-2 border-line" />
      )}

      <div className="bar fixed inset-x-0 bottom-0 border-t-2 border-line bg-page">
        <div className="mx-auto max-w-3xl px-5 py-3">
          <p role="status" className={note ? "mb-2 font-semibold" : "sr-only"}>
            {note}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn btn-primary" onClick={toggleSpeech}>
              {speaking ? t.stop : t.readAloud}
            </button>
            <button type="button" className="btn" onClick={share}>
              {t.share}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

/** The document text with facts marked and the chosen passage underlined. */
function Letter({ source, facts, active }: { source: string; facts: Span[]; active: Span | null }) {
  const cuts = new Set([0, source.length]);
  for (const s of active ? [...facts, active] : facts) cuts.add(s.start).add(s.end);
  const points = [...cuts].sort((a, b) => a - b);
  const inside = (s: Span, at: number) => at >= s.start && at < s.end;
  const nodes: ReactNode[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const at = points[i]!;
    const part = source.slice(at, points[i + 1]);
    const isFact = facts.some((f) => inside(f, at));
    const isActive = active !== null && inside(active, at);
    nodes.push(
      isFact || isActive ? (
        <mark key={at} data-active={isActive || undefined} className={isFact ? "fact" : "passage"}>
          {part}
        </mark>
      ) : (
        part
      ),
    );
  }
  return <>{nodes}</>;
}
