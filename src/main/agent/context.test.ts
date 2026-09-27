import { describe, expect, it } from 'vitest'
import {
  contextSnapshot,
  estimateTokens,
  highlightsSection,
  lastContextState,
  noteBody,
  noteSection,
  pickPages,
  readingBlock,
  recentTurns,
  type StudyContext
} from './context'

const highlight = (
  over: Partial<StudyContext['highlights'][number]> = {}
): StudyContext['highlights'][number] => ({
  page: 3,
  kind: 'text',
  text: 'Nodality is a detector',
  comment: '',
  color: 'yellow',
  ...over
})

const study = (over: Partial<StudyContext> = {}): StudyContext => ({
  page: 3,
  highlights: [highlight()],
  note: { relPath: 'Reading notes/Hood.md', content: '# Hood\n\nNodality first' },
  ...over
})

describe('highlightsSection', () => {
  it('lists each highlight with its page, colour, quote and comment', () => {
    const text = highlightsSection([
      highlight({ text: 'Nodality  is\na detector', comment: 'Compare with\nauthority' }),
      highlight({ page: 5, kind: 'area', text: '', color: 'green' })
    ])
    expect(text).toBe(
      [
        'The student’s highlights, in page order (the colours are their own system):',
        '- p. 3, yellow: "Nodality is a detector"',
        '  Their comment: Compare with',
        '  authority',
        '- p. 5, green: an area of the page (such as a figure or table)'
      ].join('\n')
    )
  })

  it('says when there are none', () => {
    expect(highlightsSection([])).toMatch(/no highlights/)
  })

  it('leaves out the rest beyond its limit, and says how many', () => {
    const many = Array.from({ length: 50 }, (_, i) => highlight({ page: i + 1 }))
    const text = highlightsSection(many, 400)
    expect(text.length).toBeLessThan(450)
    expect(text).toMatch(/…and \d+ more, left out to fit\.$/)
  })
})

describe('noteSection', () => {
  it('treats a note that is only its title as no note', () => {
    expect(noteBody('# Hood 1983\n\n')).toBe('')
    expect(noteBody('# Hood 1983\n\nNodality')).toBe('# Hood 1983\n\nNodality')
    expect(noteSection({ relPath: 'n.md', content: '# Hood 1983\n' })).toMatch(/hasn’t written/)
    expect(noteSection(null)).toMatch(/hasn’t written/)
  })

  it('names the note and cuts a long one', () => {
    const text = noteSection({ relPath: 'Reading notes/Hood.md', content: 'x'.repeat(100) }, 40)
    expect(text).toContain('("Reading notes/Hood.md")')
    expect(text).toContain(`${'x'.repeat(40)}\n…(the rest is left out to fit)\n</note>`)
  })
})

describe('contextSnapshot', () => {
  it('sends everything with a chat’s first question', () => {
    const { text } = contextSnapshot(study(), null)
    expect(text).toMatch(/^<study_context>\nThe student is on page 3/)
    expect(text).toContain('"Nodality is a detector"')
    expect(text).toContain('Nodality first')
  })

  it('sends nothing when nothing changed, and only what changed otherwise', () => {
    const { state } = contextSnapshot(study(), null)
    expect(contextSnapshot(study(), state).text).toBeNull()

    const moved = contextSnapshot(study({ page: 4 }), state).text
    expect(moved).toBe(
      '<study_context>\nThe student is on page 4 in the Reading pane.\n</study_context>'
    )

    const edited = contextSnapshot(
      study({ note: { relPath: 'Reading notes/Hood.md', content: '# Hood\n\nChanged' } }),
      state
    ).text
    expect(edited).toContain('Changed')
    expect(edited).not.toContain('page 3')
    expect(edited).not.toContain('detector')
  })
})

describe('lastContextState', () => {
  it('finds the latest saved state, skipping messages without one', () => {
    const a = JSON.stringify({ page: 1, highlights: 'a', note: 'a' })
    const b = JSON.stringify({ page: 2, highlights: 'b', note: 'b' })
    expect(
      lastContextState([{ contextState: a }, { contextState: b }, { contextState: null }])
    ).toEqual({ page: 2, highlights: 'b', note: 'b' })
    expect(lastContextState([])).toBeNull()
    expect(lastContextState([{ contextState: 'not json' }])).toBeNull()
  })
})

describe('pickPages', () => {
  // Ten pages of about 100 tokens each.
  const pages = Array.from({ length: 10 }, (_, i) => `Page ${i + 1} `.padEnd(350, 'x'))

  it('gives the whole reading when it fits', () => {
    expect(pickPages(pages, 4, 10_000)).toEqual({ from: 1, to: 10 })
  })

  it('otherwise gives the pages around the current one, one after then one before', () => {
    expect(pickPages(pages, 5, 310)).toEqual({ from: 5, to: 6 })
    expect(pickPages(pages, 5, 420)).toEqual({ from: 4, to: 7 })
    expect(pickPages(pages, 10, 420)).toEqual({ from: 7, to: 10 })
    expect(pickPages(pages, 1, 420)).toEqual({ from: 1, to: 4 })
  })

  it('keeps the last window while the student reads inside it', () => {
    const first = pickPages(pages, 5, 420)!
    expect(pickPages(pages, 7, 420, first)).toBe(first)
    expect(pickPages(pages, 9, 420, first)).toEqual({ from: 7, to: 10 })
  })

  it('gives nothing for a reading with no text', () => {
    expect(pickPages(['', '  ', ''], 1, 10_000)).toBeNull()
  })
})

describe('readingBlock', () => {
  it('marks each page, and notes pages with no text', () => {
    expect(readingBlock(['One', '', 'Three'], { from: 2, to: 3 }, 1000)).toBe(
      '<reading>\n[Page 2]\n(no text on this page)\n\n[Page 3]\nThree\n</reading>'
    )
  })

  it('is cut to its budget', () => {
    const block = readingBlock(['x'.repeat(10_000)], { from: 1, to: 1 }, 100)
    expect(estimateTokens(block)).toBeLessThanOrEqual(110)
  })
})

describe('recentTurns', () => {
  const turn = (
    role: 'user' | 'assistant',
    chars: number
  ): { role: 'user' | 'assistant'; text: string; context: null } => ({
    role,
    text: 'x'.repeat(chars),
    context: null
  })

  it('keeps the newest turns that fit, starting with a question', () => {
    const turns = [
      turn('user', 350),
      turn('assistant', 350),
      turn('user', 350),
      turn('assistant', 350),
      turn('user', 35)
    ]
    expect(recentTurns(turns, 10_000)).toEqual(turns)
    // Each 350-character turn is 100 tokens, the last question 10.
    expect(recentTurns(turns, 215)).toEqual(turns.slice(2))
    // Room for an answer before the last question, but a chat has to start with a question.
    expect(recentTurns(turns, 115)).toEqual(turns.slice(4))
    expect(recentTurns(turns, 310)).toEqual(turns.slice(2))
  })

  it('always keeps the latest question, however long', () => {
    const turns = [turn('user', 35), turn('assistant', 35), turn('user', 100_000)]
    expect(recentTurns(turns, 50)).toEqual([turns[2]])
  })
})
