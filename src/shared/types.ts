// Domain types shared by the main process and the renderer.

export interface Module {
  id: string
  name: string
  /** Free-text heading the module is listed under, e.g. "Term 3". Null means ungrouped. */
  group: string | null
  /**
   * Folder the module's notes are written to, e.g. a folder in the Obsidian vault.
   * Null means the default: ~/Documents/Study Hub/Notes/<Module>/.
   */
  notesFolder: string | null
  /** True when a linked notes folder no longer exists on disk. */
  missing: boolean
}

export type NewModule = Pick<Module, 'name' | 'group'> & Partial<Pick<Module, 'notesFolder'>>
export type ModulePatch = Partial<Pick<Module, 'name' | 'group' | 'notesFolder'>>

/** A folder offered in the "Import from folders" checklist. */
export interface FolderCandidate {
  name: string
  /** Path relative to the folder being imported from, with forward slashes. */
  relPath: string
  /** 1 for folders directly inside, 2 for folders one level further down. */
  depth: 1 | 2
  /** Group to pre-fill: the parent folder's name for depth 2, otherwise null. */
  suggestedGroup: string | null
  /** True if a module is already linked to this folder. */
  imported: boolean
}

/** One ticked row of the import checklist. */
export interface FolderImport {
  relPath: string
  name: string
  group: string | null
}

export interface Reading {
  id: string
  moduleId: string
  title: string
  /** Path inside the app library folder, e.g. "Public Policy/Hood 1983.pdf". */
  libraryPath: string
  /** 1-based page the user was last on. */
  lastPage: number
  addedAt: string
}

/** A rectangle on a PDF page, as fractions (0–1) of the page's width and height. */
export interface PageRect {
  x: number
  y: number
  width: number
  height: number
}

export const HIGHLIGHT_COLORS = ['yellow', 'green', 'blue', 'pink'] as const
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]

export interface Highlight {
  id: string
  readingId: string
  kind: 'text' | 'area'
  /** 1-based page number. */
  page: number
  rects: PageRect[]
  /** The selected text. Empty for area highlights. */
  text: string
  comment: string
  color: HighlightColor
  createdAt: string
}

export type NewHighlight = Pick<Highlight, 'readingId' | 'kind' | 'page' | 'rects' | 'text'> &
  Partial<Pick<Highlight, 'comment' | 'color'>>

export type HighlightPatch = Partial<Pick<Highlight, 'comment' | 'color'>>

/** A Markdown file in a module's notes folder. */
export interface NoteFile {
  /** Path inside the module's notes folder, with forward slashes, e.g. "Reading notes/Hood 1983.md". */
  relPath: string
  /** File name without ".md". */
  name: string
}

/** A note's text as loaded from disk, with the modification time used to detect outside edits. */
export interface NoteContent {
  relPath: string
  content: string
  mtimeMs: number
}

/** Saving refuses (`conflict`) when the file changed on disk since `baseMtimeMs`. */
export type NoteWriteResult = { ok: true; mtimeMs: number } | { ok: false; conflict: true }

/** What Study Hub keeps under the `studyhub:` frontmatter key of a note it created. */
export interface StudyhubMeta {
  id?: string
  reading?: string
}
