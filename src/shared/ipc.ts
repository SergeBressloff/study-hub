import type {
  FolderCandidate,
  FolderImport,
  Highlight,
  HighlightPatch,
  Module,
  ModulePatch,
  NewHighlight,
  NewModule,
  NoteContent,
  NoteFile,
  NoteWriteResult,
  Reading
} from './types'
import type { KeyCheck, ModelsStatus, Provider } from './models'
import type {
  ChatMessage,
  ChatSummary,
  ContextQuery,
  ContextSummary,
  SendInput,
  SendResult
} from './chat'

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

  // Notes: paths are relative to the module's notes folder (see `notesDirFor` in src/main/notes.ts).
  'notes:list': (moduleId: string) => NoteFile[]
  'notes:read': (moduleId: string, relPath: string) => NoteContent
  /** Refuses with `conflict` if the file changed on disk since `baseMtimeMs` (null: a new file). */
  'notes:write': (
    moduleId: string,
    relPath: string,
    content: string,
    baseMtimeMs: number | null
  ) => NoteWriteResult
  /** Saves `content` next to the note as "<name> (my copy).md" and returns the copy. */
  'notes:saveCopy': (moduleId: string, relPath: string, content: string) => NoteContent
  /** Creates a note at the top of the module's notes folder and returns it. */
  'notes:create': (moduleId: string, name: string) => NoteFile
  /** The reading's note, created in "Reading notes/" the first time. */
  'notes:openForReading': (readingId: string) => NoteContent
  /** Watches this module's notes folder for outside changes (null stops watching). */
  'notes:watch': (moduleId: string | null) => void

  /** The Claude key's state (never the key itself), the model lists and each default. Checks Ollama live. */
  'models:status': () => ModelsStatus
  /** Checks a pasted Claude API key and saves it (encrypted) only if Anthropic accepts it. */
  'models:saveClaudeKey': (key: string) => KeyCheck
  /** Checks the saved key again and refreshes the list of Claude models. */
  'models:checkClaudeKey': () => KeyCheck
  'models:removeClaudeKey': () => void
  'models:setDefault': (provider: Provider, modelId: string) => void

  /** A reading's chats, most recently used first. */
  'chats:list': (readingId: string) => ChatSummary[]
  'chats:messages': (chatId: string) => ChatMessage[]
  'chats:delete': (chatId: string) => void
  /** Saves the question and starts the answer, which streams in as `agent:*` events. */
  'agent:send': (input: SendInput) => SendResult
  /** Stops a streaming answer. The text so far is kept. */
  'agent:stop': (runId: string) => void
  /** What the agent would get with the next question. Null if the reading is gone. */
  'agent:context': (query: ContextQuery) => ContextSummary | null

  /** Answers `app:beforeClose`: unsaved work is saved, so the window can close. */
  'app:readyToClose': () => void
}

export type IpcChannel = keyof IpcContract

/** Events the main process pushes to the renderer, received with `window.api.on(event, listener)`. */
export interface IpcEvents {
  /** A file in the watched module's notes folder was added, changed, renamed or deleted. */
  'notes:changed': (moduleId: string, relPath: string) => void
  /** The model is thinking before it answers. */
  'agent:thinking': (runId: string) => void
  /** More of an answer's text. */
  'agent:delta': (runId: string, text: string) => void
  /** The answer is finished (or stopped, or failed) and saved. */
  'agent:done': (runId: string, message: ChatMessage) => void
  /** The window is about to close (or the app to quit). Save anything pending, then answer `app:readyToClose`. */
  'app:beforeClose': () => void
}

export type IpcEvent = keyof IpcEvents

export interface Api {
  invoke<C extends IpcChannel>(
    channel: C,
    ...args: Parameters<IpcContract[C]>
  ): Promise<ReturnType<IpcContract[C]>>
  /** Listens for an event from the main process. Returns a function that stops listening. */
  on<E extends IpcEvent>(
    event: E,
    listener: (...args: Parameters<IpcEvents[E]>) => void
  ): () => void
}
