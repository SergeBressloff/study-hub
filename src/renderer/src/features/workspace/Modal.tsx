import { useEffect } from 'react'

export interface ModalProps {
  title: string
  onClose: () => void
  children: React.ReactNode
  /** Buttons for the bottom row, right-aligned. */
  footer?: React.ReactNode
  width?: number
}

/** A centred dialog over a dimmed window. Escape or clicking outside closes it. */
export function Modal({
  title,
  onClose,
  children,
  footer,
  width = 420
}: ModalProps): React.JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-6 dark:bg-black/50"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-label={title}
        className="flex max-h-full flex-col rounded-lg border border-neutral-200 bg-white shadow-xl dark:border-neutral-700 dark:bg-neutral-800"
        style={{ width }}
      >
        <h2 className="border-b border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-900 dark:border-neutral-700 dark:text-neutral-100">
          {title}
        </h2>
        <div className="min-h-0 overflow-y-auto px-4 py-3 text-sm text-neutral-800 dark:text-neutral-200">
          {children}
        </div>
        {footer && (
          <div className="flex justify-end gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-700">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
