import type { Box } from './geometry'

// Zoom is a multiple of fit-width: at 1 (shown as 100 %) a page fills the pane's width.
export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 4

/** The steps the −/+ buttons move between. */
export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]

export const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

/**
 * How much one pinch event scales by. Chromium delivers a trackpad pinch as ctrl+wheel events
 * whose deltaY is −100 × ln(scale), the same maths pdf.js uses. A mouse wheel with ctrl held
 * sends much bigger deltas, so they're capped to keep one notch from jumping too far.
 */
export function pinchFactor(deltaY: number): number {
  const capped = Math.max(-50, Math.min(50, deltaY))
  return Math.exp(-capped / 100)
}

/** The next button step above (1) or below (−1) the current zoom, which may fall between steps. */
export function stepZoom(zoom: number, dir: 1 | -1): number {
  const eps = 0.001
  if (dir > 0) return ZOOM_STEPS.find((s) => s > zoom + eps) ?? MAX_ZOOM
  return ZOOM_STEPS.findLast((s) => s < zoom - eps) ?? MIN_ZOOM
}

/** A spot on a page that should stay under the same screen point while zooming. */
export interface ZoomAnchor {
  page: number
  /** The spot, as fractions across and down the page. */
  fx: number
  fy: number
  /** The screen point (window coordinates) it should stay under. */
  x: number
  y: number
}

/** Where `point` falls on a page, given the page's on-screen box. */
export function anchorOn(page: number, box: Box, point: { x: number; y: number }): ZoomAnchor {
  return {
    page,
    fx: (point.x - box.left) / box.width,
    fy: (point.y - box.top) / box.height,
    x: point.x,
    y: point.y
  }
}

/** How far to scroll so the anchored spot is back under its screen point, given the page's new box. */
export function anchorScroll(anchor: ZoomAnchor, box: Box): { dx: number; dy: number } {
  return {
    dx: box.left + anchor.fx * box.width - anchor.x,
    dy: box.top + anchor.fy * box.height - anchor.y
  }
}

/** The most device pixels one page's canvas may have: pdf.js's own limit, about 128 MB. */
export const MAX_CANVAS_PIXELS = 2 ** 25

/** The screen's pixel ratio, lowered for a page so big (zoomed in) that its canvas would pass the limit. */
export function canvasPixelRatio(width: number, height: number, screenRatio: number): number {
  return Math.min(screenRatio, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)))
}
