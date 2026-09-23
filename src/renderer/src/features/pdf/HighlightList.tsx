import type { Highlight } from '@shared/types'
import { HIGHLIGHT_CLASSES } from './colors'

export interface HighlightListProps {
  highlights: Highlight[]
  activeId: string | null
  onSelect: (h: Highlight) => void
}

/** Every highlight in the reading, in page order. Clicking one jumps to it. */
export function HighlightList({
  highlights,
  activeId,
  onSelect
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
        <li key={h.id}>
          <button
            onClick={() => onSelect(h)}
            className={`w-full px-3 py-2 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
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
        </li>
      ))}
    </ul>
  )
}
