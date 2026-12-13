# Architecture notes

`CLAUDE.md` has the overview: the processes, the folders and how they talk to each other. This file goes deeper into the parts that span several files.

## How the agent's context fits together

How a question reaches the model, and how its citations come back. The reasons behind it are in [DECISIONS.md](DECISIONS.md) ("Agent context plan").

- **A question's path:** `sendMessage` in `src/main/agent/chat.ts` gathers the page, highlights and note (`gatherStudy`), saves the question with its `<study_context>` snapshot (`contextSnapshot` in `context.ts`), then `buildRequest` shapes it per model. Claude: `readingForClaude` (`document.ts`) picks the PDF or its text, and `toClaudeMessages` (`providers.ts`) puts it at the start of the first question with a cache breakpoint. Local: `localAccess`, `readingBlock`, `localStudyContext` and `recentTurns` (`context.ts`) fit everything into 32k tokens.
- **Page text:** `src/main/pageText.ts` (pdf.js in the main process, table `reading_pages`, migration 5). The snapshots are in `chat_messages.context` and `context_state` (migration 6).
- **Citations:** `src/main/agent/citations.ts` turns Claude's citations into `#page=N` links as the answer streams. `src/shared/citations.ts` handles links and "(p. N)". `Markdown.tsx` shows them as chips, and `Workspace` passes `goTo` to the Reading pane.
- **The "what the agent sees" line:** `describeContext` (IPC `agent:context`) → `useAgentContext` → `ContextLine` in `ChatPanel.tsx`.
- **Checks:** `agent-chat`, `agent-context`, `agent-citations` and `local-only`, all with `STUDYHUB_FAKE_AGENT=1`. The fake answer ends with "Fake agent saw: …" (`describeRequest` in `devHooks.ts`).
