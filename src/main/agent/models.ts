import type { DatabaseSync } from 'node:sqlite'
import {
  pickClaudeDefault,
  pickLocalDefault,
  type KeyCheck,
  type ModelOption,
  type ModelsStatus,
  type OllamaState,
  type Provider
} from '@shared/models'
import * as repo from '../db/repo'
import { deleteSecret, hasSecret, readSecret, saveSecret, type Cipher } from '../secrets'

// The model settings behind the Settings page: the Claude key, the model lists and each
// provider's default model.

/** Everything outside the database, passed in so tests can fake it. */
export interface ModelSources {
  cipher: Cipher
  listClaudeModels(apiKey: string): Promise<ModelOption[]>
  describeKeyError(err: unknown): string
  checkOllama(): Promise<{ state: OllamaState; models: ModelOption[] }>
}

const SETTING = {
  /** The last list of models the Claude key could use, as JSON. */
  claudeModels: 'models.claude.list',
  claudeDefault: 'models.claude.default',
  localDefault: 'models.local.default'
}

function cachedClaudeModels(db: DatabaseSync): ModelOption[] {
  const json = repo.getSetting(db, SETTING.claudeModels)
  return json ? (JSON.parse(json) as ModelOption[]) : []
}

export async function modelsStatus(db: DatabaseSync, src: ModelSources): Promise<ModelsStatus> {
  const claudeModels = cachedClaudeModels(db)
  const local = await src.checkOllama()
  return {
    claude: {
      hasKey: hasSecret(db, 'anthropicApiKey'),
      models: claudeModels,
      defaultModel: pickClaudeDefault(repo.getSetting(db, SETTING.claudeDefault), claudeModels)
    },
    local: {
      ...local,
      defaultModel: pickLocalDefault(repo.getSetting(db, SETTING.localDefault), local.models)
    }
  }
}

/** Checks a pasted key and saves it only if Anthropic accepts it. */
export async function saveClaudeKey(
  db: DatabaseSync,
  src: ModelSources,
  key: string
): Promise<KeyCheck> {
  const trimmed = key.trim()
  if (!trimmed) return { ok: false, error: 'Paste a key first.' }
  const check = await tryKey(db, src, trimmed)
  if (!check.ok) return check
  try {
    saveSecret(db, src.cipher, 'anthropicApiKey', trimmed)
  } catch (err) {
    return { ok: false, error: src.describeKeyError(err) }
  }
  return check
}

/** Checks the saved key again and refreshes its model list. */
export async function checkClaudeKey(db: DatabaseSync, src: ModelSources): Promise<KeyCheck> {
  let key: string | null
  try {
    key = readSecret(db, src.cipher, 'anthropicApiKey')
  } catch {
    return {
      ok: false,
      error: 'The saved key can’t be decrypted on this Mac. Remove it and paste it again.'
    }
  }
  if (key === null) return { ok: false, error: 'No key is saved.' }
  return tryKey(db, src, key)
}

async function tryKey(db: DatabaseSync, src: ModelSources, key: string): Promise<KeyCheck> {
  try {
    const models = await src.listClaudeModels(key)
    repo.setSetting(db, SETTING.claudeModels, JSON.stringify(models))
    return { ok: true, models }
  } catch (err) {
    return { ok: false, error: src.describeKeyError(err) }
  }
}

export function removeClaudeKey(db: DatabaseSync): void {
  deleteSecret(db, 'anthropicApiKey')
  repo.deleteSetting(db, SETTING.claudeModels)
}

export function setDefaultModel(db: DatabaseSync, provider: Provider, modelId: string): void {
  repo.setSetting(db, provider === 'claude' ? SETTING.claudeDefault : SETTING.localDefault, modelId)
}
