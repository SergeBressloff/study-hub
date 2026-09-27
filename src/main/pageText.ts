import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import * as repo from './db/repo'
import { readReadingFile } from './library'

// Each reading's text, page by page, for models that can't read the PDF itself: local models,
// and Claude when a reading is too big to send whole. It's taken from the PDF once, with
// pdf.js's legacy build (as in the renderer), and kept in the database.

type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.mjs')
let pdfjs: Promise<Pdfjs> | null = null

/**
 * pdf.js, loaded on first use. Its "worker" runs in this process: pdf.js uses the one it
 * finds on `globalThis` instead of starting a real worker from a URL.
 */
function loadPdfjs(): Promise<Pdfjs> {
  pdfjs ??= (async () => {
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs')
    ;(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker
    return import('pdfjs-dist/legacy/build/pdf.mjs')
  })()
  return pdfjs
}

/** The folder pdf.js loads CMaps and standard fonts from, for PDFs that don't embed them. */
const pdfjsDir = (): string =>
  dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))

/** A run of text on a page, as pdf.js reports it. */
interface TextItem {
  str: string
  hasEOL: boolean
}

/** One page's text from pdf.js's text runs, with spaces tidied and blank lines squeezed. */
export function joinTextItems(items: TextItem[]): string {
  return items
    .map((i) => i.str + (i.hasEOL ? '\n' : ''))
    .join('')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Each page's text, in page order. A scanned page with no text layer comes back as ''. */
export async function extractPageTexts(data: Uint8Array): Promise<string[]> {
  const { getDocument } = await loadPdfjs()
  const dir = pdfjsDir()
  const task = getDocument({
    data,
    cMapUrl: join(dir, 'cmaps/'),
    standardFontDataUrl: join(dir, 'standard_fonts/')
  })
  try {
    const doc = await task.promise
    const pages: string[] = []
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const { items } = await page.getTextContent()
      pages.push(joinTextItems(items.flatMap((i) => ('str' in i ? [i] : []))))
      page.cleanup()
      // pdf.js parses on this thread, so let IPC and the window's events through between
      // the pages of a long reading.
      await new Promise((resolve) => setImmediate(resolve))
    }
    return pages
  } finally {
    await task.destroy()
  }
}

/** Extractions still running, so asking twice for a reading's text only reads it once. */
const running = new Map<string, Promise<string[]>>()

/**
 * The reading's text, one string per page. The first call extracts it from the PDF and saves
 * it, later ones read it from the database. Throws if the PDF can't be read.
 */
export async function readingPageTexts(
  db: DatabaseSync,
  libraryDir: string,
  readingId: string
): Promise<string[]> {
  const saved = repo.getPageTexts(db, readingId)
  if (saved) return saved
  let job = running.get(readingId)
  if (!job) {
    job = (async () => {
      const pages = await extractPageTexts(readReadingFile(db, libraryDir, readingId))
      // The reading may have been deleted while its text was being read.
      if (repo.getReading(db, readingId)) repo.savePageTexts(db, readingId, pages)
      return pages
    })().finally(() => running.delete(readingId))
    running.set(readingId, job)
  }
  return job
}
