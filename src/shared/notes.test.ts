import { describe, expect, it } from 'vitest'
import {
  copyNotePath,
  frontmatterEnd,
  parseStudyhubMeta,
  readingNoteContent,
  readingNotePath
} from './notes'

describe('readingNotePath', () => {
  it('puts the note in Reading notes/, with a safe, unique name', () => {
    expect(readingNotePath('Hood 1983', () => false)).toBe('Reading notes/Hood 1983.md')
    expect(readingNotePath('Law: a primer', () => false)).toBe('Reading notes/Law- a primer.md')
    const taken = new Set(['Reading notes/Hood 1983.md', 'Reading notes/Hood 1983 (2).md'])
    expect(readingNotePath('Hood 1983', (p) => taken.has(p))).toBe('Reading notes/Hood 1983 (3).md')
  })
})

describe('readingNoteContent', () => {
  it('writes frontmatter the parser reads back, then a title heading', () => {
    const md = readingNoteContent({ id: 'r1', title: 'Hood 1983' }, 'n1')
    expect(md).toBe('---\nstudyhub:\n  id: n1\n  reading: r1\n---\n\n# Hood 1983\n\n')
    expect(parseStudyhubMeta(md)).toEqual({ id: 'n1', reading: 'r1' })
  })
})

describe('parseStudyhubMeta', () => {
  it('ignores notes without frontmatter or without a studyhub key', () => {
    expect(parseStudyhubMeta('# Just a note')).toBeNull()
    expect(parseStudyhubMeta('---\ntags: [law]\n---\nbody')).toBeNull()
    expect(parseStudyhubMeta('---\nstudyhub: yes\n---\n')).toBeNull()
  })

  it('keeps other frontmatter keys out and survives bad YAML', () => {
    expect(parseStudyhubMeta('---\ntags: [a]\nstudyhub:\n  reading: r9\n---\n')).toEqual({
      reading: 'r9'
    })
    expect(parseStudyhubMeta('---\nstudyhub: [unclosed\n---\n')).toBeNull()
  })

  it('handles Windows line endings and frontmatter at the very end', () => {
    expect(parseStudyhubMeta('---\r\nstudyhub:\r\n  id: n2\r\n---')).toEqual({ id: 'n2' })
  })
})

describe('copyNotePath', () => {
  it('adds "(my copy)" and a number if needed', () => {
    expect(copyNotePath('a/Note.md', () => false)).toBe('a/Note (my copy).md')
    expect(copyNotePath('a/Note.md', (p) => p === 'a/Note (my copy).md')).toBe(
      'a/Note (my copy 2).md'
    )
  })
})

describe('frontmatterEnd', () => {
  it('points just after the closing ---', () => {
    expect(frontmatterEnd('---\na: 1\n---\n\n# T')).toBe(12)
    expect(frontmatterEnd('---\na: 1\n---')).toBe(12)
    expect(frontmatterEnd('# No frontmatter')).toBeNull()
  })
})
