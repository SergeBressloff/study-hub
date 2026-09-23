import type { Module } from '@shared/types'

/**
 * Groups modules under their term, keeping the order they arrive in (already sorted by the
 * main process). Modules added by hand, with no term, go last under "Other".
 */
export function groupByTerm(modules: Module[]): [string, Module[]][] {
  const groups = new Map<string, Module[]>()
  for (const m of modules) {
    const key = m.term ?? 'Other'
    groups.set(key, [...(groups.get(key) ?? []), m])
  }
  const other = groups.get('Other')
  groups.delete('Other')
  const entries = [...groups.entries()].sort(
    ([a], [b]) => termNumber(a) - termNumber(b) || a.localeCompare(b)
  )
  return other ? [...entries, ['Other', other]] : entries
}

const termNumber = (term: string): number => Number(/\d+/.exec(term)?.[0] ?? Infinity)
