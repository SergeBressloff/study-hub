import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Reading } from '@shared/types'
import { libraryPathFor, titleFromFileName } from '@shared/library'
import * as repo from './db/repo'

/**
 * Copies PDFs into the app library folder (`<libraryDir>/<Module>/<file>.pdf`) and records
 * them as readings of the module. The originals are left where they were.
 */
export function importPdfs(
  db: DatabaseSync,
  libraryDir: string,
  moduleId: string,
  sourcePaths: string[]
): Reading[] {
  const mod = repo.getModule(db, moduleId)
  if (!mod) throw new Error(`No module with id ${moduleId}`)

  return sourcePaths.map((source) => {
    const libraryPath = libraryPathFor(
      mod.name,
      basename(source),
      (p) => repo.libraryPathTaken(db, p) || existsSync(join(libraryDir, p))
    )
    const dest = join(libraryDir, libraryPath)
    mkdirSync(dirname(dest), { recursive: true })
    copyFileSync(source, dest)
    return repo.insertReading(db, {
      moduleId,
      title: titleFromFileName(basename(source)),
      libraryPath
    })
  })
}

export function readReadingFile(
  db: DatabaseSync,
  libraryDir: string,
  readingId: string
): Uint8Array {
  const reading = repo.getReading(db, readingId)
  if (!reading) throw new Error(`No reading with id ${readingId}`)
  return new Uint8Array(readFileSync(join(libraryDir, reading.libraryPath)))
}

/** The size of a reading's PDF in bytes. Throws if it's missing. */
export function readingFileSize(db: DatabaseSync, libraryDir: string, readingId: string): number {
  const reading = repo.getReading(db, readingId)
  if (!reading) throw new Error(`No reading with id ${readingId}`)
  return statSync(join(libraryDir, reading.libraryPath)).size
}

/**
 * Moves an old library folder to its new location. If both exist, files missing from the new
 * one are copied across before the old folder is removed. Paths in the database are relative
 * to the library, so nothing else needs updating.
 */
export function moveLibrary(from: string, to: string): void {
  if (!existsSync(from)) return
  mkdirSync(dirname(to), { recursive: true })
  if (!existsSync(to)) {
    renameSync(from, to)
    return
  }
  cpSync(from, to, { recursive: true, force: false })
  rmSync(from, { recursive: true })
}
