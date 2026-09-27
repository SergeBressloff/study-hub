import { pickPages, type PageWindow } from './context'
import type { ReadingAccess } from './prompts'
import type { ReadingDocument } from './providers'

// How Claude gets the reading: the PDF itself when it's within the API's limits, so Claude sees
// the pages as they look and cites them by page. A bigger PDF goes as its text, one block per
// page, so citations still give the page.

/**
 * The biggest PDF to send, in bytes. A request can be 32 MB, and base64 makes the PDF a third
 * bigger, so this leaves room for the chat.
 */
export const MAX_PDF_BYTES = 20 * 1024 * 1024

/** Models with a 200k-token context (Haiku) take fewer PDF pages and less text. */
const smallContext = (model: string): boolean => model.startsWith('claude-haiku')

/** The most PDF pages a model takes: 600 with a 1M-token context, 100 with 200k. */
export const pdfPageLimit = (model: string): number => (smallContext(model) ? 100 : 600)

/** Tokens of the reading's text Claude gets when the PDF itself is too big. */
export const textBudget = (model: string): number => (smallContext(model) ? 100_000 : 400_000)

/** Stands in for a page's text outside the window, so each block stays at its page's index. */
export const LEFT_OUT = '(left out to fit)'

export interface ClaudeAccessInput {
  model: string
  /** The PDF's size in bytes, or null if it couldn't be read from the library. */
  pdfSize: number | null
  /** The reading's text, one string per page, or null if it couldn't be extracted. */
  pages: string[] | null
  /** The page the student is on. */
  page: number
  /** The pages sent last time in this chat, kept while the student reads inside them. */
  previous: PageWindow | null
}

/**
 * Decides what Claude gets of the reading: the PDF, its text, or nothing it can read. `window`
 * is the pages that have their text, when the reading goes as text.
 */
export function claudeAccess(input: ClaudeAccessInput): {
  access: ReadingAccess
  window: PageWindow | null
} {
  const { model, pdfSize, pages } = input
  const pdfFits =
    pdfSize !== null &&
    pdfSize <= MAX_PDF_BYTES &&
    (pages === null || pages.length <= pdfPageLimit(model))
  if (pdfFits) return { access: { kind: 'pdf' }, window: null }
  const window = pages && pickPages(pages, input.page, textBudget(model), input.previous)
  if (!pages || !window)
    return { access: { kind: 'unreadable', scanned: pages !== null }, window: null }
  return { access: { kind: 'document', ...window, pageCount: pages.length }, window }
}

export interface ClaudeReadingInput extends Omit<ClaudeAccessInput, 'pdfSize'> {
  title: string
  /** The PDF, or null if it couldn't be read from the library. */
  pdf: Uint8Array | null
}

export interface ClaudeReading {
  document: ReadingDocument | null
  access: ReadingAccess
  window: PageWindow | null
}

/** What Claude gets of the reading (see `claudeAccess`), with the document to attach. */
export function readingForClaude(input: ClaudeReadingInput): ClaudeReading {
  const { title, pdf, pages } = input
  const { access, window } = claudeAccess({ ...input, pdfSize: pdf?.length ?? null })
  if (access.kind === 'pdf' && pdf) {
    const base64 = Buffer.from(pdf).toString('base64')
    return { document: { kind: 'pdf', title, base64 }, access, window }
  }
  if (access.kind !== 'document' || !pages || !window) return { document: null, access, window }
  return {
    document: {
      kind: 'pages',
      title,
      pages: pages.map((text, i) =>
        i + 1 < window.from || i + 1 > window.to
          ? LEFT_OUT
          : text.trim() || '(no text on this page)'
      )
    },
    access,
    window
  }
}
