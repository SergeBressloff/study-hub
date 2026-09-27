import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import type { Reading } from '@shared/types'
import { openDatabase } from './db/schema'
import * as repo from './db/repo'
import {
  createNote,
  isInside,
  listNotes,
  notesDirFor,
  openReadingNote,
  readReadingNote,
  readNote,
  renameDefaultNotesFolder,
  saveCopy,
  writeNote
} from './notes'

const tmp = (): string => mkdtempSync(join(tmpdir(), 'studyhub-notes-'))

describe('isInside', () => {
  it('accepts paths below the root and refuses escapes', () => {
    expect(isInside('/v/Law', '/v/Law/a.md')).toBe(true)
    expect(isInside('/v/Law', '/v/Law/sub/../a.md')).toBe(true)
    expect(isInside('/v/Law', '/v/Law')).toBe(false)
    expect(isInside('/v/Law', '/v/Law/../Ethics/a.md')).toBe(false)
    expect(isInside('/v/Law', '/v/Lawyer/a.md')).toBe(false)
    expect(isInside('/v/Law', '/v/Law/..hidden.md')).toBe(true)
  })
})

describe('notesDirFor', () => {
  it('uses the linked folder, or a safe-named folder under the notes root', () => {
    expect(
      notesDirFor(
        { id: 'm', name: 'Law', group: null, notesFolder: '/v/Law', localOnly: false },
        '/n'
      )
    ).toBe('/v/Law')
    expect(
      notesDirFor(
        { id: 'm', name: 'Law: 1', group: null, notesFolder: null, localOnly: false },
        '/n'
      )
    ).toBe('/n/Law- 1')
  })
})

describe('listNotes', () => {
  it('lists .md files recursively, skipping hidden folders and other files', () => {
    const dir = tmp()
    mkdirSync(join(dir, 'Reading notes'))
    mkdirSync(join(dir, '.obsidian'))
    writeFileSync(join(dir, 'Week 10.md'), '')
    writeFileSync(join(dir, 'Week 2.md'), '')
    writeFileSync(join(dir, 'Reading notes', 'Hood.md'), '')
    writeFileSync(join(dir, '.obsidian', 'x.md'), '')
    writeFileSync(join(dir, 'image.png'), '')
    expect(listNotes(dir).map((n) => n.relPath)).toEqual([
      'Reading notes/Hood.md',
      'Week 2.md',
      'Week 10.md'
    ])
    expect(listNotes(dir)[0].name).toBe('Hood')
    expect(listNotes(join(dir, 'nope'))).toEqual([])
  })
})

describe('readNote and writeNote', () => {
  it('saves, then refuses to overwrite a file changed on disk', async () => {
    const dir = tmp()
    const first = writeNote(dir, 'sub/a.md', 'one', null)
    expect(first.ok).toBe(true)
    if (!first.ok) return
    expect(readNote(dir, 'sub/a.md')).toEqual({
      relPath: 'sub/a.md',
      content: 'one',
      mtimeMs: first.mtimeMs
    })

    const second = writeNote(dir, 'sub/a.md', 'two', first.mtimeMs)
    expect(second.ok).toBe(true)

    // Someone else (Obsidian) edits the file.
    await new Promise((r) => setTimeout(r, 20))
    writeFileSync(join(dir, 'sub/a.md'), 'theirs')
    expect(writeNote(dir, 'sub/a.md', 'mine', first.mtimeMs)).toEqual({
      ok: false,
      conflict: true
    })
    expect(writeNote(dir, 'sub/a.md', 'mine', null)).toEqual({ ok: false, conflict: true })
    expect(readFileSync(join(dir, 'sub/a.md'), 'utf8')).toBe('theirs')
  })

  it('refuses paths outside the folder or not ending in .md', () => {
    const dir = tmp()
    expect(() => writeNote(dir, '../escape.md', 'x', null)).toThrow('Not a note')
    expect(() => writeNote(dir, 'script.sh', 'x', null)).toThrow('Not a note')
    expect(() => readNote(dir, '/etc/passwd.md')).toThrow()
  })

  it('saves a conflicting version as a copy', () => {
    const dir = tmp()
    writeNote(dir, 'a.md', 'theirs', null)
    expect(saveCopy(dir, 'a.md', 'mine').relPath).toBe('a (my copy).md')
    expect(saveCopy(dir, 'a.md', 'mine again').relPath).toBe('a (my copy 2).md')
    expect(readFileSync(join(dir, 'a (my copy).md'), 'utf8')).toBe('mine')
  })
})

describe('openReadingNote', () => {
  const setup = (): { db: DatabaseSync; dir: string; reading: Reading } => {
    const db = openDatabase(':memory:')
    const dir = join(tmp(), 'Public Policy')
    const m = repo.createModule(db, { name: 'Public Policy', group: null, notesFolder: dir })
    const reading = repo.insertReading(db, {
      moduleId: m.id,
      title: 'Hood 1983',
      libraryPath: 'x.pdf'
    })
    return { db, dir, reading }
  }

  it('creates a plain note once, then reopens it', () => {
    const { db, dir, reading: r } = setup()
    mkdirSync(dir)

    const created = openReadingNote(db, dir, r)
    expect(created.relPath).toBe('Reading notes/Hood 1983.md')
    expect(created.content).toBe('# Hood 1983\n\n')

    writeFileSync(join(dir, created.relPath), created.content + 'My notes\n')
    expect(openReadingNote(db, dir, r).content).toContain('My notes')
  })

  it('starts a fresh note if the old one was renamed, leaving the renamed file alone', () => {
    const { db, dir, reading: r } = setup()
    mkdirSync(dir)
    const created = openReadingNote(db, dir, r)
    writeFileSync(join(dir, created.relPath), 'Kept')
    renameSync(join(dir, created.relPath), join(dir, 'Hood (renamed).md'))

    expect(openReadingNote(db, dir, r)).toMatchObject({
      relPath: 'Reading notes/Hood 1983.md',
      content: '# Hood 1983\n\n'
    })
    expect(readFileSync(join(dir, 'Hood (renamed).md'), 'utf8')).toBe('Kept')
  })

  it('removes the studyhub frontmatter that early versions wrote', () => {
    const { db, dir, reading: r } = setup()
    mkdirSync(join(dir, 'Reading notes'), { recursive: true })
    const path = join(dir, 'Reading notes', 'Hood 1983.md')
    writeFileSync(path, `---\nstudyhub:\n  id: n1\n  reading: ${r.id}\n---\n\n# Hood 1983\n\nOld`)
    repo.setReadingNotePath(db, r.id, 'Reading notes/Hood 1983.md')

    expect(openReadingNote(db, dir, r).content).toBe('# Hood 1983\n\nOld')
    expect(readFileSync(path, 'utf8')).toBe('# Hood 1983\n\nOld')
  })

  it("doesn't take over an existing note with the same name", () => {
    const { db, dir, reading } = setup()
    mkdirSync(join(dir, 'Reading notes'), { recursive: true })
    writeFileSync(join(dir, 'Reading notes', 'Hood 1983.md'), 'My own note')
    const note = openReadingNote(db, dir, reading)
    expect(note.relPath).toBe('Reading notes/Hood 1983 (2).md')
    expect(readFileSync(join(dir, 'Reading notes', 'Hood 1983.md'), 'utf8')).toBe('My own note')
  })

  it('refuses when a linked notes folder is missing', () => {
    const { db, dir, reading } = setup()
    expect(() => openReadingNote(db, dir, reading)).toThrow('missing')
    expect(existsSync(dir)).toBe(false)
  })
})

describe('readReadingNote', () => {
  it('reads the reading’s note, and never creates one', () => {
    const db = openDatabase(':memory:')
    const dir = join(tmp(), 'Public Policy')
    mkdirSync(dir)
    const m = repo.createModule(db, { name: 'Public Policy', group: null, notesFolder: dir })
    const r = repo.insertReading(db, { moduleId: m.id, title: 'Hood 1983', libraryPath: 'x.pdf' })

    expect(readReadingNote(db, dir, r.id)).toBeNull()
    expect(listNotes(dir)).toEqual([])

    const created = openReadingNote(db, dir, r)
    writeFileSync(join(dir, created.relPath), '# Hood 1983\n\nNodality first')
    expect(readReadingNote(db, dir, r.id)).toMatchObject({
      relPath: 'Reading notes/Hood 1983.md',
      content: '# Hood 1983\n\nNodality first'
    })

    // Moved away in Obsidian: no note, and no new one either.
    renameSync(join(dir, created.relPath), join(dir, 'Moved.md'))
    expect(readReadingNote(db, dir, r.id)).toBeNull()
    expect(listNotes(dir).map((n) => n.relPath)).toEqual(['Moved.md'])
  })
})

describe('createNote', () => {
  it('creates a titled note at the top of the folder, with a free name', () => {
    const dir = tmp()
    expect(createNote(dir, 'Essay ideas')).toEqual({
      relPath: 'Essay ideas.md',
      name: 'Essay ideas'
    })
    expect(createNote(dir, 'Essay ideas').relPath).toBe('Essay ideas (2).md')
    expect(readFileSync(join(dir, 'Essay ideas.md'), 'utf8')).toBe('# Essay ideas\n\n')
  })
})

describe('renameDefaultNotesFolder', () => {
  it('moves the folder to the new name unless one already exists', () => {
    const root = tmp()
    mkdirSync(join(root, 'Law'))
    renameDefaultNotesFolder(root, 'Law', 'Public Law')
    expect(existsSync(join(root, 'Public Law'))).toBe(true)
    mkdirSync(join(root, 'Ethics'))
    renameDefaultNotesFolder(root, 'Public Law', 'Ethics')
    expect(existsSync(join(root, 'Public Law'))).toBe(true)
  })
})
