import { app, BrowserWindow, nativeTheme } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import type { NewModule } from '@shared/types'
import type { ModelsStatus } from '@shared/models'
import type { ChatProvider, StreamRequest } from './agent/providers'
import * as repo from './db/repo'
import { importPdfs } from './library'

// Dev-only switches, used by the /check-ui skill to run the app against a throwaway
// profile and screenshot it. All of them are ignored in the packaged app.
//
//   STUDYHUB_USER_DATA=<dir>   use this folder for the database and library instead of the real one
//   STUDYHUB_FIXTURE=<json>    { "modules": [{ "name": "Law", "group": "Term 1" }],
//                                "pdfs": [{ "module": "Law", "path": "/abs/file.pdf" }] }
//   STUDYHUB_PICK_FOLDER=<dir> folder pickers return this folder instead of opening a dialog
//   STUDYHUB_EVAL=<js file>    run this script in the page after it loads (it may return a promise)
//   STUDYHUB_THEME=light|dark  force a colour scheme (default: follow macOS)
//   STUDYHUB_SCREENSHOT=<png>  save a screenshot after the script finishes, then quit
//   STUDYHUB_FAKE_AGENT=1      the agent streams a canned answer: no API key, no Ollama, no cost

const env = (name: string): string | undefined => (app.isPackaged ? undefined : process.env[name])

/** True when running against a /check-ui test profile rather than the real one. */
export const usesTestProfile = (): boolean => Boolean(env('STUDYHUB_USER_DATA'))

/** Must run before the app is ready. */
export function applyUserDataOverride(): void {
  const dir = env('STUDYHUB_USER_DATA')
  if (dir) app.setPath('userData', dir)
  const theme = env('STUDYHUB_THEME')
  if (theme === 'light' || theme === 'dark') nativeTheme.themeSource = theme
}

interface Fixture {
  modules?: NewModule[]
  pdfs?: { module: string; path: string }[]
}

/** Creates the fixture's modules and imports its PDFs, unless they already exist. */
export function loadFixture(db: DatabaseSync, libraryDir: string): void {
  const file = env('STUDYHUB_FIXTURE')
  if (!file) return
  const fixture = JSON.parse(readFileSync(file, 'utf8')) as Fixture
  const byName = (name: string): repo.StoredModule | undefined =>
    repo.listModules(db).find((m) => m.name === name)
  for (const m of fixture.modules ?? []) if (!byName(m.name)) repo.createModule(db, m)
  for (const pdf of fixture.pdfs ?? []) {
    const mod = byName(pdf.module)
    if (mod && repo.listReadings(db, mod.id).length === 0) {
      importPdfs(db, libraryDir, mod.id, [pdf.path])
    }
  }
}

export const devPickedFolder = (): string | undefined => env('STUDYHUB_PICK_FOLDER')

export function runScreenshotHooks(win: BrowserWindow): void {
  const out = env('STUDYHUB_SCREENSHOT')
  if (!out) return
  const script = env('STUDYHUB_EVAL')
  // Echo the page's warnings and errors to the terminal, so a failed check shows why.
  win.webContents.on('console-message', ({ level, message }) => {
    if (level === 'warning' || level === 'error') console.log(`[page ${level}] ${message}`)
  })
  win.webContents.once('did-finish-load', async () => {
    try {
      await delay(1500)
      if (script) {
        const result = await win.webContents.executeJavaScript(readFileSync(script, 'utf8'))
        console.log('[check-ui] script result:', result)
      }
    } catch (err) {
      console.error('[check-ui] script failed:', err)
    }
    // Screenshot either way: when the script fails, the screen shows why.
    await delay(800)
    // A flow may close the window itself (e.g. to test saving on close).
    if (!win.isDestroyed()) {
      writeFileSync(out, (await win.webContents.capturePage()).toPNG())
      console.log(`[check-ui] screenshot saved to ${out}`)
    }
    app.quit()
  })
}

const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** True when the agent should use the canned answer below instead of a real model. */
export const fakeAgent = (): boolean => env('STUDYHUB_FAKE_AGENT') === '1'

/** What the fake agent reports: a Claude key and one local model, as if both were set up. */
export const FAKE_MODELS_STATUS: ModelsStatus = {
  claude: {
    hasKey: true,
    models: [{ id: 'claude-sonnet-5', label: 'Claude Sonnet 5' }],
    defaultModel: 'claude-sonnet-5'
  },
  local: {
    state: 'running',
    models: [{ id: 'gemma4:26b', label: 'gemma4:26b · 25.8B · 17.0 GB' }],
    defaultModel: 'gemma4:26b'
  }
}

const FAKE_ANSWER = `Hood groups the **tools of government** by the resource each one draws on:

1. **Nodality**: being at the centre of information networks
2. **Authority**: the legal power to command or forbid
3. **Treasure**: money, or anything that can be exchanged
4. **Organisation**: people, buildings and equipment

| Tool | Detector example | Effector example |
|---|---|---|
| Nodality | Surveys | Public campaigns |
| Authority | Licences | Bans |

Each tool can be used as a \`detector\` (to learn about the world) or an \`effector\` (to change it) [p. 1](#page=1 "Each tool can be used to detect what is happening in society or to effect change within it."), and the four resources come back throughout the reading (pp. 3–4).`

/**
 * A line saying what the fake agent was sent, so checks can see what reached the model, e.g.
 * "Fake agent saw: PDF · new: page 3, 1 highlight, note". "new" is the study context sent with
 * this question: for Claude only what changed, for a local model all of it every time.
 */
export function describeRequest({ system, turns, document }: StreamRequest): string {
  const pages = [...system.matchAll(/^\[Page (\d+)\]$/gm)].map((m) => m[1])
  const reading =
    document?.kind === 'pdf'
      ? 'PDF'
      : document
        ? `text of ${document.pages.length} pages`
        : pages.length
          ? `text pp. ${pages[0]}–${pages[pages.length - 1]}`
          : 'no reading'
  const fresh = [
    system.match(/<study_context>\n[\s\S]*?<\/study_context>/)?.[0] ?? '',
    turns[turns.length - 1]?.context ?? ''
  ].join('\n')
  const parts: string[] = []
  const page = fresh.match(/on page (\d+)/)
  if (page) parts.push(`page ${page[1]}`)
  if (/highlights/.test(fresh)) {
    const n = (fresh.match(/^- p\. /gm) ?? []).length
    parts.push(n === 1 ? '1 highlight' : `${n} highlights`)
  }
  if (fresh.includes('<note>')) parts.push('note')
  else if (fresh.includes('written a note')) parts.push('no note')
  return `Fake agent saw: ${reading} · new: ${parts.join(', ') || 'nothing'}`
}

/**
 * Streams the canned answer a word at a time, after a short "thinking" pause, ending with a
 * line that says what it was sent (`describeRequest`).
 */
export function fakeChatProvider(): ChatProvider {
  return {
    async stream(request) {
      const { signal, onThinking, onText } = request
      const answer = `${FAKE_ANSWER}\n\n_${describeRequest(request)}_`
      const wait = (ms: number): Promise<void> =>
        new Promise((resolve, reject) => {
          if (signal.aborted) return reject(new Error('Stopped'))
          const t = setTimeout(resolve, ms)
          signal.addEventListener('abort', () => {
            clearTimeout(t)
            reject(new Error('Stopped'))
          })
        })
      onThinking()
      await wait(400)
      for (const word of answer.split(/(?<= )/)) {
        onText(word)
        await wait(25)
      }
      return {
        text: answer,
        usage: { inputTokens: 1200, outputTokens: 110, cacheReadTokens: 0, cacheWriteTokens: 0 },
        raw: null,
        warning: null
      }
    }
  }
}
