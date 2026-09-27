import type Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import { citationPages, citationSuffix, claudeAnswerText } from './citations'

const pdfCite = (
  start: number,
  end: number,
  cited_text = 'Nodality is a detector.'
): Anthropic.CitationPageLocation =>
  ({
    type: 'page_location',
    cited_text,
    document_index: 0,
    document_title: 'Hood',
    start_page_number: start,
    end_page_number: end,
    file_id: null
  }) as Anthropic.CitationPageLocation

const blockCite = (start: number, end: number): Anthropic.CitationContentBlockLocation =>
  ({
    type: 'content_block_location',
    cited_text: 'Treasure is money.',
    document_index: 0,
    document_title: 'Hood',
    start_block_index: start,
    end_block_index: end
  }) as Anthropic.CitationContentBlockLocation

describe('citationPages', () => {
  it('reads PDF pages, whose end is exclusive', () => {
    expect(citationPages(pdfCite(12, 13))).toMatchObject({ from: 12, to: 12 })
    expect(citationPages(pdfCite(12, 15))).toMatchObject({ from: 12, to: 14 })
  })

  it('reads a text reading’s blocks as pages, counted from 0', () => {
    expect(citationPages(blockCite(0, 1))).toMatchObject({ from: 1, to: 1 })
    expect(citationPages(blockCite(4, 6))).toMatchObject({ from: 5, to: 6 })
  })
})

describe('citationSuffix', () => {
  it('gives one link per page range, with the cited passage', () => {
    expect(citationSuffix([pdfCite(3, 4, 'A'), pdfCite(3, 4, 'B'), pdfCite(5, 6, 'C')])).toBe(
      ' [p. 3](#page=3 "A") [p. 5](#page=5 "C")'
    )
    expect(citationSuffix([])).toBe('')
  })
})

describe('claudeAnswerText', () => {
  it('joins the text blocks, with links after cited passages', () => {
    const content = [
      { type: 'thinking', thinking: '', signature: 's' },
      { type: 'text', text: 'Hood says ', citations: null },
      { type: 'text', text: 'nodality is a detector', citations: [pdfCite(2, 3, 'Q')] },
      { type: 'text', text: '.', citations: null }
    ] as unknown as Anthropic.ContentBlock[]
    expect(claudeAnswerText(content)).toBe('Hood says nodality is a detector [p. 2](#page=2 "Q").')
  })
})
