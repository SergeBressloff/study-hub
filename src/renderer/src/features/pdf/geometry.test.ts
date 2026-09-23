import { describe, expect, it } from 'vitest'
import { dragToPageRect, selectionToPageRects, toPageRect } from './geometry'

const page = { left: 100, top: 50, width: 1000, height: 2000 }

describe('toPageRect', () => {
  it('converts pixels to page fractions', () => {
    const r = toPageRect({ left: 200, top: 250, width: 500, height: 100 }, page)!
    expect(r.x).toBeCloseTo(0.1)
    expect(r.y).toBeCloseTo(0.1)
    expect(r.width).toBeCloseTo(0.5)
    expect(r.height).toBeCloseTo(0.05)
  })
  it('clips to the page and drops boxes outside it', () => {
    expect(toPageRect({ left: 0, top: 50, width: 200, height: 200 }, page)?.x).toBe(0)
    expect(toPageRect({ left: 0, top: 0, width: 50, height: 40 }, page)).toBeNull()
  })
})

describe('selectionToPageRects', () => {
  it('merges fragments on the same line', () => {
    const rects = selectionToPageRects(
      [
        { left: 200, top: 250, width: 100, height: 20 },
        { left: 300, top: 251, width: 150, height: 20 },
        { left: 200, top: 290, width: 300, height: 20 }
      ],
      page
    )
    expect(rects).toHaveLength(2)
    expect(rects[0].x).toBeCloseTo(0.1)
    expect(rects[0].width).toBeCloseTo(0.25)
  })

  it('keeps separate words far apart on a line as separate rects', () => {
    const rects = selectionToPageRects(
      [
        { left: 200, top: 250, width: 50, height: 20 },
        { left: 800, top: 250, width: 50, height: 20 }
      ],
      page
    )
    expect(rects).toHaveLength(2)
  })
})

describe('dragToPageRect', () => {
  it('works whichever way you drag', () => {
    const a = dragToPageRect({ x: 600, y: 1050 }, { x: 100, y: 50 }, page)
    expect(a).toEqual({ x: 0, y: 0, width: 0.5, height: 0.5 })
  })
})

describe('selectionToPageRects on real text layers', () => {
  const union = (rects: { x: number; width: number }[]): [number, number] => [
    Math.min(...rects.map((r) => r.x)),
    Math.max(...rects.map((r) => r.x + r.width))
  ]

  it('keeps every word when fragments on a line have slightly different tops', () => {
    // "reason Management Information": Management sits 0.4px lower than its neighbours.
    const rects = selectionToPageRects(
      [
        { left: 200, top: 250, width: 60, height: 20 },
        { left: 265, top: 250.4, width: 110, height: 20 },
        { left: 380, top: 250, width: 100, height: 20 }
      ],
      page
    )
    expect(rects).toHaveLength(1)
    expect(union(rects)[0]).toBeCloseTo(0.1)
    expect(union(rects)[1]).toBeCloseTo(0.38)
  })

  it('bridges the wide spaces of justified text', () => {
    // "views   are": a 25px space on a 20px-high line.
    const rects = selectionToPageRects(
      [
        { left: 200, top: 250, width: 60, height: 20 },
        { left: 285, top: 250, width: 40, height: 20 }
      ],
      page
    )
    expect(rects).toHaveLength(1)
  })
})
