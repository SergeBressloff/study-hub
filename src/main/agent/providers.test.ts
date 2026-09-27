import { describe, expect, it } from 'vitest'
import { toClaudeMessages, toOllamaMessages, type ReadingDocument, type Turn } from './providers'

const user = (text: string, context: string | null = null): Turn => ({
  role: 'user',
  text,
  model: null,
  raw: null,
  context
})
const answer = (text: string, model: string, raw: string | null = null): Turn => ({
  role: 'assistant',
  text,
  model,
  raw,
  context: null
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

  it('puts a question’s study context in its own block, before the question', () => {
    const messages = toClaudeMessages(
      [user('Q1', '<study_context>p. 3</study_context>'), answer('A1', 'x'), user('Q2')],
      'claude-sonnet-5'
    )
    expect(messages[0]).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: '<study_context>p. 3</study_context>' },
        { type: 'text', text: 'Q1' }
      ]
    })
    expect(messages[2]).toEqual({ role: 'user', content: 'Q2' })
  })

  it('puts the reading at the start of the first question, cached and with citations on', () => {
    const pdf: ReadingDocument = { kind: 'pdf', title: 'Hood', base64: 'JVBERi0=' }
    const messages = toClaudeMessages(
      [user('Q1', '<study_context>p. 3</study_context>'), answer('A1', 'x'), user('Q2')],
      'claude-sonnet-5',
      pdf
    )
    expect(messages[0].content).toEqual([
      {
        type: 'document',
        source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0=' },
        title: 'Hood',
        citations: { enabled: true },
        cache_control: { type: 'ephemeral' }
      },
      { type: 'text', text: '<study_context>p. 3</study_context>' },
      { type: 'text', text: 'Q1' }
    ])
    expect(messages[2]).toEqual({ role: 'user', content: 'Q2' })
  })

  it('sends a text reading as one block per page', () => {
    const [first] = toClaudeMessages([user('Q')], 'claude-sonnet-5', {
      kind: 'pages',
      title: 'Hood',
      pages: ['One', 'Two']
    })
    expect(first.content).toEqual([
      expect.objectContaining({
        source: {
          type: 'content',
          content: [
            { type: 'text', text: 'One' },
            { type: 'text', text: 'Two' }
          ]
        }
      }),
      { type: 'text', text: 'Q' }
    ])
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

  it('sends page links as plain references', () => {
    const turns = [user('Q'), answer('Nodality [p. 2](#page=2 "Q").', 'claude-sonnet-5')]
    expect(toOllamaMessages('S', turns)[2].content).toBe('Nodality (p. 2).')
    expect(toClaudeMessages(turns, 'claude-opus-5')[1].content).toBe('Nodality (p. 2).')
  })

  it('puts a question’s study context before it, in the same message', () => {
    expect(toOllamaMessages('S', [user('Q', '<study_context>p. 3</study_context>')])[1]).toEqual({
      role: 'user',
      content: '<study_context>p. 3</study_context>\n\nQ'
    })
  })
})
