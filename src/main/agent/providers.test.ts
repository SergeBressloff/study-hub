import { describe, expect, it } from 'vitest'
import { toClaudeMessages, toOllamaMessages, type Turn } from './providers'

const user = (text: string): Turn => ({ role: 'user', text, model: null, raw: null })
const answer = (text: string, model: string, raw: string | null = null): Turn => ({
  role: 'assistant',
  text,
  model,
  raw
})

const claudeBlocks = JSON.stringify([
  { type: 'thinking', thinking: '', signature: 'sig' },
  { type: 'text', text: 'Nodality is…' }
])

describe('toClaudeMessages', () => {
  it('sends the same model’s answers back as their own blocks, unchanged', () => {
    const messages = toClaudeMessages(
      [
        user('What is nodality?'),
        answer('Nodality is…', 'claude-sonnet-5', claudeBlocks),
        user('And?')
      ],
      'claude-sonnet-5'
    )
    expect(messages).toEqual([
      { role: 'user', content: 'What is nodality?' },
      { role: 'assistant', content: JSON.parse(claudeBlocks) },
      { role: 'user', content: 'And?' }
    ])
  })

  it('sends other models’ answers as plain text', () => {
    const messages = toClaudeMessages(
      [
        user('Q1'),
        answer('Local answer', 'gemma4:26b'),
        user('Q2'),
        answer('Nodality is…', 'claude-sonnet-5', claudeBlocks),
        user('Q3')
      ],
      'claude-opus-5'
    )
    expect(messages[1]).toEqual({ role: 'assistant', content: 'Local answer' })
    expect(messages[3]).toEqual({ role: 'assistant', content: 'Nodality is…' })
  })

  it('leaves out empty answers, such as failed ones', () => {
    const messages = toClaudeMessages(
      [user('Q1'), answer('', 'claude-sonnet-5'), user('Q1 again')],
      'claude-sonnet-5'
    )
    expect(messages.map((m) => m.role)).toEqual(['user', 'user'])
  })
})

describe('toOllamaMessages', () => {
  it('starts with the system prompt and uses plain text for every answer', () => {
    expect(
      toOllamaMessages('Be brief.', [
        user('Q1'),
        answer('A1', 'claude-sonnet-5', claudeBlocks),
        answer('', 'gemma4:26b'),
        user('Q2')
      ])
    ).toEqual([
      { role: 'system', content: 'Be brief.' },
      { role: 'user', content: 'Q1' },
      { role: 'assistant', content: 'A1' },
      { role: 'user', content: 'Q2' }
    ])
  })
})
