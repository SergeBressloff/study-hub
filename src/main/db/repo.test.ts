import { beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './schema'
import * as repo from './repo'

let db: DatabaseSync
beforeEach(() => {
  db = openDatabase(':memory:')
})

const addModule = (): repo.StoredModule =>
  repo.upsertModule(db, {
    name: 'Public Policy',
    term: 'Term 3',
    folderPath: '/vault/Term 3/Public Policy',
    source: 'scanned'
  })

describe('settings', () => {
  it('stores and overwrites values', () => {
    expect(repo.getSetting(db, 'notesRoot')).toBeNull()
    repo.setSetting(db, 'notesRoot', '/a')
    repo.setSetting(db, 'notesRoot', '/b')
    expect(repo.getSetting(db, 'notesRoot')).toBe('/b')
  })
})

describe('modules', () => {
  it('upserts by folder path, so rescanning keeps the same id', () => {
    const first = addModule()
    const again = addModule()
    expect(again.id).toBe(first.id)
    expect(repo.listModules(db)).toHaveLength(1)
  })
})

describe('readings and highlights', () => {
  it('round-trips a reading, its page and its highlights', () => {
    const m = addModule()
    const r = repo.insertReading(db, {
      moduleId: m.id,
      title: 'Hood 1983',
      libraryPath: 'Public Policy/Hood 1983.pdf'
    })
    expect(repo.libraryPathTaken(db, 'Public Policy/Hood 1983.pdf')).toBe(true)

    repo.setLastPage(db, r.id, 12)
    expect(repo.getReading(db, r.id)?.lastPage).toBe(12)

    const h = repo.createHighlight(db, {
      readingId: r.id,
      kind: 'text',
      page: 12,
      rects: [{ x: 0.1, y: 0.2, width: 0.5, height: 0.02 }],
      text: 'nodality, treasure, authority and organisation'
    })
    expect(h.color).toBe('yellow')

    const updated = repo.updateHighlight(db, h.id, { comment: 'NATO', color: 'green' })
    expect(updated).toMatchObject({ comment: 'NATO', color: 'green', rects: h.rects })

    expect(repo.listHighlights(db, r.id)).toHaveLength(1)
    repo.deleteHighlight(db, h.id)
    expect(repo.listHighlights(db, r.id)).toHaveLength(0)
  })
})
