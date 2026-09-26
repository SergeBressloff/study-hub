import type { HighlightColor } from '@shared/types'
import { HIGHLIGHT_CLASSES } from './colors'

export interface ColorDotProps {
  color: HighlightColor
  selected?: boolean
  onClick: () => void
  /** The clickable area around the 14 px dot. */
  box?: 'h-6 w-6' | 'h-7 w-7'
}

/** A small colour choice: a 14 px dot in a larger click target, ringed when selected. */
export function ColorDot({
  color,
  selected,
  onClick,
  box = 'h-6 w-6'
}: ColorDotProps): React.JSX.Element {
  const name = color[0].toUpperCase() + color.slice(1)
  return (
    <button
      onClick={onClick}
      aria-label={color}
      aria-pressed={selected}
      title={name}
      className={`group grid ${box} place-items-center rounded-full`}
    >
      <span
        className={`h-3.5 w-3.5 rounded-full transition-transform group-hover:scale-125 ${HIGHLIGHT_CLASSES[color].swatch} ${
          selected
            ? 'ring-2 ring-neutral-400 ring-offset-2 ring-offset-white dark:ring-neutral-400 dark:ring-offset-neutral-800'
            : ''
        }`}
      />
    </button>
  )
}
