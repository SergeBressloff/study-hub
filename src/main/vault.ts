import { existsSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Module } from '@shared/types'
import { findModuleFolders } from '@shared/modules'
import * as repo from './db/repo'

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

/** Registers any new Term N/Module folders in the vault, then returns every module. */
export function scanModules(db: DatabaseSync, notesRoot: string | null): Module[] {
  if (notesRoot && existsSync(notesRoot)) {
    for (const f of findModuleFolders(dirsTwoDeep(notesRoot))) {
      repo.upsertModule(db, {
        name: f.name,
        term: f.term,
        folderPath: join(notesRoot, f.relPath),
        source: 'scanned'
      })
    }
  }
  return repo.listModules(db).map((m) => ({ ...m, missing: !existsSync(m.folderPath) }))
}

export function addManualModule(db: DatabaseSync, folderPath: string): Module {
  const m = repo.upsertModule(db, {
    name: basename(folderPath),
    term: null,
    folderPath,
    source: 'manual'
  })
  return { ...m, missing: false }
}
