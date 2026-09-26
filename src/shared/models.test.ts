import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CLAUDE_MODEL,
  formatSize,
  localModelOptions,
  pickClaudeDefault,
  pickLocalDefault
} from './models'

const opt = (id: string): { id: string; label: string } => ({ id, label: id })

describe('pickClaudeDefault', () => {
  it('uses Sonnet 5 until the user picks another', () => {
    expect(pickClaudeDefault(null, [])).toBe(DEFAULT_CLAUDE_MODEL)
    expect(pickClaudeDefault(null, [opt('claude-opus-5'), opt('claude-sonnet-5')])).toBe(
      'claude-sonnet-5'
    )
  })
  it('keeps the saved choice', () => {
    expect(pickClaudeDefault('claude-opus-5', [opt('claude-opus-5')])).toBe('claude-opus-5')
  })
  it('keeps the saved choice while the model list is unknown', () => {
    expect(pickClaudeDefault('claude-haiku-4-5', [])).toBe('claude-haiku-4-5')
  })
  it("falls back to the newest model when the key can't use the choice", () => {
    expect(pickClaudeDefault('claude-old', [opt('claude-opus-5'), opt('claude-sonnet-5')])).toBe(
      'claude-opus-5'
    )
  })
})

describe('pickLocalDefault', () => {
  it('keeps the saved choice if it is still installed', () => {
    expect(pickLocalDefault('llama3:8b', [opt('gemma3:12b'), opt('llama3:8b')])).toBe('llama3:8b')
  })
  it('prefers a Gemma model otherwise', () => {
    expect(pickLocalDefault('removed:1b', [opt('llama3:8b'), opt('gemma3:12b')])).toBe('gemma3:12b')
  })
  it('takes the first model when there is no Gemma, and null when nothing is installed', () => {
    expect(pickLocalDefault(null, [opt('llama3:8b')])).toBe('llama3:8b')
    expect(pickLocalDefault(null, [])).toBeNull()
  })
})

describe('localModelOptions', () => {
  it('labels models with size, sorts them and leaves out embedding models', () => {
    expect(
      localModelOptions([
        { name: 'nomic-embed-text:latest', parameterSize: '137M', bytes: 274e6 },
        { name: 'llama3:8b', parameterSize: '8.0B', bytes: 4.7e9 },
        { name: 'gemma3:12b', parameterSize: '12.2B', bytes: 8.1e9 }
      ])
    ).toEqual([
      { id: 'gemma3:12b', label: 'gemma3:12b · 12.2B · 8.1 GB' },
      { id: 'llama3:8b', label: 'llama3:8b · 8.0B · 4.7 GB' }
    ])
  })
  it('skips a missing parameter size', () => {
    expect(localModelOptions([{ name: 'x', parameterSize: '', bytes: 2e9 }])[0].label).toBe(
      'x · 2.0 GB'
    )
  })
})

describe('formatSize', () => {
  it('uses GB from 1 GB up and MB below', () => {
    expect(formatSize(8_123_456_789)).toBe('8.1 GB')
    expect(formatSize(640_000_000)).toBe('640 MB')
    expect(formatSize(10)).toBe('1 MB')
  })
})
