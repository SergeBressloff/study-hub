import { parse, stringify } from 'yaml'
import type { Reading, StudyhubMeta } from './types'
import { safeName } from './library'

/** Folder, inside a module's notes folder, where each reading's note is created. */
export const READING_NOTES_FOLDER = 'Reading notes'

/** "Hood 1983" → "Reading notes/Hood 1983.md", then "Hood 1983 (2).md"… if taken. */
export function readingNotePath(title: string, taken: (relPath: string) => boolean): string {
  const base = `${READING_NOTES_FOLDER}/${safeName(title)}`
  let path = `${base}.md`
  for (let n = 2; taken(path); n++) path = `${base} (${n}).md`
  return path
}

/** The text of a new reading note: `studyhub:` frontmatter, then the reading's title as a heading. */
export function readingNoteContent(reading: Pick<Reading, 'id' | 'title'>, noteId: string): string {
  const frontmatter = stringify({ studyhub: { id: noteId, reading: reading.id } })
  return `---\n${frontmatter}---\n\n# ${reading.title}\n\n`
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/

/**
 * Reads the `studyhub:` key from a note's YAML frontmatter. Returns null when the note has no
 * frontmatter, no such key, or YAML that doesn't parse. Never throws: notes come from anywhere.
 */
export function parseStudyhubMeta(markdown: string): StudyhubMeta | null {
  const match = FRONTMATTER.exec(markdown)
  if (!match) return null
  let data: unknown
  try {
    data = parse(match[1])
  } catch {
    return null
  }
  const meta = (data as { studyhub?: unknown } | null)?.studyhub
  if (!meta || typeof meta !== 'object') return null
  const { id, reading } = meta as Record<string, unknown>
  return {
    ...(typeof id === 'string' ? { id } : {}),
    ...(typeof reading === 'string' ? { reading } : {})
  }
}

/** Where the YAML frontmatter block ends (just after the closing `---`), or null if there isn't one. */
export function frontmatterEnd(markdown: string): number | null {
  const match = FRONTMATTER.exec(markdown)
  return match ? match[0].replace(/\r?\n$/, '').length : null
}

/** "Reading notes/Hood 1983.md" → "Reading notes/Hood 1983 (my copy).md", "(my copy 2)"… if taken. */
export function copyNotePath(relPath: string, taken: (relPath: string) => boolean): string {
  const base = relPath.replace(/\.md$/i, '')
  let path = `${base} (my copy).md`
  for (let n = 2; taken(path); n++) path = `${base} (my copy ${n}).md`
  return path
}
