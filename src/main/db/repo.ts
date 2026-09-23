import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type {
  Highlight,
  HighlightColor,
  HighlightPatch,
  Module,
  NewHighlight,
  Reading
} from '@shared/types'

// Data access for the app's SQLite database. Plain functions that take the db,
// so tests can run them against an in-memory database.

type Row = Record<string, unknown>

// ---- Settings ----

export function getSetting(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as Row | undefined
  return row ? String(row.value) : null
}

export function setSetting(db: DatabaseSync, key: string, value: string): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value)
}

// ---- Modules ----

export type StoredModule = Omit<Module, 'missing'>

const toModule = (r: Row): StoredModule => ({
  id: String(r.id),
  name: String(r.name),
  term: r.term == null ? null : String(r.term),
  folderPath: String(r.folder_path),
  source: r.source as Module['source']
})

export function listModules(db: DatabaseSync): StoredModule[] {
  return (db.prepare('SELECT * FROM modules ORDER BY term IS NULL, term, name').all() as Row[]).map(
    toModule
  )
}

/** Adds a module for a folder, or returns the existing one for that folder. */
export function upsertModule(db: DatabaseSync, m: Omit<StoredModule, 'id'>): StoredModule {
  const existing = db.prepare('SELECT * FROM modules WHERE folder_path = ?').get(m.folderPath) as
    Row | undefined
  if (existing) return toModule(existing)
  const id = randomUUID()
  db.prepare(
    'INSERT INTO modules (id, name, term, folder_path, source) VALUES (?, ?, ?, ?, ?)'
  ).run(id, m.name, m.term, m.folderPath, m.source)
  return { id, ...m }
}

export function getModule(db: DatabaseSync, id: string): StoredModule | null {
  const row = db.prepare('SELECT * FROM modules WHERE id = ?').get(id) as Row | undefined
  return row ? toModule(row) : null
}

// ---- Readings ----

const toReading = (r: Row): Reading => ({
  id: String(r.id),
  moduleId: String(r.module_id),
  title: String(r.title),
  libraryPath: String(r.library_path),
  lastPage: Number(r.last_page),
  addedAt: String(r.added_at)
})

export function listReadings(db: DatabaseSync, moduleId: string): Reading[] {
  return (
    db
      .prepare('SELECT * FROM readings WHERE module_id = ? ORDER BY title COLLATE NOCASE')
      .all(moduleId) as Row[]
  ).map(toReading)
}

export function getReading(db: DatabaseSync, id: string): Reading | null {
  const row = db.prepare('SELECT * FROM readings WHERE id = ?').get(id) as Row | undefined
  return row ? toReading(row) : null
}

export function libraryPathTaken(db: DatabaseSync, libraryPath: string): boolean {
  return db.prepare('SELECT 1 FROM readings WHERE library_path = ?').get(libraryPath) !== undefined
}

export function insertReading(
  db: DatabaseSync,
  r: Pick<Reading, 'moduleId' | 'title' | 'libraryPath'>
): Reading {
  const reading: Reading = { id: randomUUID(), lastPage: 1, addedAt: now(), ...r }
  db.prepare(
    'INSERT INTO readings (id, module_id, title, library_path, last_page, added_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    reading.id,
    reading.moduleId,
    reading.title,
    reading.libraryPath,
    reading.lastPage,
    reading.addedAt
  )
  return reading
}

export function setLastPage(db: DatabaseSync, readingId: string, page: number): void {
  db.prepare('UPDATE readings SET last_page = ? WHERE id = ?').run(page, readingId)
}

// ---- Highlights ----

const toHighlight = (r: Row): Highlight => ({
  id: String(r.id),
  readingId: String(r.reading_id),
  kind: r.kind as Highlight['kind'],
  page: Number(r.page),
  rects: JSON.parse(String(r.rects)),
  text: String(r.text),
  comment: String(r.comment),
  color: r.color as HighlightColor,
  createdAt: String(r.created_at)
})

export function listHighlights(db: DatabaseSync, readingId: string): Highlight[] {
  return (
    db
      .prepare('SELECT * FROM highlights WHERE reading_id = ? ORDER BY page, created_at')
      .all(readingId) as Row[]
  ).map(toHighlight)
}

export function createHighlight(db: DatabaseSync, input: NewHighlight): Highlight {
  const h: Highlight = {
    id: randomUUID(),
    comment: '',
    color: 'yellow',
    createdAt: now(),
    ...input
  }
  db.prepare(
    'INSERT INTO highlights (id, reading_id, kind, page, rects, text, comment, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    h.id,
    h.readingId,
    h.kind,
    h.page,
    JSON.stringify(h.rects),
    h.text,
    h.comment,
    h.color,
    h.createdAt
  )
  return h
}

export function updateHighlight(db: DatabaseSync, id: string, patch: HighlightPatch): Highlight {
  if (patch.comment !== undefined)
    db.prepare('UPDATE highlights SET comment = ? WHERE id = ?').run(patch.comment, id)
  if (patch.color !== undefined)
    db.prepare('UPDATE highlights SET color = ? WHERE id = ?').run(patch.color, id)
  const row = db.prepare('SELECT * FROM highlights WHERE id = ?').get(id) as Row | undefined
  if (!row) throw new Error(`No highlight with id ${id}`)
  return toHighlight(row)
}

export function deleteHighlight(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM highlights WHERE id = ?').run(id)
}

const now = (): string => new Date().toISOString()
