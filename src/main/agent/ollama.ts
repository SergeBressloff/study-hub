import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Ollama, type ChatResponse } from 'ollama'
import { localModelOptions, type ModelOption, type OllamaState } from '@shared/models'
import { toOllamaMessages, type ChatProvider } from './providers'

// Local models, through Ollama's own client. Ollama runs a server on this port once its app
// (or `ollama serve`) is running.

export const OLLAMA_HOST = 'http://127.0.0.1:11434'

/** Where the Ollama app or command is found when it's installed. */
const INSTALL_PATHS = [
  '/Applications/Ollama.app',
  join(homedir(), 'Applications', 'Ollama.app'),
  '/opt/homebrew/bin/ollama',
  '/usr/local/bin/ollama'
]

/** Whether Ollama is running, and the chat models it has installed. */
export async function checkOllama(): Promise<{ state: OllamaState; models: ModelOption[] }> {
  try {
    const { models } = await new Ollama({ host: OLLAMA_HOST }).list()
    return {
      state: 'running',
      models: localModelOptions(
        models.map((m) => ({
          name: m.name,
          parameterSize: m.details?.parameter_size ?? '',
          bytes: m.size
        }))
      )
    }
  } catch {
    return { state: INSTALL_PATHS.some((p) => existsSync(p)) ? 'stopped' : 'missing', models: [] }
  }
}

/**
 * How much of the chat a local model can see, in tokens. Ollama's default is small, and it
 * silently drops the start of a longer chat. 32k fits Gemma 4 26B comfortably in 36 GB.
 */
export const LOCAL_CONTEXT_TOKENS = 32_768

/** A local model as a chat provider. */
export function ollamaProvider(): ChatProvider {
  return {
    async stream({ model, system, turns, signal, onThinking, onText }) {
      const response = await new Ollama({ host: OLLAMA_HOST }).chat({
        model,
        messages: toOllamaMessages(system, turns),
        stream: true,
        options: { num_ctx: LOCAL_CONTEXT_TOKENS }
      })
      const abort = (): void => response.abort()
      signal.addEventListener('abort', abort)
      let text = ''
      let thinking = false
      let last: ChatResponse | null = null
      try {
        for await (const part of response) {
          if (part.message.thinking && !thinking) {
            thinking = true
            onThinking()
          }
          if (part.message.content) {
            text += part.message.content
            onText(part.message.content)
          }
          last = part
        }
      } finally {
        signal.removeEventListener('abort', abort)
      }
      if (signal.aborted) throw new Error('Stopped')
      return {
        text,
        usage: last?.done
          ? {
              inputTokens: last.prompt_eval_count ?? 0,
              outputTokens: last.eval_count ?? 0,
              cacheReadTokens: 0,
              cacheWriteTokens: 0
            }
          : null,
        raw: null,
        warning:
          last?.done_reason === 'length'
            ? 'The answer reached the length limit and was cut off.'
            : null
      }
    }
  }
}

/** A sentence for the chat that says why a local answer failed. */
export function describeOllamaError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  if (/fetch failed|ECONNREFUSED/i.test(message)) {
    return 'Couldn’t reach Ollama. Open the Ollama app, then try again.'
  }
  return `The local model failed: ${message}`
}
