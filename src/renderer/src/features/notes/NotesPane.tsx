import { PaneHeader } from '../workspace/PaneHeader'

/** Placeholder until Phase 2, when the Markdown notes editor arrives. */
export function NotesPane(): React.JSX.Element {
  return (
    <div className="flex h-full flex-col">
      <PaneHeader title="Notes" />
      <p className="p-4 text-sm text-neutral-500 dark:text-neutral-400">
        Markdown notes, linked to your highlights, arrive in Phase 2.
      </p>
    </div>
  )
}
