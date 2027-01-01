/** Rule-based scam signals. Runs without AI, so it still works when the model is unavailable. */

export type ScamSignal = "code" | "card" | "transfer" | "urgent" | "threat" | "link" | "prize" | "secret" | "family";

export interface ScamReport {
  suspicious: boolean;
  signals: ScamSignal[];
}

const W = "[\\s\\p{P}]+";
const rx = (s: string) => new RegExp(s, "giu");

const ASK = "назв[іи]ть|назвати|повідом(?:те|ити|ляйте)|продиктуйте|надішліть|надіслати|введіть|ввести|вкажіть|вказати|скажіть|підтвердіть|send|tell|give|provide|enter|confirm|share|reply with|submit|read out";

const RULES: { signal: ScamSignal; weight: number; re: RegExp }[] = [
  {
    signal: "code", weight: 3,
    re: rx(`(?:${ASK})(?:${W}[\\p{L}\\p{N}]+){0,6}?${W}(?:код\\p{L}*(?:${W}(?:з|із|підтвердження|sms|смс))|cvv2?|cvc2?|пін-?код\\p{L}*|pin(?:${W}code)?|парол\\p{L}+|(?:sms|verification|security|one-time|confirmation)${W}code|password|otp)(?!\\p{L})`),
  },
  {
    signal: "card", weight: 2,
    re: rx(`(?:${ASK})(?:${W}[\\p{L}\\p{N}]+){0,5}?${W}(?:(?:номер|дані|реквізити)${W}(?:\\p{L}+${W})?картк\\p{L}+|card${W}(?:number|details))`),
  },
  {
    signal: "transfer", weight: 2,
    re: rx("(?:перека(?:жіть|зати|зуйте)|перерах(?:уйте|увати)|transfer|wire)(?:[\\s\\p{P}]+[\\p{L}\\p{N}]+){0,8}?[\\s\\p{P}]+(?:на[\\s\\p{P}]+(?:\\p{L}+[\\s\\p{P}]+)?картк\\p{L}+|безпечн\\p{L}+[\\s\\p{P}]+рахун\\p{L}+|safe account|secure account|gift cards?|bitcoin|crypto\\p{L}*|криптовалют\\p{L}+)|buy(?:[\\s\\p{P}]+\\p{L}+){0,3}[\\s\\p{P}]+gift cards?"),
  },
  {
    signal: "urgent", weight: 1,
    re: rx("терміново|негайно|протягом\\s+(?:\\d+|однієї|двох)?\\s*(?:годин\\p{L}*|хвилин\\p{L}*)|urgent(?:ly)?|immediately|within\\s+\\d+\\s+(?:hours?|minutes?)|act now|останн(?:є|ій)\\s+(?:попередження|шанс)|final warning"),
  },
  {
    signal: "threat", weight: 1,
    re: rx("(?:карт\\p{L}+|рахун\\p{L}+|account|card)(?:[\\s\\p{P}]+\\p{L}+){0,4}?[\\s\\p{P}]+(?:за)?блок\\p{L}+|(?:account|card)(?:[\\s\\p{P}]+\\p{L}+){0,4}?[\\s\\p{P}]+(?:blocked|suspended|closed|locked)|кримінальн\\p{L}+ (?:справ\\p{L}+|відповідальн\\p{L}+)|arrest"),
  },
  {
    signal: "link", weight: 2,
    re: rx("(?:https?://)?(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|goo\\.su|clck\\.ru)/\\S+|(?:https?://)?[\\p{L}\\p{N}.-]*(?:bank|pay|diia|privat|mono|gov|poshta|verify|secure|vyplat|dopomoha)[\\p{L}\\p{N}]*-[\\p{L}\\p{N}.-]*\\.(?:example|xyz|top|site|online|click|info|shop|icu|live|ru|cc|pw)(?!\\p{L})\\S*|https?://\\d{1,3}(?:\\.\\d{1,3}){3}\\S*"),
  },
  {
    signal: "prize", weight: 2,
    re: rx("ви\\s+(?:виграли|стали\\s+переможцем)|ваш\\s+виграш|you(?:['’]ve| have)?\\s+won|claim\\s+your\\s+(?:prize|reward)|congratulations.{0,40}(?:prize|winner)"),
  },
  {
    signal: "secret", weight: 2,
    re: rx("(?:нікому\\s+не\\s+(?:кажіть|говоріть|розповідайте)|не\\s+(?:кажіть|говоріть|розповідайте)\\s+(?:нікому|рідним|родичам)|do\\s+not\\s+tell\\s+(?:anyone|your\\s+family)|don['’]t\\s+tell\\s+(?:anyone|your\\s+family)|keep\\s+(?:this|it)\\s+(?:a\\s+)?secret)"),
  },
  {
    signal: "family", weight: 2,
    re: rx("(?:мам[оа]|бабус[юя]|тат[оу]|mum|mom|grandma)[\\s\\p{P}]+(?:\\p{L}+[\\s\\p{P}]+){0,8}?(?:нов(?:ий|ого)\\s+номер\\p{L}*|new\\s+number)"),
  },
];

// "Ніколи не повідомляйте код із SMS" is good advice, not a scam.
const NEGATION = /(?:^|\s)(?:не|ніколи|нікому|never|not|don['’]t|won['’]t)(?:\s+\S+){0,2}\s*$/iu;
const NEGATABLE = new Set<ScamSignal>(["code", "card", "transfer"]);

// Only the same clause counts: "Не зволікайте, назвіть код" still asks for the code.
function negated(text: string, at: number): boolean {
  const clause = text.slice(Math.max(0, at - 80), at).split(/[.,:!?;–—]/).pop() ?? "";
  return NEGATION.test(clause);
}

export function detectScam(text: string): ScamReport {
  const signals: ScamSignal[] = [];
  let score = 0;
  for (const { signal, weight, re } of RULES) {
    const hit = [...text.matchAll(re)].some((m) => !(NEGATABLE.has(signal) && negated(text, m.index)));
    if (!hit) continue;
    signals.push(signal);
    score += weight;
  }
  return { suspicious: score >= 3, signals };
}
