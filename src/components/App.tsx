"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { InputError, readFiles, type Input } from "@/lib/extract";
import { finalize, type Explanation } from "@/lib/finalize";
import { MESSAGES, type ErrorCode } from "@/lib/i18n";
import { LIMITS } from "@/lib/limits";
import { SAMPLES, type Sample } from "@/lib/samples";
import { detectScam, type ScamReport } from "@/lib/scam";
import type { Lang } from "@/lib/schema";
import { Result } from "./Result";

interface Settings {
  lang: Lang;
  large: boolean;
  contrast: boolean;
}

interface View {
  result: Explanation;
  image: string | null;
  fromPhoto: boolean;
  sample: Sample | null;
}

const SETTINGS_KEY = "prosto-settings";

/** Only display settings are remembered, never documents. */
function loadSettings(): Settings {
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
  } catch {
    // Storage blocked or damaged: use defaults.
  }
  const fromUrl = new URLSearchParams(location.search).get("lang");
  const lang = [fromUrl, saved.lang].find((l): l is Lang => l === "uk" || l === "en") ?? (navigator.language.startsWith("en") ? "en" : "uk");
  return { lang, large: saved.large === true, contrast: saved.contrast === true };
}

export function App() {
  const [settings, setSettings] = useState<Settings>({ lang: "uk", large: false, contrast: false });
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [warning, setWarning] = useState<ScamReport | null>(null);
  const [pasting, setPasting] = useState(false);
  const [draft, setDraft] = useState("");
  const request = useRef<AbortController | null>(null);
  const ready = useRef(false);
  const { lang, large, contrast } = settings;
  const t = MESSAGES[lang];

  useEffect(() => {
    setSettings(loadSettings());
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dataset.large = String(large);
    root.dataset.contrast = String(contrast);
    // The first run still holds the defaults, not the user's saved choice.
    if (!ready.current) {
      ready.current = true;
      return;
    }
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ lang, large, contrast }));
    } catch {
      // Private mode: settings last until the tab is closed.
    }
  }, [lang, large, contrast]);

  useEffect(() => {
    const url = view?.image;
    return () => {
      if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
    };
  }, [view?.image]);

  const run = useCallback(async (getInput: () => Promise<Input>, l: Lang, image: string | null, fromPhoto: boolean) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(null);
    setWarning(null);
    let text = "";
    try {
      const input = await getInput();
      if ("text" in input) text = input.text;
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: l, ...input }),
        signal: controller.signal,
      });
      const body = await res.json().catch(() => ({ error: "upstream" }));
      if (controller.signal.aborted) return;
      if (res.ok) {
        setView({ result: body as Explanation, image, fromPhoto, sample: null });
        setDraft("");
        setPasting(false);
      } else {
        setError(body.error in MESSAGES.uk.errors ? body.error : "upstream");
        if (body.scam?.suspicious) setWarning(body.scam);
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof InputError ? e.code : "offline");
      const local = detectScam(text);
      if (local.suspicious) setWarning(local);
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }, []);

  function pick(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length) return;
    const isPhoto = files[0]!.type.startsWith("image/");
    void run(() => readFiles(files), lang, isPhoto ? URL.createObjectURL(files[0]!) : null, isPhoto);
  }

  function openSample(sample: Sample, l: Lang) {
    setError(null);
    setWarning(null);
    setView({ result: finalize(sample.drafts[l], sample.text, l), image: `/samples/${sample.id}.png`, fromPhoto: false, sample });
  }

  function switchLang() {
    const next: Lang = lang === "uk" ? "en" : "uk";
    setSettings({ ...settings, lang: next });
    if (view?.sample) openSample(view.sample, next);
    else if (view) {
      const { source } = view.result;
      setView(null);
      void run(async () => ({ text: source }), next, null, view.fromPhoto);
    }
  }

  function cancel() {
    request.current?.abort();
    setBusy(false);
  }

  return (
    <>
      <header className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-4">
        <span className="text-2xl font-bold">Prosto</span>
        <div role="group" aria-label={t.settings} className="flex flex-wrap gap-2">
          <button type="button" className="chip" aria-pressed={large} onClick={() => setSettings({ ...settings, large: !large })}>
            {t.largeText}
          </button>
          <button type="button" className="chip" aria-pressed={contrast} onClick={() => setSettings({ ...settings, contrast: !contrast })}>
            {t.contrast}
          </button>
          <button type="button" className="chip" lang={lang === "uk" ? "en" : "uk"} onClick={switchLang}>
            {t.switchLang}
          </button>
        </div>
      </header>

      {view ? (
        <Result result={view.result} lang={lang} t={t} image={view.image} fromPhoto={view.fromPhoto} onBack={() => setView(null)} />
      ) : (
        <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-8">
          <h1 className="whitespace-pre-line text-5xl font-bold leading-tight">{t.tagline}</h1>
          <p className="mt-4 max-w-xl text-xl">{t.intro}</p>

          <div aria-live="polite">
            {busy && (
              <div className="mt-8 rounded-2xl border-2 border-line p-5" data-testid="loading">
                <p className="text-xl font-semibold">{t.loading}</p>
                <div className="progress" />
                <button type="button" className="btn mt-4" onClick={cancel}>
                  {t.cancel}
                </button>
              </div>
            )}
            {warning && (
              <div className="mt-8 rounded-2xl bg-danger p-5 text-on-danger" data-testid="scam-banner">
                <h2 className="text-3xl font-bold">{t.scamTitle}</h2>
                <p className="mt-2 text-xl">{t.scamLead}</p>
                <ul className="mt-3 list-disc pl-6">
                  {warning.signals.map((s) => (
                    <li key={s}>{t.signals[s]}</li>
                  ))}
                </ul>
              </div>
            )}
            {error && (
              <div className="mt-8 rounded-2xl border-2 border-danger p-5" data-testid="error">
                <h2 className="text-2xl font-bold">{t.errorTitle}</h2>
                <p className="mt-1 text-xl">{t.errors[error]}</p>
              </div>
            )}
          </div>

          {!busy && (
            <div className="mt-8 grid gap-3">
              <label className="btn btn-primary">
                {t.photo}
                <input type="file" accept="image/*" capture="environment" className="sr-only" data-testid="camera" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
              </label>
              <label className="btn">
                {t.file}
                <input type="file" accept="image/*,application/pdf,text/plain" multiple className="sr-only" data-testid="file" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
              </label>
              {pasting ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draft.trim()) void run(async () => ({ text: draft.trim() }), lang, null, false);
                  }}
                >
                  <label htmlFor="letter-text" className="font-semibold">
                    {t.pasteLabel}
                  </label>
                  <textarea id="letter-text" autoFocus rows={7} maxLength={LIMITS.textChars} value={draft} onChange={(e) => setDraft(e.target.value)} className="mt-2 w-full rounded-xl border-2 border-line bg-card p-4" />
                  <button type="submit" className="btn btn-primary mt-3 w-full">
                    {t.explain}
                  </button>
                </form>
              ) : (
                <button type="button" className="btn" onClick={() => setPasting(true)}>
                  {t.paste}
                </button>
              )}
            </div>
          )}

          <h2 className="mt-12 text-3xl font-bold">{t.samplesTitle}</h2>
          <p className="mt-1 text-muted">{t.samplesNote}</p>
          <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {SAMPLES.map((s) => (
              <li key={s.id}>
                <button type="button" className="sample" data-testid={`sample-${s.id}`} onClick={() => openSample(s, lang)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/samples/${s.id}.png`} alt="" width={900} height={1200} loading="lazy" />
                  <span>{s.title[lang]}</span>
                </button>
              </li>
            ))}
          </ul>

          <h2 className="mt-12 text-2xl font-bold">{t.privacyTitle}</h2>
          <p className="mt-2">{t.privacy}</p>
          <p className="mt-6">{t.disclaimer}</p>
          <p className="mt-6 text-muted">{t.footer}</p>
        </main>
      )}
    </>
  );
}
