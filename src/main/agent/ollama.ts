import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Ollama } from 'ollama'
import { localModelOptions, type ModelOption, type OllamaState } from '@shared/models'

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
