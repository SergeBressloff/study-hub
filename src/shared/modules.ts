import type { FolderCandidate, Module } from './types'

/**
 * Builds the "Import from folders" checklist from the folders one and two levels inside the
 * chosen folder. Hidden folders (and anything inside them) are skipped. Each child is listed
 * right after its parent, alphabetically, and is offered its parent's name as a group.
 */
export function folderCandidates(
  relDirs: string[],
  isImported: (relPath: string) => boolean = () => false
): FolderCandidate[] {
  const byName = (a: string, b: string): number =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  const paths = relDirs.map((d) => d.split(/[\\/]/)).filter((p) => p.length <= 2)
  const visible = (parts: string[]): boolean => parts.every((p) => p && !p.startsWith('.'))

  const tops = paths.filter((p) => p.length === 1 && visible(p)).map((p) => p[0])
  const out: FolderCandidate[] = []
  for (const top of tops.sort(byName)) {
    out.push({ name: top, relPath: top, depth: 1, suggestedGroup: null, imported: isImported(top) })
    const children = paths
      .filter((p) => p.length === 2 && p[0] === top && visible(p))
      .map((p) => p[1])
      .sort(byName)
    for (const child of children) {
      const relPath = `${top}/${child}`
      out.push({
        name: child,
        relPath,
        depth: 2,
        suggestedGroup: top,
        imported: isImported(relPath)
      })
    }
  }
  return out
}

/**
 * Groups modules for the Library sidebar. Groups are sorted with numbers in order
 * ("Term 2" before "Term 10"), modules by name, and ungrouped modules come last.
 */
export function groupModules(modules: Module[]): [string | null, Module[]][] {
  const byName = (a: string, b: string): number =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  const groups = new Map<string | null, Module[]>()
  for (const m of modules) groups.set(m.group, [...(groups.get(m.group) ?? []), m])
  for (const list of groups.values()) list.sort((a, b) => byName(a.name, b.name))
  return [...groups.entries()].sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : byName(a, b)))
}
