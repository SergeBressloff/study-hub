# Plan

What Study Hub is for, and what gets built when. This file holds only the current plan. Status and next steps are in [PROGRESS.md](PROGRESS.md), and the reasons behind each choice are in [DECISIONS.md](DECISIONS.md).

## Goal

Studying is usually spread over several apps: one for reading and highlighting, one for notes and to-dos, a calendar, an AI chat, and Word, PowerPoint or Google Docs for what gets handed in. Study Hub puts the **reading, notes, deliverable and time management side by side** in one Mac app, with an agent that can see all of it.

The agent can use more than one kind of model. Claude is for the best answers. A local model, such as Gemma through Ollama, is for free or private work. It's a personal tool first.

## Stack

**In use**

- **App:** Electron, electron-vite, React, TypeScript and Tailwind, with resizable panes.
- **Reading:** `react-pdf` (pdf.js) draws the pages. Highlights are the app's own layer on top.
- **Notes:** CodeMirror 6, editing plain `.md` files in a folder you choose, so nothing is locked in.
- **Data:** SQLite through Node's built-in `node:sqlite`, with plain SQL and numbered migrations.
- **Models:** the Anthropic SDK for Claude and Ollama's client for local models, behind a small provider interface. A router checks every request before it's sent, and keeps local-only modules away from Claude.

**Planned**

- **Agent tools:** tools inside the app, such as creating a task, plus MCP servers through `@modelcontextprotocol/sdk`.
- **Calendar and export:** the Google Calendar API, `docx` and `pptxgenjs` for Word and PowerPoint, and Google Docs later.

## Phases

Each phase ends with a **design checkpoint**: review the screens and settle open decisions before starting the next.

### Phases 0 to 2: foundations, reading and notes (done)

- **Workspace:** Library, Reading, Notes and Agent panes side by side, with a saved layout.
- **Reading:** import PDFs into modules, highlight text or an area, and comment on highlights.
- **Notes:** one Markdown note per reading, plus other notes in the module. They save themselves, pick up edits made in other apps, and never overwrite a file that changed on disk.

### Phase 3: models and the agent (in progress)

Done: settings for Claude and local models, chat about the open reading, and answers that cite pages.

Still to build, as `feat/agent-actions`:

- **Actions:** summarise, check my notes, quiz me, and "Insert into note" for drafts. The agent never writes notes by itself.
- **Defaults for each action in Settings:** a model (Claude or local) and a thinking setting. Thinking is probably worth it for quizzes and checking notes, but makes local answers slow (about 12 s for a short one).
- **How they work:** each action is a prepared question sent through `sendMessage`, so it gets the same context and citations as the chat. "Insert into note" needs a way to add text to the open note that keeps the safeguard against overwriting a changed file.

To settle before building:

- How should actions look in the narrow agent pane: buttons, a menu or slash commands?
- What does "check my notes" compare the note against?
- Which thinking setting suits each action? For Claude, depth is set with `output_config.effort`, and the options differ by model.

### Phase 4: tasks and time management

- Each task has a deadline, a module, linked readings and deliverables, and stages with estimated hours.
- The agent proposes how to break a task into stages. You edit and accept them.
- A pacing engine compares the hours left with the free time before the deadline, and shows on track, behind, or "push X h/day".
- A weekly view lays tasks out around Google Calendar events, read-only at first.
- Tasks live in the app's database, not as checkboxes in notes.

### Phase 5: deliverables and practice

- A deliverable view: outline, then draft, then export to Word or PowerPoint. Where it goes in the window is open.
- Practice mode: flashcards, quizzes and a timed presentation run-through.

### Phase 6: MCP integrations

- An MCP client manager in the main process, set up through Settings. The first target is an Anki flashcards server, then optionally Obsidian and Google Drive.

### Later

- An onboarding agent that helps you design your own setup, templates for people who aren't students, sync, and sharing.

## How each phase is checked

- Unit tests cover the pure logic, such as model routing, page citations and, in Phase 4, pacing.
- The `/check-ui` flows drive the real app on throwaway data and screenshot it.
- After Phase 4, one full run by hand: import a real reading, highlight it, take notes with help from both Claude and a local model, create a task with stages, and see a correct status in the weekly view.
