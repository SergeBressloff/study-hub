import { describe, expect, it } from 'vitest'
import { findModuleFolders } from './modules'

describe('findModuleFolders', () => {
  it('finds Term N/Module folders and ignores everything else', () => {
    const dirs = [
      'Term 3/Public Policy',
      'Term 3',
      'Term 3/Public Policy/Reading notes',
      'French/Grammar',
      '.obsidian/plugins',
      'Term 1/.hidden'
    ]
    expect(findModuleFolders(dirs)).toEqual([
      { term: 'Term 3', name: 'Public Policy', relPath: 'Term 3/Public Policy' }
    ])
  })

  it('sorts by term number, then name', () => {
    const dirs = ['Term 10/Ethics', 'Term 2/Zoology', 'Term 2/Anthropology']
    expect(findModuleFolders(dirs).map((m) => m.relPath)).toEqual([
      'Term 2/Anthropology',
      'Term 2/Zoology',
      'Term 10/Ethics'
    ])
  })

  it('accepts Windows separators', () => {
    expect(findModuleFolders(['Term 1\\Law'])[0].relPath).toBe('Term 1/Law')
  })
})
