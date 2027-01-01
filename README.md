# Prosto

**Show it an official letter. It tells you in plain words what to do and by when.**

Prosto ("simply" in Ukrainian) is for grandparents, and for anyone who finds official language hard. Built for the 12 Days of AI hackathon, track **AI for People**.

Live demo: https://prosto-seven.vercel.app

| Home | Checklist | Where a fact comes from | Scam warning | Large text, high contrast |
| --- | --- | --- | --- | --- |
| ![Home screen](docs/screenshots/1-home.png) | ![Checklist with dates and sums](docs/screenshots/2-checklist.png) | ![A sum marked in the letter](docs/screenshots/3-source.png) | ![Red scam banner](docs/screenshots/4-scam.png) | ![Ukrainian, large text, high contrast](docs/screenshots/5-ukrainian-large-contrast.png) |

## The problem

A letter about a debt or a document can be correct and still impossible to understand. The reader needs to know what to do, by when, and whether the letter is genuine.

Asking a general chatbot is not an easy way out. In Ukraine's 2023 national survey, 74.1% of people aged 60 to 70 had low digital skills or none (17.4% none and 56.7% low). Source: [Digital Literacy Research, Ukraine 2023](https://osvita.diia.gov.ua/uploads/1/8801-en_cifrova_gramotnist_naselenna_ukraini_2023.pdf), page 31.

## How it works

```mermaid
flowchart TD
  A[Photo] -->|Gemini reads the text| T[Text of the letter]
  B[PDF] -->|pdf.js in the browser| T
  C[Pasted text] --> T
  T -->|Gemini, JSON schema, zod| D[Draft explanation]
  T --> F[Fact check, no AI]
  D --> F
  T --> S[Scam rules, no AI]
  F --> R[Summary, checklist, contacts, glossary]
  S -->|suspicious| W[Red banner and safe steps]
```

A PDF without a text layer is sent as pictures, like a photo.

## Safety

**Dates and sums are checked.** The model's draft is not trusted:

- Deadlines, sums and contacts are shown only if they are exact quotes from the document. The quoted characters are what the user sees.
- Every other date, sum, percentage, period, time and number in the text must also occur in the document. "25 January 2027" matches "25.01.2027"; "26 January" is replaced with "[not stated in the document]".
- The code is in [`src/lib/facts.ts`](src/lib/facts.ts) and [`src/lib/finalize.ts`](src/lib/finalize.ts), the tests in [`tests/unit`](tests/unit).

**Scams.** Rules look for signs such as requests for SMS codes, pressure and odd links. They work even when the model is down. For a suspicious message, Prosto hides the message's own demands and contacts.

**Privacy.** There is no database, and letter contents are never logged. Only display settings are saved, on the device. The text or photo is sent to Google Gemini. On the free tier, Google [may use it to improve its products, and people may review it](https://aistudio.google.com/docs/terms), so use the paid tier for real letters. The app tells users this.

## Run it locally

Needs Node.js 24 and a [Gemini API key](https://aistudio.google.com/apikey). The samples work without a key.

```bash
npm install
cp .env.example .env.local   # then add GEMINI_API_KEY
npm run dev
```

## Tests

```bash
npm test                          # unit tests
npm run lint && npm run typecheck
npx playwright install chromium
npm run build && npm run e2e      # browser tests, phone and desktop
```

The browser tests replace the model with fixed answers, so they do not measure the quality of Gemini's explanations.

## Limitations

- The check proves that a date or sum is in the letter, not that it belongs to that step. That is why each one links to its place in the letter.
- For photos, the check relies on the text Gemini read. A misread digit would pass, so the app asks users to compare with the paper.
- When the letter and the explanation are in different languages, a few words sometimes stay untranslated.
- Numbers written in an unusual way may be removed although they are correct. Vague wording such as "soon" is not checked.
- Scam detection can miss a scam or flag an honest message.
- Reading aloud needs a voice for the chosen language on the device.
- The rate limit is kept in memory per server instance.
- Prosto has not been tested with older users yet.
- It explains; it does not give legal advice.

## Third-party software

Next.js, React, Tailwind CSS, zod, Vitest (MIT); `@google/genai`, pdf.js, Playwright, TypeScript (Apache-2.0); axe-core (MPL-2.0); Golos Text font (OFL-1.1). The video voice is Kokoro-82M (Apache-2.0).

## AI disclosure

Most of the code and texts were written with Claude Code from the author's brief. The product uses Google Gemini. Explanations of the built-in samples were prepared in advance. Details: [docs/ai-disclosure.md](docs/ai-disclosure.md).

## License

[MIT](LICENSE). Author: Maksym Kuzemskyi, student at Igor Sikorsky Kyiv Polytechnic Institute.
