import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { anchorOn, anchorScroll, clampZoom, pinchFactor, type ZoomAnchor } from './zoom'

/** A pinch counts as finished once no pinch event has arrived for this long. */
const SETTLE_MS = 150

interface Point {
  x: number
  y: number
}

export interface PinchZoom {
  /** The zoom pages are laid out at. It follows the fingers during a pinch. */
  zoom: number
  /**
   * The zoom pages are drawn at. It catches up with `zoom` when a pinch ends, so each page
   * redraws sharp once rather than on every step. Until then a page stretches its old drawing.
   */
  renderZoom: number
  /** Zooms to `zoom`, keeping the spot at `at` (window coordinates, default: mid-view) in place. */
  zoomTo: (zoom: number, at?: Point) => void
}

/**
 * Trackpad pinch-to-zoom around the spot under the fingers. A pinch arrives as ctrl+wheel
 * events. Every frame, the pages are laid out at their true new size and the view scrolls so
 * the same spot stays under the pointer. When the fingers stop, only the drawing changes (it
 * gets sharp), never the layout, so nothing moves.
 */
export function usePinchZoom(scrollRef: RefObject<HTMLDivElement | null>): PinchZoom {
  const [zoom, setZoom] = useState(1)
  const [renderZoom, setRenderZoom] = useState(1)
  // The laid-out zoom, for event handlers that outlive a render.
  const zoomRef = useRef(1)
  // The spot to keep in place: through a whole pinch, or across one button zoom.
  const anchor = useRef<ZoomAnchor | null>(null)
  const pinching = useRef(false)

  /** The spot under `at`, on the page under it (or the nearest page above). */
  const anchorAt = useCallback(
    (at: Point): ZoomAnchor | null => {
      const pages = scrollRef.current?.querySelectorAll<HTMLElement>('[data-page]') ?? []
      let page: HTMLElement | undefined = pages[0]
      for (const el of pages) {
        if (el.getBoundingClientRect().top <= at.y) page = el
        else break
      }
      return page ? anchorOn(Number(page.dataset.page), page.getBoundingClientRect(), at) : null
    },
    [scrollRef]
  )

  // Runs after the pages are laid out at the new zoom, before the screen repaints.
  useLayoutEffect(() => {
    const a = anchor.current
    if (!pinching.current) anchor.current = null
    const container = scrollRef.current
    const page = container?.querySelector<HTMLElement>(`[data-page="${a?.page}"]`)
    if (!a || !container || !page) return
    const { dx, dy } = anchorScroll(a, page.getBoundingClientRect())
    container.scrollLeft += dx
    container.scrollTop += dy
  }, [zoom, scrollRef])

  const zoomTo = useCallback(
    (z: number, at?: Point) => {
      const next = clampZoom(z)
      const container = scrollRef.current
      if (next === zoomRef.current || !container || pinching.current) return
      const box = container.getBoundingClientRect()
      anchor.current = anchorAt(at ?? { x: box.left + box.width / 2, y: box.top + box.height / 2 })
      zoomRef.current = next
      setZoom(next)
      setRenderZoom(next)
    },
    [anchorAt, scrollRef]
  )

  useEffect(() => {
    const container = scrollRef.current
    if (!container) return
    let target = zoomRef.current
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    const layout = (): void => {
      frame = 0
      zoomRef.current = target
      flushSync(() => setZoom(target))
    }

    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey) return // a normal scroll
      e.preventDefault()
      if (!pinching.current) {
        pinching.current = true
        target = zoomRef.current
        anchor.current = anchorAt({ x: e.clientX, y: e.clientY })
      }
      target = clampZoom(target * pinchFactor(e.deltaY))
      // At most one layout per frame, applied before that frame paints.
      frame ||= requestAnimationFrame(layout)

      clearTimeout(timer)
      timer = setTimeout(() => {
        // Normally long done, but a frame can be late (e.g. when the window is in the background).
        if (frame) {
          cancelAnimationFrame(frame)
          layout()
        }
        pinching.current = false
        anchor.current = null
        setRenderZoom(zoomRef.current)
      }, SETTLE_MS)
    }

    container.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      container.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      pinching.current = false
    }
  }, [anchorAt, scrollRef])

  return { zoom, renderZoom, zoomTo }
}
