export interface PaneHeaderProps {
  title: string
  /** Controls shown to the right of the title. */
  children?: React.ReactNode
}

export function PaneHeader({ title, children }: PaneHeaderProps): React.JSX.Element {
  return (
    <div className="flex min-h-9 items-center gap-2 border-b border-neutral-200 px-3 py-1.5 dark:border-neutral-800">
      <h2 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
        {title}
      </h2>
      {children}
    </div>
  )
}
