# Devpost texts

Copy each block into the matching field.

## Project name

Prosto

## Elevator pitch

Show it an official letter. It tells you in plain words what to do and by when, and checks every date and sum against the letter.

## About the project

Track: AI for People

### Inspiration

Official letters are correct and hard to read. An older person who gets one has a simple question: what do I have to do, and by when?

"Ask a chatbot" does not solve this. In Ukraine's 2023 national digital literacy survey, 74.1% of people aged 60 to 70 had low digital skills or none (17.4% none, 56.7% low; [report, page 31](https://osvita.diia.gov.ua/uploads/1/8801-en_cifrova_gramotnist_naselenna_ukraini_2023.pdf)). And a chatbot can invent a date, which may cost a person money.

Prosto is a small holiday gift for the family. A grandchild opens it once on a grandparent's phone, sets the language and text size, and adds it to the home screen. After that there is one big button: take a photo of the letter.

### What it does

- Takes a photo, a PDF or pasted text, in Ukrainian or English.
- Says in two or three short sentences what the letter is about.
- Gives a numbered checklist with dates and sums. Each one is marked in yellow; tap it to see where it stands in the letter.
- Lists only the contacts that are in the letter, and explains hard words.
- Shows a red banner when a message looks like a scam, hides its demands and phone numbers, and gives safe steps instead.
- Reads the explanation aloud, has large text and high contrast, and sends the explanation to family.

### What is new

Prosto does not trust its own AI. The model writes a draft, and then ordinary code compares it with the letter:

- Deadlines, sums and contacts appear only as exact quotes from the document.
- Any other date, sum, percentage, period or phone number in the text must also be in the document. If not, it is replaced with "[not stated in the document]".
- The check understands that "25.01.2027" and "25 January 2027" are the same day, so it works across Ukrainian and English.

### How I built it

Next.js 15, TypeScript and Tailwind on Vercel. Google Gemini (`gemini-3.5-flash-lite`, with `gemini-3.8-flash` as the fallback) reads photos and returns structured JSON, which is validated with zod. PDFs are read in the browser with pdf.js. The fact check and the scam rules are plain TypeScript with unit tests. Playwright tests cover the whole path from upload to checklist, plus automatic accessibility checks.

### Challenges

Dates and sums are written in many ways: "1 847,36 грн", "1,847.36 UAH", "30 (тридцяти) днів". The check has to accept the same fact in another form and reject a fact that is only similar, such as "234" inside "1 234,50".

Warnings were another one. "Never tell anyone your SMS code" is good advice from a real bank, and "tell us your SMS code" is a scam. The rules have to tell them apart.

### What I learned

With people who cannot easily check an answer, a smaller promise that holds is better than a bigger one that mostly holds.

### Limits

- The check proves that a date or sum is in the letter. It does not prove that the model attached it to the right step, so each one links to its place in the letter.
- For a photo, the check uses the text that Gemini read from it. If a digit is misread there, the check cannot notice, so the app asks people to compare with the paper.
- Scam detection can miss things and can be wrong.
- Prosto does not store letters, but it sends them to Google Gemini. On the free tier Google may use that content to improve its products. The app says this on the first screen.
- It has not been tested with older people yet. That is the next step.

### What's next

Testing with older people, more languages, and a paid Gemini tier so that letters are not used for product improvement.

## Built with

nextjs, typescript, tailwindcss, google-gemini, zod, pdf.js, vitest, playwright, vercel

## Role

Solo: everything.

## AI tools used

Claude Code wrote most of the code, tests and texts from my brief. Google Gemini works inside the product. The video voice is synthetic (Kokoro, open source). Details: `docs/ai-disclosure.md` in the repository.

## Links

- Live site: https://prosto-seven.vercel.app
- Repository: https://github.com/Kuzemskyi-Maksym/prosto
- Video: TODO after the YouTube upload
