import type Anthropic from '@anthropic-ai/sdk'
import { pageLink, type PageRef } from '@shared/citations'

// Claude's citations as page links in the answer's text. The API splits a cited answer into
// text blocks, each with the citations for its passage; a link goes after each cited passage.

/**
 * The pages a citation points to. PDF citations count pages from 1 with an exclusive end; a
 * text reading's blocks are one per page, counted from 0 with an exclusive end.
 */
export function citationPages(c: Anthropic.TextCitation): PageRef | null {
  if (c.type === 'page_location') {
    const from = c.start_page_number
    return { from, to: Math.max(from, c.end_page_number - 1), quote: c.cited_text }
  }
  if (c.type === 'content_block_location') {
    const from = c.start_block_index + 1
    return { from, to: Math.max(from, c.end_block_index), quote: c.cited_text }
  }
  return null
}

/** The page links for a cited passage, one per page range, with a space before each. */
export function citationSuffix(citations: Anthropic.TextCitation[]): string {
  const seen = new Set<string>()
  let out = ''
  for (const c of citations) {
    const ref = citationPages(c)
    const key = ref && `${ref.from}-${ref.to}`
    if (!ref || !key || seen.has(key)) continue
    seen.add(key)
    out += ` ${pageLink(ref)}`
  }
  return out
}

/** An answer's text from Claude's content blocks, with page links after cited passages. */
export function claudeAnswerText(content: Anthropic.ContentBlock[]): string {
  return content
    .flatMap((b) => (b.type === 'text' ? [b.text + citationSuffix(b.citations ?? [])] : []))
    .join('')
}
