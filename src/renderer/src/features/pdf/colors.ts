import type { HighlightColor } from '@shared/types'

/**
 * Tailwind classes per highlight colour: `mark` for the overlay on the page, `swatch` for buttons
 * and dots, `marker` for the comment icon. Pages stay white in dark mode, so `mark` and `marker`
 * look the same in both themes.
 */
export const HIGHLIGHT_CLASSES: Record<
  HighlightColor,
  { mark: string; swatch: string; marker: string }
> = {
  yellow: {
    mark: 'bg-yellow-300/50 dark:bg-yellow-300/50',
    swatch: 'bg-yellow-300 dark:bg-yellow-400',
    marker: 'fill-yellow-300 dark:fill-yellow-300'
  },
  green: {
    mark: 'bg-green-300/50 dark:bg-green-300/50',
    swatch: 'bg-green-300 dark:bg-green-400',
    marker: 'fill-green-300 dark:fill-green-300'
  },
  blue: {
    mark: 'bg-sky-300/50 dark:bg-sky-300/50',
    swatch: 'bg-sky-300 dark:bg-sky-400',
    marker: 'fill-sky-300 dark:fill-sky-300'
  },
  pink: {
    mark: 'bg-pink-300/50 dark:bg-pink-300/50',
    swatch: 'bg-pink-300 dark:bg-pink-400',
    marker: 'fill-pink-300 dark:fill-pink-300'
  }
}
