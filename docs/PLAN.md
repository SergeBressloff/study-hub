# Study Hub — build plan

## Context

Today the workflow is split across several apps: Preview for reading and highlighting, Obsidian for notes and to-dos, Google Calendar for the schedule, Claude chat and Claude Code for AI help, and Word, PowerPoint or Google Docs for what gets handed in. The goal is one Mac desktop app for the student workflow: the **reading (PDF), notes, deliverable and time management side by side**, plus an agent that can use any model. Claude handles cost-no-object quality; local Gemma through Ollama handles private or free work. It's a personal tool first. Claude writes most of the code. A second goal is for the user to **learn Claude Code properly** by creating CLAUDE.md rules, skills and hooks as the project grows, with regular design discussions.

The code lives in this repo. `CLAUDE.md` covers architecture and conventions. This file covers the what and when.

## Recommended stack

- **Electron + electron-vite + React + TypeScript.** Everything is TypeScript. Node in the main process can start local MCP servers and Ollama without trouble. It's easier for Claude to build and for the user to debug than Tauri, which needs Rust. Tauri remains an option later if app size matters.
- **UI:** Tailwind with resizable panes (`react-resizable-panels`).
- **PDF:** `pdfjs-dist` plus `react-pdf-highlighter-extended` for text and area highlights and comments.
- **Notes:** CodeMirror 6 or TipTap. Notes are plain `.md` files in a folder you choose, which can be your Obsidian vault, so nothing gets locked in.
- **App data** (tasks, stages, highlights, model settings): SQLite via `better-sqlite3` and Drizzle ORM.
- **Models:** Vercel AI SDK (`ai`, `@ai-sdk/anthropic`, the Ollama provider). One `ModelRouter` picks a model from each task's privacy, cost and quality profile.
- **Agent tools:** in-app tools (read the PDF and its highlights, edit notes, create or update tasks) plus MCP servers through `@modelcontextprotocol/sdk`.
- **Integrations:** Google Calendar API (OAuth), `docx` and `pptxgenjs` for exporting to Word and PowerPoint, and Google Docs later.

## Phases

Every phase ends with a **design checkpoint**, where we review the screens and settle open decisions. It also includes a **Claude Code learning task**.

### Phase 0 — Foundations

- Run `git init`, scaffold electron-vite React-TS, set up lint, format and Vitest.
- Write `CLAUDE.md` (architecture, conventions, how to run the app).
- `.claude/settings.json` with permissions, plus a **hook** that runs Prettier and `tsc` after each edit.
- _Learning:_ how CLAUDE.md, settings and hooks work. First skill: `/new-component`.

### Phase 1 — Workspace + PDF reader

- The multi-pane shell: sidebar (modules and tasks) | PDF | notes | agent/deliverable, with a saved layout.
- Import a PDF into a module. Highlight, comment and list highlights. Save them to SQLite.
- _Learning:_ use plan mode for features. A `/check-ui` skill that launches the app and takes screenshots.

### Phase 2 — Notes linked to reading

- Markdown notes pane with the vault folder picker.
- "Send highlight to notes" inserts a quote plus a link back that opens the PDF at that spot.
- _Learning:_ path-scoped rules, such as conventions for `src/main/` and `src/renderer/`.

### Phase 3 — Models + agent

- A Settings page for model profiles: Claude (API key kept in the macOS Keychain via `safeStorage`) and Ollama/Gemma (detected locally).
- A per-task model switch, plus a quick toggle in the agent pane.
- Agent chat that has the current PDF, highlights and notes in context. Actions: summarise, draft or check notes, quiz me.
- _Learning:_ a `/add-agent-tool` skill, and a subagent for reviewing prompts.

### Phase 4 — Tasks & time management

- Each task has a deadline, a module, linked readings and deliverables, and stages with estimated hours.
- The agent proposes how to break a task into stages. You edit and accept them.
- A pacing engine compares hours left to free time before the deadline and shows on track, behind, or "push X h/day".
- Weekly view: tasks laid out around Google Calendar events, read-only at first.
- _Learning:_ a hook that blocks commits if tests fail, and writing tests with Claude.

### Phase 5 — Deliverables & practice

- A deliverable pane: outline, then draft, then export to Word or PowerPoint.
- Practice mode: flashcards, quizzes, a timed presentation run-through.
- _Learning:_ build a custom slash-command workflow for releases.

### Phase 6 — MCP integrations

- An MCP client manager in the main process that is configured through settings. First targets: an Anki flashcards MCP server, and optionally the Obsidian and Google Drive servers.

### Later

- The "design your own system" onboarding agent, templates beyond students, sync, and sharing.

## Key files (planned)

- `src/main/` — Electron main process: DB, `models/router.ts`, `mcp/manager.ts`, `integrations/gcal.ts`
- `src/renderer/` — React: `workspace/`, `pdf/`, `notes/`, `agent/`, `tasks/`
- `src/shared/` — types and IPC contracts
- `CLAUDE.md`, `.claude/settings.json`, `.claude/skills/*`, `.claude/rules/*`

## Verification

- Each phase runs `npm run dev`, and the `/check-ui` skill screenshots the key flows.
- Vitest covers the pacing engine, model routing and highlight↔note linking.
- Acceptance test after Phase 4: import a real module reading, highlight it, generate notes with both Claude and Gemma, create a task with stages, and see a correct on-track status on the weekly view.

## Status

- [x] **Phase 0 — Foundations** (done 2026-09-23)
- [ ] **Phase 1 — Workspace + PDF reader** ← next
- [ ] Phase 2 — Notes linked to reading
- [ ] Phase 3 — Models + agent
- [ ] Phase 4 — Tasks & time management
- [ ] Phase 5 — Deliverables & practice
- [ ] Phase 6 — MCP integrations

## Decisions log

Decisions made at design checkpoints. Add a line here each time one gets settled.

**Phase 0 checkpoint (2026-09-23)**

- **Pane layout:** Library | Reading | Notes | Agent. The deliverable is a tab in the Agent pane for now and may move to its own pane later.
- **Readings:** imported PDFs are copied into an app library folder, so files can't go missing.
- **Notes folder:** the app works inside the existing Obsidian vault (`~/AI_and_Society/Notes`). A Study Hub module is an existing module folder (`Term N/<Module>/`). Reading notes go in a `Reading notes/` subfolder of the module. The notes root is a setting, so it can change later.
- **Finding modules:** found automatically from the `Term N/<Module>` folders, and module folders can also be added by hand.
- **Vault safeguards:**
  - The app only rewrites notes it created (marked with `studyhub.id` in the frontmatter). It can read other notes, but the agent's edits to them need an approved diff.
  - Changes made on disk (in Obsidian) are picked up live. The app never overwrites a file that changed since it was loaded.
  - The vault is under local git (no remote) as a safety net. The first snapshot commit was made on 2026-09-23.
- **Study Hub note format:** everything the app needs goes under one `studyhub:` frontmatter key. Links back to the PDF use `studyhub://open?reading=…&page=…&hl=…`, which works from Obsidian too.
- **To-dos:** tasks live only in the app's SQLite database. They are not written into notes as `- [ ]` checkboxes.
