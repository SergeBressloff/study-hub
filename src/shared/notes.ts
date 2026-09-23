import { safeName } from './library'

/** Folder, inside a module's notes folder, where each reading's note is created. */
export const READING_NOTES_FOLDER = 'Reading notes'

/**
 * A free path for a new note: `<folder>/<name>.md`, then "<name> (2).md"… if taken.
 * An empty folder means the top of the notes folder.
 */
export function freeNotePath(
  folder: string,
  name: string,
  taken: (relPath: string) => boolean
): string {
  const base = (folder ? `${folder}/` : '') + safeName(name)
  let path = `${base}.md`
  for (let n = 2; taken(path); n++) path = `${base} (${n}).md`
  return path
}

/** "Hood 1983" → "Reading notes/Hood 1983.md", then "Hood 1983 (2).md"… if taken. */
export function readingNotePath(title: string, taken: (relPath: string) => boolean): string {
  return freeNotePath(READING_NOTES_FOLDER, title, taken)
}

/** A new note: just its title as a heading. No frontmatter, so it looks the same in Obsidian. */
export function newNoteContent(title: string): string {
  return `# ${title.trim()}\n\n`
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/

/** Where the YAML frontmatter block ends (just after the closing `---`), or null if there isn't one. */
export function frontmatterEnd(markdown: string): number | null {
  const match = FRONTMATTER.exec(markdown)
  return match ? match[0].replace(/\r?\n$/, '').length : null
}

/**
 * Removes the `studyhub:` key that early versions of the app put in the frontmatter of reading
 * notes. If nothing else was in the frontmatter, the whole block goes (with the blank line after
 * it). Other keys are kept, and a note without the key is returned unchanged.
 */
export function stripStudyhubFrontmatter(markdown: string): string {
  const match = FRONTMATTER.exec(markdown)
  if (!match) return markdown
  const kept: string[] = []
  let found = false
  let skipping = false
  for (const line of match[1].split(/\r?\n/)) {
    if (/^studyhub:/.test(line)) {
      found = skipping = true
      continue
    }
    // The key's nested lines are indented (or blank). The next top-level key ends it.
    if (skipping && (line.trim() === '' || /^\s/.test(line))) continue
    skipping = false
    kept.push(line)
  }
  if (!found) return markdown
  const rest = markdown.slice(match[0].length)
  if (kept.every((l) => l.trim() === '')) return rest.replace(/^\r?\n/, '')
  return `---\n${kept.join('\n')}\n---${match[0].endsWith('\n') ? '\n' : ''}${rest}`
}

/** "Reading notes/Hood 1983.md" → "Reading notes/Hood 1983 (my copy).md", "(my copy 2)"… if taken. */
export function copyNotePath(relPath: string, taken: (relPath: string) => boolean): string {
  const base = relPath.replace(/\.md$/i, '')
  let path = `${base} (my copy).md`
  for (let n = 2; taken(path); n++) path = `${base} (my copy ${n}).md`
  return path
}
