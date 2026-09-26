import { useEffect, useRef } from 'react'
import { HIGHLIGHT_COLORS, type HighlightColor } from '@shared/types'
import { ColorDot } from './ColorDot'
import { keepInside, type Box } from './geometry'

export interface HighlightToolbarProps {
  /** Where the selection ended, in window coordinates: the toolbar opens just below. */
  anchor: { x: number; y: number }
  /** The Reading pane's box: the toolbar stays inside it, clear of the notes. */
  within: Box
  /** The colour picked so far, once the selection is highlighted. */
  color: HighlightColor | null
  /** Highlights the selection in this colour, or recolours it once it's highlighted. */
  onPick: (color: HighlightColor) => void
  /** Opens the editor to write a comment (highlighting the selection first if needed). */
  onComment: () => void
  onClose: () => void
}

/** Its width (four dots, a divider and Comment), to keep it inside the pane. */
const WIDTH = 240

/**
 * Shown after selecting text: one click on a colour highlights it, or Comment to write a note.
 * It stays open after a colour, to change it or add a comment, until you click away or press Esc.
 */
export function HighlightToolbar(props: HighlightToolbarProps): React.JSX.Element {
  const { onClose } = props
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    const onDown = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [onClose])

  const left = keepInside(props.anchor.x - WIDTH / 2, WIDTH, props.within)
  const top = Math.min(props.anchor.y + 12, window.innerHeight - 48)

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Highlight"
      className="fixed z-50 inline-flex items-center gap-0.5 rounded-full border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
      style={{ left, top }}
    >
      {HIGHLIGHT_COLORS.map((c) => (
        <ColorDot
          key={c}
          color={c}
          box="h-7 w-7"
          selected={c === props.color}
          onClick={() => props.onPick(c)}
        />
      ))}
      <span className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
      <button
        onClick={props.onComment}
        className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 5h16v11H9l-5 4z" />
        </svg>
        Comment
      </button>
    </div>
  )
}
