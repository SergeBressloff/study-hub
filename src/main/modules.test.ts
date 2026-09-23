import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './db/schema'
import * as repo from './db/repo'
import { importPdfs } from './library'
import { deleteModule, importFolders, listModules, scanFolder } from './modules'

let tmp: string
let db: DatabaseSync
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'studyhub-'))
  db = openDatabase(':memory:')
})

const makeVault = (): string => {
  const vault = join(tmp, 'vault')
  for (const d of ['Term 3/Public Policy', 'Term 3/Ethics', 'AI', '.obsidian/plugins'])
    mkdirSync(join(vault, d), { recursive: true })
  return vault
}

describe('importing modules from folders', () => {
  it('links modules to their folders, and marks them as imported on a rescan', () => {
    const vault = makeVault()
    expect(scanFolder(db, vault).map((c) => c.relPath)).toEqual([
      'AI',
      'Term 3',
      'Term 3/Ethics',
      'Term 3/Public Policy'
    ])

    const [m] = importFolders(
      db,
      vault,
      [{ relPath: 'Term 3/Public Policy', name: 'Public Policy', group: 'Term 3' }],
      true
    )
    expect(m).toMatchObject({
      name: 'Public Policy',
      group: 'Term 3',
      notesFolder: join(vault, 'Term 3/Public Policy'),
      missing: false
    })
    const rescan = scanFolder(db, vault)
    expect(rescan.find((c) => c.relPath === 'Term 3/Public Policy')?.imported).toBe(true)
    expect(rescan.find((c) => c.relPath === 'AI')?.imported).toBe(false)
  })

  it('copies names only when not linking', () => {
    const vault = makeVault()
    const [m] = importFolders(db, vault, [{ relPath: 'AI', name: 'AI', group: null }], false)
    expect(m.notesFolder).toBeNull()
  })

  it('flags a linked folder that has gone missing', () => {
    repo.createModule(db, { name: 'Gone', group: null, notesFolder: join(tmp, 'nope') })
    expect(listModules(db)[0].missing).toBe(true)
  })
})

describe('deleteModule', () => {
  it('removes readings, highlights and PDF copies, but never the linked folder', () => {
    const vault = makeVault()
    const libraryDir = join(tmp, 'library')
    const source = join(tmp, 'Hood.pdf')
    writeFileSync(source, '%PDF')
    const [m] = importFolders(
      db,
      vault,
      [{ relPath: 'Term 3/Public Policy', name: 'Public Policy', group: 'Term 3' }],
      true
    )
    const [r] = importPdfs(db, libraryDir, m.id, [source])
    repo.createHighlight(db, { readingId: r.id, kind: 'area', page: 1, rects: [], text: '' })

    deleteModule(db, libraryDir, m.id)

    expect(listModules(db)).toHaveLength(0)
    expect(repo.getReading(db, r.id)).toBeNull()
    expect(repo.listHighlights(db, r.id)).toHaveLength(0)
    expect(existsSync(join(libraryDir, r.libraryPath))).toBe(false)
    expect(existsSync(join(libraryDir, 'Public Policy'))).toBe(false)
    expect(existsSync(join(vault, 'Term 3/Public Policy'))).toBe(true)
  })
})
