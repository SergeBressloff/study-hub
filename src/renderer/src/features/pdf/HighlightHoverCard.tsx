import type { Highlight } from '@shared/types'
import { HIGHLIGHT_CLASSES } from './colors'
import type { Box } from './geometry'

export interface HighlightHoverCardProps {
  highlight: Highlight
  /** The highlight's box, in window coordinates. */
  box: Box
  /** The Reading pane's box. The card stays inside it sideways, so it doesn't cover the notes. */
  pane: Box
  onEnter: () => void
  onLeave: () => void
  /** Clicking the card opens the highlight's editor. */
  onClick: () => void
}

const WIDTH = 256
/** Matches `max-h-44`, to decide whether the card fits below the highlight. */
const MAX_HEIGHT = 176
const GAP = 6

/** A highlight's comment, shown while hovering over it. Below the highlight, or above if there's no room. */
export function HighlightHoverCard(props: HighlightHoverCardProps): React.JSX.Element {
  const { highlight, box, pane } = props
  const left = Math.max(8, Math.min(box.left, pane.left + pane.width - WIDTH - 8))
  const below = box.top + box.height + GAP + MAX_HEIGHT <= window.innerHeight - 8
  const place = below
    ? { top: box.top + box.height + GAP }
    : { bottom: window.innerHeight - box.top + GAP }

  return (
    <div
      role="note"
      onMouseEnter={props.onEnter}
      onMouseLeave={props.onLeave}
      onClick={props.onClick}
      className="fixed z-40 flex max-h-44 cursor-pointer flex-col rounded-lg border border-neutral-200 bg-white px-3 py-2 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
      style={{ left, width: WIDTH, ...place }}
    >
      <div className="flex min-h-0 gap-2 overflow-y-auto">
        <span
          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${HIGHLIGHT_CLASSES[highlight.color].swatch}`}
        />
        <p className="text-sm whitespace-pre-wrap text-neutral-800 dark:text-neutral-100">
          {highlight.comment}
        </p>
      </div>
      <p className="mt-1 text-right text-xs text-neutral-400 dark:text-neutral-500">
        Click to edit
      </p>
    </div>
  )
}
