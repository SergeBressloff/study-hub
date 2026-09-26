import { describe, expect, it } from 'vitest'
import {
  dragToPageRect,
  highlightBounds,
  hitHighlight,
  keepInside,
  pinnedCardPosition,
  selectionToPageRects,
  toPageRect,
  toScreenBox
} from './geometry'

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

describe('hitHighlight', () => {
  const lines = {
    id: 'a',
    rects: [
      { x: 0.1, y: 0.1, width: 0.5, height: 0.02 },
      { x: 0.1, y: 0.12, width: 0.3, height: 0.02 }
    ]
  }
  const box = { id: 'b', rects: [{ x: 0.2, y: 0.05, width: 0.2, height: 0.2 }] }

  it('finds the highlight under the point, on any of its lines', () => {
    expect(hitHighlight([lines], 0.5, 0.11)?.id).toBe('a')
    expect(hitHighlight([lines], 0.35, 0.13)?.id).toBe('a')
  })
  it('misses the gap after a short last line', () => {
    expect(hitHighlight([lines], 0.5, 0.13)).toBeUndefined()
  })
  it('prefers the latest highlight where two overlap', () => {
    expect(hitHighlight([lines, box], 0.3, 0.11)?.id).toBe('b')
  })
})

describe('highlightBounds', () => {
  it('spans every line of a highlight', () => {
    const b = highlightBounds([
      { x: 0.3, y: 0.1, width: 0.5, height: 0.02 },
      { x: 0.1, y: 0.12, width: 0.3, height: 0.02 }
    ])
    expect(b.x).toBeCloseTo(0.1)
    expect(b.y).toBeCloseTo(0.1)
    expect(b.width).toBeCloseTo(0.7)
    expect(b.height).toBeCloseTo(0.04)
  })
})

describe('toScreenBox', () => {
  it('undoes toPageRect', () => {
    const box = { left: 200, top: 250, width: 500, height: 100 }
    const back = toScreenBox(toPageRect(box, page)!, page)
    expect(back.left).toBeCloseTo(200)
    expect(back.top).toBeCloseTo(250)
    expect(back.width).toBeCloseTo(500)
    expect(back.height).toBeCloseTo(100)
  })
})

describe('keepInside', () => {
  const pane = { left: 300, width: 600 }
  it('leaves a popup that fits where it is', () => {
    expect(keepInside(400, 250, pane)).toBe(400)
  })
  it('pulls it back from the right edge', () => {
    expect(keepInside(800, 250, pane)).toBe(300 + 600 - 250 - 8)
  })
  it('pushes it in from the left edge', () => {
    expect(keepInside(100, 250, pane)).toBe(308)
  })
  it('starts at the left when the pane is too narrow', () => {
    expect(keepInside(350, 700, pane)).toBe(308)
  })
})

describe('pinnedCardPosition', () => {
  const content = { left: 20, top: -500, width: 1200, height: 5000 }

  it('sits just below the highlight, in content coordinates', () => {
    const bounds = { x: 0.1, y: 0.25, width: 0.2, height: 0.01 }
    // Highlight box: left 200, top 550, height 20 → below it at 576 in the window.
    expect(pinnedCardPosition(bounds, page, content, 256)).toEqual({ left: 180, top: 1076 })
  })

  it('stays inside the content sideways', () => {
    const bounds = { x: 0.95, y: 0, width: 0.05, height: 0.01 }
    expect(pinnedCardPosition(bounds, page, content, 256).left).toBe(1200 - 256 - 8)
  })
})
