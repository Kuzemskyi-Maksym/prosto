import { describe, expect, it } from "vitest";
import { extractFacts, findQuote, parseNumber, redactUnsupported } from "@/lib/facts";

const P = "[?]";
const clean = (text: string, source: string) => redactUnsupported(text, source, P).text;

describe("redactUnsupported keeps facts that are in the document", () => {
  it.each([
    ["Pay by 25 January 2027.", "Сплатіть до 25.01.2027"],
    ["Pay by January 25, 2027.", "Сплатіть до 25 січня 2027 року"],
    ["Сплатіть до 25 січня.", "Сплатіть до 25.01.2027 р."],
    ["Борг за грудень 2026 року.", "Борг станом на 31.12.2026"],
    ["You owe UAH 1,250.50.", "Сума боргу: 1 250,50 грн"],
    ["You owe 1250.50 hryvnias.", "Сума боргу: 1250 грн 50 коп."],
    ["Сума 1250,50 грн.", "Сума 1250 (одна тисяча двісті п'ятдесят) грн 50 коп."],
    ["У Вас є 30 днів.", "протягом 30 (тридцяти) календарних днів"],
    ["У Вас є 10 днів.", "протягом десяти робочих днів"],
    ["You have 10 days.", "протягом 10 календарних днів"],
    ["Call 0 800 000 000.", "тел. 0-800-000-000"],
    ["Call +380 44 000 00 00.", "тел. (044) 000-00-00"],
    ["Open from 9:00 to 6 pm.", "з 9.00 до 18:00"],
    ["Пеня 0,1%.", "пеня 0,1 % на день"],
    ["П'ять тисяч гривень.", "5 000 грн"],
    ["Pay by the end of the month.", "Сплатіть до кінця місяця"],
    ["You may come in person.", "Приходьте особисто"],
  ])("%s", (text, source) => expect(clean(text, source)).toBe(text));
});

describe("redactUnsupported removes facts that are not in the document", () => {
  it.each([
    ["Pay by 26 January 2027.", "до 25.01.2027", "Pay by [?]."],
    ["Сплатіть до 25 січня 2028.", "до 25.01.2027", "Сплатіть до [?]."],
    ["Pay by 25 January 2027.", "до 25 січня", "Pay by [?]."],
    ["Pay 1 251 грн now", "Сума 1 250 грн", "Pay [?] now"],
    ["Pay 250 грн now", "Сума 1 250 грн", "Pay [?] now"],
    ["Pay $500.", "спожито 500 кВт", "Pay [?]."],
    ["Pay $500.", "Сума 500 грн", "Pay [?]."],
    ["У Вас є 25 днів.", "до 25.01.2027", "У Вас є [?]."],
    ["Сплатіть до п'ятниці.", "Сплатіть борг", "Сплатіть до [?]."],
    ["Сплатіть завтра.", "Сплатіть борг", "Сплатіть [?]."],
    ["Pay by the end of the month.", "Сплатіть борг", "Pay by [?]."],
    ["Прийдіть наступного тижня.", "Сплатіть борг", "Прийдіть [?]."],
    ["Сплатіть у лютому.", "до 25.01.2027", "Сплатіть у [?]."],
    ["Заплатіть п'ять тисяч гривень.", "Сплатіть борг", "Заплатіть [?]."],
    ["Протягом трьох днів.", "Сплатіть борг", "Протягом [?]."],
    ["Call 0 800 111 222.", "тел. 0 800 000 000", "Call [?]."],
    ["Pay by 4 March 2027.", "due 03/04/2027", "Pay by [?]."],
    ["Come at 10:30.", "з 9:00", "Come at [?]."],
    ["Знижка 20%.", "20 грн", "Знижка [?]."],
  ])("%s", (text, source, expected) => expect(clean(text, source)).toBe(expected));
});

it("no changed digit survives, whatever the date or sum", () => {
  for (let d = 1; d <= 28; d++) {
    for (let m = 1; m <= 12; m++) {
      const date = `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.2027`;
      const sum = `${d}${m}7,50 грн`;
      const source = `Сплатіть ${sum} до ${date}.`;
      expect(clean(source, source)).toBe(source);
      const wrong = `Сплатіть ${d}${m}8,50 грн до ${String((d % 28) + 1).padStart(2, "0")}.${String(m).padStart(2, "0")}.2027.`;
      expect(clean(wrong, source)).toBe("Сплатіть [?] до [?].");
    }
  }
});

describe("findQuote", () => {
  const source = "Сума боргу:\n1 234,50  грн. Телефон «Гарячої лінії»";
  it("ignores case, line breaks and quote style, and returns original positions", () => {
    const span = findQuote("сума боргу: 1 234,50 грн", source)!;
    expect(source.slice(span.start, span.end)).toBe("Сума боргу:\n1 234,50  грн");
    expect(findQuote('"гарячої лінії"', source)).not.toBeNull();
  });
  it.each(["234,50 грн", "1 234", "34", "Сума борг", "1 235 грн", "", "   "])("rejects %j", (q) =>
    expect(findQuote(q, source)).toBeNull(),
  );
});

it("parseNumber reads Ukrainian and English formats", () => {
  const input = ["1 250,50", "1,250.50", "1.250,50", "1250", "0,125", "12,5", "1,250"];
  expect(input.map(parseNumber)).toEqual([1250.5, 1250.5, 1250.5, 1250, 0.125, 12.5, 1250]);
});

it("extractFacts stays fast on long input", () => {
  const t = performance.now();
  extractFacts("1 250 (сума прописом " + "сто двадцять ".repeat(1500));
  extractFacts("9".repeat(20_000));
  extractFacts("1 ".repeat(10_000));
  expect(performance.now() - t).toBeLessThan(2000);
});
