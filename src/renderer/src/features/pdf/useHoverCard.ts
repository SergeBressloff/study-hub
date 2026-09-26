import { useCallback, useEffect, useRef, useState } from 'react'
import type { Box } from './geometry'

/** Waits this long before showing a card, so it doesn't pop up while the mouse passes by. */
const OPEN_MS = 150
/** Keeps a card this long after the mouse leaves, so there's time to move into it. */
const CLOSE_MS = 200

export interface HoverTarget {
  id: string
  /** The highlight's box, in window coordinates. */
  box: Box
  /** The Reading pane's box, which the card stays inside. */
  pane: Box
  /** The zoom when it was measured. The box is stale once the zoom changes. */
  zoom: number
}

export interface HoverCard {
  shown: HoverTarget | null
  /** The pointer is over a commented highlight (`target`) or over none (`null`). */
  hover: (target: HoverTarget | null) => void
  /** The pointer entered the card: keep it open. */
  enterCard: () => void
  /** The pointer left the card: close it after the grace period. */
  leaveCard: () => void
  /** Close it now. */
  hide: () => void
}

/** Timing for the comment card shown while hovering over a highlight. */
export function useHoverCard(): HoverCard {
  const [shown, setShown] = useState<HoverTarget | null>(null)
  const shownId = useRef<string | null>(null)
  const pendingId = useRef<string | null>(null)
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = useCallback((target: HoverTarget | null) => {
    clearTimeout(openTimer.current)
    clearTimeout(closeTimer.current)
    pendingId.current = null
    shownId.current = target?.id ?? null
    setShown(target)
  }, [])

  const scheduleClose = useCallback(() => {
    clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => show(null), CLOSE_MS)
  }, [show])

  const hover = useCallback(
    (target: HoverTarget | null) => {
      if (!target) {
        clearTimeout(openTimer.current)
        pendingId.current = null
        if (shownId.current) scheduleClose()
        return
      }
      if (target.id === shownId.current) {
        clearTimeout(closeTimer.current)
        return
      }
      // Moving straight from one card's highlight to another's swaps at once.
      if (shownId.current) return show(target)
      if (target.id === pendingId.current) return
      clearTimeout(openTimer.current)
      pendingId.current = target.id
      openTimer.current = setTimeout(() => show(target), OPEN_MS)
    },
    [scheduleClose, show]
  )

  const enterCard = useCallback(() => clearTimeout(closeTimer.current), [])
  // Called on every scroll event, so it does nothing when there's nothing to hide.
  const hide = useCallback(() => {
    if (shownId.current || pendingId.current) show(null)
  }, [show])

  useEffect(
    () => () => {
      clearTimeout(openTimer.current)
      clearTimeout(closeTimer.current)
    },
    []
  )

  return { shown, hover, enterCard, leaveCard: scheduleClose, hide }
}
