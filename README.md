# Study Hub

A Mac desktop app for reading papers and taking notes, with an AI agent alongside. The PDF, your notes and the agent share one window, and the agent works from what you have in front of you: the reading, the page you're on, your highlights and your note.

![Study Hub with a paper open, highlights, a note, and an answer that cites pages](docs/screenshot.png)

<sub>The paper is Gao et al., [Enabling Large Language Models to Generate Text with Citations](https://aclanthology.org/2023.emnlp-main.398/) (EMNLP 2023), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with highlights and a comment added in the app. The answer is from Gemma 4 26B, running locally.</sub>

## What it does

- **Read and highlight PDFs.** Highlight text or an area, add comments that show on hover, and pin them open while you write.
- **Take notes in plain Markdown.** Notes are `.md` files in a folder you choose, such as an Obsidian vault. Changes made in other apps appear live, and a file that changed on disk is never overwritten.
- **Ask about the reading.** Use Claude through its API, or a local model through Ollama. Answers cite pages, and clicking a citation takes you there.
- **Keep material on your Mac.** Mark a module as local-only and its readings and notes are never sent to Claude.

## How the agent works

The two kinds of model get the same material in different ways, because they have very different amounts of room:

|                               | Claude                                                          | Local model                                                                      |
| ----------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Reading**                   | The PDF itself, or its text if the file is too big              | Its text, or the pages around the current one if it's too long                   |
| **Highlights, note and page** | A snapshot with each question, holding only what changed        | All of it, fresh with each question                                              |
| **Citations**                 | Claude's own citations, with the cited passage shown on hover   | References such as "(p. 12)", turned into links                                  |
| **Reuse**                     | The PDF and the chat so far are cached, so follow-ups cost less | The prompt runs from what rarely changes to what often does, for Ollama to reuse |

A few decisions behind it:

- **You can see what the agent sees.** A line above the question box says what the next question will include, e.g. `PDF · 7 highlights · note · p. 12`, or `pp. 9–15 of 40` when a long reading doesn't fit.
- **Local-only is enforced where requests are sent.** The check runs in the main process before any request, not just in the interface, and it's covered by tests.
- **Once saved, the API key never leaves the main process** except to call Claude. It's encrypted with a key held in the macOS Keychain.
- **The agent can't edit your notes.** It reads them, and you decide what goes in.

## Status

Reading, highlights, notes and the agent chat all work. Next are one-click actions: summarise, check my notes, and quiz me. Tasks and time planning, writing up deliverables, and MCP integrations are planned but not built. See the [plan](docs/PLAN.md), the [progress so far](docs/PROGRESS.md) and the [reasoning behind each design decision](docs/DECISIONS.md).

## Run it

You need macOS, Node.js 22.13 or later, and at least one of:

- a Claude API key, which you paste into Settings (⌘,)
- [Ollama](https://ollama.com) with a model pulled, e.g. `ollama pull gemma4:26b` (about 18 GB)

```bash
git clone https://github.com/SergeBressloff/study-hub.git
cd study-hub
npm install
npm run dev
```

`npm run build:mac` packages it as an app in `dist/`.

Imported PDFs are copied to `~/Documents/Study Hub/Library/`. Highlights and chats are kept in a SQLite database in `~/Library/Application Support/study-hub/`.

## Tests

- `npm test` runs the unit tests, including the database, model routing and what each model is sent.
- `scripts/check-ui/run.sh <screenshot.png> <flow>` opens the real app on throwaway data, drives it through one of the flows in `scripts/check-ui/flows/`, and takes a screenshot. With `STUDYHUB_FAKE_AGENT=1` the agent gives a canned answer that reports what it was sent, so agent checks need no API key and cost nothing.
- A pre-commit hook runs the type checker, linter and unit tests.

## Built with

Electron, React, TypeScript, Tailwind CSS, SQLite (`node:sqlite`), CodeMirror, pdf.js, the Anthropic SDK and Ollama.

The main process (`src/main/`) owns files, the database, keys and model calls. The interface (`src/renderer/`) reaches it only through a typed bridge (`src/preload/`), and both share types and pure logic in `src/shared/`.
