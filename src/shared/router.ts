import type { ModelsStatus, Provider } from './models'

// Picks the model for an agent request. The main process enforces it before anything is
// sent, and the agent pane uses it to show what's possible.

export interface RouteInput {
  provider: Provider
  /** A specific model. Without one, the provider's default is used. */
  model?: string
  /** The reading's module is local-only: nothing from it may go to Claude. */
  localOnly: boolean
  status: ModelsStatus
}

export type Route = { ok: true; provider: Provider; model: string } | { ok: false; error: string }

export function routeModel({ provider, model, localOnly, status }: RouteInput): Route {
  if (provider === 'claude') {
    if (localOnly) {
      return {
        ok: false,
        error:
          'This module is local-only, so its readings and notes never go to Claude. Switch to Local.'
      }
    }
    if (!status.claude.hasKey) {
      return { ok: false, error: 'Add a Claude API key in Settings (⌘,) first.' }
    }
    return { ok: true, provider, model: model ?? status.claude.defaultModel }
  }

  const { local } = status
  if (local.state === 'missing') {
    return { ok: false, error: 'Ollama isn’t installed. Settings (⌘,) explains how to set it up.' }
  }
  if (local.state === 'stopped') {
    return { ok: false, error: 'Ollama isn’t running. Open the Ollama app, then try again.' }
  }
  const chosen = model ?? local.defaultModel
  if (!chosen || !local.models.some((m) => m.id === chosen)) {
    return {
      ok: false,
      error: 'No local model is installed. Pull one in Terminal, e.g. `ollama pull gemma4:26b`.'
    }
  }
  return { ok: true, provider, model: chosen }
}
