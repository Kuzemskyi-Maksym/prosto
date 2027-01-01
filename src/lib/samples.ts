import type { Draft, Lang } from "./schema";

export type SampleId = "heating" | "passport" | "bank" | "scam";

export interface Sample {
  id: SampleId;
  title: Record<Lang, string>;
  /** Fictional document text. Organisations, people and numbers are made up. */
  text: string;
  /**
   * Explanations written in advance, so trying a sample costs no model request.
   * They pass through the same `finalize` check as live model output.
   */
  drafts: Record<Lang, Draft>;
}

const noScam = { suspected: false, reason: null };

export const SAMPLES: Sample[] = [
  {
    id: "heating",
    title: { uk: "Борг за опалення", en: "Heating debt reminder" },
    text: `ЗРАЗОК
ТОВ «Зразок-Тепло»
вул. Зразкова, 1, м. Зразків
Вих. № 000-15 від 05.01.2027

Споживачу: Петренко Марія Іванівна (вигадана особа)

ПОВІДОМЛЕННЯ
про наявність заборгованості

Повідомляємо, що станом на 01.01.2027 за Вашим особовим рахунком обліковується заборгованість за надані послуги з постачання теплової енергії за період листопад – грудень 2026 року у розмірі 1 847,36 грн.

Керуючись умовами договору приєднання, вимагаємо здійснити погашення зазначеної заборгованості у строк до 25.01.2027 включно.

У разі незгоди з розміром нарахувань Ви маєте право звернутися із заявою про проведення звірки розрахунків до 20.01.2027.

У разі непогашення заборгованості у вказаний строк підприємство нараховуватиме пеню у розмірі 0,01 % від суми боргу за кожен день прострочення.

Довідки за телефоном: 0 800 000 000
Абонентський відділ: вул. Зразкова, 1, каб. 3`,
    drafts: {
      uk: {
        isDocument: true,
        summary: "Вам пише компанія, яка дає тепло у Вашу квартиру. Вона каже, що за листопад і грудень 2026 року Ви не доплатили 1 847,36 грн. Гроші просять сплатити до 25.01.2027.",
        steps: [
          { action: "Подивіться свої квитанції: можливо, Ви вже заплатили.", deadline: null, amount: null, evidence: null },
          { action: "Якщо сума здається неправильною, напишіть заяву, щоб її перевірили.", deadline: "до 20.01.2027", amount: null, evidence: "звернутися із заявою про проведення звірки розрахунків до 20.01.2027" },
          { action: "Якщо сума правильна, сплатіть борг.", deadline: "до 25.01.2027 включно", amount: "1 847,36 грн", evidence: "здійснити погашення зазначеної заборгованості у строк до 25.01.2027 включно" },
        ],
        contacts: [
          { label: "Телефон для запитань", value: "0 800 000 000" },
          { label: "Куди прийти", value: "вул. Зразкова, 1, каб. 3" },
        ],
        glossary: [
          { term: "Заборгованість", meaning: "Борг: гроші, які ще не заплатили." },
          { term: "Звірка розрахунків", meaning: "Перевірка, скільки Вам нарахували і скільки Ви вже заплатили." },
          { term: "Пеня", meaning: "Додаткова плата за кожен день запізнення. Тут це 0,01 % від боргу." },
        ],
        scam: noScam,
      },
      en: {
        isDocument: true,
        summary: "The company that heats your home is writing to you. It says you still owe 1,847.36 UAH for November and December 2026. It asks you to pay by 25 January 2027.",
        steps: [
          { action: "Look through your receipts. You may have paid already.", deadline: null, amount: null, evidence: null },
          { action: "If the sum looks wrong, write to the company and ask them to check it.", deadline: "до 20.01.2027", amount: null, evidence: "звернутися із заявою про проведення звірки розрахунків до 20.01.2027" },
          { action: "If the sum is right, pay the debt.", deadline: "до 25.01.2027 включно", amount: "1 847,36 грн", evidence: "здійснити погашення зазначеної заборгованості у строк до 25.01.2027 включно" },
        ],
        contacts: [
          { label: "Phone for questions", value: "0 800 000 000" },
          { label: "Where to go", value: "вул. Зразкова, 1, каб. 3" },
        ],
        glossary: [
          { term: "Заборгованість (arrears)", meaning: "A debt: money that has not been paid yet." },
          { term: "Звірка розрахунків (reconciliation)", meaning: "Checking what you were charged against what you paid." },
          { term: "Пеня (late fee)", meaning: "Extra money for every day you are late. Here it is 0.01% of the debt." },
        ],
        scam: noScam,
      },
    },
  },
  {
    id: "passport",
    title: { uk: "ЦНАП: паспорт готовий", en: "Your passport is ready" },
    text: `ЗРАЗОК
Центр надання адміністративних послуг м. Зразків
12.01.2027 № 000/27

ПОВІДОМЛЕННЯ
про готовність результату адміністративної послуги

Шановний Іване Петровичу! (вигадана особа)

Інформуємо, що документ, оформлений за Вашою заявою від 14.12.2026, а саме паспорт громадянина України у формі картки, виготовлено та доставлено до ЦНАП.

Для отримання документа заявнику необхідно особисто з'явитися до ЦНАП за адресою: вул. Зразкова, 10, вікно № 4, маючи при собі попередній паспорт та довідку про прийняття заяви.

Години прийому: понеділок – четвер з 9:00 до 17:00.

Телефон для довідок: 0 800 000 000`,
    drafts: {
      uk: {
        isDocument: true,
        summary: "Ваш новий паспорт-картка готовий. Його треба забрати самому в ЦНАП. Це добра новина, платити в листі нічого не просять.",
        steps: [
          { action: "Знайдіть старий паспорт і довідку, яку Вам дали, коли Ви подавали заяву.", deadline: null, amount: null, evidence: "маючи при собі попередній паспорт та довідку про прийняття заяви" },
          { action: "Прийдіть до ЦНАП особисто, до вікна № 4.", deadline: "понеділок – четвер з 9:00 до 17:00", amount: null, evidence: "особисто з'явитися до ЦНАП за адресою: вул. Зразкова, 10, вікно № 4" },
        ],
        contacts: [
          { label: "Куди прийти", value: "вул. Зразкова, 10, вікно № 4" },
          { label: "Телефон для запитань", value: "0 800 000 000" },
        ],
        glossary: [
          { term: "ЦНАП", meaning: "Центр, де видають паспорти, довідки та інші документи." },
          { term: "Заявник", meaning: "Людина, яка подала заяву. Тут це Ви." },
        ],
        scam: noScam,
      },
      en: {
        isDocument: true,
        summary: "Your new passport card is ready. You need to collect it yourself from the public service centre. This is good news, and the letter does not ask for any payment.",
        steps: [
          { action: "Find your old passport and the slip you were given when you applied.", deadline: null, amount: null, evidence: "маючи при собі попередній паспорт та довідку про прийняття заяви" },
          { action: "Go to the centre in person, to window 4.", deadline: "понеділок – четвер з 9:00 до 17:00", amount: null, evidence: "особисто з'явитися до ЦНАП за адресою: вул. Зразкова, 10, вікно № 4" },
        ],
        contacts: [
          { label: "Where to go", value: "вул. Зразкова, 10, вікно № 4" },
          { label: "Phone for questions", value: "0 800 000 000" },
        ],
        glossary: [
          { term: "ЦНАП (public service centre)", meaning: "An office that gives out passports, certificates and other papers." },
          { term: "Заявник (applicant)", meaning: "The person who applied. Here it is you." },
        ],
        scam: noScam,
      },
    },
  },
  {
    id: "bank",
    title: { uk: "Лист від банку (англійською)", en: "Letter from a bank" },
    text: `SAMPLE
Sample Bank (fictional)
1 Sample Street, Sampletown
11 January 2027

Dear Mrs Sample,

Periodic review of customer due diligence information

In accordance with our regulatory obligations, we are required to ensure that the identification data we hold in respect of your current account remains accurate. Our records indicate that the identity document on file has expired.

You are kindly requested to present a valid identity document at any of our branches no later than 15 February 2027. No fee is payable for this service.

Should the information not be updated by the above date, certain account functionality may be restricted until the review has been completed.

We will never ask you for your PIN, password or SMS codes.

Customer enquiries: 0 800 000 000`,
    drafts: {
      uk: {
        isDocument: true,
        summary: "Банк пише, що документ, за яким Вас записали, уже недійсний. Вас просять показати новий до 15 лютого 2027. Це безкоштовно.",
        steps: [
          { action: "Візьміть дійсний паспорт або інший документ, що посвідчує особу.", deadline: null, amount: null, evidence: "present a valid identity document" },
          { action: "Покажіть його в будь-якому відділенні цього банку.", deadline: "no later than 15 February 2027", amount: null, evidence: "at any of our branches no later than 15 February 2027" },
        ],
        contacts: [{ label: "Телефон для запитань", value: "0 800 000 000" }],
        glossary: [
          { term: "Identity document", meaning: "Документ, який підтверджує, хто Ви. Наприклад, паспорт." },
          { term: "Restricted", meaning: "Обмежено: частина дій з рахунком може тимчасово не працювати." },
        ],
        scam: noScam,
      },
      en: {
        isDocument: true,
        summary: "The bank says the ID it has for you is out of date. It asks you to show a valid one by 15 February 2027. It is free.",
        steps: [
          { action: "Take a valid passport or other ID.", deadline: null, amount: null, evidence: "present a valid identity document" },
          { action: "Show it at any branch of this bank.", deadline: "no later than 15 February 2027", amount: null, evidence: "at any of our branches no later than 15 February 2027" },
        ],
        contacts: [{ label: "Phone for questions", value: "0 800 000 000" }],
        glossary: [
          { term: "Customer due diligence", meaning: "The bank checking that it knows who its customers are." },
          { term: "Restricted", meaning: "Some things you do with the account may stop working for a while." },
        ],
        scam: noScam,
      },
    },
  },
  {
    id: "scam",
    title: { uk: "Підозріле SMS", en: "Suspicious text message" },
    text: `ЗРАЗОК (вигадане шахрайське повідомлення)

УВАГА! Вашу картку заблоковано службою безпеки банку. Для розблокування терміново назвіть код з SMS нашому оператору або перейдіть за посиланням: https://bank-zrazok-verify.example/card

Термін: протягом 30 хвилин. Інакше кошти буде списано. Нікому не кажіть про цей дзвінок!`,
    drafts: {
      uk: {
        isDocument: true,
        summary: "Хтось пише від імені банку, що Вашу картку заблоковано. Вас лякають і квапять, щоб Ви назвали код з SMS. З цим кодом у Вас можуть забрати гроші.",
        steps: [],
        contacts: [],
        glossary: [{ term: "Код з SMS", meaning: "Це як ключ від Ваших грошей. Його не можна називати нікому." }],
        scam: { suspected: true, reason: null },
      },
      en: {
        isDocument: true,
        summary: "Someone claims to be your bank and says your card is blocked. They scare and rush you so that you tell them the code from an SMS. With that code they could take your money.",
        steps: [],
        contacts: [],
        glossary: [{ term: "Код з SMS (SMS code)", meaning: "It is like a key to your money. Never tell it to anyone." }],
        scam: { suspected: true, reason: null },
      },
    },
  },
];
