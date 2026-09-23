import { app, type BrowserWindow } from 'electron'
import type { IpcEvent } from '@shared/ipc'

// Holds a window's close (or the app's quit) until the renderer has saved pending edits, such
// as a note typed less than a moment ago. Gives up after a timeout so quitting never hangs.

const TIMEOUT_MS = 2000
const waiting = new Set<() => void>()
let quitting = false
app.on('before-quit', () => {
  quitting = true
})

export function guardClose(win: BrowserWindow): void {
  let allowed = false
  const closeNow = (): void => {
    waiting.delete(closeNow)
    if (allowed || win.isDestroyed()) return
    allowed = true
    win.close()
    // Closing the last window doesn't quit on macOS, so finish a ⌘Q that was held up.
    if (quitting) app.quit()
  }
  win.on('close', (e) => {
    if (allowed) return
    e.preventDefault()
    if (waiting.has(closeNow)) return
    waiting.add(closeNow)
    win.webContents.send('app:beforeClose' satisfies IpcEvent)
    setTimeout(closeNow, TIMEOUT_MS)
  })
}

/** The renderer has saved everything: let held windows close. */
export function readyToClose(): void {
  for (const close of [...waiting]) close()
}
