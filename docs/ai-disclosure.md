# AI disclosure

AI was used heavily in this project. This page says where.

| Where | Tool | What it did |
| --- | --- | --- |
| Development | Claude Code (Anthropic, model Claude Opus 5.6) | Wrote the code, tests, documentation, sample letters and the video script from the author's written brief |
| In the product | Google Gemini API (`gemini-3.5-flash-lite`, with `gemini-3.8-flash` as the fallback) | Reads text from photos and drafts the explanation |
| Sample explanations | Claude Code | The explanations of the four built-in samples were written in advance; they are not live Gemini output. The same fact check runs on them |
| Video narration | Kokoro-82M, an open-source voice model run locally | Synthetic voice |

Not AI: the fact check (`src/lib/facts.ts`) and the scam rules (`src/lib/scam.ts`) are ordinary code that runs without a model.

The idea, the choice of audience and the requirements come from the author, Maksym Kuzemskyi.

## Checked by me

To be ticked by the author, not by AI.

- [ ] I opened the live site on my phone and in a private window.
- [ ] I tried a real photo of a letter and compared every date and sum with the paper.
- [ ] I opened the source of the 74% figure and found it on page 31.
- [ ] I read the Devpost text, and it is true.
- [ ] I watched the whole video with sound.
- [ ] I read the code of the fact check and can explain how it works.
