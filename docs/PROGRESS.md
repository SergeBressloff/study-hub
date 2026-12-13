# Progress

Read this first in every session, and keep it to about a page. The plan is in [PLAN.md](PLAN.md). Decisions and their reasons are in [DECISIONS.md](DECISIONS.md).

## Status (13 December 2026)

Phase 3 of 6, models and the agent, is in progress. Phases 0 to 2 (foundations, the PDF reader and notes) are done.

- [x] **Model settings:** the Claude key, finding Ollama, default models
- [x] **Agent chat:** streaming answers from Claude and local models, saved per reading, with local-only modules
- [x] **Agent context:** the reading, page, highlights and note in every question, with page citations
- [ ] **Agent actions:** summarise, check my notes, quiz me, insert into note
- [ ] **Phase 3 design checkpoint**

## Next steps

1. Settle the open questions for agent actions (see Phase 3 in the plan), starting with how they look in the narrow agent pane.
2. Build them on `feat/agent-actions`.
3. Hold the Phase 3 design checkpoint, then start Phase 4.

## Open items

- **Printed page numbers:** a local model sometimes cites the number printed in a journal ("p. 6467") instead of the PDF page. The prompt now warns against it, but that isn't proven to be enough. A surer fix is to link only pages the reading has.
- **Scanned PDFs:** they have no text layer, so local models can't read them until OCR is added.
- **Long titles:** a long reading title wraps the reading toolbar onto two lines.
- **Dependencies:** `npm audit` still lists 14 advisories, none critical. Most need major upgrades to Electron and electron-builder. A newer Electron may also remove the need for the legacy pdf.js build.
- **Refusals:** some Claude models can decline a request. The API's `fallbacks` option isn't turned on, and Sonnet 5, the default, doesn't need it.
- **Large PDFs:** the whole PDF goes with every Claude question. The Files API could upload it once instead.
- **Packaged app:** it builds, but this version hasn't been tried by hand.

## Recent updates (last five merges)

- **13 Dec, `docs/split-plan`:** split the plan into this file, the plan, the decision log and the architecture notes.
- **13 Dec, `chore/prepare-public`:** wrote the README, repaired the highlight checks, linked pages that are cited together, removed the empty Deliverable tab and updated dependencies.
- **27 Sep, `feat/agent-context`:** gave the agent the reading, page, highlights and note, with page citations as clickable chips.
- **26 Sep, `feat/agent-chat`:** added streaming chat with Claude and local models, and local-only modules.
- **26 Sep, `feat/model-settings`:** added Settings, with the Claude key kept encrypted and Ollama found automatically.
