// Model settings shared by the main process and the renderer. Secrets never appear here:
// the renderer only learns whether a key is saved.

export type Provider = 'claude' | 'local'

/** A model offered in a picker. */
export interface ModelOption {
  /** What the provider calls it: an API model id ("claude-sonnet-5") or an Ollama tag ("gemma3:12b"). */
  id: string
  /** What the user sees, e.g. "Claude Sonnet 5" or "gemma3:12b · 12.2B · 8.1 GB". */
  label: string
}

export interface ClaudeStatus {
  hasKey: boolean
  /** The models the saved key can use, newest first, as of the last successful check. */
  models: ModelOption[]
  defaultModel: string
}

/** `missing`: Ollama isn't installed. `stopped`: it's installed but its server isn't answering. */
export type OllamaState = 'running' | 'stopped' | 'missing'

export interface LocalStatus {
  state: OllamaState
  models: ModelOption[]
  /** Null when no local model is installed. */
  defaultModel: string | null
}

export interface ModelsStatus {
  claude: ClaudeStatus
  local: LocalStatus
}

/** The result of checking an API key: the models it can use, or why it didn't work. */
export type KeyCheck = { ok: true; models: ModelOption[] } | { ok: false; error: string }

/** Claude's default until the user picks another (settled at the Phase 3 plan). */
export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5'

/**
 * The Claude model to use by default: the saved choice, else Sonnet 5. If the key's model
 * list is known and doesn't include it, the newest model on the list.
 */
export function pickClaudeDefault(saved: string | null, models: ModelOption[]): string {
  const wanted = saved ?? DEFAULT_CLAUDE_MODEL
  if (models.length === 0 || models.some((m) => m.id === wanted)) return wanted
  return models[0].id
}

/** The local model to use by default: the saved choice if still installed, else a Gemma, else the first. */
export function pickLocalDefault(saved: string | null, models: ModelOption[]): string | null {
  if (saved && models.some((m) => m.id === saved)) return saved
  return (models.find((m) => m.id.startsWith('gemma')) ?? models[0])?.id ?? null
}

/** An installed Ollama model, as its API reports it. */
export interface InstalledModel {
  name: string
  /** e.g. "12.2B". */
  parameterSize: string
  bytes: number
}

/** Chat models to offer, sorted by name. Embedding models can't chat, so they're left out. */
export function localModelOptions(installed: InstalledModel[]): ModelOption[] {
  return installed
    .filter((m) => !/embed/i.test(m.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((m) => ({
      id: m.name,
      label: [m.name, m.parameterSize, formatSize(m.bytes)].filter(Boolean).join(' · ')
    }))
}

/** "8.1 GB", "640 MB". */
export function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  return `${Math.max(1, Math.round(bytes / 1e6))} MB`
}
