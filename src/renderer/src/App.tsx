import { Workspace } from './features/workspace/Workspace'

function App(): React.JSX.Element {
  return (
    <div className="h-full bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
      <Workspace />
    </div>
  )
}

export default App
