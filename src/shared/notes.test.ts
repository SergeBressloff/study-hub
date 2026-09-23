import { describe, expect, it } from 'vitest'
import {
  copyNotePath,
  freeNotePath,
  frontmatterEnd,
  newNoteContent,
  readingNotePath,
  stripStudyhubFrontmatter
} from './notes'

describe('readingNotePath and freeNotePath', () => {
  it('puts reading notes in Reading notes/, with a safe, unique name', () => {
    expect(readingNotePath('Hood 1983', () => false)).toBe('Reading notes/Hood 1983.md')
    expect(readingNotePath('Law: a primer', () => false)).toBe('Reading notes/Law- a primer.md')
    const taken = new Set(['Reading notes/Hood 1983.md', 'Reading notes/Hood 1983 (2).md'])
    expect(readingNotePath('Hood 1983', (p) => taken.has(p))).toBe('Reading notes/Hood 1983 (3).md')
  })

  it('puts other new notes at the top of the notes folder', () => {
    expect(freeNotePath('', 'Essay ideas', () => false)).toBe('Essay ideas.md')
    expect(freeNotePath('', 'Essay ideas', (p) => p === 'Essay ideas.md')).toBe(
      'Essay ideas (2).md'
    )
  })
})

describe('newNoteContent', () => {
  it('is just a title heading, with no frontmatter', () => {
    expect(newNoteContent(' Hood 1983 ')).toBe('# Hood 1983\n\n')
  })
})

describe('frontmatterEnd', () => {
  it('points just after the closing ---', () => {
    expect(frontmatterEnd('---\na: 1\n---\n\n# T')).toBe(12)
    expect(frontmatterEnd('---\na: 1\n---')).toBe(12)
    expect(frontmatterEnd('# No frontmatter')).toBeNull()
  })
})

describe('stripStudyhubFrontmatter', () => {
  const old = '---\nstudyhub:\n  id: n1\n  reading: r1\n---\n\n# Hood 1983\n\nMy thoughts\n'

  it('removes a studyhub-only block and the blank line after it', () => {
    expect(stripStudyhubFrontmatter(old)).toBe('# Hood 1983\n\nMy thoughts\n')
  })

  it('keeps other keys', () => {
    expect(
      stripStudyhubFrontmatter('---\ntags: [law]\nstudyhub:\n  id: n1\naliases: [H]\n---\n# T')
    ).toBe('---\ntags: [law]\naliases: [H]\n---\n# T')
  })

  it('leaves notes without the key alone', () => {
    expect(stripStudyhubFrontmatter('# Plain')).toBe('# Plain')
    const other = '---\ntags: [a]\n---\n# T'
    expect(stripStudyhubFrontmatter(other)).toBe(other)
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
