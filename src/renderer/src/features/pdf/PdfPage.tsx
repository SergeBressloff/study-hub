import { useEffect, useRef, useState } from 'react'
import { Page } from 'react-pdf'
import type { Highlight, PageRect } from '@shared/types'
import { HIGHLIGHT_CLASSES } from './colors'
import { dragToPageRect, highlightBounds, hitHighlight, toScreenBox, type Box } from './geometry'
import { canvasPixelRatio } from './zoom'
import { useCanvasBackdrop } from './useCanvasBackdrop'

export interface PdfPageProps {
  pageNumber: number
  /** The page's size on screen. */
  width: number
  height: number
  /** The width to draw the page at. It lags behind `width` during a pinch (see usePinchZoom). */
  renderWidth: number
  highlights: Highlight[]
  activeId: string | null
  areaMode: boolean
  /** Called when the user finishes dragging out an area. `anchor` is in window coordinates. */
  onArea: (page: number, rect: PageRect, anchor: { x: number; y: number }) => void
  onHighlightClick: (id: string, anchor: { x: number; y: number }) => void
  /** The pointer is over a highlight with a comment (its box in window coordinates), or over none. */
  onHover: (hit: { id: string; box: Box } | null) => void
}

/**
 * One PDF page with its highlights drawn on top. The page itself is only rendered when it's
 * near the screen, so long readings stay fast. Until then it's an empty box of the right size.
 */
export function PdfPage(props: PdfPageProps): React.JSX.Element {
  const { pageNumber, width, height, renderWidth, highlights, activeId, areaMode } = props
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  // The drag lives in a ref so pointer handlers always see the latest position, and in
  // state so the dashed box re-renders.
  const dragRef = useRef<{ start: Point; end: Point; page: DOMRect } | null>(null)
  const [dragRect, setDragRect] = useState<PageRect | null>(null)
  const backdropRef = useRef<HTMLCanvasElement>(null)
  const { onRenderSuccess, reset } = useCanvasBackdrop(ref, backdropRef, width)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: '1200px 0px'
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // A page scrolled far away drops its canvas, so drop the backdrop too.
  useEffect(() => {
    if (!near) reset()
  }, [near, reset])

  const pageBox = (): DOMRect => ref.current!.getBoundingClientRect()

  const commented = highlights.filter((h) => h.comment.trim())

  /** The highlight under the pointer: its comment marker, or a highlight rect it's inside. */
  const highlightAt = (e: React.MouseEvent, among: Highlight[]): Highlight | undefined => {
    const markerId = (e.target as Element)
      .closest('[data-highlight-id]')
      ?.getAttribute('data-highlight-id')
    if (markerId) return among.find((h) => h.id === markerId)
    const box = pageBox()
    return hitHighlight(
      among,
      (e.clientX - box.left) / box.width,
      (e.clientY - box.top) / box.height
    )
  }

  // Clicking on a highlight (without selecting text) opens it.
  const handleClick = (e: React.MouseEvent): void => {
    if (areaMode || !window.getSelection()?.isCollapsed) return
    const hit = highlightAt(e, highlights)
    if (hit) props.onHighlightClick(hit.id, { x: e.clientX, y: e.clientY })
  }

  // Hovering over a commented highlight shows its comment. Not while selecting or drawing.
  const handleMouseMove = (e: React.MouseEvent): void => {
    const hit = areaMode || e.buttons ? undefined : highlightAt(e, commented)
    props.onHover(
      hit ? { id: hit.id, box: toScreenBox(highlightBounds(hit.rects), pageBox()) } : null
    )
  }

  return (
    <div
      ref={ref}
      data-page={pageNumber}
      className="relative mx-auto mb-4 overflow-hidden bg-white shadow-sm ring-1 ring-neutral-200 dark:bg-white dark:ring-neutral-700"
      style={{ width, height }}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => props.onHover(null)}
    >
      {near && (
        <Page
          pageNumber={pageNumber}
          width={renderWidth}
          devicePixelRatio={canvasPixelRatio(
            renderWidth,
            (renderWidth * height) / width,
            window.devicePixelRatio
          )}
          renderAnnotationLayer={false}
          loading={null}
          onRenderSuccess={onRenderSuccess}
        />
      )}
      {/* Covers the drawing while it doesn't match the page's size (see useCanvasBackdrop). */}
      <canvas
        ref={backdropRef}
        className="pointer-events-none invisible absolute inset-0 z-[2] h-full w-full"
      />

      <div className="pointer-events-none absolute inset-0 z-[3] mix-blend-multiply">
        {highlights.map((h) =>
          h.rects.map((r, i) => (
            <div
              key={`${h.id}-${i}`}
              className={`absolute ${HIGHLIGHT_CLASSES[h.color].mark} ${
                h.kind === 'area' ? 'ring-2 ring-inset ring-black/20 dark:ring-black/20' : ''
              } ${h.id === activeId ? 'outline-2 outline-offset-1 outline-neutral-800 dark:outline-neutral-800' : ''}`}
              style={pct(r)}
            />
          ))
        )}
        {dragRect && (
          <div
            className="absolute border-2 border-dashed border-sky-600 bg-sky-300/30 dark:border-sky-500 dark:bg-sky-300/30"
            style={pct(dragRect)}
          />
        )}
      </div>

      {/* A comment marker at the end of each commented highlight. Outside the blend layer, so it
          keeps its colour. It's sized in pixels, so it stays the same size at any zoom. */}
      <div className="pointer-events-none absolute inset-0 z-[3]">
        {commented.map((h) => {
          const end = h.rects[h.rects.length - 1]
          return (
            <svg
              key={h.id}
              data-highlight-id={h.id}
              viewBox="0 0 16 16"
              aria-label="Comment"
              className={`pointer-events-auto absolute h-3.5 w-3.5 cursor-pointer stroke-neutral-700 dark:stroke-neutral-700 ${HIGHLIGHT_CLASSES[h.color].marker}`}
              style={{
                left: `min(calc(${(end.x + end.width) * 100}% + 2px), calc(100% - 16px))`,
                top: `max(0px, calc(${end.y * 100}% - 7px))`
              }}
            >
              <path
                strokeWidth={1.25}
                strokeLinejoin="round"
                d="M2.5 3.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H7.5L4.5 14v-3h-1a1 1 0 0 1-1-1z"
              />
            </svg>
          )
        })}
      </div>

      {areaMode && (
        <div
          className="absolute inset-0 z-[4] cursor-crosshair"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            const p = { x: e.clientX, y: e.clientY }
            dragRef.current = { start: p, end: p, page: pageBox() }
          }}
          onPointerMove={(e) => {
            const d = dragRef.current
            if (!d) return
            d.end = { x: e.clientX, y: e.clientY }
            setDragRect(dragToPageRect(d.start, d.end, d.page))
          }}
          onPointerUp={(e) => {
            const d = dragRef.current
            const rect = d && dragToPageRect(d.start, { x: e.clientX, y: e.clientY }, d.page)
            if (rect && rect.width > 0.01 && rect.height > 0.01) {
              props.onArea(pageNumber, rect, { x: e.clientX, y: e.clientY })
            }
            dragRef.current = null
            setDragRect(null)
          }}
        />
      )}
    </div>
  )
}

interface Point {
  x: number
  y: number
}

const pct = (r: PageRect): React.CSSProperties => ({
  left: `${r.x * 100}%`,
  top: `${r.y * 100}%`,
  width: `${r.width * 100}%`,
  height: `${r.height * 100}%`
})
