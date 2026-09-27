import { describe, expect, it } from 'vitest'
import {
  chatTitle,
  contextLine,
  contextSentence,
  estimateCost,
  formatCost,
  formatTokens,
  usageLine,
  type ContextSummary,
  type Usage
} from './chat'

const usage = (u: Partial<Usage>): Usage => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  ...u
})

describe('chatTitle', () => {
  it('uses the first line of the question', () => {
    expect(chatTitle('  What is policy failure?\nAnd why?')).toBe('What is policy failure?')
  })
  it('cuts long questions at a word, with an ellipsis', () => {
    const title = chatTitle(
      'Can you explain how Hood’s tools of government framework relates to nodality and authority?'
    )
    expect(title.length).toBeLessThanOrEqual(61)
    expect(title.endsWith('…')).toBe(true)
    expect(title).toBe('Can you explain how Hood’s tools of government framework…')
  })
  it('never returns an empty title', () => {
    expect(chatTitle('   ')).toBe('New chat')
  })
})

describe('estimateCost', () => {
  it('prices Sonnet 5 at $2 in and $10 out per million tokens', () => {
    expect(estimateCost('claude-sonnet-5', usage({ inputTokens: 1e6, outputTokens: 1e5 }))).toBe(3)
  })
  it('charges 1.25× for cache writes and 0.1× for cache reads', () => {
    expect(
      estimateCost(
        'claude-opus-5',
        usage({ cacheWriteTokens: 1e6, cacheReadTokens: 1e6 }) // 5 × 1.25 + 5 × 0.1
      )
    ).toBeCloseTo(6.75)
  })
  it('matches the longest prefix, and dated model ids', () => {
    expect(estimateCost('claude-opus-5-5', usage({ inputTokens: 1e6 }))).toBe(4)
    expect(estimateCost('claude-haiku-4-5-20251001', usage({ inputTokens: 1e6 }))).toBe(1)
  })
  it('returns null for models without a known price', () => {
    expect(estimateCost('gemma4:26b', usage({ inputTokens: 1e6 }))).toBeNull()
  })
})

describe('formatting', () => {
  it('shortens token counts', () => {
    expect(formatTokens(850)).toBe('850')
    expect(formatTokens(1234)).toBe('1.2k')
    expect(formatTokens(12_400)).toBe('12k')
  })
  it('shows small costs with enough digits', () => {
    expect(formatCost(0.0004)).toBe('<$0.001')
    expect(formatCost(0.0061)).toBe('$0.006')
    expect(formatCost(0.254)).toBe('$0.25')
  })
  it('builds the usage line, with cost only for Claude', () => {
    const u = usage({ inputTokens: 1000, cacheReadTokens: 11_000, outputTokens: 350 })
    expect(usageLine('claude-sonnet-5', 'claude', u)).toBe(
      '12k in · 350 out · ≈ $0.008 · 11k cached'
    )
    expect(usageLine('gemma4:26b', 'local', usage({ inputTokens: 900, outputTokens: 40 }))).toBe(
      '900 in · 40 out'
    )
    expect(usageLine('claude-sonnet-5', 'claude', null)).toBe('')
  })
})

describe('contextLine', () => {
  const summary = (over: Partial<ContextSummary> = {}): ContextSummary => ({
    reading: { kind: 'pdf' },
    highlights: 7,
    note: true,
    page: 12,
    ...over
  })

  it('says what the agent gets, briefly', () => {
    expect(contextLine(summary())).toBe('PDF · 7 highlights · note · p. 12')
    expect(contextLine(summary({ highlights: 1, note: false }))).toBe(
      'PDF · 1 highlight · no note · p. 12'
    )
    expect(contextLine(summary({ highlights: 0 }))).toBe('PDF · no highlights · note · p. 12')
  })

  it('says how much of the text a local model gets', () => {
    const text = (from: number, to: number): ContextSummary =>
      summary({ reading: { kind: 'text', from, to, pageCount: 40 } })
    expect(contextLine(text(1, 40))).toMatch(/^text, 40 pp\. · /)
    expect(contextLine(text(9, 15))).toMatch(/^pp\. 9–15 of 40 · /)
    expect(contextLine(summary({ reading: { kind: 'none', scanned: true } }))).toMatch(
      /^no text \(scan\) · /
    )
  })

  it('says it in full for the tooltip', () => {
    expect(contextSentence(summary())).toBe(
      'With your next question, the agent gets the reading’s PDF, your 7 highlights with their comments, your note on this reading, and that you’re on page 12.'
    )
  })
})
