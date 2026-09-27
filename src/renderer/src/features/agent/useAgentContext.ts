import { useCallback, useEffect, useState } from 'react'
import type { ContextQuery, ContextSummary } from '@shared/chat'

/**
 * What the agent would get with the next question, for the line above the question box. It's
 * asked again whenever the query changes, and on `refresh()` (the highlights and note can change
 * in the other panes without this one knowing).
 */
export function useAgentContext(query: ContextQuery): {
  summary: ContextSummary | null
  refresh: () => void
} {
  const [summary, setSummary] = useState<ContextSummary | null>(null)
  const [asked, setAsked] = useState(0)
  // By value, so a new object with the same fields doesn't ask again.
  const key = JSON.stringify(query)

  useEffect(() => {
    let cancelled = false
    window.api.invoke('agent:context', JSON.parse(key) as ContextQuery).then((s) => {
      if (!cancelled) setSummary(s)
    })
    return () => {
      cancelled = true
    }
  }, [key, asked])

  const refresh = useCallback(() => setAsked((n) => n + 1), [])
  return { summary, refresh }
}
