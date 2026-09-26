import { describe, expect, it } from 'vitest'
import {
  anchorOn,
  anchorScroll,
  canvasPixelRatio,
  clampZoom,
  MAX_CANVAS_PIXELS,
  pinchFactor,
  stepZoom
} from './zoom'

describe('clampZoom', () => {
  it('keeps zoom between 50 % and 400 %', () => {
    expect(clampZoom(0.1)).toBe(0.5)
    expect(clampZoom(1.7)).toBe(1.7)
    expect(clampZoom(9)).toBe(4)
  })
})

describe('pinchFactor', () => {
  it('zooms in for negative deltas and out for positive ones', () => {
    expect(pinchFactor(-10)).toBeGreaterThan(1)
    expect(pinchFactor(10)).toBeLessThan(1)
    expect(pinchFactor(0)).toBe(1)
  })
  it('undoes itself: pinching out then back in returns to the start', () => {
    expect(pinchFactor(-7) * pinchFactor(7)).toBeCloseTo(1)
  })
  it('caps big mouse-wheel deltas', () => {
    expect(pinchFactor(-1000)).toBeCloseTo(pinchFactor(-50))
  })
})

describe('stepZoom', () => {
  it('moves between the button steps', () => {
    expect(stepZoom(1, 1)).toBe(1.25)
    expect(stepZoom(1, -1)).toBe(0.75)
  })
  it('snaps to the nearest step from a pinched zoom in between', () => {
    expect(stepZoom(1.37, 1)).toBe(1.5)
    expect(stepZoom(1.37, -1)).toBe(1.25)
  })
  it('stays within the range', () => {
    expect(stepZoom(4, 1)).toBe(4)
    expect(stepZoom(0.5, -1)).toBe(0.5)
  })
})

describe('anchors', () => {
  it('scrolls so the same spot on the page comes back under the pointer', () => {
    const point = { x: 300, y: 400 }
    const anchor = anchorOn(3, { left: 100, top: 200, width: 400, height: 600 }, point)
    expect(anchor).toMatchObject({ page: 3, fx: 0.5 })
    expect(anchor.fy).toBeCloseTo(1 / 3)
    // Zoomed to 2×: the page is twice the size, and the spot moved right and down.
    const { dx, dy } = anchorScroll(anchor, { left: 100, top: 200, width: 800, height: 1200 })
    expect(dx).toBeCloseTo(200)
    expect(dy).toBeCloseTo(200)
  })
})

describe('canvasPixelRatio', () => {
  it('uses the screen ratio for normal page sizes', () => {
    expect(canvasPixelRatio(800, 1100, 2)).toBe(2)
  })
  it('lowers it so a huge zoomed page stays within the canvas limit', () => {
    const r = canvasPixelRatio(4400, 5700, 2)
    expect(r).toBeLessThan(2)
    expect(4400 * r * 5700 * r).toBeCloseTo(MAX_CANVAS_PIXELS)
  })
})
