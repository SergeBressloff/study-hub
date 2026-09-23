import { useEffect, useRef, useState } from 'react'
import { HIGHLIGHT_COLORS, type HighlightColor } from '@shared/types'
import { HIGHLIGHT_CLASSES } from './colors'

export interface HighlightPopoverProps {
  /** Where to show the popover, in window coordinates. */
  anchor: { x: number; y: number }
  /** True for a highlight that doesn't exist yet. Picking a colour then creates it. */
  isNew: boolean
  color: HighlightColor
  comment: string
  onSave: (color: HighlightColor, comment: string) => void
  onDelete?: () => void
  onClose: () => void
}

/** Colour picker and comment box, shown after selecting text or clicking a highlight. */
export function HighlightPopover(props: HighlightPopoverProps): React.JSX.Element {
  const [color, setColor] = useState(props.color)
  const [comment, setComment] = useState(props.comment)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') props.onClose()
    }
    const onDown = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) props.onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [props])

  const pickColor = (c: HighlightColor): void => {
    setColor(c)
    // One click to highlight: for a new highlight, a colour saves it straight away.
    if (props.isNew) props.onSave(c, comment)
  }

  const width = 288
  const left = Math.min(Math.max(8, props.anchor.x - width / 2), window.innerWidth - width - 8)
  const top = Math.min(props.anchor.y + 12, window.innerHeight - 200)

  return (
    <div
      ref={ref}
      className="fixed z-50 rounded-lg border border-neutral-200 bg-white p-3 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
      style={{ left, top, width }}
    >
      <div className="mb-2 flex items-center gap-2">
        {HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c}
            title={c}
            onClick={() => pickColor(c)}
            className={`h-6 w-6 rounded-full ${HIGHLIGHT_CLASSES[c].swatch} ${
              c === color
                ? 'ring-2 ring-neutral-800 ring-offset-2 dark:ring-neutral-100 dark:ring-offset-neutral-800'
                : ''
            }`}
          />
        ))}
        {props.onDelete && (
          <button
            onClick={props.onDelete}
            className="ml-auto text-xs text-red-600 hover:underline dark:text-red-400"
          >
            Delete
          </button>
        )}
      </div>
      <textarea
        autoFocus={!props.isNew}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) props.onSave(color, comment)
        }}
        placeholder="Add a comment… (⌘↩ to save)"
        rows={2}
        className="w-full resize-none rounded border border-neutral-200 bg-neutral-50 p-2 text-sm text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-neutral-400"
      />
      <div className="mt-2 flex justify-end gap-2 text-sm">
        <button
          onClick={props.onClose}
          className="rounded px-2 py-1 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-700"
        >
          Cancel
        </button>
        <button
          onClick={() => props.onSave(color, comment)}
          className="rounded bg-neutral-900 px-3 py-1 text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
        >
          Save
        </button>
      </div>
    </div>
  )
}
