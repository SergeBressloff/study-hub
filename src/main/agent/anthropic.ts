import Anthropic from '@anthropic-ai/sdk'
import type { ModelOption } from '@shared/models'
import { citationSuffix, claudeAnswerText } from './citations'
import { toClaudeMessages, type ChatProvider } from './providers'

// Claude, through the official Anthropic SDK. The API key is passed in by the caller,
// straight from `readSecret`, and never stored here.

const client = (apiKey: string): Anthropic =>
  new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 })

/** The models this key can use, newest first. Throws if the key doesn't work. */
export async function listClaudeModels(apiKey: string): Promise<ModelOption[]> {
  const models: ModelOption[] = []
  for await (const m of client(apiKey).models.list()) {
    models.push({ id: m.id, label: m.display_name })
  }
  return models
}

/** A sentence for the Settings page that says why a key check failed. */
export function describeKeyError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) {
    return 'Anthropic didn’t accept this key. Check that it was copied in full.'
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return 'This key isn’t allowed to use the API. Check its workspace in the Anthropic Console.'
  }
  if (err instanceof Anthropic.RateLimitError) {
    return 'Anthropic is rate-limiting this key. Try again in a minute.'
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return 'Couldn’t reach Anthropic. Check your internet connection.'
  }
  if (err instanceof Anthropic.APIError) {
    return `Anthropic returned an error (${err.status ?? 'no status'}). Try again later.`
  }
  return err instanceof Error ? err.message : String(err)
}

/** Longest answer, in tokens. Streaming keeps long answers clear of request timeouts. */
const MAX_OUTPUT_TOKENS = 64_000

/** Claude as a chat provider. Streams the answer and caches the conversation prefix. */
export function claudeProvider(apiKey: string): ChatProvider {
  const anthropic = new Anthropic({ apiKey, maxRetries: 2 })
  return {
    async stream({ model, system, turns, document, signal, onThinking, onText }) {
      const stream = anthropic.messages.stream(
        {
          model,
          max_tokens: MAX_OUTPUT_TOKENS,
          system,
          messages: toClaudeMessages(turns, model, document),
          // Caches everything up to the latest message, so each follow-up question only
          // pays full price for what's new. The reading has its own breakpoint too
          // (`documentBlock`).
          cache_control: { type: 'ephemeral' }
        },
        { signal }
      )
      // A text block's citations can arrive after its text, so its page links are sent when
      // the block ends. `claudeAnswerText` puts them in the same places in the saved text.
      let cited: Anthropic.TextCitation[] = []
      for await (const event of stream) {
        if (event.type === 'content_block_start') {
          cited = []
          if (event.content_block.type === 'thinking') onThinking()
        } else if (event.type === 'content_block_delta') {
          if (event.delta.type === 'text_delta') onText(event.delta.text)
          else if (event.delta.type === 'citations_delta') cited.push(event.delta.citation)
        } else if (event.type === 'content_block_stop') {
          const links = citationSuffix(cited)
          if (links) onText(links)
          cited = []
        }
      }
      const message = await stream.finalMessage()
      const text = claudeAnswerText(message.content)
      return {
        text,
        usage: {
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
          cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0
        },
        raw: JSON.stringify(message.content),
        warning:
          message.stop_reason === 'max_tokens'
            ? 'The answer reached the length limit and was cut off.'
            : message.stop_reason === 'refusal'
              ? 'Claude declined to answer this.'
              : null
      }
    }
  }
}

/** A sentence for the chat that says why an answer failed. */
export function describeClaudeError(err: unknown): string {
  if (err instanceof Anthropic.APIError && (err.status === 529 || err.status === 503)) {
    return 'Claude is overloaded right now. Try again in a moment.'
  }
  if (err instanceof Anthropic.BadRequestError) {
    return `Anthropic couldn’t handle this request: ${err.message}`
  }
  return describeKeyError(err)
}
