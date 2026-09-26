import type { Highlight } from '@shared/types'
import { HIGHLIGHT_CLASSES } from './colors'

export interface HighlightListProps {
  highlights: Highlight[]
  activeId: string | null
  onSelect: (h: Highlight) => void
  onDelete: (h: Highlight) => void
}

/**
 * Every highlight in the reading, in page order. Clicking one opens it; the trash button (shown
 * on hover) deletes it, which also reaches highlights hidden under others on the page.
 */
export function HighlightList({
  highlights,
  activeId,
  onSelect,
  onDelete
}: HighlightListProps): React.JSX.Element {
  const sorted = [...highlights].sort(
    (a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0)
  )

  if (sorted.length === 0) {
    return (
      <p className="p-4 text-sm text-neutral-500 dark:text-neutral-400">
        No highlights yet. Select text to highlight it, or use Area to box a figure.
      </p>
    )
  }

  return (
    <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
      {sorted.map((h) => (
        <li key={h.id} className="group relative">
          <button
            onClick={() => onSelect(h)}
            className={`w-full py-2 pr-9 pl-3 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
              h.id === activeId ? 'bg-neutral-100 dark:bg-neutral-800' : ''
            }`}
          >
            <div className="mb-1 flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span className={`h-2.5 w-2.5 rounded-full ${HIGHLIGHT_CLASSES[h.color].swatch}`} />
              p. {h.page}
              {h.kind === 'area' && <span>· Area</span>}
            </div>
            {h.text && (
              <p className="line-clamp-3 text-sm text-neutral-800 dark:text-neutral-200">
                {h.text}
              </p>
            )}
            {h.comment && (
              <p className="mt-1 text-sm text-neutral-600 italic dark:text-neutral-400">
                {h.comment}
              </p>
            )}
          </button>
          <button
            onClick={() => onDelete(h)}
            aria-label="Delete highlight"
            title="Delete highlight"
            className="absolute top-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-md text-neutral-400 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 dark:text-neutral-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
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
        </li>
      ))}
    </ul>
  )
}
