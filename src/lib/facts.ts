/**
 * Fact checking without AI.
 *
 * Every date, sum, duration, phone number or other number that the model writes
 * must already exist in the source document. Anything else is removed.
 */

export type FactKind = "date" | "month" | "weekday" | "relative" | "money" | "percent" | "duration" | "time" | "phone" | "number";

export interface Fact {
  kind: FactKind;
  /** Canonical value, comparable between Ukrainian and English wording. */
  key: string;
  start: number;
  end: number;
}

export interface Span {
  start: number;
  end: number;
}

// Word boundaries that understand Cyrillic (\b does not).
const L = "(?<![\\p{L}\\p{N}])";
const R = "(?![\\p{L}\\p{N}])";
const SP = "[ \\t\\u00a0\\u202f]";
const WS = "[\\s\\u00a0\\u202f]";
const AP = "['’ʼ]?";
/** "30 (тридцяти) днів": a sum or term repeated in words. */
const IN_WORDS = `(?:${WS}*\\([^()\\d]{1,80}\\))?`;

type Table<T> = [pattern: string, value: T][];
const alt = (t: Table<unknown>) => t.map(([p]) => p).join("|");
function lookup<T>(table: Table<T>, text: string): T | undefined {
  return table.find(([p]) => new RegExp(`^(?:${p})$`, "iu").test(text))?.[1];
}

const MONTHS: Table<number> = [
  ["січ(?:ень|ня|ні|нем|ню)", 1], ["лют(?:ий|ого|ому|им)", 2], ["берез(?:ень|ня|ні|нем|ню)", 3],
  ["квіт(?:ень|ня|ні|нем|ню)", 4], ["трав(?:ень|ня|ні|нем|ню)", 5], ["черв(?:ень|ня|ні|нем|ню)", 6],
  ["лип(?:ень|ня|ні|нем|ню)", 7], ["серп(?:ень|ня|ні|нем|ню)", 8], ["верес(?:ень|ня|ні|нем|ню)", 9],
  ["жовт(?:ень|ня|ні|нем|ню)", 10], ["листопад(?:а|і|ом|у)?", 11], ["груд(?:ень|ня|ні|нем|ню)", 12],
  ["january|jan\\.?", 1], ["february|feb\\.?", 2], ["march", 3], ["april|apr\\.?", 4], ["may", 5], ["june", 6],
  ["july", 7], ["august|aug\\.?", 8], ["september|sept?\\.?", 9], ["october|oct\\.?", 10],
  ["november|nov\\.?", 11], ["december|dec\\.?", 12],
];

const WEEKDAYS: Table<number> = [
  ["понеділ(?:ок|ка|ку|ком)", 1], ["вівтор(?:ок|ка|ку|ком)", 2], ["серед(?:а|и|у|і|ою)", 3], ["четвер(?:га|гу|гом)?", 4],
  [`п${AP}ятниц(?:я|і|ю|ею)`, 5], ["субот(?:а|и|у|і|ою)", 6], ["неділ(?:я|і|ю|ею)", 7],
  ["mondays?", 1], ["tuesdays?", 2], ["wednesdays?", 3], ["thursdays?", 4], ["fridays?", 5], ["saturdays?", 6], ["sundays?", 7],
];

const RELATIVE: Table<string> = [
  ["післязавтра|day after tomorrow", "+2"], ["завтра|tomorrow", "+1"], ["сьогодні|today|tonight", "0"], ["вчора|yesterday", "-1"],
  ["наступн(?:ого|ий|ому) тиж(?:ня|день|ні)|next week", "+1w"], ["наступн(?:ого|ий|ому) місяц(?:я|ь|і)|next month", "+1m"],
  ["(?:до )?кін(?:ця|ець|ці) тижня|(?:the )?end of the week", "w"], ["(?:до )?кін(?:ця|ець|ці) місяця|(?:the )?end of the month", "m"],
];

const CURRENCIES: Table<string> = [
  ["грн\\.?|гривень|гривн(?:я|і|ю|ях|ями|ею)|uah|hryvnias?|₴", "UAH"],
  ["usd|долар(?:а|и|ів)?|dollars?|\\$", "USD"],
  ["eur|євро|euros?|€", "EUR"],
  ["gbp|фунт(?:а|и|ів)?|pounds?|£", "GBP"],
];

const UNITS: Table<string> = [
  ["дн(?:і|ів|я|ем|ями|ях)|день|діб|доб[аиуі]|days?", "day"],
  ["тиж(?:день|ні|нів|ня)|weeks?", "week"],
  ["місяц(?:ь|і|ів|я)|months?", "month"],
  ["рок(?:и|ів|у)|рік|years?", "year"],
  ["годин(?:а|и|у)?|год\\.?|hours?", "hour"],
  ["хвилин(?:а|и|у)?|хв\\.?|minutes?|mins?", "minute"],
];

const SCALES: Table<number> = [
  ["тис\\.?|тисяч(?:а|і|у)?|thousand|k", 1e3],
  ["млн\\.?|мільйон(?:а|и|ів)?|million", 1e6],
  ["млрд\\.?|мільярд(?:а|и|ів)?|billion", 1e9],
];

const NUMBER_WORDS: Table<number> = [
  ["один|одна|одну|одного|однієї|одне|one", 1], ["два|дві|двох|two", 2], ["три|трьох|three", 3], ["чотири|чотирьох|four", 4],
  [`п${AP}ят[ьи]|п${AP}ятьох|five`, 5], ["шіст[ь]|шести|six", 6], ["сім|семи|seven", 7], ["вісім|восьми|eight", 8],
  [`дев${AP}ят[ьи]|nine`, 9], ["десят[ьи]|ten", 10], ["одинадцят[ьи]|eleven", 11], ["дванадцят[ьи]|twelve", 12],
  ["тринадцят[ьи]|thirteen", 13], ["чотирнадцят[ьи]|fourteen", 14], [`п${AP}ятнадцят[ьи]|fifteen`, 15],
  ["шістнадцят[ьи]|sixteen", 16], ["сімнадцят[ьи]|seventeen", 17], ["вісімнадцят[ьи]|eighteen", 18],
  [`дев${AP}ятнадцят[ьи]|nineteen`, 19], ["двадцят[ьи]|twenty", 20], ["тридцят[ьи]|thirty", 30], ["сорока?|forty", 40],
  [`п${AP}ятдесяти?|fifty`, 50], [`п${AP}ятдесят(?:ь)?`, 50], ["шістдесяти?|sixty", 60], ["сімдесяти?|seventy", 70],
  ["вісімдесяти?|eighty", 80], [`дев${AP}яност[оа]|ninety`, 90], ["сто|ста", 100], ["двісті|двохсот", 200],
  ["триста|трьохсот", 300], ["чотириста|чотирьохсот", 400], [`п${AP}ятсот`, 500], ["шістсот", 600], ["сімсот", 700],
  ["вісімсот", 800], [`дев${AP}ятсот`, 900],
];

// 1250 | 1 250,50 | 1,250.50 | 1.250,50
const NUM =
  "\\d{1,3}(?:[ \\u00a0\\u202f'’]\\d{3})+(?:[.,]\\d{1,2})?(?!\\d)|\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?(?!\\d)|\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?(?!\\d)|\\d+(?:[.,]\\d+)?";
const WORD_NUM = `(?:(?:${alt(NUMBER_WORDS)}|${alt(SCALES)}|hundred)${R}[\\s-]+(?:and${WS}+)?)+`;
const WORK_DAYS = `(?:(?:календарн|робоч|банківськ)\\p{L}+|calendar|working|business)`;

export function parseNumber(raw: string): number {
  let s = raw.replace(/[\s\u00a0\u202f'’]/g, "");
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (/^[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  else s = s.replace(",", ".");
  return Number(s);
}

function parseWords(raw: string): number {
  let total = 0;
  let group = 0;
  for (const word of raw.trim().split(/[\s-]+/)) {
    const scale = lookup(SCALES, word);
    if (scale) {
      total += (group || 1) * scale;
      group = 0;
    } else if (/^hundred$/i.test(word)) group = (group || 1) * 100;
    else group += lookup(NUMBER_WORDS, word) ?? 0;
  }
  return total + group;
}

const dateKey = (d: number, m: number, y?: number) => `${d}.${m}.${y ?? "?"}`;
const validDay = (d: number, m: number) => d >= 1 && d <= 31 && m >= 1 && m <= 12;
const money = (currency: string, n: number) => `${lookup(CURRENCIES, currency)}:${n.toFixed(2)}`;

interface Rule {
  kind: FactKind;
  re: RegExp;
  /** null = not this kind of fact after all. */
  key: (m: RegExpExecArray) => string | null;
}
const rx = (body: string) => new RegExp(body, "giu");

// Order matters: an earlier rule claims its characters first.
const RULES: Rule[] = [
  {
    kind: "date",
    re: rx(`${L}(\\d{4})-(\\d{1,2})-(\\d{1,2})${R}`),
    key: (m) => (validDay(+m[3]!, +m[2]!) ? dateKey(+m[3]!, +m[2]!, +m[1]!) : null),
  },
  {
    kind: "date",
    re: rx(`${L}(\\d{1,2})([./-])(\\d{1,2})\\2(\\d{4}|\\d{2})${R}`),
    key: (m) => {
      const a = +m[1]!;
      const b = +m[3]!;
      const y = m[4]!.length === 2 ? 2000 + +m[4]! : +m[4]!;
      // 03/04/2027 can mean two different days, so only the same spelling counts as equal.
      if (m[2] === "/" && a <= 12 && b <= 12 && a !== b) return `ambiguous/${a}/${b}/${y}`;
      if (validDay(a, b)) return dateKey(a, b, y);
      return validDay(b, a) ? dateKey(b, a, y) : null;
    },
  },
  {
    kind: "date",
    re: rx(`${L}(\\d{1,2})(?:-?го|st|nd|rd|th)?${WS}+(?:of${WS}+)?(${alt(MONTHS)})${R}(?:,?${WS}+(\\d{4})${R})?`),
    key: (m) => dateKey(+m[1]!, lookup(MONTHS, m[2]!)!, m[3] ? +m[3] : undefined),
  },
  {
    kind: "date",
    re: rx(`${L}(${alt(MONTHS)})${WS}+(\\d{1,2})(?:st|nd|rd|th)?${R}(?:,?${WS}+(\\d{4})${R})?`),
    key: (m) => dateKey(+m[2]!, lookup(MONTHS, m[1]!)!, m[3] ? +m[3] : undefined),
  },
  {
    kind: "month",
    re: rx(`${L}(${alt(MONTHS)})${R}(?:,?${WS}+(\\d{4})${R})?`),
    // Lower-case "may" and "march" are ordinary English words.
    key: (m) => (/^(may|march)$/.test(m[1]!) ? null : `?.${lookup(MONTHS, m[1]!)}.${m[2] ?? "?"}`),
  },
  {
    kind: "phone",
    re: rx(`(?<![\\p{L}\\p{N}])(?:\\+${SP}?\\d(?:[ \\u00a0()\\-–]{0,2}\\d){8,13}|0(?:[ \\u00a0()\\-–]{0,2}\\d){9})${R}`),
    key: (m) => m[0].replace(/\D/g, "").replace(/^380/, "0"),
  },
  {
    kind: "money",
    re: rx(`${L}(${NUM})${SP}*(${alt(SCALES)})?${IN_WORDS}${WS}*(${alt(CURRENCIES)})${R}(?:${SP}*(\\d{1,2})${SP}*коп\\p{L}*\\.?)?`),
    key: (m) => money(m[3]!, parseNumber(m[1]!) * (m[2] ? lookup(SCALES, m[2])! : 1) + (m[4] ? +m[4] / 100 : 0)),
  },
  {
    kind: "money",
    re: rx(`([₴$€£]|${L}(?:UAH|USD|EUR|GBP))${SP}*(${NUM})(?:${SP}*(${alt(SCALES)})${R})?`),
    key: (m) => money(m[1]!, parseNumber(m[2]!) * (m[3] ? lookup(SCALES, m[3])! : 1)),
  },
  { kind: "money", re: rx(`${L}(${WORD_NUM})(${alt(CURRENCIES)})${R}`), key: (m) => money(m[2]!, parseWords(m[1]!)) },
  { kind: "percent", re: rx(`${L}(${NUM})${SP}*(?:%|відсотк\\p{L}+|percent)`), key: (m) => String(parseNumber(m[1]!)) },
  {
    kind: "time",
    re: rx(`${L}([01]?\\d|2[0-3]):([0-5]\\d)${SP}*([ap]\\.?m\\.?)?${R}`),
    key: (m) => {
      const pm = m[3] ? (/^p/i.test(m[3]) ? 12 : 0) : null;
      return `${pm === null ? +m[1]! : (+m[1]! % 12) + pm}:${m[2]}`;
    },
  },
  {
    kind: "time",
    re: rx(`${L}(1[0-2]|[1-9])${SP}*([ap])\\.?m\\.?${R}`),
    key: (m) => `${(+m[1]! % 12) + (/p/i.test(m[2]!) ? 12 : 0)}:00`,
  },
  {
    kind: "duration",
    re: rx(`${L}(\\d+)(?:-?(?:ти|х|го))?${IN_WORDS}[-\\s\\u00a0]*(?:${WORK_DAYS}${WS}+)?(${alt(UNITS)})${R}`),
    // "2027 року" is a year, not a duration.
    key: (m) => (+m[1]! > 1900 ? null : `${+m[1]!}:${lookup(UNITS, m[2]!)}`),
  },
  {
    kind: "duration",
    re: rx(`${L}(${WORD_NUM})(?:${WORK_DAYS}${WS}+)?(${alt(UNITS)})${R}`),
    key: (m) => `${parseWords(m[1]!)}:${lookup(UNITS, m[2]!)}`,
  },
  { kind: "weekday", re: rx(`${L}(${alt(WEEKDAYS)})${R}`), key: (m) => String(lookup(WEEKDAYS, m[1]!)) },
  { kind: "relative", re: rx(`${L}(${alt(RELATIVE)})${R}`), key: (m) => lookup(RELATIVE, m[1]!) ?? null },
  { kind: "number", re: rx(`(?<!\\d)(?:${NUM})(?!\\d)`), key: (m) => String(parseNumber(m[0])) },
];

export function extractFacts(text: string): Fact[] {
  const taken = new Uint8Array(text.length);
  const facts: Fact[] = [];
  for (const rule of RULES) {
    for (const m of text.matchAll(rule.re)) {
      const start = m.index;
      const end = start + m[0].length;
      if (taken.subarray(start, end).some(Boolean)) continue;
      const key = rule.key(m);
      if (key === null) continue;
      taken.fill(1, start, end);
      facts.push({ kind: rule.kind, key, start, end });
    }
  }
  return facts.sort((a, b) => a.start - b.start);
}

/** True when the same fact is present in the source document. */
function isSupported(fact: Fact, source: Fact[], sourceText: string): boolean {
  if (source.some((s) => s.kind === fact.kind && s.key === fact.key)) return true;
  switch (fact.kind) {
    case "date":
    case "month": {
      // Leaving out the day or the year is fine; adding one the document lacks is not.
      const want = fact.key.split(".");
      return source.some((s) => {
        if (s.kind !== "date" && s.kind !== "month") return false;
        const have = s.key.split(".");
        return have.length === 3 && want.every((part, i) => part === "?" || part === have[i]);
      });
    }
    case "time": {
      const [h, min] = fact.key.split(":");
      return new RegExp(`(?<![\\d.])0?${h}\\.${min}(?![\\d.]*\\d)`).test(sourceText);
    }
    case "number":
      return source.some(
        (s) =>
          (s.kind === "money" && Number(s.key.split(":")[1]) === Number(fact.key)) ||
          ((s.kind === "date" || s.kind === "month") && /^(19|20)\d\d$/.test(fact.key) && s.key.split(/[./]/).pop() === fact.key),
      );
    case "phone":
      // The same digits written without a leading 0 or +, or grouped differently.
      return new RegExp(`(?<!\\d)(?:38)?${fact.key}(?!\\d)`).test(sourceText.replace(/(?<=\d)[ \u00a0()\-–]+(?=\d)/g, ""));
    default:
      return false;
  }
}

/** Replaces every fact that the source does not contain. */
export function redactUnsupported(text: string, sourceText: string, placeholder: string): { text: string; removed: string[] } {
  const source = extractFacts(sourceText);
  const removed: string[] = [];
  let out = "";
  let at = 0;
  for (const f of extractFacts(text)) {
    if (isSupported(f, source, sourceText)) continue;
    removed.push(text.slice(f.start, f.end));
    out += text.slice(at, f.start) + placeholder;
    at = f.end;
  }
  return { text: out + text.slice(at), removed };
}

const SAME_CHAR: Record<string, string> = {
  "’": "'", "ʼ": "'", "‘": "'", "`": "'", "“": '"', "”": '"', "„": '"', "«": '"', "»": '"', "–": "-", "—": "-",
};

/** Lower-cases, unifies quotes and collapses whitespace, remembering original positions. */
function normalise(text: string): { text: string; map: number[] } {
  let out = "";
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    const space = /\s/.test(c);
    if (space && (out === "" || out.endsWith(" "))) continue;
    const low = (SAME_CHAR[c] ?? c).toLowerCase();
    out += space ? " " : low.length === 1 ? low : c;
    map.push(i);
  }
  return { text: out, map };
}

/** Finds a quote in the source. A quote may not cut a number or word in half: "234" is not in "1 234,50". */
export function findQuote(quote: string, source: string): Span | null {
  const q = normalise(quote).text.trim();
  if (!q) return null;
  const s = normalise(source);
  for (let i = s.text.indexOf(q); i >= 0; i = s.text.indexOf(q, i + 1)) {
    const before = s.text.slice(Math.max(0, i - 2), i);
    const after = s.text.slice(i + q.length, i + q.length + 2);
    const cutsNumber = (/^\d/.test(q) && /\d[ .,]?$/.test(before)) || (/\d$/.test(q) && /^[ .,]?\d/.test(after));
    const cutsWord = (/^\p{L}/u.test(q) && /\p{L}$/u.test(before)) || (/\p{L}$/u.test(q) && /^\p{L}/u.test(after));
    if (cutsNumber || cutsWord) continue;
    return { start: s.map[i]!, end: s.map[i + q.length - 1]! + 1 };
  }
  return null;
}
