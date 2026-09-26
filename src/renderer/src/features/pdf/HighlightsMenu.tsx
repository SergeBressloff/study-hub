import { useEffect, useRef, useState } from 'react'
import type { Highlight } from '@shared/types'
import { HighlightList } from './HighlightList'

export interface HighlightsMenuProps {
  highlights: Highlight[]
  activeId: string | null
  /** Jumps to a highlight and opens it. The list closes first. */
  onSelect: (h: Highlight) => void
  /** Deletes a highlight. The list stays open, to delete several. */
  onDelete: (h: Highlight) => void
  /** Classes for the toolbar button, to match its neighbours. */
  buttonClass: string
}

/**
 * The toolbar's "Highlights (n) ▾" button and the floating list it opens. It takes no room
 * while closed. Closes on Escape, an outside click, or picking a highlight (not deleting one).
 */
export function HighlightsMenu(props: HighlightsMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const count = props.highlights.length
  return (
    <div ref={ref} className="relative">
      <button
        className={`${props.buttonClass} ${open ? 'bg-neutral-200 dark:bg-neutral-700' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="List this reading's highlights"
      >
        Highlights{count > 0 && ` (${count})`} ▾
      </button>
      {open && (
        <div
          aria-label="Highlights list"
          className="absolute top-full right-0 z-40 mt-1 max-h-[60vh] w-72 overflow-y-auto rounded-lg border border-neutral-200 bg-white shadow-lg dark:border-neutral-700 dark:bg-neutral-900"
        >
          <HighlightList
            highlights={props.highlights}
            activeId={props.activeId}
            onSelect={(h) => {
              setOpen(false)
              props.onSelect(h)
            }}
            onDelete={props.onDelete}
          />
        </div>
      )}
    </div>
  )
}
