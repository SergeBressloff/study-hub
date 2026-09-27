import { describe, expect, it } from 'vitest'
import { LEFT_OUT, MAX_PDF_BYTES, readingForClaude, type ClaudeReadingInput } from './document'

const pdf = new TextEncoder().encode('%PDF-1.4 test')
const pagesOf = (n: number, chars = 20): string[] =>
  Array.from({ length: n }, (_, i) => `Page ${i + 1} `.padEnd(chars, 'x'))

const input = (over: Partial<ClaudeReadingInput> = {}): ClaudeReadingInput => ({
  title: 'Hood 1983',
  model: 'claude-sonnet-5',
  pdf,
  pages: pagesOf(30),
  page: 1,
  previous: null,
  ...over
})

describe('readingForClaude', () => {
  it('sends the PDF itself when it’s within the limits', () => {
    expect(readingForClaude(input())).toEqual({
      document: { kind: 'pdf', title: 'Hood 1983', base64: Buffer.from(pdf).toString('base64') },
      access: { kind: 'pdf' },
      window: null
    })
  })

  it('still sends the PDF when its text couldn’t be read', () => {
    expect(readingForClaude(input({ pages: null })).access).toEqual({ kind: 'pdf' })
  })

  it('sends the text, one block per page, when the PDF has too many pages', () => {
    const r = readingForClaude(input({ pages: pagesOf(700) }))
    expect(r.access).toEqual({ kind: 'document', from: 1, to: 700, pageCount: 700 })
    expect(r.document).toMatchObject({ kind: 'pages', title: 'Hood 1983' })
    expect(r.document?.kind === 'pages' && r.document.pages[11]).toMatch(/^Page 12 /)
  })

  it('takes fewer pages on a small-context model', () => {
    expect(readingForClaude(input({ pages: pagesOf(150) })).access.kind).toBe('pdf')
    expect(
      readingForClaude(input({ pages: pagesOf(150), model: 'claude-haiku-4-5' })).access.kind
    ).toBe('document')
  })

  it('sends the text when the PDF file is too big', () => {
    const big = new Uint8Array(MAX_PDF_BYTES + 1)
    expect(readingForClaude(input({ pdf: big })).access.kind).toBe('document')
  })

  it('keeps every page’s block, leaving out the text far from the student', () => {
    // 700 pages of about 1,000 tokens each: only a window around page 350 fits in 400k tokens.
    const r = readingForClaude(input({ pages: pagesOf(700, 3_500), page: 350 }))
    expect(r.access).toMatchObject({ kind: 'document', pageCount: 700 })
    expect(r.window!.from).toBeLessThanOrEqual(350)
    expect(r.window!.to).toBeGreaterThanOrEqual(350)
    const doc = r.document!
    if (doc.kind !== 'pages') throw new Error('expected pages')
    expect(doc.pages).toHaveLength(700)
    expect(doc.pages[0]).toBe(LEFT_OUT)
    expect(doc.pages[349]).toMatch(/^Page 350 /)
  })

  it('gives nothing to read when a too-big PDF has no text', () => {
    const r = readingForClaude(input({ pdf: null, pages: ['', ''] }))
    expect(r).toEqual({
      document: null,
      access: { kind: 'unreadable', scanned: true },
      window: null
    })
    expect(readingForClaude(input({ pdf: null, pages: null })).access).toEqual({
      kind: 'unreadable',
      scanned: false
    })
  })
})
