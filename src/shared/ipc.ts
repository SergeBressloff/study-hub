import type { Highlight, HighlightPatch, Module, NewHighlight, Reading, Settings } from './types'

/**
 * Every IPC channel between the renderer and the main process, with its arguments and result.
 * The main process implements each one with `ipcMain.handle`, and the renderer calls them
 * through `window.api.invoke(channel, ...args)`.
 */
export interface IpcContract {
  'settings:get': () => Settings
  /** Opens a folder picker. Returns the updated settings (unchanged if cancelled). */
  'settings:chooseNotesRoot': () => Settings

  /** Rescans the notes root for Term N/Module folders, then returns every module. */
  'modules:list': () => Module[]
  /** Opens a folder picker to add a module by hand. Null if cancelled. */
  'modules:addFolder': () => Module | null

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
