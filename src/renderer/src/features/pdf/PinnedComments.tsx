import { useLayoutEffect, useRef, useState } from 'react'
import type { Highlight } from '@shared/types'
import { CARD_WIDTH, CommentCard } from './HighlightHoverCard'
import { highlightBounds, pinnedCardPosition } from './geometry'

export interface PinnedCommentsProps {
  /** The pinned highlights to show. */
  highlights: Highlight[]
  /** Changes whenever the pages' layout does (zoom, pane width), so the cards are re-placed. */
  layoutKey: string
  onUnpin: (id: string) => void
  onOpen: (id: string) => void
}

type Positions = Record<string, { left: number; top: number }>

/**
 * Pinned comment cards. They live inside the scrolled content, just below their highlights,
 * so they scroll with the pages and stay open while the user works elsewhere (e.g. in the notes).
 * Render inside the pages' container, which must be `relative`.
 */
export function PinnedComments(props: PinnedCommentsProps): React.JSX.Element {
  const { highlights, layoutKey } = props
  const layer = useRef<HTMLDivElement>(null)
  const [positions, setPositions] = useState<Positions>({})

  // Measure the pages after they've been laid out. Only pages near the screen matter, but the
  // page boxes are always the right size, so every pinned card can be placed.
  useLayoutEffect(() => {
    const content = layer.current?.parentElement
    if (!content) return
    const contentBox = content.getBoundingClientRect()
    const next: Positions = {}
    for (const h of highlights) {
      const page = content.querySelector<HTMLElement>(`[data-page="${h.page}"]`)
      if (!page) continue
      next[h.id] = pinnedCardPosition(
        highlightBounds(h.rects),
        page.getBoundingClientRect(),
        contentBox,
        CARD_WIDTH
      )
    }
    setPositions((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [highlights, layoutKey])

  return (
    <div ref={layer}>
      {highlights.map((h) => {
        const at = positions[h.id]
        if (!at) return null
        return (
          <CommentCard
            key={h.id}
            comment={h.comment}
            pinned
            onPin={() => props.onUnpin(h.id)}
            onClick={() => props.onOpen(h.id)}
            className="absolute"
            style={at}
          />
        )
      })}
    </div>
  )
}
