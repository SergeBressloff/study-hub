import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'

export interface CanvasBackdrop {
  /** Pass to react-pdf's `<Page onRenderSuccess>`. */
  onRenderSuccess: (page: { width: number }) => void
  /** Call when the page's canvas is dropped (scrolled far away). */
  reset: () => void
}

/**
 * Keeps a page from flashing white or showing at the wrong size while its drawing catches up
 * with its layout. During a pinch the page is drawn at the old zoom, and while react-pdf redraws
 * it hides the canvas. Until a drawing at the page's current width is done, `backdrop` shows a
 * copy of the last complete drawing, stretched to fill the page.
 */
export function useCanvasBackdrop(
  pageRef: RefObject<HTMLDivElement | null>,
  backdropRef: RefObject<HTMLCanvasElement | null>,
  width: number
): CanvasBackdrop {
  // The width of the canvas's last complete drawing, and the page's current laid-out width.
  const drawnWidth = useRef<number | null>(null)
  const layoutWidth = useRef(width)

  // A layout effect runs before react-pdf starts any redraw, while the old drawing is intact.
  useLayoutEffect(() => {
    layoutWidth.current = width
    const canvas = pageCanvas(pageRef.current)
    const backdrop = backdropRef.current
    if (!canvas || !backdrop) return
    if (sameWidth(drawnWidth.current, width) && isDrawn(canvas)) hide(backdrop)
    else if (backdrop.style.visibility !== 'visible') cover(backdrop, canvas)
  }, [width, pageRef, backdropRef])

  const onRenderSuccess = useCallback(
    (page: { width: number }) => {
      drawnWidth.current = page.width
      const canvas = pageCanvas(pageRef.current)
      const backdrop = backdropRef.current
      if (!canvas || !backdrop) return
      if (sameWidth(page.width, layoutWidth.current)) hide(backdrop)
      // Drawn for an older width (a pinch is under way): stretch this newer drawing instead.
      else cover(backdrop, canvas)
    },
    [pageRef, backdropRef]
  )

  const reset = useCallback(() => {
    drawnWidth.current = null
    if (backdropRef.current) hide(backdropRef.current)
  }, [backdropRef])

  return { onRenderSuccess, reset }
}

const pageCanvas = (page: HTMLElement | null): HTMLCanvasElement | null =>
  page?.querySelector<HTMLCanvasElement>('.react-pdf__Page__canvas') ?? null

/** react-pdf hides the canvas while it draws. */
const isDrawn = (canvas: HTMLCanvasElement): boolean =>
  canvas.width > 0 && canvas.style.visibility !== 'hidden'

const sameWidth = (a: number | null, b: number): boolean => a !== null && Math.abs(a - b) < 0.5

function cover(backdrop: HTMLCanvasElement, canvas: HTMLCanvasElement): void {
  if (!isDrawn(canvas)) return
  backdrop.width = canvas.width
  backdrop.height = canvas.height
  backdrop.getContext('2d')?.drawImage(canvas, 0, 0)
  backdrop.style.visibility = 'visible'
}

function hide(backdrop: HTMLCanvasElement): void {
  backdrop.style.visibility = ''
  // Zero size releases its memory.
  backdrop.width = 0
  backdrop.height = 0
}
