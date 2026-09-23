export interface ModuleFolder {
  term: string
  name: string
  /** Path relative to the notes root, always with forward slashes. */
  relPath: string
}

const TERM_FOLDER = /^Term (\d+)$/

/**
 * Picks out the module folders from a vault's folders: the ones laid out as `Term N/<Module>`.
 * Hidden folders are skipped. Results are sorted by term number, then module name.
 */
export function findModuleFolders(relDirs: string[]): ModuleFolder[] {
  const modules: (ModuleFolder & { termNo: number })[] = []
  for (const dir of relDirs) {
    const parts = dir.split(/[\\/]/)
    if (parts.length !== 2) continue
    const [term, name] = parts
    const match = TERM_FOLDER.exec(term)
    if (!match || !name || name.startsWith('.')) continue
    modules.push({ term, name, relPath: `${term}/${name}`, termNo: Number(match[1]) })
  }
  return modules
    .sort((a, b) => a.termNo - b.termNo || a.name.localeCompare(b.name))
    .map(({ term, name, relPath }) => ({ term, name, relPath }))
}
