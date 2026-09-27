import { describe, expect, it } from 'vitest'
import { linkPageRefs, pageFromHref, pageLabel, pageLink, unlinkPageRefs } from './citations'

describe('pageLink', () => {
  it('labels one page or a range', () => {
    expect(pageLabel(12, 12)).toBe('p. 12')
    expect(pageLabel(12, 14)).toBe('pp. 12–14')
    expect(pageLink({ from: 12, to: 14 })).toBe('[pp. 12–14](#page=12)')
  })

  it('carries the cited passage as the title, escaped and shortened', () => {
    expect(pageLink({ from: 3, to: 3, quote: 'He said  "no"\nthen \\ left' })).toBe(
      '[p. 3](#page=3 "He said \\"no\\" then \\\\ left")'
    )
    const long = pageLink({ from: 1, to: 1, quote: 'word '.repeat(100) })
    expect(long.length).toBeLessThan(320)
    expect(long).toMatch(/…"\)$/)
  })
})

describe('pageFromHref', () => {
  it('reads the page from a chip’s link only', () => {
    expect(pageFromHref('#page=12')).toBe(12)
    expect(pageFromHref('https://example.com/#page=12')).toBeNull()
    expect(pageFromHref(undefined)).toBeNull()
  })
})

describe('linkPageRefs', () => {
  it('turns written references into page links', () => {
    expect(linkPageRefs('Nodality comes first (p. 12), then authority (pp. 14–15).')).toBe(
      'Nodality comes first [p. 12](#page=12), then authority [pp. 14–15](#page=14).'
    )
    expect(linkPageRefs('See (page 3) and (pp.4-6).')).toBe(
      'See [p. 3](#page=3) and [pp. 4–6](#page=4).'
    )
  })

  it('leaves other brackets and existing links alone', () => {
    const claude = 'A detector [p. 2](#page=2 "as shown (p. 9)") (1983).'
    expect(linkPageRefs(claude)).toBe(claude)
    expect(linkPageRefs('Hood (1983) and (see above)')).toBe('Hood (1983) and (see above)')
  })
})

describe('unlinkPageRefs', () => {
  it('turns page links back into plain references', () => {
    expect(
      unlinkPageRefs('A detector [p. 2](#page=2 "quote (p. 9)") and [pp. 3–4](#page=3).')
    ).toBe('A detector (p. 2) and (pp. 3–4).')
  })
})
