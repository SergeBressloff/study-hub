import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '@shared/ipc'

// The only bridge between the UI and the main process. Channels and their types
// are defined in src/shared/ipc.ts.
const api: Api = {
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
  on: (event, listener) => {
    const handler = (_e: Electron.IpcRendererEvent, ...args: unknown[]): void =>
      (listener as (...a: unknown[]) => void)(...args)
    ipcRenderer.on(event, handler)
    return () => ipcRenderer.removeListener(event, handler)
  }
}

contextBridge.exposeInMainWorld('api', api)
