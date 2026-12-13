# Study Hub

A personal Mac desktop app for studying. It puts the reading (PDF), notes, deliverable and time management side by side, with an AI agent that can use Claude (API) or local models (Gemma via Ollama).

The build plan is in phases 0–6: Foundations → Workspace + PDF → Notes → Models + agent → Tasks & time → Deliverables → MCP.

**Read `docs/PROGRESS.md` at the start of a session.** The project's documents each do one job:

- `docs/PROGRESS.md` holds the status, next steps, open items and the last five merges. Update it on the branch before merging, and keep it to about a page.
- `docs/PLAN.md` holds the current plan only. Read it when planning or starting a slice, and change it only when a decision changes the plan.
- `docs/DECISIONS.md` says why things are the way they are, newest first. Read it when the history matters, and before reopening a settled question. When a decision is settled, add an entry with the decision, why, and what it changed.
- `docs/ARCHITECTURE.md` maps the parts that span several files. Read it before changing one of them, and update it with the code.

## Working with the user

- **Claude writes most of the code, and the user is learning Claude Code as the project goes.** When you add or change a skill, hook, rule or setting, explain what it does and why in a sentence or two.
- **Claude Code learning tasks still to do, one set per phase.** Phase 3: an `/add-agent-tool` skill and a subagent that reviews prompts. Phase 4: writing tests with Claude. Phase 5: a custom slash-command workflow for releases.
- **Stop for a design checkpoint at the end of each phase,** and before any significant UX or architecture decision. Propose a recommendation instead of picking silently.

## Commands

- `npm run dev` runs the app with hot reload
- `npm test` runs Vitest (tests live next to source as `*.test.ts`)
- `npm run typecheck`, `npm run lint`
- `npm run build:mac` packages the app

## Architecture

Electron + electron-vite + React 19 + TypeScript + Tailwind v4.

- `src/main/` is the Electron main process (Node). It owns the filesystem, SQLite, API keys, model calls, MCP servers and Google Calendar. Model code is in `src/main/agent/` (Claude through `@anthropic-ai/sdk`, local models through `ollama`), and secrets go through `src/main/secrets.ts`.
- `src/preload/` is the only bridge between the two. It exposes a typed `window.api` through `contextBridge`.
- `src/renderer/src/` is the React UI, with one folder per feature: `features/pdf`, `notes`, `library`, `agent`, `settings`, `workspace`.
- `src/shared/` holds types, IPC channel contracts and pure logic used by both sides (import as `@shared/...`).
- **Adding an IPC channel:** add it to `IpcContract` in `src/shared/ipc.ts`, then implement it in `src/main/ipc.ts`. TypeScript flags any channel that's missing. The renderer calls `window.api.invoke('channel', ...args)`.
- **Data:** SQLite via `node:sqlite`. The schema is in `src/main/db/schema.ts` (append a migration, never edit a shipped one), and queries are in `src/main/db/repo.ts`. Imported PDFs are copied to `~/Documents/Study Hub/Library/` (to `<profile>/library/` in /check-ui runs). Notes are read and written by `src/main/notes.ts`. Unlinked modules use `~/Documents/Study Hub/Notes/<Module>/` (`<profile>/notes/` in /check-ui runs).
- **Main → renderer events:** declare them in `IpcEvents` (`src/shared/ipc.ts`), send them with `emit()` in `src/main/ipc.ts`, and listen with `window.api.on(event, cb)`, which returns an unsubscribe function.
- **The agent's context:** each question carries a `<study_context>` snapshot (page, highlights, note) saved with it. Claude gets the PDF as a cached document with citations, and local models get the text extracted by `src/main/pageText.ts`, fitted into 32k tokens. Page citations are `#page=N` Markdown links, shown as chips. The map is in `docs/ARCHITECTURE.md`.
- **Seeing the UI:** use the `/check-ui` skill. It runs the app against a throwaway vault and screenshots it. The `STUDYHUB_*` dev switches are in `src/main/devHooks.ts`. Agent checks never call a real model: with `STUDYHUB_FAKE_AGENT=1` the answer is canned and ends with "Fake agent saw: …", saying what the model was sent.

## Conventions

- **Renderer code never imports Electron or Node modules,** and **secrets never leave the main process.** The detailed rules for each side are in `.claude/rules/` (see below).
- **Notes are plain `.md` files.** Each module either links to a folder (often in the user's Obsidian vault) or uses `~/Documents/Study Hub/Notes/<Module>/`. Don't add proprietary syntax. Link back to PDF positions with standard Markdown links.
- **Pure logic** (pacing maths, model routing, parsing) lives in plain functions with Vitest tests. Components stay thin.

## Path-scoped rules (`.claude/rules/`)

- `main-process.md` (for `src/main/**`) covers filesystem boundaries, note safeguards, secrets, SQL and migrations.
- `renderer.md` (for `src/renderer/**`) covers no Node imports, feature folders, thin components, Tailwind with `dark:`, and `/check-ui`.

## Git routine

- **Start every new feature, fix or change on a new branch, before editing any file.** Update `main` first (`git switch main && git pull`), then create the branch (`git switch -c feat/<topic>`). Use `feat/`, `fix/`, `refactor/`, `docs/` or `chore/`. Never edit or commit directly on `main`. If you find yourself on `main` with changes, create the branch before going further. The changes come along with it.
- **Use one branch per piece of work** (a phase can have several). When it's done and the user agrees, merge it to `main` with `--no-ff`, delete it and push `main` to the GitHub remote.
- **Commit with the `/commit` skill,** and always ask the user before each commit.
- **Make one commit per working change,** with a Conventional Commits message (`feat(library): …`).
- **A git pre-commit hook** (`.githooks/pre-commit`, enabled by `npm install`) runs typecheck, lint and tests before every commit.

## Hooks (in `.claude/settings.json`)

- Before each Edit or Write to a project file, the edit is blocked if the current branch is `main` (`.claude/hooks/require-branch.sh`). Create a work branch first.
- After each Edit or Write, Prettier formats the file (`.claude/hooks/format-file.sh`).
- When a turn ends, the project is typechecked if any TypeScript changed. Errors are sent back to Claude to fix (`.claude/hooks/typecheck.sh`).
