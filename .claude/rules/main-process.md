---
paths:
  - 'src/main/**'
---

# Main process rules

These load only when Claude reads or edits files under `src/main/`.

- **Filesystem access stays inside known folders:** the app library, a module's notes folder, or the user data folder. Before reading or writing a path that came from the renderer, resolve it and check that it's inside the expected root (no `..` escapes).
- **Never overwrite a note that changed on disk** since it was loaded. Compare the modification time and return a conflict instead.
- **Only rewrite notes the app created automatically** (the notes the database records as a reading's note, `readings.note_path`). The user's own edits are fine. Agent edits to other notes need an approved diff.
- **Secrets** (API keys, OAuth tokens) go through `src/main/secrets.ts`: encrypted with `safeStorage` (its key is in the macOS Keychain) and never returned over IPC, logged or written to plain files. IPC may say whether a secret is saved, never what it is.
- **SQL lives only in `src/main/db/repo.ts`.** Other modules call its functions.
- **Migrations are append-only.** Add a new entry to the end of `MIGRATIONS` in `src/main/db/schema.ts`. Never edit one that has shipped.
- **New IPC channels:** declare the channel in `IpcContract` (`src/shared/ipc.ts`) first, then add its handler to `registerIpc` in `src/main/ipc.ts`.
- **Dev-only switches** (`STUDYHUB_*`) go in `src/main/devHooks.ts` and are ignored when `app.isPackaged`.
