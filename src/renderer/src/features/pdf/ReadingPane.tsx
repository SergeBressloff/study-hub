import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Document, type DocumentProps } from 'react-pdf'
import type { Highlight, HighlightColor, PageRect, Reading } from '@shared/types'
import { PDF_OPTIONS } from './pdfjs'
import { PdfPage } from './PdfPage'
import { HighlightsMenu } from './HighlightsMenu'
import { HighlightEditor } from './HighlightEditor'
import { HighlightToolbar } from './HighlightToolbar'
import { HighlightHoverCard } from './HighlightHoverCard'
import { useHoverCard } from './useHoverCard'
import { PinnedComments } from './PinnedComments'
import { useHighlights } from './useHighlights'
import { highlightBounds, selectionToPageRects, toScreenBox, type Box } from './geometry'
import { usePinchZoom } from './usePinchZoom'
import { stepZoom, MAX_ZOOM, MIN_ZOOM } from './zoom'

export interface ReadingPaneProps {
  reading: Reading | null
  /** The page in view changed (and once when a reading opens), so the agent knows it. */
  onPageChange: (page: number) => void
  /** Go to this page, e.g. from a citation in the agent pane. A new `at` goes there again. */
  goTo: { page: number; at: number } | null
}

export function ReadingPane({ reading, onPageChange, goTo }: ReadingPaneProps): React.JSX.Element {
  if (!reading) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
        Open a reading from the Library, or import a PDF into a module.
      </div>
    )
  }
  // key: a fresh viewer per reading, so no state leaks between PDFs.
  return <PdfViewer key={reading.id} reading={reading} onPageChange={onPageChange} goTo={goTo} />
}

type LoadedPdf = Parameters<NonNullable<DocumentProps['onLoadSuccess']>>[0]

/** A highlight being created: text selected or area drawn, waiting for a colour. */
interface Pending {
  kind: Highlight['kind']
  page: number
  rects: PageRect[]
  text: string
  anchor: { x: number; y: number }
  /** The Reading pane's box when it started, which the toolbar stays inside. */
  pane: Box
  /** Set once a colour is picked: the highlight made from it. The toolbar stays open. */
  made?: { id: string; color: HighlightColor }
}

function PdfViewer({
  reading,
  onPageChange,
  goTo
}: {
  reading: Reading
  onPageChange: (page: number) => void
  goTo: ReadingPaneProps['goTo']
}): React.JSX.Element {
  const { highlights, create, update, remove } = useHighlights(reading.id)
  const [file, setFile] = useState<{ data: Uint8Array } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pageSizes, setPageSizes] = useState<{ width: number; height: number }[]>([])
  const [areaMode, setAreaMode] = useState(false)
  const [currentPage, setCurrentPage] = useState(reading.lastPage)
  useEffect(() => onPageChange(currentPage), [currentPage, onPageChange])
  const [pending, setPending] = useState<Pending | null>(null)
  // The highlight open in the editor, where to show it, and the Reading pane's box to stay inside.
  const [active, setActive] = useState<{
    id: string
    anchor: { x: number; y: number }
    pane: Box
  } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { zoom, renderZoom, zoomTo } = usePinchZoom(scrollRef)
  const [paneWidth, setPaneWidth] = useState(0)
  const hoverCard = useHoverCard()
  // Comments pinned open. Not saved: pins are a working state, so a reopened reading starts clear.
  const [pinnedIds, setPinnedIds] = useState<string[]>([])
  // A colour picked in the editor but not saved yet, shown on the page straight away.
  const [previewColor, setPreviewColor] = useState<{
    id: string
    color: HighlightColor
  } | null>(null)
  // True while the toolbar's first colour is being saved, so a quick second click can't make two.
  const creating = useRef(false)
  const restored = useRef(false)

  useEffect(() => {
    window.api
      .invoke('readings:readFile', reading.id)
      .then((data) => setFile({ data }))
      .catch((e: Error) => setError(e.message))
  }, [reading.id])

  // Track the pane's width so pages fit it.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setPaneWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const onLoad = useCallback(async (pdf: LoadedPdf) => {
    const sizes: { width: number; height: number }[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      const { width, height } = (await pdf.getPage(i)).getViewport({ scale: 1 })
      sizes.push({ width, height })
    }
    setPageSizes(sizes)
  }, [])

  const fitWidth = paneWidth - 32
  const pageWidth = Math.max(200, fitWidth * zoom)

  // Scrolls so that `fraction` of the way down the page sits near the top, with some context above.
  const scrollToPage = useCallback((page: number, fraction = 0, smooth = false) => {
    const container = scrollRef.current
    const el = container?.querySelector<HTMLElement>(`[data-page="${page}"]`)
    if (!container || !el) return
    container.scrollTo({
      top: el.offsetTop + fraction * el.offsetHeight - (fraction > 0 ? 120 : 16),
      behavior: smooth ? 'smooth' : 'auto'
    })
  }, [])

  // Reopen at the page the user was last on.
  useEffect(() => {
    if (restored.current || pageSizes.length === 0 || paneWidth === 0) return
    restored.current = true
    requestAnimationFrame(() => scrollToPage(reading.lastPage))
  }, [pageSizes.length, paneWidth, reading.lastPage, scrollToPage])

  // Go to a page the agent pane asked for, and outline it for a moment so it's easy to spot.
  useEffect(() => {
    if (!goTo || pageSizes.length === 0) return
    const page = Math.min(Math.max(1, goTo.page), pageSizes.length)
    scrollToPage(page, 0, true)
    scrollRef.current?.querySelector<HTMLElement>(`[data-page="${page}"]`)?.animate(
      [
        { outline: '3px solid rgb(14 165 233 / 0.7)', outlineOffset: '2px' },
        { outline: '3px solid rgb(14 165 233 / 0)', outlineOffset: '2px' }
      ],
      { duration: 1400, easing: 'ease-out' }
    )
  }, [goTo, pageSizes.length, scrollToPage])

  // Work out the current page while scrolling, and save it (debounced).
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const onScroll = (): void => {
    // The card is placed in window coordinates, so it's stale once the page moves.
    hoverCard.hide()
    const container = scrollRef.current
    if (!container) return
    const probe = container.scrollTop + container.clientHeight / 3
    let page = 1
    for (const el of container.querySelectorAll<HTMLElement>('[data-page]')) {
      if (el.offsetTop <= probe) page = Number(el.dataset.page)
      else break
    }
    if (page !== currentPage) {
      setCurrentPage(page)
      clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(
        () => window.api.invoke('readings:setLastPage', reading.id, page),
        800
      )
    }
  }

  // Selecting text on a page offers to highlight it.
  const onMouseUp = (e: React.MouseEvent): void => {
    if (areaMode) return
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return
    const range = sel.getRangeAt(0)
    const pageEl = (range.startContainer.parentElement ?? null)?.closest<HTMLElement>('[data-page]')
    if (!pageEl) return
    const rects = selectionToPageRects(
      Array.from(range.getClientRects()),
      pageEl.getBoundingClientRect()
    )
    const text = sel.toString().replace(/\s+/g, ' ').trim()
    if (rects.length === 0 || !text) return
    setActive(null)
    hoverCard.hide()
    setPending({
      kind: 'text',
      page: Number(pageEl.dataset.page),
      rects,
      text,
      anchor: { x: e.clientX, y: e.clientY },
      pane: e.currentTarget.getBoundingClientRect()
    })
  }

  /**
   * Turns the selection (or drawn area) into a highlight, or recolours it if that's done. The
   * toolbar stays open, so the colour can still change or a comment be added. Returns its id.
   */
  const highlightPending = async (color: HighlightColor): Promise<string | undefined> => {
    if (!pending || creating.current) return
    if (pending.made) {
      if (pending.made.color !== color) void update(pending.made.id, { color })
      setPending({ ...pending, made: { id: pending.made.id, color } })
      return pending.made.id
    }
    const { kind, page, rects, text } = pending
    creating.current = true
    try {
      const h = await create({ readingId: reading.id, kind, page, rects, text, color })
      window.getSelection()?.removeAllRanges()
      setAreaMode(false)
      setPending((p) => p && { ...p, made: { id: h.id, color } })
      return h.id
    } finally {
      creating.current = false
    }
  }

  const activeHighlight = active ? highlights.find((h) => h.id === active.id) : undefined
  const hovered = hoverCard.shown
  const hoveredHighlight = hovered ? highlights.find((h) => h.id === hovered.id) : undefined

  // Pinned cards whose highlight still has a comment. The one open in the editor steps aside.
  const pinned = pinnedIds
    .map((id) => highlights.find((h) => h.id === id))
    .filter((h): h is Highlight => !!h && !!h.comment.trim() && h.id !== active?.id)

  const pin = (id: string): void => {
    hoverCard.hide()
    setPinnedIds((ids) => (ids.includes(id) ? ids : [...ids, id]))
  }
  const unpin = (id: string): void => setPinnedIds((ids) => ids.filter((i) => i !== id))

  const openEditor = (id: string, anchor: { x: number; y: number }): void => {
    const pane = scrollRef.current?.getBoundingClientRect()
    if (!pane) return
    hoverCard.hide()
    setPending(null)
    setPreviewColor(null)
    setActive({ id, anchor, pane })
  }

  // Opens the editor just below the highlight, as clicking it would.
  const openEditorBelow = (h: Highlight): void => {
    const page = scrollRef.current?.querySelector(`[data-page="${h.page}"]`)
    if (!page) return
    const box = toScreenBox(highlightBounds(h.rects), page.getBoundingClientRect())
    openEditor(h.id, { x: box.left + box.width / 2, y: box.top + box.height })
  }

  // Scrolls to a highlight, then opens its editor as clicking it would. The editor is placed in
  // window coordinates, so it waits for the scroll to finish.
  const jumpTo = (h: Highlight): void => {
    setPending(null)
    setActive(null)
    const container = scrollRef.current
    if (!container) return
    scrollToPage(h.page, h.rects[0]?.y ?? 0, true)
    void afterScroll(container).then(() => openEditorBelow(h))
  }

  const deleteHighlight = (h: Highlight): void => {
    if (active?.id === h.id) setActive(null)
    void remove(h.id)
  }

  // Only the highlight open in the editor shows a previewed colour. Closing it drops the preview.
  const preview = previewColor && previewColor.id === active?.id ? previewColor : null
  const highlightsByPage = useMemo(() => {
    const map = new Map<number, Highlight[]>()
    for (const x of highlights) {
      const h = preview && x.id === preview.id ? { ...x, color: preview.color } : x
      map.set(h.page, [...(map.get(h.page) ?? []), h])
    }
    return map
  }, [highlights, preview])

  const button =
    'rounded px-2 py-1 text-sm text-neutral-700 hover:bg-neutral-200 disabled:opacity-40 dark:text-neutral-300 dark:hover:bg-neutral-700'

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-neutral-200 px-3 py-1.5 dark:border-neutral-800">
        <h2
          className="mr-auto truncate text-sm font-medium text-neutral-800 dark:text-neutral-100"
          title={reading.title}
        >
          {reading.title}
        </h2>
        <span className="px-2 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
          {pageSizes.length ? `${currentPage} / ${pageSizes.length}` : ''}
        </span>
        <button
          className={button}
          disabled={zoom <= MIN_ZOOM}
          onClick={() => zoomTo(stepZoom(zoom, -1))}
          title="Zoom out"
        >
          −
        </button>
        <button
          className="w-11 rounded py-1 text-center text-xs text-neutral-500 tabular-nums hover:bg-neutral-200 dark:text-neutral-400 dark:hover:bg-neutral-700"
          onClick={() => zoomTo(1)}
          title="Fit width (pinch the trackpad to zoom)"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          className={button}
          disabled={zoom >= MAX_ZOOM}
          onClick={() => zoomTo(stepZoom(zoom, 1))}
          title="Zoom in"
        >
          +
        </button>
        <button
          className={`${button} ${areaMode ? 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200' : ''}`}
          onClick={() => setAreaMode((a) => !a)}
          title="Draw a box to highlight a figure or table"
        >
          Area
        </button>
        <HighlightsMenu
          highlights={highlights}
          activeId={active?.id ?? null}
          onSelect={jumpTo}
          onDelete={deleteHighlight}
          buttonClass={button}
        />
      </div>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        onMouseUp={onMouseUp}
        className="relative min-h-0 flex-1 overflow-auto bg-neutral-100 px-4 py-4 dark:bg-neutral-950"
      >
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {/* w-max: when zoomed in past the pane's width, the pages scroll sideways. */}
        <div className="relative w-max min-w-full">
          {file && (
            <Document
              file={file}
              options={PDF_OPTIONS}
              onLoadSuccess={onLoad}
              onLoadError={(e) => setError(e.message)}
              loading={<p className="text-sm text-neutral-500 dark:text-neutral-400">Loading…</p>}
            >
              {pageWidth > 0 &&
                pageSizes.map((size, i) => (
                  <PdfPage
                    key={i + 1}
                    pageNumber={i + 1}
                    width={pageWidth}
                    renderWidth={Math.max(200, fitWidth * renderZoom)}
                    height={(pageWidth * size.height) / size.width}
                    highlights={highlightsByPage.get(i + 1) ?? []}
                    activeId={active?.id ?? null}
                    areaMode={areaMode}
                    onArea={(page, rect, anchor) => {
                      hoverCard.hide()
                      const pane = scrollRef.current?.getBoundingClientRect()
                      if (pane)
                        setPending({ kind: 'area', page, rects: [rect], text: '', anchor, pane })
                    }}
                    onHighlightClick={openEditor}
                    onHover={(hit) => {
                      const pane = scrollRef.current?.getBoundingClientRect()
                      // A pinned highlight already shows its card.
                      const show = hit && pane && !pending && !active && !pinnedIds.includes(hit.id)
                      hoverCard.hover(show ? { ...hit, pane, zoom } : null)
                    }}
                  />
                ))}
            </Document>
          )}
          <PinnedComments
            highlights={pinned}
            layoutKey={`${pageWidth}:${pageSizes.length}`}
            onUnpin={unpin}
            onOpen={(id) => {
              const h = highlights.find((x) => x.id === id)
              if (h) openEditorBelow(h)
            }}
          />
        </div>
      </div>

      {/* Hidden while a popover is open, and once the zoom changes (its box would be stale). */}
      {hovered && hoveredHighlight && !pending && !active && hovered.zoom === zoom && (
        <HighlightHoverCard
          highlight={hoveredHighlight}
          box={hovered.box}
          pane={hovered.pane}
          onEnter={hoverCard.enterCard}
          onLeave={hoverCard.leaveCard}
          onPin={() => pin(hovered.id)}
          onClick={() =>
            openEditor(hovered.id, {
              x: hovered.box.left + hovered.box.width / 2,
              y: hovered.box.top + hovered.box.height
            })
          }
        />
      )}
      {pending && (
        <HighlightToolbar
          anchor={pending.anchor}
          within={pending.pane}
          color={pending.made?.color ?? null}
          onPick={highlightPending}
          onComment={async () => {
            const id = pending.made?.id ?? (await highlightPending('yellow'))
            if (id) openEditor(id, pending.anchor)
          }}
          onClose={() => setPending(null)}
        />
      )}
      {active && activeHighlight && (
        <HighlightEditor
          key={active.id}
          anchor={active.anchor}
          within={active.pane}
          color={activeHighlight.color}
          comment={activeHighlight.comment}
          // Close first: clicking away saves, and that click may open another highlight.
          onSave={(color, comment) => {
            setActive(null)
            void update(active.id, { color, comment })
          }}
          onPreviewColor={(color) => setPreviewColor({ id: active.id, color })}
          onDelete={() => {
            setActive(null)
            void remove(active.id)
          }}
          onClose={() => setActive(null)}
        />
      )}
    </div>
  )
}

/**
 * Resolves when a smooth scroll of `el` ends: on `scrollend`, soon if it never starts (already
 * in place), or after a second at most.
 */
function afterScroll(el: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    let started = false
    const done = (): void => {
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('scrollend', done)
      clearTimeout(idle)
      clearTimeout(max)
      resolve()
    }
    const onScroll = (): void => {
      started = true
    }
    el.addEventListener('scroll', onScroll)
    el.addEventListener('scrollend', done)
    const idle = setTimeout(() => !started && done(), 150)
    const max = setTimeout(done, 1000)
  })
}
