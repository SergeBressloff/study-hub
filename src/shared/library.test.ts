import { describe, expect, it } from 'vitest'
import { libraryPathFor, safeName, titleFromFileName } from './library'

describe('safeName', () => {
  it('replaces unsafe characters and trims', () => {
    expect(safeName('  Law: Part 1/2  ')).toBe('Law- Part 1-2')
  })
  it('never returns a hidden or empty name', () => {
    expect(safeName('..secret')).toBe('secret')
    expect(safeName('   ')).toBe('Untitled')
  })
})

describe('titleFromFileName', () => {
  it('drops the .pdf extension in any case', () => {
    expect(titleFromFileName('Hood 1983.PDF')).toBe('Hood 1983')
  })
})

describe('libraryPathFor', () => {
  it('puts the file in a folder named after the module', () => {
    expect(libraryPathFor('Public Policy', 'Hood 1983.pdf', () => false)).toBe(
      'Public Policy/Hood 1983.pdf'
    )
  })
  it('numbers duplicates', () => {
    const taken = new Set(['Law/Case.pdf', 'Law/Case (2).pdf'])
    expect(libraryPathFor('Law', 'Case.pdf', (p) => taken.has(p))).toBe('Law/Case (3).pdf')
  })
})
