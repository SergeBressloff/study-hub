---
name: check-ui
description: Launch Study Hub against a throwaway vault and profile, optionally drive the UI with a scripted flow, and screenshot it so Claude can see the result. Use after changing anything visible, to confirm a UI flow really works, or when asked to check or screenshot the app.
argument-hint: '[flow name, e.g. highlight] [light|dark]'
---

# Check the UI

Build the app, run it with test data, and look at a screenshot. This never touches the user's real vault or app data.

## Run it

```bash
scripts/check-ui/run.sh "$CLAUDE_JOB_DIR/tmp/check.png" <flow> <theme>
```

If `$CLAUDE_JOB_DIR` isn't set, save to a temporary folder instead.

- `<flow>` (optional) is a script in `scripts/check-ui/flows/` (without `.js`) or a path to one. Leave it out to screenshot the start screen.
  - `open-reading` opens the sample PDF.
  - `highlight` makes a text highlight and an area highlight, picks the first in the toolbar's "Highlights ▾" list (it must scroll there and open its editor just below it), deletes the area with the list's trash button (the list stays open), then opens the first by clicking it.
  - `highlight-colors` checks that the new-highlight toolbar stays open after a colour (dot marked), recolours on a second pick and that its Comment reuses the highlight. In the editor, a colour shows on the page at once, Esc puts the old one back and clicking away saves it. The screenshot shows the editor mid-change.
  - `highlight-hover` makes a commented highlight (toolbar → Comment) and a plain one (toolbar → a colour), then checks the hover card: its delay, no card for the plain one, staying open while the mouse is in it, hiding on scroll, the comment marker and click-to-edit. In the editor, Esc must discard and clicking away must save. The screenshot shows the card.
  - `pin-comment` pins two comments from their hover cards and checks they stay open while the mouse leaves, the user types in the notes, the PDF scrolls (0 px drift) and zooms; that a pinned highlight gets no second card, clicking one opens its editor, and the filled pin unpins. The screenshot shows a pinned card while typing in the notes.
  - `pinch-zoom` pinches in over a word, then out to 50 % (synthetic ctrl+wheel events, as a trackpad sends). It samples every frame and fails if the spot under the pointer drifts while pinching or if anything moves when the pages redraw sharp. A real trackpad still needs a manual check in `npm run dev`.
  - `multiline-highlight` collapses the agent pane and highlights across several lines of justified text.
  - `import-modules` opens "Import from folders" and ticks two folders (screenshot shows the checklist).
  - `manage-modules` imports two folders and opens a module's "⋯" menu.
  - `edit-module` opens the Edit dialog for a linked module.
  - `notes-edit` opens the sample reading's note, types into it and checks the autosave reached the file on disk.
  - `notes-new` creates a note with "+", types in it and checks it's saved. It also checks the reading note has no Properties pill.
  - `notes-properties` opens a note with Obsidian-style frontmatter and toggles it with the ›/⌄ marker (the screenshot shows it unfolded).
  - `notes-close` types and closes the window at once. There's no screenshot: check that "Typed just before closing" is in `<work folder>/vault/Term 3/Public Policy/Reading notes/*.md`.
  - `notes-live-preview` types headings and bold/italic/strike/code, checks their marks are hidden away from the cursor and come back on the cursor's line, and that the file on disk keeps them.
  - `notes-conflict` types, then changes the note on disk before the autosave runs. The conflict banner should appear and the file on disk must keep the outside edit.
  - `settings` opens Settings with ⌘, and saves a wrong Claude key. Anthropic must reject it (this needs the internet), the dialog must say why and the key must not be saved. It then reopens Settings from the Library pane's button. The screenshot shows the error and the Ollama status.
  - `agent-chat` (run with `STUDYHUB_FAKE_AGENT=1`) asks a question and waits for the streamed answer (thinking, Markdown with a table, the usage line), then asks again and presses Stop halfway. The partial answer must be kept and marked "Stopped.", both answers must be saved in one chat, and Claude's raw blocks must not reach the UI.
  - `agent-context` (run with `STUDYHUB_FAKE_AGENT=1`) adds a commented highlight and a note, goes to page 3 and checks the line above the question box ("PDF · 1 highlight · note · p. 3"). It then reads the fake agent's "Fake agent saw: …" line to check what reached the model: everything on the first question, nothing new on an unchanged follow-up, only the page after moving to page 5, and for the local model the reading's text with the highlights, note and page each time. The screenshot shows it in Local mode.
  - `agent-citations` (run with `STUDYHUB_FAKE_AGENT=1`) asks a question whose answer cites pages two ways: a Claude-style link carrying the cited passage, and "(pp. 3–4)" written as local models cite. Both must show as chips (the p. 1 chip's tooltip is the passage), clicking them must move the Reading pane to page 3, then 1, then 3, and the chips must not be rebuilt as the pages change. The screenshot shows page 3 and the chips.
  - `local-only` (run with `STUDYHUB_FAKE_AGENT=1`) ticks "Local models only" for Public Policy, then checks the Library's "local" badge, that Claude can't be chosen in the agent pane and that the question goes to the local model.
- **Agent flows never call a real model.** Prefix them with `STUDYHUB_FAKE_AGENT=1`: the agent then streams a canned Markdown answer and reports a Claude key and `gemma4:26b` as set up, so checks need no key, no Ollama and cost nothing. The answer ends with an italic "Fake agent saw: <reading> · new: <context>" line (`describeRequest` in `devHooks.ts`), which flows can read to check what the model was sent, e.g. `STUDYHUB_FAKE_AGENT=1 scripts/check-ui/run.sh "$out" agent-chat light`.
- `<theme>` is `light`, `dark` or `system`. For visual changes, check both `light` and `dark`: every colour needs a `dark:` variant.

Then **Read the PNG** and look at it. The terminal output shows the flow's return value, any `[page error]` or `[page warning]` lines from the renderer, and the work folder.

## How it works

`run.sh` does four things:

1. Creates a test vault of folders and a sample PDF. It uses `make-pdf.js`, which renders HTML to PDF with Electron. The fixture adds one module, Public Policy (group Term 3), linked to its vault folder and holding the PDF.
2. Runs `electron-vite preview` with the dev-only `STUDYHUB_*` switches in `src/main/devHooks.ts`: a separate profile, the fixture, a theme, folder pickers that return the test vault instead of opening a dialog, the flow script and the screenshot path.
3. Prepends `helpers.js` to the flow (`sleep`, `byText`, `until`, `openReading`) and runs it inside the page.
4. Always takes a screenshot, including when the flow fails, so you can see the state it failed in.

Set `CHECKUI_DIR=<folder>` to reuse a work folder across runs. Don't wrap `run.sh` in `timeout`: it runs the app in a background process group, where the window may not paint and flows time out. For example, you can check that highlights are still there after a restart.

## Writing a new flow

Add `scripts/check-ui/flows/<name>.js` as an async IIFE that returns a short status string. Drive the UI with DOM events:

- `click()` for buttons.
- `dispatchEvent(new PointerEvent(...))` for drags.
- A `Range` plus a `mouseup` for text selection.

`highlight.js` has examples of all three. Use `await until(...)` to wait for elements (its check may be async, e.g. reading a note through `window.api`) instead of fixed sleeps. React state updates between events, so give the page a `sleep(...)` or an `until(...)` when a later step depends on an earlier one's re-render.
