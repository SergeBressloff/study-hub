import type {
  FolderCandidate,
  FolderImport,
  Highlight,
  HighlightPatch,
  Module,
  ModulePatch,
  NewHighlight,
  NewModule,
  Reading
} from './types'

/**
 * Every IPC channel between the renderer and the main process, with its arguments and result.
 * The main process implements each one with `ipcMain.handle`, and the renderer calls them
 * through `window.api.invoke(channel, ...args)`.
 */
export interface IpcContract {
  'modules:list': () => Module[]
  'modules:create': (input: NewModule) => Module
  /** Rename, regroup, or link/unlink (null) a notes folder. */
  'modules:update': (id: string, patch: ModulePatch) => Module
  /** Deletes the module with its readings, highlights and copied PDFs. Never touches a linked folder. */
  'modules:delete': (id: string) => void
  /** Opens a folder picker. Null if cancelled. */
  'modules:pickFolder': (title: string) => string | null
  /** The folders inside `root` that could become modules, for the import checklist. */
  'modules:scanFolder': (root: string) => FolderCandidate[]
  /** Creates a module per ticked folder. With `link`, each one's notes go in its folder. */
  'modules:import': (root: string, folders: FolderImport[], link: boolean) => Module[]

  'readings:list': (moduleId: string) => Reading[]
  /** Opens a file picker, copies the chosen PDFs into the library and returns the new readings. */
  'readings:import': (moduleId: string) => Reading[]
  'readings:readFile': (readingId: string) => Uint8Array
  'readings:setLastPage': (readingId: string, page: number) => void

  'highlights:list': (readingId: string) => Highlight[]
  'highlights:create': (input: NewHighlight) => Highlight
  'highlights:update': (id: string, patch: HighlightPatch) => Highlight
  'highlights:delete': (id: string) => void
}

export type IpcChannel = keyof IpcContract

export interface Api {
  invoke<C extends IpcChannel>(
    channel: C,
    ...args: Parameters<IpcContract[C]>
  ): Promise<ReturnType<IpcContract[C]>>
}
