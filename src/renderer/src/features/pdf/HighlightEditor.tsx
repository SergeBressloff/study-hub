import { useCallback, useEffect, useRef, useState } from 'react'
import { HIGHLIGHT_COLORS, type HighlightColor } from '@shared/types'
import { ColorDot } from './ColorDot'
import { keepInside, type Box } from './geometry'

export interface HighlightEditorProps {
  /** Where to show the editor, in window coordinates: it opens just below this point. */
  anchor: { x: number; y: number }
  /** The Reading pane's box: the editor stays inside it, clear of the notes. */
  within: Box
  color: HighlightColor
  comment: string
  /** Called with the new values when something changed, on Save, ⌘↩ or clicking away. */
  onSave: (color: HighlightColor, comment: string) => void
  /** A colour was picked (not saved yet), so the highlight on the page can show it now. */
  onPreviewColor: (color: HighlightColor) => void
  onDelete: () => void
  /** Closes without saving: Esc, or clicking away with nothing changed. */
  onClose: () => void
}

const WIDTH = 352
/** The tallest it gets (the text area stops growing at `max-h-80`), to decide above or below. */
const MAX_HEIGHT = 380

/**
 * A highlight's comment, as a note card: a large text area that grows as you type, and one
 * footer row with the colour, Delete and Save. Clicking away saves; Esc discards.
 */
export function HighlightEditor(props: HighlightEditorProps): React.JSX.Element {
  const { onSave, onClose } = props
  const [color, setColor] = useState(props.color)
  const [comment, setComment] = useState(props.comment)
  const ref = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  // Open ready to type, with the caret after any existing text.
  useEffect(() => {
    const el = textRef.current
    el?.focus()
    el?.setSelectionRange(el.value.length, el.value.length)
  }, [])

  const changed = color !== props.color || comment !== props.comment
  const commit = useCallback(() => {
    if (changed) onSave(color, comment)
    else onClose()
  }, [changed, color, comment, onSave, onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    const onDown = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) commit()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [commit, onClose])

  const left = keepInside(props.anchor.x - WIDTH / 2, WIDTH, props.within)
  const below = props.anchor.y + 12 + MAX_HEIGHT <= window.innerHeight - 8
  const place = below
    ? { top: props.anchor.y + 12 }
    : { bottom: Math.max(8, window.innerHeight - props.anchor.y + 12) }

  return (
    <div
      ref={ref}
      className="fixed z-50 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl shadow-neutral-900/10 dark:border-neutral-700 dark:bg-neutral-800 dark:shadow-black/40"
      style={{ left, width: WIDTH, ...place }}
    >
      <textarea
        aria-label="Comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commit()
        }}
        ref={textRef}
        placeholder="Add a comment…"
        className="block max-h-80 min-h-32 w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-neutral-900 outline-none [field-sizing:content] placeholder:text-neutral-400 dark:text-neutral-100 dark:placeholder:text-neutral-500"
      />
      <div className="flex items-center gap-3 border-t border-neutral-100 px-3 py-2 dark:border-neutral-700/70">
        <div className="flex items-center gap-1">
          {HIGHLIGHT_COLORS.map((c) => (
            <ColorDot
              key={c}
              color={c}
              selected={c === color}
              onClick={() => {
                setColor(c)
                props.onPreviewColor(c)
              }}
            />
          ))}
        </div>
        <button
          onClick={props.onDelete}
          aria-label="Delete highlight"
          title="Delete highlight"
          className="ml-auto grid h-7 w-7 place-items-center rounded-md text-neutral-500 hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
          </svg>
        </button>
        <button
          onClick={commit}
          title="Save (⌘↩). Clicking away also saves; Esc discards."
          className="rounded-md bg-neutral-900 px-3 py-1 text-xs font-medium text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
        >
          Save
        </button>
      </div>
    </div>
  )
}
