import type { HighlightColor } from '@shared/types'

/** Tailwind classes per highlight colour: `mark` for the overlay on the page, `swatch` for buttons and dots. */
export const HIGHLIGHT_CLASSES: Record<HighlightColor, { mark: string; swatch: string }> = {
  yellow: {
    mark: 'bg-yellow-300/50 dark:bg-yellow-300/50',
    swatch: 'bg-yellow-300 dark:bg-yellow-400'
  },
  green: {
    mark: 'bg-green-300/50 dark:bg-green-300/50',
    swatch: 'bg-green-300 dark:bg-green-400'
  },
  blue: { mark: 'bg-sky-300/50 dark:bg-sky-300/50', swatch: 'bg-sky-300 dark:bg-sky-400' },
  pink: { mark: 'bg-pink-300/50 dark:bg-pink-300/50', swatch: 'bg-pink-300 dark:bg-pink-400' }
}
