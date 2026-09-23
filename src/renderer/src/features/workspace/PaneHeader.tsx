export interface PaneHeaderProps {
  title: string
}

export function PaneHeader({ title }: PaneHeaderProps): React.JSX.Element {
  return (
    <div className="border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
      <h2 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
        {title}
      </h2>
    </div>
  )
}
