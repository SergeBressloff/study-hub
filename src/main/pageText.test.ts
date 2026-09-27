import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { openDatabase } from './db/schema'
import * as repo from './db/repo'
import { importPdfs } from './library'
import { extractPageTexts, joinTextItems, readingPageTexts } from './pageText'

/** A minimal PDF with one page per string, each line set in Helvetica. '' makes a blank page. */
function makePdf(pages: string[]): Uint8Array {
  const escape = (s: string): string => s.replace(/[\\()]/g, (c) => `\\${c}`)
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ]
  pages.forEach((text, i) => {
    const content = text
      ? text
          .split('\n')
          .map((line, j) => `BT /F1 12 Tf 72 ${720 - j * 16} Td (${escape(line)}) Tj ET`)
          .join('\n')
      : ''
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
    )
  })
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((body, i) => {
    const at = pdf.length
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
    return at
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new Uint8Array(Buffer.from(pdf, 'latin1'))
}

/** A database with one module and one imported reading made of `pages`. */
function setup(pages: string[]): {
  db: DatabaseSync
  libraryDir: string
  readingId: string
  moduleId: string
  pdfPath: string
} {
  const tmp = mkdtempSync(join(tmpdir(), 'studyhub-'))
  const source = join(tmp, 'Hood 1983.pdf')
  writeFileSync(source, makePdf(pages))
  const libraryDir = join(tmp, 'library')
  const db = openDatabase(':memory:')
  const m = repo.createModule(db, { name: 'Public Policy', group: null })
  const [r] = importPdfs(db, libraryDir, m.id, [source])
  return {
    db,
    libraryDir,
    readingId: r.id,
    moduleId: m.id,
    pdfPath: join(libraryDir, r.libraryPath)
  }
}

describe('joinTextItems', () => {
  it('joins text runs, breaking lines where pdf.js marks them', () => {
    const items = [
      { str: 'The policy', hasEOL: false },
      { str: ' ', hasEOL: false },
      { str: 'cycle', hasEOL: true },
      { str: 'has stages.', hasEOL: false }
    ]
    expect(joinTextItems(items)).toBe('The policy cycle\nhas stages.')
  })

  it('tidies spaces and squeezes runs of blank lines', () => {
    const items = [
      { str: '  Title  ', hasEOL: true },
      { str: '', hasEOL: true },
      { str: '', hasEOL: true },
      { str: '', hasEOL: true },
      { str: 'Body   text', hasEOL: true }
    ]
    expect(joinTextItems(items)).toBe('Title\n\nBody text')
  })

  it('gives an empty string for a page with no text', () => {
    expect(joinTextItems([])).toBe('')
  })
})

describe('extractPageTexts', () => {
  it('returns each page’s text in order, with blank pages as empty strings', async () => {
    const pages = await extractPageTexts(makePdf(['Hello world\nSecond line', '', 'Page three']))
    expect(pages).toEqual(['Hello world\nSecond line', '', 'Page three'])
  })

  it('rejects a file that isn’t a PDF', async () => {
    await expect(extractPageTexts(new TextEncoder().encode('not a pdf'))).rejects.toThrow()
  })
})

describe('readingPageTexts', () => {
  it('extracts the text once, then reads it from the database', async () => {
    const { db, libraryDir, readingId, pdfPath } = setup(['First page', 'Second page'])
    expect(repo.getPageTexts(db, readingId)).toBeNull()

    expect(await readingPageTexts(db, libraryDir, readingId)).toEqual(['First page', 'Second page'])
    expect(repo.getPageTexts(db, readingId)).toEqual(['First page', 'Second page'])

    // With the PDF gone, the saved text still comes back.
    rmSync(pdfPath)
    expect(await readingPageTexts(db, libraryDir, readingId)).toEqual(['First page', 'Second page'])
  })

  it('is deleted along with its module', async () => {
    const { db, libraryDir, readingId, moduleId } = setup(['Only page'])
    await readingPageTexts(db, libraryDir, readingId)
    repo.deleteModule(db, moduleId)
    expect(repo.getPageTexts(db, readingId)).toBeNull()
  })
})
