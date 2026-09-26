import { describe, expect, it } from 'vitest'
import type { Module } from './types'
import { folderCandidates, groupModules } from './modules'

describe('folderCandidates', () => {
  it('lists any folder, one or two levels deep, children after their parent', () => {
    const dirs = [
      'Term 3',
      'AI',
      'Term 3/Public Policy',
      'Term 3/Ethics',
      'French',
      'French/Grammar'
    ]
    expect(folderCandidates(dirs).map((c) => [c.relPath, c.depth, c.suggestedGroup])).toEqual([
      ['AI', 1, null],
      ['French', 1, null],
      ['French/Grammar', 2, 'French'],
      ['Term 3', 1, null],
      ['Term 3/Ethics', 2, 'Term 3'],
      ['Term 3/Public Policy', 2, 'Term 3']
    ])
  })

  it('skips hidden folders and anything inside them', () => {
    const dirs = ['.obsidian', '.obsidian/plugins', 'Notes', 'Notes/.trash']
    expect(folderCandidates(dirs).map((c) => c.relPath)).toEqual(['Notes'])
  })

  it('sorts numbers in order and marks folders already imported', () => {
    const got = folderCandidates(['Term 10', 'Term 2'], (p) => p === 'Term 2')
    expect(got.map((c) => [c.name, c.imported])).toEqual([
      ['Term 2', true],
      ['Term 10', false]
    ])
  })

  it('accepts Windows separators', () => {
    expect(folderCandidates(['Law', 'Law\\Cases'])[1].relPath).toBe('Law/Cases')
  })
})

const mod = (name: string, group: string | null): Module => ({
  id: name,
  name,
  group,
  notesFolder: null,
  localOnly: false,
  missing: false
})

describe('groupModules', () => {
  it('orders groups naturally, sorts modules by name and puts ungrouped last', () => {
    const groups = groupModules([
      mod('Stats', null),
      mod('Ethics', 'Term 10'),
      mod('Policy', 'Term 2'),
      mod('Law', 'Term 2'),
      mod('French', 'Personal')
    ])
    expect(groups.map(([g, ms]) => [g, ms.map((m) => m.name)])).toEqual([
      ['Personal', ['French']],
      ['Term 2', ['Law', 'Policy']],
      ['Term 10', ['Ethics']],
      [null, ['Stats']]
    ])
  })
})
