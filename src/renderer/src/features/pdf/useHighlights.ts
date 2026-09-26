import { useCallback, useEffect, useState } from 'react'
import type { Highlight, HighlightPatch, NewHighlight } from '@shared/types'

export interface HighlightsApi {
  highlights: Highlight[]
  create: (input: NewHighlight) => Promise<Highlight>
  update: (id: string, patch: HighlightPatch) => Promise<void>
  remove: (id: string) => Promise<void>
}

/** Loads a reading's highlights and keeps local state in step with the database. */
export function useHighlights(readingId: string): HighlightsApi {
  const [highlights, setHighlights] = useState<Highlight[]>([])

  useEffect(() => {
    let cancelled = false
    window.api.invoke('highlights:list', readingId).then((list) => {
      if (!cancelled) setHighlights(list)
    })
    return () => {
      cancelled = true
    }
  }, [readingId])

  const create = useCallback(async (input: NewHighlight) => {
    const h = await window.api.invoke('highlights:create', input)
    setHighlights((list) => [...list, h])
    return h
  }, [])

  const update = useCallback(async (id: string, patch: HighlightPatch) => {
    // Show the change at once, so a new colour doesn't flash back while it saves.
    setHighlights((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)))
    const h = await window.api.invoke('highlights:update', id, patch)
    setHighlights((list) => list.map((x) => (x.id === id ? h : x)))
  }, [])

  const remove = useCallback(async (id: string) => {
    await window.api.invoke('highlights:delete', id)
    setHighlights((list) => list.filter((x) => x.id !== id))
  }, [])

  return { highlights, create, update, remove }
}
