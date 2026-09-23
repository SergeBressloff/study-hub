import { existsSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { FolderCandidate, FolderImport, Module } from '@shared/types'
import { folderCandidates } from '@shared/modules'
import * as repo from './db/repo'

const withMissing = (m: repo.StoredModule): Module => ({
  ...m,
  missing: m.notesFolder !== null && !existsSync(m.notesFolder)
})

export function listModules(db: DatabaseSync): Module[] {
  return repo.listModules(db).map(withMissing)
}

/** Folders one and two levels below the root, as relative paths. Read-only: never writes. */
function dirsTwoDeep(root: string): string[] {
  const out: string[] = []
  for (const top of readdirSync(root, { withFileTypes: true })) {
    if (!top.isDirectory() || top.name.startsWith('.')) continue
    out.push(top.name)
    for (const sub of readdirSync(join(root, top.name), { withFileTypes: true })) {
      if (sub.isDirectory()) out.push(`${top.name}/${sub.name}`)
    }
  }
  return out
}

/** The import checklist for a folder, marking folders a module is already linked to. */
export function scanFolder(db: DatabaseSync, root: string): FolderCandidate[] {
  const linked = new Set(repo.listModules(db).map((m) => m.notesFolder))
  return folderCandidates(dirsTwoDeep(root), (rel) => linked.has(join(root, rel)))
}

/** Creates one module per ticked folder. With `link`, the module's notes go in that folder. */
export function importFolders(
  db: DatabaseSync,
  root: string,
  folders: FolderImport[],
  link: boolean
): Module[] {
  return folders.map((f) =>
    withMissing(
      repo.createModule(db, {
        name: f.name,
        group: f.group,
        notesFolder: link ? join(root, f.relPath) : null
      })
    )
  )
}

/**
 * Deletes a module with its readings and highlights, and the PDF copies in the library.
 * A linked notes folder is left alone.
 */
export function deleteModule(db: DatabaseSync, libraryDir: string, id: string): void {
  for (const libraryPath of repo.deleteModule(db, id)) {
    const file = join(libraryDir, libraryPath)
    rmSync(file, { force: true })
    const folder = dirname(file)
    if (existsSync(folder) && readdirSync(folder).length === 0) rmSync(folder, { recursive: true })
  }
}
