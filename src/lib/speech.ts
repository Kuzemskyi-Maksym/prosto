import type { Lang } from "./schema";

const LOCALE: Record<Lang, string> = { uk: "uk-UA", en: "en-US" };

/** Voices load asynchronously in most browsers. */
async function voices(): Promise<SpeechSynthesisVoice[]> {
  const now = speechSynthesis.getVoices();
  if (now.length) return now;
  return new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1000);
  });
}

/** Reads text aloud. Returns false when the device has no voice for the language. */
export async function speak(text: string, lang: Lang, onEnd: () => void): Promise<boolean> {
  if (!("speechSynthesis" in window)) return false;
  const list = await voices();
  const voice = list.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(lang));
  // Some Android browsers return an empty list but still speak, so only a non-empty list without a match is a "no".
  if (!voice && list.length) return false;
  speechSynthesis.cancel();
  // Chrome stops long utterances after about 15 seconds, so speak sentence by sentence.
  const parts = text.match(/[^.!?\n]+(?:[.!?](?=\S)[^.!?\n]*)*[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = LOCALE[lang];
    if (voice) u.voice = voice;
    u.rate = 0.9;
    if (i === parts.length - 1) u.onend = onEnd;
    u.onerror = onEnd;
    speechSynthesis.speak(u);
  });
  return true;
}

export const stopSpeaking = () => {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
};
