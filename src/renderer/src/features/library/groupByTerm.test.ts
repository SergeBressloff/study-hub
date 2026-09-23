import { describe, expect, it } from 'vitest'
import type { Module } from '@shared/types'
import { groupByTerm } from './groupByTerm'

const mod = (name: string, term: string | null): Module => ({
  id: name,
  name,
  term,
  folderPath: `/vault/${name}`,
  source: term ? 'scanned' : 'manual',
  missing: false
})

describe('groupByTerm', () => {
  it('orders terms numerically and puts hand-added modules last', () => {
    const groups = groupByTerm([
      mod('Extra', null),
      mod('Ethics', 'Term 10'),
      mod('Law', 'Term 2'),
      mod('Policy', 'Term 2')
    ])
    expect(groups.map(([t, ms]) => [t, ms.map((m) => m.name)])).toEqual([
      ['Term 2', ['Law', 'Policy']],
      ['Term 10', ['Ethics']],
      ['Other', ['Extra']]
    ])
  })
})
