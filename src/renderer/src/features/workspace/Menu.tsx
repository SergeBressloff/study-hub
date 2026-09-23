import { useEffect, useRef } from 'react'

export interface MenuItem {
  label: string
  onSelect: () => void
  danger?: boolean
}

export interface MenuProps {
  /** Top-left corner, in window coordinates. */
  at: { x: number; y: number }
  items: MenuItem[]
  onClose: () => void
}

/** A small pop-up menu, used for right-click and "⋯" menus. Closes on Escape or an outside click. */
export function Menu({ at, items, onClose }: MenuProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div
      ref={ref}
      role="menu"
      className="fixed z-50 min-w-40 rounded-md border border-neutral-200 bg-white py-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
      style={{
        left: Math.min(at.x, window.innerWidth - 176),
        top: Math.min(at.y, window.innerHeight - 100)
      }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          role="menuitem"
          onClick={() => {
            onClose()
            item.onSelect()
          }}
          className={`block w-full px-3 py-1.5 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700 ${
            item.danger
              ? 'text-red-600 dark:text-red-400'
              : 'text-neutral-800 dark:text-neutral-200'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
