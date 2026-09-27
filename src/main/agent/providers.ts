import type Anthropic from '@anthropic-ai/sdk'
import type { Message as OllamaMessage } from 'ollama'
import type { Usage } from '@shared/chat'
import { unlinkPageRefs } from '@shared/citations'

// What the chat needs from a model provider (Claude or a local model), and how a saved chat
// becomes each provider's message list.

/** One turn of a saved chat, as a provider sees it. */
export interface Turn {
  role: 'user' | 'assistant'
  text: string
  /** Which model gave this answer. */
  model: string | null
  /** Claude's own content blocks for this answer, as JSON (see `StoredMessage`). */
  raw: string | null
  /** The study context sent with this question, in front of it (see `agent/context.ts`). */
  context: string | null
}

/** The reading, attached at the start of a Claude chat with citations on. */
export type ReadingDocument =
  | { kind: 'pdf'; title: string; base64: string }
  /** The reading's text, one block per page, so a citation's block index gives the page. */
  | { kind: 'pages'; title: string; pages: string[] }

export interface StreamRequest {
  model: string
  system: string
  /** The whole chat, ending with the new question. */
  turns: Turn[]
  /** The reading itself, for Claude. Local models get its text in `system` instead. */
  document: ReadingDocument | null
  signal: AbortSignal
  /** The model has started thinking before it answers. */
  onThinking: () => void
  onText: (delta: string) => void
}

export interface StreamResult {
  text: string
  usage: Usage | null
  /** Claude's content blocks, kept so the next turn can send them back unchanged. */
  raw: string | null
  /** Something the user should know, e.g. the answer was cut off at the length limit. */
  warning: string | null
}

/** Streams one answer. Throws on failure, including when `signal` aborts it. */
export interface ChatProvider {
  stream(request: StreamRequest): Promise<StreamResult>
}

/** The reading as a document block, with citations on and a cache breakpoint after it. */
export function documentBlock(doc: ReadingDocument): Anthropic.DocumentBlockParam {
  return {
    type: 'document',
    source:
      doc.kind === 'pdf'
        ? { type: 'base64', media_type: 'application/pdf', data: doc.base64 }
        : { type: 'content', content: doc.pages.map((text) => ({ type: 'text', text })) },
    title: doc.title,
    citations: { enabled: true },
    // The reading never changes during a chat, so it stays cached even when the chat after
    // it doesn't.
    cache_control: { type: 'ephemeral' }
  }
}

/**
 * The chat as Claude messages. The reading goes at the start of the first question, and a
 * question's study context in its own block before it. An answer from the same model goes back
 * as its own content blocks, unchanged (thinking blocks included), which keeps the cached
 * prefix valid. Answers from other models go back as plain text, with page links as "(p. 12)".
 * Empty answers (errors) are left out.
 */
export function toClaudeMessages(
  turns: Turn[],
  model: string,
  document: ReadingDocument | null = null
): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = []
  for (const t of turns) {
    if (t.role === 'user') {
      const blocks: Anthropic.ContentBlockParam[] = []
      if (document && messages.length === 0) blocks.push(documentBlock(document))
      if (t.context) blocks.push({ type: 'text', text: t.context })
      messages.push({
        role: 'user',
        content: blocks.length ? [...blocks, { type: 'text', text: t.text }] : t.text
      })
    } else if (t.raw && t.model === model) {
      messages.push({ role: 'assistant', content: JSON.parse(t.raw) as Anthropic.ContentBlock[] })
    } else if (t.text.trim()) messages.push({ role: 'assistant', content: unlinkPageRefs(t.text) })
  }
  return messages
}

/** The chat as Ollama messages, starting with the system prompt. Page links become "(p. 12)". */
export function toOllamaMessages(system: string, turns: Turn[]): OllamaMessage[] {
  return [
    { role: 'system', content: system },
    ...turns
      .filter((t) => t.role === 'user' || t.text.trim())
      .map((t) => {
        const text = t.role === 'assistant' ? unlinkPageRefs(t.text) : t.text
        return { role: t.role, content: t.context ? `${t.context}\n\n${text}` : text }
      })
  ]
}
