const PANES = ['Library', 'Reading', 'Notes', 'Agent'] as const

function App(): React.JSX.Element {
  return (
    <div className="flex h-full bg-neutral-50 text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
      {PANES.map((pane) => (
        <section
          key={pane}
          className="flex flex-1 items-center justify-center border-r border-neutral-200 last:border-r-0 dark:border-neutral-800"
        >
          <h2 className="text-sm font-medium text-neutral-500">{pane}</h2>
        </section>
      ))}
    </div>
  )
}

export default App
