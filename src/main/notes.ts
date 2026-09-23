import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  watch,
  writeFileSync
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { NoteContent, NoteFile, NoteWriteResult, Reading } from '@shared/types'
import { safeName } from '@shared/library'
import { copyNotePath, parseStudyhubMeta, readingNoteContent, readingNotePath } from '@shared/notes'
import * as repo from './db/repo'

// Markdown notes on disk. Every path from the renderer is relative to a module's notes folder
// and is checked to stay inside it.

/** True if `target` is strictly inside `root` (not `root` itself, and no `..` escapes). */
export function isInside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/** A module's notes folder: its linked folder, or `<notesRoot>/<Module>/`. */
export function notesDirFor(module: repo.StoredModule, notesRoot: string): string {
  return module.notesFolder ?? join(notesRoot, safeName(module.name))
}

/** The absolute path of a note, refusing anything outside the folder or not ending in .md. */
function notePath(dir: string, relPath: string): string {
  const abs = join(dir, relPath)
  if (!/\.md$/i.test(relPath) || !isInside(dir, abs)) throw new Error(`Not a note: ${relPath}`)
  return abs
}

const toRel = (p: string): string => p.split(sep).join('/')
const hidden = (relPath: string): boolean => relPath.split('/').some((p) => p.startsWith('.'))

/** Every `.md` file in the folder and its subfolders, skipping hidden ones, sorted by path. */
export function listNotes(dir: string): NoteFile[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.md$/i.test(e.name))
    .map((e) => toRel(relative(dir, join(e.parentPath, e.name))))
    .filter((p) => !hidden(p))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
    .map((relPath) => ({ relPath, name: relPath.replace(/^.*\//, '').replace(/\.md$/i, '') }))
}

export function readNote(dir: string, relPath: string): NoteContent {
  const abs = notePath(dir, relPath)
  return { relPath, content: readFileSync(abs, 'utf8'), mtimeMs: statSync(abs).mtimeMs }
}

/**
 * Saves a note, unless it changed on disk since it was loaded at `baseMtimeMs` (null for a new
 * file, which must not exist yet). A note deleted on disk while open is written back.
 */
export function writeNote(
  dir: string,
  relPath: string,
  content: string,
  baseMtimeMs: number | null
): NoteWriteResult {
  const abs = notePath(dir, relPath)
  if (existsSync(abs)) {
    const onDisk = statSync(abs).mtimeMs
    if (baseMtimeMs === null || onDisk !== baseMtimeMs) return { ok: false, conflict: true }
  }
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, content, 'utf8')
  return { ok: true, mtimeMs: statSync(abs).mtimeMs }
}

/** Saves `content` next to the note as "<name> (my copy).md", for when a save hit a conflict. */
export function saveCopy(dir: string, relPath: string, content: string): NoteContent {
  const copy = copyNotePath(relPath, (p) => existsSync(join(dir, p)))
  const res = writeNote(dir, copy, content, null)
  if (!res.ok) throw new Error(`Could not save a copy of ${relPath}`)
  return { relPath: copy, content, mtimeMs: res.mtimeMs }
}

/**
 * Opens the reading's note, creating it the first time. If the stored path no longer exists
 * (renamed or moved in Obsidian), finds the note by its `studyhub.reading` frontmatter.
 */
export function openReadingNote(db: DatabaseSync, dir: string, reading: Reading): NoteContent {
  if (!existsSync(dir)) {
    const mod = repo.getModule(db, reading.moduleId)
    if (mod?.notesFolder) throw new Error(`The notes folder is missing: ${mod.notesFolder}`)
  }
  const stored = repo.getReadingNotePath(db, reading.id)
  if (stored && existsSync(join(dir, stored))) return readNote(dir, stored)

  const found = listNotes(dir).find(
    (n) => parseStudyhubMeta(readFileSync(join(dir, n.relPath), 'utf8'))?.reading === reading.id
  )
  const relPath = found?.relPath ?? readingNotePath(reading.title, (p) => existsSync(join(dir, p)))
  if (!found) writeNote(dir, relPath, readingNoteContent(reading, randomUUID()), null)
  repo.setReadingNotePath(db, reading.id, relPath)
  return readNote(dir, relPath)
}

/**
 * When an unlinked module is renamed, its default notes folder follows the new name.
 * Does nothing if there's no old folder, or a folder with the new name already exists.
 */
export function renameDefaultNotesFolder(notesRoot: string, from: string, to: string): void {
  const src = join(notesRoot, safeName(from))
  const dest = join(notesRoot, safeName(to))
  if (src !== dest && existsSync(src) && !existsSync(dest)) renameSync(src, dest)
}

/**
 * Watches a notes folder and its subfolders, calling `onChange` with the relative path of each
 * changed file (bursts are coalesced). Hidden files are ignored. Returns a function that stops it.
 */
export function watchNotes(dir: string, onChange: (relPath: string) => void): () => void {
  if (!existsSync(dir)) return () => {}
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const watcher = watch(dir, { recursive: true }, (_event, file) => {
    if (!file) return
    const relPath = toRel(file.toString())
    if (hidden(relPath)) return
    clearTimeout(timers.get(relPath))
    timers.set(
      relPath,
      setTimeout(() => {
        timers.delete(relPath)
        onChange(relPath)
      }, 100)
    )
  })
  watcher.on('error', () => watcher.close())
  return () => {
    watcher.close()
    for (const t of timers.values()) clearTimeout(t)
  }
}
