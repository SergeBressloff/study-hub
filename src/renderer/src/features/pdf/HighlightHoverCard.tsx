import type { Highlight } from '@shared/types'
import { keepInside, type Box } from './geometry'

/** The card's width, shared by the hover card and pinned cards. */
export const CARD_WIDTH = 256
/** Matches `max-h-44`, to decide whether the card fits below the highlight. */
const MAX_HEIGHT = 176
const GAP = 6

export interface CommentCardProps {
  comment: string
  pinned: boolean
  /** Pins the card (hover card) or unpins it (pinned card). */
  onPin: () => void
  /** Clicking the card opens the highlight's editor. */
  onClick: () => void
  onMouseEnter?: () => void
  onMouseLeave?: () => void
  className: string
  style: React.CSSProperties
}

/** A highlight's comment in a small card, with a pin in its corner (filled once pinned). */
export function CommentCard(props: CommentCardProps): React.JSX.Element {
  const { pinned } = props
  const iconButton =
    'rounded p-0.5 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-700 dark:hover:text-neutral-200'
  const muted = 'text-neutral-400 dark:text-neutral-500'
  return (
    <div
      role="note"
      data-pinned={pinned || undefined}
      onMouseEnter={props.onMouseEnter}
      onMouseLeave={props.onMouseLeave}
      onClick={props.onClick}
      className={`${props.className} z-40 flex max-h-44 cursor-pointer flex-col rounded-lg border border-neutral-200 bg-white py-2 pr-1.5 pl-3 shadow-lg dark:border-neutral-700 dark:bg-neutral-800`}
      style={{ width: CARD_WIDTH, ...props.style }}
    >
      <div className="flex min-h-0 items-start gap-1">
        {/* No colour dot: the highlight under the card already shows its colour. */}
        <p className="min-h-0 flex-1 self-stretch overflow-y-auto text-sm whitespace-pre-wrap text-neutral-800 dark:text-neutral-100">
          {props.comment}
        </p>
        <button
          aria-label={pinned ? 'Unpin' : 'Pin'}
          title={pinned ? 'Unpin' : 'Keep this comment open'}
          className={`${iconButton} ${pinned ? 'text-neutral-700 dark:text-neutral-200' : muted}`}
          onClick={(e) => {
            e.stopPropagation()
            props.onPin()
          }}
        >
          <PinIcon filled={pinned} />
        </button>
      </div>
      <p className="mt-1 pr-1.5 text-right text-xs text-neutral-400 dark:text-neutral-500">
        Click to edit
      </p>
    </div>
  )
}

function PinIcon({ filled }: { filled: boolean }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`h-3.5 w-3.5 stroke-current ${filled ? 'fill-current' : 'fill-none'}`}
      strokeWidth={1.25}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M6 2h4l-.5 4 2.5 2.5v1H4v-1L6.5 6z" />
      <path d="M8 9.5V14" fill="none" />
    </svg>
  )
}

export interface HighlightHoverCardProps {
  highlight: Highlight
  /** The highlight's box, in window coordinates. */
  box: Box
  /** The Reading pane's box. The card stays inside it sideways, so it doesn't cover the notes. */
  pane: Box
  onEnter: () => void
  onLeave: () => void
  onPin: () => void
  /** Clicking the card opens the highlight's editor. */
  onClick: () => void
}

/** A highlight's comment, shown while hovering over it. Below the highlight, or above if there's no room. */
export function HighlightHoverCard(props: HighlightHoverCardProps): React.JSX.Element {
  const { highlight, box, pane } = props
  const left = keepInside(box.left, CARD_WIDTH, pane)
  const below = box.top + box.height + GAP + MAX_HEIGHT <= window.innerHeight - 8
  const place = below
    ? { top: box.top + box.height + GAP }
    : { bottom: window.innerHeight - box.top + GAP }

  return (
    <CommentCard
      comment={highlight.comment}
      pinned={false}
      onPin={props.onPin}
      onClick={props.onClick}
      onMouseEnter={props.onEnter}
      onMouseLeave={props.onLeave}
      className="fixed"
      style={{ left, ...place }}
    />
  )
}
