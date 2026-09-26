import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import Anthropic from '@anthropic-ai/sdk'
import { openDatabase } from '../db/schema'
import * as repo from '../db/repo'
import type { Cipher } from '../secrets'
import { describeKeyError } from './anthropic'
import {
  checkClaudeKey,
  modelsStatus,
  removeClaudeKey,
  saveClaudeKey,
  setDefaultModel,
  type ModelSources
} from './models'

const GOOD_KEY = 'sk-ant-good'
const claudeModels = [
  { id: 'claude-opus-5', label: 'Claude Opus 5' },
  { id: 'claude-sonnet-5', label: 'Claude Sonnet 5' }
]

/** Reverses the text, so a test can tell stored data from the plain key. */
const fakeCipher = (available = true): Cipher => ({
  isAvailable: () => available,
  encrypt: (s) => Buffer.from([...s].reverse().join('')),
  decrypt: (b) => [...b.toString()].reverse().join('')
})

const sources = (over: Partial<ModelSources> = {}): ModelSources => ({
  cipher: fakeCipher(),
  listClaudeModels: async (key) => {
    if (key !== GOOD_KEY) throw new Error('bad key')
    return claudeModels
  },
  describeKeyError: (err) => (err instanceof Error ? err.message : String(err)),
  checkOllama: async () => ({ state: 'missing', models: [] }),
  ...over
})

let db: DatabaseSync
beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('saveClaudeKey', () => {
  it('saves a working key encrypted, never as plain text', async () => {
    expect(await saveClaudeKey(db, sources(), `  ${GOOD_KEY}\n`)).toEqual({
      ok: true,
      models: claudeModels
    })
    const stored = db.prepare('SELECT value FROM settings').all() as { value: string }[]
    expect(stored.some((r) => r.value.includes(GOOD_KEY))).toBe(false)
    expect((await modelsStatus(db, sources())).claude.hasKey).toBe(true)
  })

  it('does not save a key Anthropic rejects', async () => {
    expect(await saveClaudeKey(db, sources(), 'sk-ant-bad')).toEqual({
      ok: false,
      error: 'bad key'
    })
    expect((await modelsStatus(db, sources())).claude.hasKey).toBe(false)
  })

  it('refuses an empty key without calling Anthropic', async () => {
    let called = false
    const src = sources({
      listClaudeModels: async () => {
        called = true
        return []
      }
    })
    expect((await saveClaudeKey(db, src, '   ')).ok).toBe(false)
    expect(called).toBe(false)
  })

  it('refuses to store the key when encryption is unavailable', async () => {
    const check = await saveClaudeKey(db, sources({ cipher: fakeCipher(false) }), GOOD_KEY)
    expect(check.ok).toBe(false)
    expect((await modelsStatus(db, sources())).claude.hasKey).toBe(false)
  })
})

describe('checkClaudeKey', () => {
  it('checks the saved key and refreshes the model list', async () => {
    await saveClaudeKey(db, sources(), GOOD_KEY)
    const newer = [{ id: 'claude-opus-6', label: 'Claude Opus 6' }, ...claudeModels]
    const check = await checkClaudeKey(db, sources({ listClaudeModels: async () => newer }))
    expect(check).toEqual({ ok: true, models: newer })
    expect((await modelsStatus(db, sources())).claude.models).toEqual(newer)
  })

  it('says so when no key is saved', async () => {
    expect(await checkClaudeKey(db, sources())).toEqual({ ok: false, error: 'No key is saved.' })
  })

  it('explains a key that can no longer be decrypted', async () => {
    await saveClaudeKey(db, sources(), GOOD_KEY)
    const broken: Cipher = {
      ...fakeCipher(),
      decrypt: () => {
        throw new Error('keychain changed')
      }
    }
    const check = await checkClaudeKey(db, sources({ cipher: broken }))
    expect(check.ok).toBe(false)
  })
})

describe('removeClaudeKey', () => {
  it('forgets the key and its model list', async () => {
    await saveClaudeKey(db, sources(), GOOD_KEY)
    removeClaudeKey(db)
    const { claude } = await modelsStatus(db, sources())
    expect(claude.hasKey).toBe(false)
    expect(claude.models).toEqual([])
    expect(repo.getSetting(db, 'secret.anthropicApiKey')).toBeNull()
  })
})

describe('modelsStatus defaults', () => {
  it('uses Sonnet 5, then the saved choice', async () => {
    await saveClaudeKey(db, sources(), GOOD_KEY)
    expect((await modelsStatus(db, sources())).claude.defaultModel).toBe('claude-sonnet-5')
    setDefaultModel(db, 'claude', 'claude-opus-5')
    expect((await modelsStatus(db, sources())).claude.defaultModel).toBe('claude-opus-5')
  })

  it('reports Ollama and picks a Gemma model by default', async () => {
    const src = sources({
      checkOllama: async () => ({
        state: 'running',
        models: [
          { id: 'gemma3:12b', label: 'gemma3:12b' },
          { id: 'llama3:8b', label: 'llama3:8b' }
        ]
      })
    })
    const { local } = await modelsStatus(db, src)
    expect(local.state).toBe('running')
    expect(local.defaultModel).toBe('gemma3:12b')
    setDefaultModel(db, 'local', 'llama3:8b')
    expect((await modelsStatus(db, src)).local.defaultModel).toBe('llama3:8b')
  })
})

describe('describeKeyError', () => {
  it('explains a rejected key and a network failure in plain words', () => {
    const rejected = new Anthropic.AuthenticationError(
      401,
      undefined,
      'invalid x-api-key',
      new Headers()
    )
    expect(describeKeyError(rejected)).toMatch(/didn’t accept this key/)
    const offline = new Anthropic.APIConnectionError({ message: 'Connection error.' })
    expect(describeKeyError(offline)).toMatch(/Couldn’t reach Anthropic/)
  })
})
