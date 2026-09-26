import type { PageRect } from '@shared/types'

/** A box in screen pixels, like a DOMRect. */
export interface Box {
  left: number
  top: number
  width: number
  height: number
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))

/** Converts a screen box to page fractions, clipped to the page. Null if nothing is left. */
export function toPageRect(box: Box, page: Box): PageRect | null {
  const x1 = clamp01((box.left - page.left) / page.width)
  const y1 = clamp01((box.top - page.top) / page.height)
  const x2 = clamp01((box.left + box.width - page.left) / page.width)
  const y2 = clamp01((box.top + box.height - page.top) / page.height)
  if (x2 - x1 <= 0 || y2 - y1 <= 0) return null
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
}

/**
 * Turns a text selection's client rects into highlight rects on one page.
 * The browser returns one rect per text fragment (often per word, without the spaces), in no
 * reliable order. So fragments are grouped into lines, sorted left to right, and merged across
 * word gaps, giving one solid bar per line. A gap wider than 1.5× the line height (such as a
 * column gutter) starts a new bar.
 */
export function selectionToPageRects(clientRects: Box[], page: Box): PageRect[] {
  const boxes = clientRects
    .map((r) => clip(r, page))
    .filter((r): r is Box => r !== null)
    .sort((a, b) => a.top + a.height / 2 - (b.top + b.height / 2))

  const lines: Box[][] = []
  for (const box of boxes) {
    const line = lines.find((l) => sameLine(l[0], box))
    if (line) line.push(box)
    else lines.push([box])
  }

  const bars: Box[] = []
  for (const line of lines) {
    line.sort((a, b) => a.left - b.left)
    let bar = { ...line[0] }
    for (const box of line.slice(1)) {
      const maxGap = 1.5 * Math.max(bar.height, box.height)
      if (box.left <= bar.left + bar.width + maxGap) {
        const right = Math.max(bar.left + bar.width, box.left + box.width)
        const top = Math.min(bar.top, box.top)
        const bottom = Math.max(bar.top + bar.height, box.top + box.height)
        bar = { left: bar.left, top, width: right - bar.left, height: bottom - top }
      } else {
        bars.push(bar)
        bar = { ...box }
      }
    }
    bars.push(bar)
  }

  return bars.map((b) => toPageRect(b, page)).filter((r): r is PageRect => r !== null)
}

/** The part of a box inside the page, in pixels. Null if none of it is. */
function clip(box: Box, page: Box): Box | null {
  const left = Math.max(box.left, page.left)
  const top = Math.max(box.top, page.top)
  const right = Math.min(box.left + box.width, page.left + page.width)
  const bottom = Math.min(box.top + box.height, page.top + page.height)
  if (right - left <= 0 || bottom - top <= 0) return null
  return { left, top, width: right - left, height: bottom - top }
}

/** Two boxes are on the same line when they overlap vertically by more than half the smaller one. */
function sameLine(a: Box, b: Box): boolean {
  const overlap = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  return overlap > 0.5 * Math.min(a.height, b.height)
}

/** The rectangle between two drag points, in page fractions. */
export function dragToPageRect(
  start: { x: number; y: number },
  end: { x: number; y: number },
  page: Box
): PageRect | null {
  return toPageRect(
    {
      left: Math.min(start.x, end.x),
      top: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x),
      height: Math.abs(end.y - start.y)
    },
    page
  )
}

/** The topmost (latest drawn) highlight with a rect holding the point, given in page fractions. */
export function hitHighlight<T extends { rects: PageRect[] }>(
  highlights: T[],
  x: number,
  y: number
): T | undefined {
  return highlights.findLast((h) =>
    h.rects.some((r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height)
  )
}

/** The smallest rect holding all of `rects`, in page fractions. */
export function highlightBounds(rects: PageRect[]): PageRect {
  const x = Math.min(...rects.map((r) => r.x))
  const y = Math.min(...rects.map((r) => r.y))
  const right = Math.max(...rects.map((r) => r.x + r.width))
  const bottom = Math.max(...rects.map((r) => r.y + r.height))
  return { x, y, width: right - x, height: bottom - y }
}

/** A rect in page fractions, as a box in screen pixels. The inverse of `toPageRect`. */
export function toScreenBox(r: PageRect, page: Box): Box {
  return {
    left: page.left + r.x * page.width,
    top: page.top + r.y * page.height,
    width: r.width * page.width,
    height: r.height * page.height
  }
}

/**
 * The left edge for a popup `width` wide that wants to start at `left`, moved so it stays at
 * least 8 px inside `within` (e.g. the Reading pane). If it can't fit, it starts at the left.
 */
export function keepInside(
  left: number,
  width: number,
  within: { left: number; width: number }
): number {
  const min = within.left + 8
  const max = within.left + within.width - width - 8
  return Math.max(min, Math.min(left, max))
}

/**
 * Where a pinned comment card goes: just below its highlight, kept inside `content` sideways.
 * `page` and `content` are screen boxes; the result is in `content`'s own coordinates, so the
 * card scrolls with the pages.
 */
export function pinnedCardPosition(
  bounds: PageRect,
  page: Box,
  content: Box,
  width: number,
  gap = 6
): { left: number; top: number } {
  const box = toScreenBox(bounds, page)
  const left = keepInside(box.left, width, content) - content.left
  return { left, top: box.top + box.height + gap - content.top }
}
