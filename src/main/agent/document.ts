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

export interface ClaudeReadingInput {
  title: string
  model: string
  /** The PDF, or null if it couldn't be read from the library. */
  pdf: Uint8Array | null
  /** The reading's text, one string per page, or null if it couldn't be extracted. */
  pages: string[] | null
  /** The page the student is on. */
  page: number
  /** The pages sent last time in this chat, kept while the student reads inside them. */
  previous: PageWindow | null
}

export interface ClaudeReading {
  document: ReadingDocument | null
  access: ReadingAccess
  /** The pages that have their text, when the reading goes as text. */
  window: PageWindow | null
}

/** Decides what Claude gets of the reading: the PDF, its text, or nothing it can read. */
export function readingForClaude(input: ClaudeReadingInput): ClaudeReading {
  const { title, model, pdf, pages } = input
  const pdfFits =
    pdf !== null &&
    pdf.length <= MAX_PDF_BYTES &&
    (pages === null || pages.length <= pdfPageLimit(model))
  if (pdfFits) {
    return {
      document: { kind: 'pdf', title, base64: Buffer.from(pdf).toString('base64') },
      access: { kind: 'pdf' },
      window: null
    }
  }

  const window = pages && pickPages(pages, input.page, textBudget(model), input.previous)
  if (!pages || !window) {
    return { document: null, access: { kind: 'unreadable', scanned: pages !== null }, window: null }
  }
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
    access: { kind: 'document', ...window, pageCount: pages.length },
    window
  }
}
