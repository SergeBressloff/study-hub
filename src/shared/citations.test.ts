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

  it('links each page when several are cited together', () => {
    expect(linkPageRefs('It moves more water (p. 1, p. 2).')).toBe(
      'It moves more water [p. 1](#page=1) [p. 2](#page=2).'
    )
    expect(linkPageRefs('(pp. 3–4; p. 9) and (p. 1 and p. 2)')).toBe(
      '[pp. 3–4](#page=3) [p. 9](#page=9) and [p. 1](#page=1) [p. 2](#page=2)'
    )
    expect(linkPageRefs('(p. 7, 9)')).toBe('[p. 7](#page=7) [p. 9](#page=9)')
    expect(linkPageRefs('(pp. 1, 3-4, and 12) and (pages 5 & 6)')).toBe(
      '[p. 1](#page=1) [pp. 3–4](#page=3) [p. 12](#page=12) and [p. 5](#page=5) [p. 6](#page=6)'
    )
  })

  it('doesn’t take a year after a page for another page', () => {
    for (const text of ['(p. 12, 1983)', '(pp. 12–14, 1983)', '(p. 12, see above)']) {
      expect(linkPageRefs(text)).toBe(text)
    }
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
