import type Anthropic from '@anthropic-ai/sdk'
import type { Message as OllamaMessage } from 'ollama'
import type { Usage } from '@shared/chat'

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

export interface StreamRequest {
  model: string
  system: string
  /** The whole chat, ending with the new question. */
  turns: Turn[]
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

/**
 * The chat as Claude messages. A question's study context goes in its own block before it. An
 * answer from the same model goes back as its own content blocks, unchanged (thinking blocks
 * included), which keeps the cached prefix valid. Answers from other models go back as plain
 * text. Empty answers (errors) are left out.
 */
export function toClaudeMessages(turns: Turn[], model: string): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = []
  for (const t of turns) {
    if (t.role === 'user') {
      messages.push({
        role: 'user',
        content: t.context
          ? [
              { type: 'text', text: t.context },
              { type: 'text', text: t.text }
            ]
          : t.text
      })
    } else if (t.raw && t.model === model) {
      messages.push({ role: 'assistant', content: JSON.parse(t.raw) as Anthropic.ContentBlock[] })
    } else if (t.text.trim()) messages.push({ role: 'assistant', content: t.text })
  }
  return messages
}

/** The chat as Ollama messages, starting with the system prompt. */
export function toOllamaMessages(system: string, turns: Turn[]): OllamaMessage[] {
  return [
    { role: 'system', content: system },
    ...turns
      .filter((t) => t.role === 'user' || t.text.trim())
      .map((t) => ({ role: t.role, content: t.context ? `${t.context}\n\n${t.text}` : t.text }))
  ]
}
