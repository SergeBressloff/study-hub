# Decision log

Why Study Hub is built the way it is, newest first. The current plan is in [PLAN.md](PLAN.md), and progress is in [PROGRESS.md](PROGRESS.md).

Each new entry gives the **decision**, **why** it was made, and what it **changed**. Older decisions stay as they were written. When one is replaced, it's struck through or the newer entry says so.

## 2026-12-13: Separate files for the plan, progress and decisions

- **Decision.** `PLAN.md` holds only the current plan, `PROGRESS.md` the status and next steps, and this file the history. How the agent's context works moved to `ARCHITECTURE.md`.
- **Why.** One file had grown to 30 KB, most of it past decisions, and it was read in full at the start of every session. Parts of the plan had also gone out of date.
- **Changed.** `CLAUDE.md` now says to read `PROGRESS.md` first, and the `/commit` skill says when to update each file.

## 2026-12-13: Getting ready to go public

- **No Deliverable tab until Phase 5.** It only held a placeholder, so the Agent pane now has a plain header like the others. Where the deliverable goes is open again (it was going to be a tab here).
- **`/check-ui` keeps its window painting when other windows cover it.** macOS stops drawing covered windows, which made flows time out (`ELECTRON_CLI_ARGS` in `run.sh`).
- **Pages cited together are separate chips:** "(p. 1, p. 2)", "(pp. 3–4; p. 9)" and "(p. 7, 9)". A longer bare number isn't taken for a page, since it's probably a year.

## 2026-09-27: Agent context plan

All three recommendations confirmed.

- **What changes during a chat goes with each question.** The PDF goes once at the start of the chat, with a cache breakpoint after it. The note, highlights and current page go as a snapshot attached to each question and saved with that message, so the chat replays exactly as sent and the cache stays valid. A new snapshot is sent only when something changed since the last one.
- **Gemma cites pages too:** its text is marked "[Page 12]", it's asked to cite as "(p. 12)", and those become the same clickable page chips as Claude's citations.
- **The agent pane shows what the agent can see,** in a line above the composer, e.g. `PDF · 7 highlights · note · p. 12`, or `pp. 9–15 of 40` when a local model only gets part of a long reading.
- **Page text** is extracted in the main process with pdf.js (`src/main/pageText.ts`), whose worker runs in-process. `pdfjs-dist` is a direct dependency, pinned to exactly the version react-pdf uses, so there's only one copy.
- **Gemma's context is rebuilt for every question (settled while building step 2).** Replaying per-question snapshots would stack copies of the note in its 32k context. Its prompt runs from what rarely changes to what often does: instructions, the reading's pages, highlights, note, then as much of the recent chat as fits, with the current page on the latest question. Ollama reuses the unchanged start of a prompt, so a note edit doesn't make it re-read the pages. The context is shared out in fixed amounts (`LOCAL_BUDGET` in `context.ts`: 6k tokens kept for the answer, pages 12k, note 4k, highlights 3k, the chat gets the rest). Tokens are estimated at 3.5 characters each, on the high side.
- **Gemma's pages:** the whole reading when it fits, otherwise the pages around the current one. That window stays put while the student reads inside it, so the prompt's start doesn't change.
- **Snapshots are saved with every question,** whichever model answers, so switching a chat to Claude later still replays the full context.
- **Before each question, the agent pane saves pending note edits** (`saveAllNotes`), because the note is read from disk.
- **Claude gets the PDF (step 3)** as a `document` block at the start of the chat's first question, with citations on and its own cache breakpoint, so it stays cached while the chat after it changes (`document.ts`, `documentBlock` in `providers.ts`). That's for PDFs up to 20 MB (a request can be 32 MB, and base64 adds a third) and 600 pages (100 on Haiku, whose context is 200k).
- **A bigger PDF goes as its text:** a custom-content document with one block per page, so a citation's block index gives the page. Beyond 400k tokens (100k on Haiku), pages far from the student become "(left out to fit)", keeping each page at its index. A scan too big to send gets the "can't read it" prompt.
- **Page text is extracted on a reading's first Claude question too,** to count its pages. It's saved, so this happens once.
- **Page citations are Markdown links to `#page=12`** (`src/shared/citations.ts`). Claude's citations become `[p. 12](#page=12 "cited passage")` after each cited passage, both while streaming (when the text block ends, since its citations can come after its text) and in the saved text (`claudeAnswerText`). References written as "(p. 12)" or "(pp. 12–14)", as Gemma is asked to cite, become links when shown. Answers sent on to another model carry plain "(p. 12)" instead.
- **The agent pane shows citations as small chips.** Hovering a Claude chip shows the passage it cites. Clicking one scrolls the Reading pane to the page and outlines the page for a moment. `Workspace` passes the page from the Agent pane to the Reading pane (`goTo`).
- **The "what the agent sees" line** sits just above the question box, e.g. `PDF · 7 highlights · note · p. 12`, with the full sentence as its tooltip. The main process works it out (`describeContext`, IPC `agent:context`) with the same decisions a question makes (`claudeAccess`, `localAccess`), without building the request. It refreshes when the page, model or chat changes, when the pointer enters the agent pane, and when the question box gets focus.
- **The fake agent says what it was sent** in a last "Fake agent saw: …" line, which the `agent-context` check reads.
- **Later, if needed:** the whole PDF is sent with every Claude question (fine for typical 1–10 MB readings). Anthropic's Files API could upload it once instead.

## 2026-09-26: Agent chat checkpoint

Tried with Claude and Gemma. All confirmed.

- **Local model:** `gemma4:26b` (Gemma 4 26B-A4B, about 18 GB) through Ollama, with a 32k context. It can use tools, see images and think.
- **Gemma thinks before answering** (Ollama's default). Answers are better but slower, since a short answer took about 12 s, mostly thinking. The actions slice will choose per action: on for quizzes and checking notes, maybe off for quick questions.
- **The Claude ⇄ Local switch is remembered per Mac** (localStorage), not per chat. Each answer's usage line says which model wrote it.
- **Chats are listed in a dropdown** at the top of the Agent tab, to fit the narrow pane. A proper list can come later.
- **System prompt tone:** British English, aimed at helping the student understand rather than handing over answers. The prompt-review subagent will review it.
- **What the agent sees so far:** only the reading's title and module name, plus the chat. The PDF, highlights and note arrive in `feat/agent-context`.
- **Checks never call a real model:** `/check-ui` agent flows run with `STUDYHUB_FAKE_AGENT=1` (a canned, streamed answer).

## 2026-09-26: Phase 3 plan

- **SDKs:** the official Anthropic SDK for Claude and Ollama's client for Gemma, behind our own small provider interface in `src/main/agent/`. This replaces the Vercel AI SDK. It keeps Claude's own features: it reads the PDF itself, cites pages, and caches repeated context.
- **Default Claude model: Sonnet 5.** It can be switched per chat and per action. The model list comes from the API (checked when the key is tested), so it isn't hardcoded.
- **API key:** encrypted with `safeStorage` (its key lives in the macOS Keychain), stored in the database and never returned over IPC.
- **Context:** Claude gets the PDF file itself (cached, with page citations that jump to the page). Gemma gets the reading's text, extracted once with pdf.js and kept in SQLite. Both get the highlights with their comments, the current page and the reading's note.
- **Chat history is saved per reading** in SQLite, with "New chat" to start fresh.
- **Local-only modules:** a per-module flag. The router never sends that module's readings or notes to Claude, and tests check it.
- **The agent never writes notes by itself.** Drafts come with an "Insert into note" button, so the vault safeguards and "notes are for your thoughts" still hold.
- **Per-task model switch:** tasks arrive in Phase 4, so for now each action (summarise, check notes, quiz) has its own default model in Settings.
- **Slices, one branch each:** `feat/model-settings` (Settings, key, Ollama detection) → `feat/agent-chat` (adapters, router, streaming, chat UI) → `feat/agent-context` (PDF, highlights and note in context, citations) → `feat/agent-actions` (summarise, check notes, quiz, insert into note) → learning (`/add-agent-tool` skill, prompt-review subagent). There's a design checkpoint after `feat/agent-chat`.
- **Setup for the user:** an Anthropic Console API key, and Ollama installed with a Gemma model pulled.

## 2026-09-26: Highlights list

Before Phase 3, after testing.

- **Picking a highlight in "Highlights ▾"** scrolls to it and then opens its editor, as clicking it on the page would.
- **Each row has a trash button** (shown on hover) that deletes the highlight with no confirmation, like the editor's. The list stays open, to delete several. This also reaches highlights hidden under others, which clicking on the page can't.

## 2026-09-26: Highlight colours

Before Phase 3, after testing.

- **The new-highlight toolbar stays open after a colour,** with that dot marked, until you click away or press Esc. Another colour recolours the same highlight, and "Comment" opens the editor on it, so there's no need to reselect the text to add a comment.
- **In the editor, a colour shows on the page as soon as it's picked.** Clicking away saves it (as it does the comment). Esc puts the old colour back.
- Highlight updates now show at once, before the database answers (`useHighlights.update`), so a saved colour doesn't flash back.

## 2026-09-26: Pinned comments

Before Phase 3. Option A of four (pin on the card; a dock, click-to-pin and a hold-key were considered).

- **Hover stays the default.** A pin icon in the comment card keeps it open. A pinned card shows a filled pin, which unpins it (no separate ×, since it would do the same).
- **A pinned card stays open** while the mouse leaves, you click or type in the notes, and the PDF scrolls or zooms. It sits in the scrolled pages just below its highlight, so it moves with the text (`PinnedComments.tsx`, `pinnedCardPosition` in `geometry.ts`).
- **Several can be pinned at once.** Hovering over a pinned highlight doesn't open a second card. Clicking a pinned card opens the editor, and the card steps aside while it's open.
- **Pins are a working state, not data:** they aren't saved, so a reopened reading starts clear. Esc doesn't close them, because Esc in the notes shouldn't reach the PDF.
- **Possible later:** if a pinned highlight scrolling out of view gets in the way, dock the card at the pane's edge (option B).

## 2026-09-26: Notes Live Preview

Before Phase 3.

- **Marks hide away from the cursor,** as in Obsidian's Live Preview: `#` on headings and the `**`, `*`, `~~` and backticks around inline styles. They come back on the line the cursor (or a selection) is on, so they can be edited, but only while the notes editor has focus. Otherwise every mark is hidden. It's display only: the `.md` file keeps every mark (`livePreview.ts`, `livePreviewMarks.ts`).
- **Not hidden (yet):** links, list bullets, quote `>` and code fences still show their Markdown.
- **The editor parses GitHub-flavoured Markdown** (as Obsidian does), so `~~strikethrough~~`, tables and task lists are recognised.

## 2026-09-26: Highlight editor redesign

Chosen from three mocked-up directions (A · Note, B · Quote and comment, C · Toolbar for new highlights). A and C were picked.

- **Hover card:** no colour dot, since the highlight underneath already shows the colour.
- **Selecting text** shows a slim toolbar (`HighlightToolbar.tsx`) with four 14 px colour dots and a "Comment" button. A colour highlights in one click. "Comment" highlights in yellow and opens the editor.
- **The editor is a note card** (`HighlightEditor.tsx`): a large borderless text area that starts at five lines and grows as you type (about twelve at most), plus one footer row with 14 px colour dots, a trash icon and "Save" (⌘↩ also saves).
- **Clicking away saves** (only when something changed). Esc discards, so there's no Cancel button.
- The toolbar, editor and hover card all stay inside the Reading pane, clear of the notes (`keepInside` in `geometry.ts`).

## 2026-09-26: Reading pane rework

Before Phase 3, after daily use.

- **Pinch-to-zoom:** a trackpad pinch zooms around the spot under your fingers, from 50 % to 400 % of fit-width. The −/+ buttons step between presets around the middle of the view, and clicking the % resets to fit width.
- **Completely smooth (reworked after testing):** the first version scaled the pages with CSS while pinching, then re-laid them out when you let go. Page gaps and padding scaled in the preview but not in the real layout, so the view jumped at the redraw. Now every frame of a pinch lays the pages out at their true size, and each page stretches its old drawing until you let go (`usePinchZoom.ts`, `useCanvasBackdrop.ts`). The redraw then only sharpens the pixels and never changes the layout. The `pinch-zoom` check measures 0 px of movement through the redraw.
- **Memory:** very large zoomed pages get a lower canvas pixel ratio (the pdf.js limit of 2²⁵ pixels).
- **No highlights sidebar:** it took 256 px from every page. A highlight's comment now shows in a card when you hover over the highlight, after about 150 ms. You can move the mouse into the card, and clicking it (or the highlight) opens the editor. The card stays inside the Reading pane and hides on scroll or zoom.
- **Comment marker:** a small speech-bubble icon, in the highlight's colour, marks the end of each highlight that has a comment. Highlights without a comment show no card.
- **Overview:** "Highlights (n) ▾" in the toolbar opens a floating list of every highlight. Clicking one jumps to it and closes the list. It takes no room while closed.

## 2026-09-23: Git routine

- **Approval:** Claude asks before every commit.
- **Branches:** a short branch per piece of work (`feat/…`, `fix/…`), merged to `main` with `--no-ff`, then pushed.
- **One commit per working change,** with Conventional Commits messages.
- **Pre-commit hook:** `.githooks/pre-commit` runs typecheck, lint and tests.
- **Backup:** a private GitHub repo, with `main` pushed after each merge.
- **The routine** is written up in the `/commit` skill.

## 2026-09-23: Phase 2 checkpoint

All confirmed.

- **Reading notes stay in a `Reading notes/` subfolder** of the module's notes folder, apart from your own notes.
- **Note picker:** a plain dropdown for now. A searchable list can come later if modules get big.
- **New notes ("+")** go at the top of the module's notes folder, as Obsidian would do.
- **Reading note names** use the reading's full title.
- **Save on close:** closing the window or ⌘Q waits (at most 2 s) for the UI to save pending note edits (`src/main/closeGuard.ts`).
- **Tip:** a module linked to a folder outside the Obsidian vault works fine, but its notes won't show in Obsidian.

## 2026-09-23: Phase 2 rework, after testing

- **Notes are for thoughts, not quotes.** A quote and its comment live together in the highlights panel. "Send highlight to notes" and `studyhub://` links were built, tried and dropped.
- **Plain notes:** new notes are just `# Title`. There's no frontmatter. The app tracks each reading's note by its path in the database (`readings.note_path`). If that file is renamed or moved outside the app, a fresh note is created and the renamed one is left alone. Notes made by the earlier version lose their `studyhub:` frontmatter the next time they're opened.
- **Other notes:** "+" in the Notes pane creates a note at the top of the module's notes folder. The picker lists every `.md` file in the folder.
- **Frontmatter in your own notes** (e.g. Obsidian tags) opens folded as a "Properties" pill. A ›/⌄ marker next to line 1 shows and hides it.

## 2026-09-23: Phase 2 plan

- **Editor:** CodeMirror 6, editing the Markdown source with live styling. The file on disk is exactly what was typed.
- **Organisation:** each reading has its own note at `<notes dir>/Reading notes/<Reading title>.md`, created the first time it's opened. The Notes pane also lists the module's other `.md` files.
- **Safeguard scope:** the user's own edits can go into any note. "Only rewrite notes the app created" limits automatic and agent edits. Never overwriting a file changed on disk always applies.

## 2026-09-23: Modules decoupled from the vault

This replaces the "Notes folder" and "Finding modules" decisions from the Phase 0 checkpoint.

- **A module belongs to the app:** a name, an optional free-text **group** (one level, e.g. "Term 3", "Personal"), and an optional linked **notes folder**. Nothing requires "Term N" or a vault.
- **Adding modules:** "New module…" (type a name), or "Import from folders…". The import lists any folder's subfolders two levels deep as a checklist, pre-fills each group from the parent folder's name, and runs only when asked. Folders already linked show as "already added".
- **Linking:** imports link each module to its folder by default (notes will be written there and appear in Obsidian). Unticking copies the names only.
- **Unlinked modules** keep their notes in `~/Documents/Study Hub/Notes/<Module>/` (used from Phase 2).
- **Deleting a module** deletes its readings, highlights and PDF copies in the Library, after a confirmation. A linked folder is never touched.
- **The vault safeguards from the Phase 0 checkpoint still apply** to linked folders.

## 2026-09-23: Phase 1 checkpoint

All confirmed.

- **SQLite:** Node's built-in `node:sqlite` instead of `better-sqlite3`. Electron 39 and Vitest both include it, so there's no native module to rebuild and tests run against a real database. Drizzle was dropped for now: queries are plain SQL in `src/main/db/repo.ts`, and schema changes are append-only migrations in `src/main/db/schema.ts`. Node currently prints an "experimental" warning for it.
- **Highlighting:** `react-pdf-highlighter-extended` only supports React 18 and hasn't been updated since 2024, so highlights are our own layer. They're stored as rects in page fractions (0–1), so they survive zoom and resize.
- **pdf.js legacy build:** pdf.js 6 uses JavaScript newer than Electron 39's Chromium, so the `pdfjs-dist` import is aliased to its legacy (polyfilled) build in `electron.vite.config.ts`. This can be removed once Electron catches up.
- **App data location:** the database is in `~/Library/Application Support/study-hub/studyhub.db`. Imported PDFs are in a visible `~/Documents/Study Hub/Library/<Module>/` (confirmed at the checkpoint), and an old library folder is moved there on launch.
- **Pane layout** is saved in the renderer's localStorage (a per-machine preference, not data).
- ~~**Highlights list:** a toggleable sidebar inside the Reading pane.~~ Replaced on 2026-09-26 by hover cards and a toolbar list (see "Reading pane rework").
- **Agent pane:** collapses to a thin rail (» / «). Other panes could get the same if space is tight.

## 2026-09-23: Phase 0 checkpoint

- **Pane layout:** Library | Reading | Notes | Agent. The deliverable is a tab in the Agent pane for now and may move to its own pane later.
- **Readings:** imported PDFs are copied into an app library folder, so files can't go missing.
- **Notes folder:** the app works inside the existing Obsidian vault (`~/AI_and_Society/Notes`). A Study Hub module is an existing module folder (`Term N/<Module>/`). Reading notes go in a `Reading notes/` subfolder of the module. The notes root is a setting, so it can change later.
- **Finding modules:** found automatically from the `Term N/<Module>` folders, and module folders can also be added by hand.
- **Vault safeguards:**
  - The app only rewrites notes it created (since Phase 2: the notes the database records as a reading's note). It can read other notes, but the agent's edits to them need an approved diff.
  - Changes made on disk (in Obsidian) are picked up live. The app never overwrites a file that changed since it was loaded.
  - The vault is under local git (no remote) as a safety net. The first snapshot commit was made on 2026-09-23.
- ~~**Study Hub note format:** a `studyhub:` frontmatter key and `studyhub://` links back to the PDF.~~ Replaced in Phase 2: notes carry no app metadata or links (see "Phase 2 rework").
- **To-dos:** tasks live only in the app's SQLite database. They are not written into notes as `- [ ]` checkboxes.
