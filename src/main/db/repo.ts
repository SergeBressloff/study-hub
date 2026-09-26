import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type {
  Highlight,
  HighlightColor,
  HighlightPatch,
  Module,
  ModulePatch,
  NewHighlight,
  NewModule,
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

export function deleteSetting(db: DatabaseSync, key: string): void {
  db.prepare('DELETE FROM settings WHERE key = ?').run(key)
}

// ---- Modules ----

export type StoredModule = Omit<Module, 'missing'>

const toModule = (r: Row): StoredModule => ({
  id: String(r.id),
  name: String(r.name),
  group: r.group_name == null ? null : String(r.group_name),
  notesFolder: r.notes_folder == null ? null : String(r.notes_folder)
})

export function listModules(db: DatabaseSync): StoredModule[] {
  return (db.prepare('SELECT * FROM modules').all() as Row[]).map(toModule)
}

export function getModule(db: DatabaseSync, id: string): StoredModule | null {
  const row = db.prepare('SELECT * FROM modules WHERE id = ?').get(id) as Row | undefined
  return row ? toModule(row) : null
}

export function createModule(db: DatabaseSync, input: NewModule): StoredModule {
  const m: StoredModule = {
    id: randomUUID(),
    name: input.name.trim(),
    group: input.group?.trim() || null,
    notesFolder: input.notesFolder ?? null
  }
  db.prepare('INSERT INTO modules (id, name, group_name, notes_folder) VALUES (?, ?, ?, ?)').run(
    m.id,
    m.name,
    m.group,
    m.notesFolder
  )
  return m
}

export function updateModule(db: DatabaseSync, id: string, patch: ModulePatch): StoredModule {
  if (patch.name !== undefined)
    db.prepare('UPDATE modules SET name = ? WHERE id = ?').run(patch.name.trim(), id)
  if (patch.group !== undefined)
    db.prepare('UPDATE modules SET group_name = ? WHERE id = ?').run(
      patch.group?.trim() || null,
      id
    )
  if (patch.notesFolder !== undefined)
    db.prepare('UPDATE modules SET notes_folder = ? WHERE id = ?').run(patch.notesFolder, id)
  const m = getModule(db, id)
  if (!m) throw new Error(`No module with id ${id}`)
  return m
}

/**
 * Deletes a module, its readings and their highlights, in one transaction.
 * Returns the library paths of the readings, so the caller can delete the PDF copies.
 */
export function deleteModule(db: DatabaseSync, id: string): string[] {
  const paths = listReadings(db, id).map((r) => r.libraryPath)
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM readings WHERE module_id = ?').run(id)
    db.prepare('DELETE FROM modules WHERE id = ?').run(id)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  return paths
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

/** The reading's note, relative to its module's notes folder. Null until the note is created. */
export function getReadingNotePath(db: DatabaseSync, readingId: string): string | null {
  const row = db.prepare('SELECT note_path FROM readings WHERE id = ?').get(readingId) as
    Row | undefined
  return row?.note_path == null ? null : String(row.note_path)
}

export function setReadingNotePath(db: DatabaseSync, readingId: string, relPath: string): void {
  db.prepare('UPDATE readings SET note_path = ? WHERE id = ?').run(relPath, readingId)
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
