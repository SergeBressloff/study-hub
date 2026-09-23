import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { openDatabase } from './db/schema'
import * as repo from './db/repo'
import { importPdfs, moveLibrary, readReadingFile } from './library'

describe('importPdfs', () => {
  it('copies PDFs into the module folder of the library, numbering duplicates', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'studyhub-'))
    const source = join(tmp, 'Hood 1983.pdf')
    writeFileSync(source, '%PDF-1.4 test')
    const libraryDir = join(tmp, 'library')

    const db = openDatabase(':memory:')
    const m = repo.upsertModule(db, {
      name: 'Public Policy',
      term: 'Term 3',
      folderPath: '/vault/Term 3/Public Policy',
      source: 'scanned'
    })

    const [a] = importPdfs(db, libraryDir, m.id, [source])
    const [b] = importPdfs(db, libraryDir, m.id, [source])

    expect(a.libraryPath).toBe('Public Policy/Hood 1983.pdf')
    expect(b.libraryPath).toBe('Public Policy/Hood 1983 (2).pdf')
    expect(a.title).toBe('Hood 1983')
    expect(readFileSync(join(libraryDir, a.libraryPath), 'utf8')).toBe('%PDF-1.4 test')
    expect(Buffer.from(readReadingFile(db, libraryDir, b.id)).toString()).toBe('%PDF-1.4 test')
  })
})

describe('moveLibrary', () => {
  const setup = (): { from: string; to: string } => {
    const tmp = mkdtempSync(join(tmpdir(), 'studyhub-'))
    const from = join(tmp, 'old', 'library')
    mkdirSync(join(from, 'Law'), { recursive: true })
    writeFileSync(join(from, 'Law', 'Case.pdf'), 'old')
    return { from, to: join(tmp, 'Documents', 'Study Hub', 'Library') }
  }

  it('moves the whole folder when the new one does not exist yet', () => {
    const { from, to } = setup()
    moveLibrary(from, to)
    expect(readFileSync(join(to, 'Law', 'Case.pdf'), 'utf8')).toBe('old')
    expect(existsSync(from)).toBe(false)
  })

  it('merges into an existing folder without overwriting', () => {
    const { from, to } = setup()
    mkdirSync(join(to, 'Law'), { recursive: true })
    writeFileSync(join(to, 'Law', 'Case.pdf'), 'new')
    writeFileSync(join(from, 'Law', 'Other.pdf'), 'other')
    moveLibrary(from, to)
    expect(readFileSync(join(to, 'Law', 'Case.pdf'), 'utf8')).toBe('new')
    expect(readFileSync(join(to, 'Law', 'Other.pdf'), 'utf8')).toBe('other')
    expect(existsSync(from)).toBe(false)
  })

  it('does nothing when there is no old folder', () => {
    const { to } = setup()
    expect(() => moveLibrary('/nonexistent/library', to)).not.toThrow()
  })
})
