---
paths:
  - 'src/renderer/**'
---

# Renderer rules

These load only when Claude reads or edits files under `src/renderer/`.

- **Never import Electron or Node modules** (`electron`, `node:*`, `fs`, `path`…). Everything goes through `window.api.invoke(channel, ...)` or `window.api.on(event, ...)`, typed in `src/shared/ipc.ts`.
- **One folder per feature** in `src/renderer/src/features/` (`pdf`, `notes`, `agent`, `settings`, `tasks`, `workspace`, `library`). Shared UI bits (`Modal`, `Menu`, `PaneHeader`, `styles.ts`) live in `workspace/`.
- **Keep components thin.** Put logic worth testing (parsing, geometry, formatting) in a plain function, in `src/shared/` if the main process needs it too, with a colocated `*.test.ts`.
- **Tailwind only,** and give every colour a `dark:` variant.
- **Local state and hooks.** Use no global store. Data loads through a `use<Thing>` hook that wraps `window.api` (see `features/pdf/useHighlights.ts`).
- **Per-machine UI preferences** (pane sizes, toggles) may go in `localStorage`. App data goes in SQLite through IPC.
- **Check visible changes with `/check-ui`,** in both light and dark.
